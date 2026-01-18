/**
 * Vectorize Embedding Insertion Script
 *
 * Generates embeddings for RAG chunks and inserts them into Cloudflare Vectorize.
 * Uses wrangler to interact with Vectorize.
 *
 * Usage:
 *   node scripts/scrape/insert-vectorize.js
 *   node scripts/scrape/insert-vectorize.js --dry-run
 */

import fs from 'fs/promises';
import path from 'path';
import { execSync, exec } from 'child_process';

const CONFIG = {
  extractedDir: './scripts/scrape/extracted',
  workerDir: './workers/generative-dyson-api',
  vectorizeIndex: 'generative-dyson-rag',
  embeddingModel: '@cf/baai/bge-base-en-v1.5',
  batchSize: 100, // Vectorize batch limit
  dimensions: 768, // BGE base dimensions
};

// Parse command line arguments
function parseArgs() {
  return {
    dryRun: process.argv.includes('--dry-run'),
    limit: parseInt(process.argv.find(a => a.startsWith('--limit='))?.split('=')[1] || '0', 10),
  };
}

/**
 * Generate NDJSON file for vectorize insert
 */
async function generateNDJSON(chunks, outputPath) {
  const lines = chunks.map(chunk => {
    // Vectorize expects: { id, values (optional), metadata }
    // We'll add values later via embedding, for now just prepare the structure
    return JSON.stringify({
      id: chunk.id,
      metadata: {
        content: chunk.content.substring(0, 1000), // Store truncated content in metadata
        chunkType: chunk.metadata?.chunkType || chunk.chunkType,
        sourceUrl: chunk.metadata?.sourceUrl,
        category: chunk.metadata?.category,
        productLine: chunk.metadata?.productLine,
        sku: chunk.metadata?.sku,
        name: chunk.metadata?.name,
        title: chunk.metadata?.title,
        priceTier: chunk.metadata?.priceTier,
        difficulty: chunk.metadata?.difficulty,
      },
    });
  });

  await fs.writeFile(outputPath, lines.join('\n'));
  return outputPath;
}

/**
 * Create a temporary worker to generate embeddings
 */
async function createEmbeddingWorker() {
  const workerCode = `
export default {
  async fetch(request, env) {
    const { chunks } = await request.json();

    const results = [];
    for (const chunk of chunks) {
      try {
        const embedding = await env.AI.run('${CONFIG.embeddingModel}', {
          text: chunk.content.substring(0, 512), // Model limit
        });

        results.push({
          id: chunk.id,
          values: embedding.data[0],
          metadata: chunk.metadata,
        });
      } catch (error) {
        console.error('Embedding error for', chunk.id, error);
        results.push({
          id: chunk.id,
          error: error.message,
        });
      }
    }

    return Response.json({ results });
  }
};
`;

  return workerCode;
}

/**
 * Use existing worker's AI binding to generate embeddings
 * This calls the worker with a special endpoint
 */
async function generateEmbeddingsViaWorker(chunks, args) {
  console.log(`\nGenerating embeddings for ${chunks.length} chunks...`);

  if (args.dryRun) {
    console.log('DRY RUN - Would generate embeddings');
    return chunks.map(c => ({
      id: c.id,
      values: new Array(CONFIG.dimensions).fill(0), // Placeholder
      metadata: c.metadata,
    }));
  }

  // For now, we'll create a simple embedding generation script
  // that can be run via the worker's dev server
  const embeddingsPath = path.join(CONFIG.extractedDir, 'embeddings.json');

  // Check if embeddings already exist
  try {
    const existing = JSON.parse(await fs.readFile(embeddingsPath, 'utf-8'));
    if (existing.length > 0) {
      console.log(`Found ${existing.length} existing embeddings, reusing...`);
      return existing;
    }
  } catch {
    // No existing embeddings
  }

  console.log('\nNote: Embeddings need to be generated via Workers AI.');
  console.log('Run the worker locally and call the embedding endpoint,');
  console.log('or use the Cloudflare dashboard to generate embeddings.');

  // For now, return placeholders - real implementation would call Workers AI
  return chunks.map(c => ({
    id: c.id,
    values: null, // Will be generated
    metadata: {
      content: c.content?.substring(0, 1000),
      chunkType: c.metadata?.chunkType || c.chunkType,
      sourceUrl: c.metadata?.sourceUrl,
      category: c.metadata?.category,
      sku: c.metadata?.sku,
      name: c.metadata?.name,
      title: c.metadata?.title,
    },
  }));
}

