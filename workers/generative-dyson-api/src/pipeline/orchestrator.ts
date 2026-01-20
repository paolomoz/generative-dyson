/**
 * Pipeline Orchestrator
 * Coordinates the full generation pipeline with SSE streaming
 */

import { classifyQueryWithAI, type ClassificationResult } from './classifier';
import { retrieveContext, type RetrievalContext } from './retriever';
import { generateContentAtoms, type GenerationResult } from './generator';
import { renderBlocks, type RenderedBlock } from './renderer';
import { analyzeAndSelectBlocks } from '../ai-clients/reasoning-engine';
import { type Session, buildSessionContext } from '../lib/session';
import { ModelFactory } from '../ai-clients/model-factory';
import type { IntentType, Env as TypesEnv } from '../types';

export interface Env {
  DB: D1Database;
  IMAGES: R2Bucket;
  CACHE: KVNamespace;
  ANALYTICS: KVNamespace;
  VECTORIZE: VectorizeIndex;
  AI: Ai;
  ANTHROPIC_API_KEY: string;
  CEREBRAS_API_KEY?: string;
  MODEL_PRESET?: string;
  DEBUG?: string;
  // DA Configuration (optional in orchestrator, required for persistence)
  DA_ORG?: string;
  DA_REPO?: string;
}

export interface PipelineOptions {
  session?: Session;
  baseUrl?: string;
  imageBaseUrl?: string;
  preset?: string;
  debug?: boolean;
}

export interface StreamEvent {
  event: string;
  data: Record<string, unknown>;
}

export type StreamWriter = {
  write: (event: StreamEvent) => Promise<void>;
  close: () => Promise<void>;
};

/**
 * Create SSE stream writer
 */
export function createStreamWriter(
  writer: WritableStreamDefaultWriter<Uint8Array>,
  encoder: TextEncoder
): StreamWriter {
  return {
    async write(event: StreamEvent) {
      const data = `event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`;
      await writer.write(encoder.encode(data));
    },
    async close() {
      await writer.close();
    },
  };
}

/**
 * Run the full generation pipeline with SSE streaming
 */
