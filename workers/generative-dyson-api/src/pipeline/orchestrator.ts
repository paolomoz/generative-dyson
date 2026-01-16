/**
 * Pipeline Orchestrator
 * Coordinates the full generation pipeline with SSE streaming
 */

import { classifyQuery, type ClassificationResult } from './classifier';
import { retrieveContext, type RetrievalContext } from './retriever';
import { generateContentAtoms, type GenerationResult } from './generator';
import { renderBlocks, type RenderedBlock } from './renderer';
import { generateImages, extractImageRequests, type GeneratedImage } from '../ai-clients/imagen';
import { type Session, buildSessionContext } from '../lib/session';

export interface Env {
  DB: D1Database;
  IMAGES: R2Bucket;
  CACHE: KVNamespace;
  VECTORIZE: VectorizeIndex;
  AI: Ai;
  ANTHROPIC_API_KEY: string;
  CEREBRAS_API_KEY?: string;
  GOOGLE_AI_API_KEY: string;
  GOOGLE_SERVICE_ACCOUNT_JSON?: string;
  VERTEX_PROJECT_ID?: string;
  VERTEX_LOCATION?: string;
  MODEL_PRESET?: string;
  DEBUG?: string;
}

export interface PipelineOptions {
  session?: Session;
  baseUrl?: string;
  imageBaseUrl?: string;
  preset?: string;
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
  } = options;

  // Log model preset being used
  if (env.DEBUG === 'true') {
    console.log(`[Pipeline] Using model preset: ${preset}`);
    console.log(`[Pipeline] Cerebras API key configured: ${!!env.CEREBRAS_API_KEY}`);
  }

  try {
    // Phase 1: Classification
    await stream.write({
      event: 'progress',
      data: { step: 'classification', message: 'Analyzing your query...', preset },
    });

    const classification = classifyQuery(query);

    await stream.write({
      event: 'classification',
      data: {
        type: classification.type,
        category: classification.category,
        confidence: classification.confidence,
        keywords: classification.keywords,
      },
    });

    // Build session context for personalization
    const sessionContext = session ? buildSessionContext(session) : '';

    // Phase 2: RAG Retrieval
    await stream.write({
      event: 'progress',
      data: { step: 'retrieval', message: 'Gathering relevant information...' },
    });

    const context = await retrieveContext(query, classification, {
      DB: env.DB,
      VECTORIZE: env.VECTORIZE,
      AI: env.AI,
    });

    await stream.write({
      event: 'retrieval',
      data: {
        products: context.products.length,
        guides: context.guides.length,
        faqs: context.faqs.length,
        videos: context.videos.length,
        accessories: context.accessories.length,
      },
    });

    // Phase 3: Content Generation
    await stream.write({
      event: 'progress',
      data: { step: 'generation', message: 'Creating personalized content...' },
    });

    const generation = await generateContentAtoms(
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
      preset
    );

    await stream.write({
      event: 'generation',
      data: {
        title: generation.title,
        description: generation.description,
        slug: generation.slug,
        atomCount: generation.atoms.length,
      },
    });

    // Phase 4: Layout Selection (built into generation for now)
    await stream.write({
      event: 'progress',
      data: { step: 'layout', message: 'Designing page layout...' },
    });

    await stream.write({
      event: 'layout',
      data: {
        type: classification.type,
        atomTypes: generation.atoms.map(a => a.type),
      },
    });

    // Phase 5: Block Rendering
    await stream.write({
      event: 'progress',
      data: { step: 'rendering', message: 'Building page blocks...' },
    });

    const blocks = renderBlocks(generation.atoms, {
      baseUrl,
      imageBaseUrl,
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

    // Phase 6: Image Generation (lifestyle images only, not product images)
    if (classification.needsLifestyleImages) {
      await stream.write({
        event: 'progress',
        data: { step: 'images', message: 'Generating lifestyle images...' },
      });

      await stream.write({
        event: 'images-started',
        data: { count: 0 },
      });

      // Extract image requests from atoms
      const imageRequests = extractImageRequests(generation.atoms, generation.slug);

      if (imageRequests.length > 0) {
        await stream.write({
          event: 'images-started',
          data: { count: imageRequests.length },
        });

        // Generate images (runs in background, streams updates)
        const generatedImages = await generateImages(imageRequests, {
          GOOGLE_SERVICE_ACCOUNT_JSON: env.GOOGLE_SERVICE_ACCOUNT_JSON,
          VERTEX_PROJECT_ID: env.VERTEX_PROJECT_ID,
          VERTEX_LOCATION: env.VERTEX_LOCATION,
          IMAGES: env.IMAGES,
        }, imageBaseUrl);

        // Stream each generated image
        for (const img of generatedImages) {
          await stream.write({
            event: 'image-ready',
            data: {
              id: img.id,
              url: img.url,
              type: img.type,
            },
          });
        }

        await stream.write({
          event: 'images-complete',
          data: { generated: generatedImages.length },
        });
      }
    }

    // Phase 7: Complete
    await stream.write({
      event: 'complete',
      data: {
        success: true,
        totalBlocks: blocks.length,
        title: generation.title,
        description: generation.description,
        slug: generation.slug,
      },
    });

    return {
      success: true,
      slug: generation.slug,
    };
  } catch (error) {
    console.error('Pipeline error:', error);
    await stream.write({
      event: 'error',
      data: { message: String(error) },
    });
    return {
      success: false,
      error: String(error),
    };
  }
}