/**
 * Insert vectors into Vectorize using wrangler
 */
async function insertIntoVectorize(vectors, args) {
  console.log(`\nInserting ${vectors.length} vectors into Vectorize...`);

  if (args.dryRun) {
    console.log('DRY RUN - Would insert vectors');
    return;
  }

  // Prepare NDJSON for wrangler vectorize insert
  const ndjsonPath = path.join(CONFIG.extractedDir, 'vectors.ndjson');
  const lines = vectors
    .filter(v => v.values) // Only insert vectors with actual embeddings
    .map(v => JSON.stringify({
      id: v.id,
      values: v.values,
      metadata: v.metadata,
    }));

  if (lines.length === 0) {
    console.log('No vectors with embeddings to insert.');
    console.log('Generate embeddings first using Workers AI.');
    return;
  }

  await fs.writeFile(ndjsonPath, lines.join('\n'));

  try {
    const cmd = `cd ${CONFIG.workerDir} && npx wrangler vectorize insert ${CONFIG.vectorizeIndex} --file=${path.resolve(ndjsonPath)}`;
    console.log('Running:', cmd);
    execSync(cmd, { stdio: 'inherit' });
    console.log('Vectors inserted successfully');
  } catch (error) {
    console.error('Vectorize insertion error:', error.message);
  }
}

/**
 * Alternative: Insert metadata only (embeddings generated on query)
 */
async function insertMetadataOnly(chunks, args) {
  console.log(`\nPreparing ${chunks.length} chunks for Vectorize...`);

  // Save chunks with metadata for later embedding
  const outputPath = path.join(CONFIG.extractedDir, 'vectorize_ready.json');
  await fs.writeFile(outputPath, JSON.stringify(chunks, null, 2));
  console.log(`Saved to: ${outputPath}`);

  // Create NDJSON without embeddings (for reference)
  const ndjsonPath = path.join(CONFIG.extractedDir, 'vectorize_metadata.ndjson');
  const lines = chunks.map(c => JSON.stringify({
    id: c.id,
    text: c.content, // Text to embed
    metadata: {
      chunkType: c.metadata?.chunkType || c.chunkType,
      sourceUrl: c.metadata?.sourceUrl,
      category: c.metadata?.category,
      sku: c.metadata?.sku,
      name: c.metadata?.name,
      title: c.metadata?.title,
    },
  }));

  await fs.writeFile(ndjsonPath, lines.join('\n'));
  console.log(`NDJSON saved to: ${ndjsonPath}`);

  return outputPath;
}

/**
 * Main process
 */
async function main() {
  const args = parseArgs();

  console.log('='.repeat(50));
  console.log('VECTORIZE EMBEDDING INSERTION');
  console.log('='.repeat(50));
  console.log(`Mode: ${args.dryRun ? 'DRY RUN' : 'LIVE'}`);

  // Load chunk IDs from D1 insertion
  const chunkIdsPath = path.join(CONFIG.extractedDir, 'chunk_ids.json');
  let chunks;

  try {
    chunks = JSON.parse(await fs.readFile(chunkIdsPath, 'utf-8'));
    console.log(`\nLoaded ${chunks.length} chunks from chunk_ids.json`);
  } catch (error) {
    console.error('Error loading chunk_ids.json. Run insert-d1.js first.');
    process.exit(1);
  }

  // Apply limit if specified
  if (args.limit > 0) {
    chunks = chunks.slice(0, args.limit);
    console.log(`Limited to ${chunks.length} chunks`);
  }

  // Option 1: Generate embeddings via Workers AI and insert
  // This requires a running worker or API access
  // const embeddings = await generateEmbeddingsViaWorker(chunks, args);
  // await insertIntoVectorize(embeddings, args);

  // Option 2: Prepare metadata for manual/batch embedding
  const outputPath = await insertMetadataOnly(chunks, args);

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('PREPARATION COMPLETE');
  console.log('='.repeat(50));
  console.log(`Chunks prepared: ${chunks.length}`);
  console.log(`Output: ${outputPath}`);
  console.log('\nNext steps:');
  console.log('1. Use the worker to generate embeddings via Workers AI');
  console.log('2. Or use the Cloudflare dashboard to import vectors');
  console.log('3. Or run: wrangler vectorize insert with embeddings');
}

main().catch(console.error);