export async function runPipeline(
  query: string,
  env: Env,
  stream: StreamWriter,
  options: PipelineOptions = {}
): Promise<{ success: boolean; pageHtml?: string; slug?: string; error?: string }> {
  const {
    session,
    baseUrl = 'https://main--generative-dyson--ffroese.aem.live',
    imageBaseUrl = 'https://generative-dyson-api.workers.dev',
    preset = env.MODEL_PRESET || 'production',
    debug = false,
  } = options;

  // Track timing for each stage
  const timings: Record<string, { start: number; end?: number; duration?: number }> = {};

  const startTiming = (stage: string) => {
    timings[stage] = { start: Date.now() };
  };

  const endTiming = (stage: string) => {
    if (timings[stage]) {
      timings[stage].end = Date.now();
      timings[stage].duration = timings[stage].end - timings[stage].start;
    }
  };

  const getDuration = (stage: string): number => {
    return timings[stage]?.duration || 0;
  };

  // Collect logs to send to client
  const logs: string[] = [];
  const log = (message: string) => {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] ${message}`;
    logs.push(logLine);
    console.log(message);
  };

  // Helper to emit debug events
  const emitDebug = async (stage: string, data: Record<string, unknown>) => {
    if (debug) {
      try {
        // Test JSON serialization first to catch circular references or BigInt
        const debugPayload = { stage, timestamp: Date.now(), duration: getDuration(stage), logs: [...logs], ...data };
        JSON.stringify(debugPayload); // Will throw if serialization fails
        await stream.write({
          event: 'debug',
          data: debugPayload,
        });
        // Clear logs after sending
        logs.length = 0;
      } catch (debugError) {
        console.error(`[Pipeline] Failed to emit debug event for ${stage}:`, debugError);
        // Still try to send a minimal debug event
        await stream.write({
          event: 'debug',
          data: { stage, timestamp: Date.now(), error: `Debug serialization failed: ${debugError}` },
        });
        logs.length = 0;
      }
    }
  };

  // Create model factory to get model configs for debugging
  const modelFactory = new ModelFactory(preset);

  // Always log model preset being used for debugging
  log(`[Pipeline] Using model preset: ${preset}, env.MODEL_PRESET: ${env.MODEL_PRESET}`);
  log(`[Pipeline] Reasoning model config: ${JSON.stringify(modelFactory.getConfig('reasoning'))}`);
  if (env.DEBUG === 'true' || debug) {
    log(`[Pipeline] Cerebras API key configured: ${!!env.CEREBRAS_API_KEY}`);
  }

  // Track current stage for error reporting
  let currentStage = 'initialization';

  try {
    // Phase 1: Classification
    currentStage = 'classification';
    startTiming('classification');
    await stream.write({
      event: 'progress',
      data: { step: 'classification', message: 'Analyzing your query...', preset },
    });

    let classification;
    try {
      classification = await classifyQueryWithAI(query, env as unknown as TypesEnv, preset);
    } catch (classifyError) {
      throw new Error(`Classification failed: ${classifyError}`);
    }
    endTiming('classification');

    await stream.write({
      event: 'classification',
      data: {
        type: classification.type,
        category: classification.category,
        confidence: classification.confidence,
        keywords: classification.keywords,
        duration: getDuration('classification'),
      },
    });

    // Debug: Full classification output
    await emitDebug('classification', {
      input: { query },
      output: classification,
      modelInfo: classification.modelInfo,
    });

    // Build session context for personalization
    const sessionContext = session ? buildSessionContext(session) : '';

    // Phase 2: RAG Retrieval
    currentStage = 'retrieval';
    startTiming('retrieval');
    await stream.write({
      event: 'progress',
      data: { step: 'retrieval', message: 'Gathering relevant information...' },
    });

    let context;
    try {
      context = await retrieveContext(query, classification, {
        DB: env.DB,
        VECTORIZE: env.VECTORIZE,
        AI: env.AI,
      });
    } catch (retrievalError) {
      throw new Error(`Retrieval failed: ${retrievalError}`);
    }
    endTiming('retrieval');

    await stream.write({
      event: 'retrieval',
      data: {
        products: context.products.length,
        guides: context.guides.length,
        faqs: context.faqs.length,
        videos: context.videos.length,
        accessories: context.accessories.length,
        duration: getDuration('retrieval'),
      },
    });

    // Debug: Full retrieval context
    await emitDebug('retrieval', {
      products: context.products.map(p => ({ sku: p.sku, name: p.name, price: p.price, series: p.series })),
      guides: context.guides.map(g => ({ id: g.id, title: g.title })),
      faqs: context.faqs.map(f => ({ id: f.id, question: f.question })),
      videos: context.videos.map(v => ({ id: v.id, title: v.title })),
      accessories: context.accessories.map(a => ({ sku: a.sku, name: a.name })),
    });

    // Stage 3: Deep Reasoning (Claude Opus)
    currentStage = 'reasoning';
    startTiming('reasoning');
    await stream.write({
      event: 'progress',
      data: { step: 'reasoning', message: 'Analyzing best approach...' },
    });

    // Map classification type to IntentType for reasoning engine
    const typeToIntentMap: Record<string, IntentType> = {
      product: 'recommendation',
      comparison: 'comparison',
      support: 'support',
      accessory: 'product-detail',
      guide: 'use-case',
      commercial: 'commercial',
      general: 'discovery',
    };

    // Convert ClassificationResult to IntentClassification format for reasoning engine
    const intentForReasoning = {
      intentType: typeToIntentMap[classification.type] || 'discovery' as IntentType,
      confidence: classification.confidence,
      entities: {
        products: classification.keywords.filter(k => /v\d+|gen5|supersonic|airwrap|purifier/i.test(k)),
        useCases: classification.keywords.filter(k => /pet|allergy|clean|floor|hair/i.test(k)),
        features: classification.keywords.filter(k => /hepa|suction|runtime|battery/i.test(k)),
        priceRange: classification.budget ? `£${classification.budget}` : undefined,
      },
      journeyStage: 'exploring' as const,
    };

    // Convert RetrievalContext to RAGContext format for reasoning engine
    const ragContextForReasoning = {
      relevantProducts: context.products.map(p => ({
        id: p.sku,
        sku: p.sku,
        name: p.name,
        category: classification.category,
        series: p.series || '',
        price: p.price,
        tagline: p.description?.slice(0, 100),
        description: p.description,
        features: p.features || [],
        imageUrl: p.images?.[0]?.url || null,
        imageAlt: p.images?.[0]?.altText || p.name,
      })),
      relevantGuides: context.guides.map(g => ({
        id: g.id,
        title: g.title,
        surfaceType: g.surfaceType,
        difficulty: g.difficulty,
      })),
      relevantFaqs: context.faqs.map(f => ({
        id: f.id,
        question: f.question,
        answer: f.answer,
        category: f.category,
      })),
      relevantVideos: context.videos.map(v => ({
        id: v.id,
        title: v.title,
        url: v.thumbnailUrl,
      })),
      relevantAccessories: context.accessories.map(a => ({
        id: a.sku,
        name: a.name,
        type: 'accessory' as const,
        price: a.price,
        description: a.category,
        compatibility: a.compatibleProducts,
      })),
      contentSummary: {
        productCount: context.products.length,
        guideCount: context.guides.length,
        faqCount: context.faqs.length,
        videoCount: context.videos.length,
      },
    };

    let reasoning;
    try {
      log('[Pipeline] Starting reasoning phase...');
      reasoning = await analyzeAndSelectBlocks(
        query,
        intentForReasoning,
        ragContextForReasoning,
        env as unknown as TypesEnv,
        undefined, // sessionContext for reasoning (optional)
        preset
      );
      log('[Pipeline] Reasoning completed successfully');
      log('[Pipeline] Reasoning modelInfo: ' + JSON.stringify(reasoning.modelInfo));
    } catch (reasoningError) {
      endTiming('reasoning');
      const errorMessage = reasoningError instanceof Error ? reasoningError.message : String(reasoningError);
      log('[Pipeline] Reasoning failed: ' + errorMessage);

      // Emit debug info about the failure
      const reasoningConfig = modelFactory.getConfig('reasoning');
      await emitDebug('reasoning', {
        error: errorMessage,
        modelInfo: {
          provider: reasoningConfig.provider,
          model: reasoningConfig.model,
        },
      });

      // Send error event and stop pipeline
      await stream.write({
        event: 'error',
        data: {
          message: `Reasoning failed: ${errorMessage}`,
          stage: 'reasoning',
          duration: getDuration('reasoning'),
        },
      });
      return {
        success: false,
        error: `Reasoning failed: ${errorMessage}`,
      };
    }
    endTiming('reasoning');

    await stream.write({
      event: 'reasoning',
      data: {
        selectedBlocks: reasoning.selectedBlocks.map(b => b.type),
        rationale: reasoning.reasoning.finalDecision,
        confidence: reasoning.confidence,
        duration: getDuration('reasoning'),
      },
    });

    // Debug: Full reasoning output - use modelInfo from reasoning result
    log('[Pipeline] Emitting reasoning debug event...');
    await emitDebug('reasoning', {
      selectedBlocks: reasoning.selectedBlocks,
      reasoning: reasoning.reasoning,
      userJourney: reasoning.userJourney,
      confidence: reasoning.confidence,
      modelInfo: reasoning.modelInfo,
    });
    log('[Pipeline] Reasoning debug event emitted');

    // Stage 4: Content Generation (using reasoning output)
    currentStage = 'generation';
    startTiming('generation');
    await stream.write({
      event: 'progress',
      data: { step: 'generation', message: 'Creating personalized content...' },
    });

    // Extract selected atom types from reasoning
    const selectedAtoms = reasoning.selectedBlocks.map(b => b.type);

    let generation;
    try {
      generation = await generateContentAtoms(
        query,
        classification,
        context,
        {
          ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY,
          CEREBRAS_API_KEY: env.CEREBRAS_API_KEY,
          MODEL_PRESET: env.MODEL_PRESET,
          DEBUG: env.DEBUG,
        },
        sessionContext,
        preset,
        selectedAtoms
      );
    } catch (generationError) {
      throw new Error(`Content generation failed: ${generationError}`);
    }
    endTiming('generation');

    // Debug: Full generation output
    const contentConfig = modelFactory.getConfig('content');
    await emitDebug('generation', {
      title: generation.title,
      description: generation.description,
      slug: generation.slug,
      atomCount: generation.atoms.length,
      atoms: generation.atoms.map(a => ({
        type: a.type,
        contentPreview: JSON.stringify(a.content ?? {}).substring(0, 200) + '...',
      })),
      requestedAtoms: selectedAtoms,
      modelInfo: {
        provider: contentConfig.provider,
        model: contentConfig.model,
      },
    });

    // Stage 5: Block Rendering
    currentStage = 'rendering';
    startTiming('rendering');
    await stream.write({
      event: 'progress',
      data: { step: 'rendering', message: 'Building page blocks...' },
    });

    let blocks;
    try {
      blocks = renderBlocks(generation.atoms, {
        baseUrl,
        imageBaseUrl,
      });
    } catch (renderError) {
      throw new Error(`Block rendering failed: ${renderError}`);
    }
    endTiming('rendering');

    // Debug: Rendered blocks summary
    await emitDebug('rendering', {
      totalBlocks: blocks.length,
      blockTypes: blocks.map(b => b.type),
      blocks: blocks.map((b, i) => ({
        index: i,
        type: b.type,
        sectionStyle: b.sectionStyle,
        htmlLength: b.html.length,
      })),
    });

    // Stream each block as it's rendered
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      await stream.write({
        event: 'block',
        data: {
          index: i,
          type: block.type,
          html: block.html,
          sectionStyle: block.sectionStyle,
        },
      });
    }

    // Stage 6: Complete
    const totalDuration = getDuration('classification') + getDuration('retrieval') +
      getDuration('reasoning') + getDuration('generation') + getDuration('rendering');

    await stream.write({
      event: 'complete',
      data: {
        success: true,
        totalBlocks: blocks.length,
        title: generation.title,
        description: generation.description,
        slug: generation.slug,
        timings: {
          classification: getDuration('classification'),
          retrieval: getDuration('retrieval'),
          reasoning: getDuration('reasoning'),
          generation: getDuration('generation'),
          rendering: getDuration('rendering'),
          total: totalDuration,
        },
      },
    });

    return {
      success: true,
      slug: generation.slug,
    };
  } catch (error) {
    console.error(`Pipeline error at stage ${currentStage}:`, error);
    await stream.write({
      event: 'error',
      data: {
        message: String(error),
        stage: currentStage,
        duration: timings[currentStage]?.duration || Date.now() - (timings[currentStage]?.start || Date.now()),
      },
    });
    return {
      success: false,
      error: String(error),
    };
  }
}
