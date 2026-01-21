/**
 * Vectorize Embedding Insertion Script
 *
 * Generates embeddings for RAG chunks via Workers AI REST API
 * and inserts them into Cloudflare Vectorize.
 *
 * Uses wrangler OAuth token for authentication.
 *
 * Usage:
 *   node scripts/scrape/insert-vectorize.js
 *   node scripts/scrape/insert-vectorize.js --dry-run
 *   node scripts/scrape/insert-vectorize.js --limit=100
 *   node scripts/scrape/insert-vectorize.js --skip-existing
 */

import fs from 'fs/promises';
import path from 'path';
import { execSync } from 'child_process';

const CONFIG = {
  extractedDir: './scripts/scrape/extracted',
  workerDir: './workers/generative-dyson-api',
  vectorizeIndex: 'generative-dyson-rag',
  embeddingModel: '@cf/baai/bge-base-en-v1.5',
  embeddingBatchSize: 50, // AI API batch size
  vectorizeBatchSize: 100, // Vectorize insert batch size
  dimensions: 768, // BGE base dimensions
  maxRetries: 3,
  retryDelayMs: 1000,
};

// Parse command line arguments
function parseArgs() {
  return {
    dryRun: process.argv.includes('--dry-run'),
    limit: parseInt(process.argv.find(a => a.startsWith('--limit='))?.split('=')[1] || '0', 10),
    skipExisting: process.argv.includes('--skip-existing'),
    deleteFirst: process.argv.includes('--delete-first'),
  };
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Read wrangler OAuth config
 */
async function readWranglerConfig() {
  const configPaths = [
    path.join(process.env.HOME, 'Library/Preferences/.wrangler/config/default.toml'),
    path.join(process.env.HOME, '.wrangler/config/default.toml'),
    path.join(process.env.HOME, '.config/.wrangler/config/default.toml'),
  ];

  for (const configPath of configPaths) {
    try {
      const content = await fs.readFile(configPath, 'utf-8');
      const tokenMatch = content.match(/oauth_token\s*=\s*"([^"]+)"/);
      if (tokenMatch) {
        return { token: tokenMatch[1], source: configPath };
      }
    } catch {
      // Try next path
    }
  }
  return null;
}

/**
 * Get account ID using wrangler whoami
 */
async function getAccountIdFromWrangler() {
  try {
    const output = execSync('npx wrangler whoami', { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] });
    const match = output.match(/│[^│]+│\s*([a-f0-9]{32})\s*│/);
    if (match) {
      return match[1];
    }
  } catch {
    // Fallback
  }
  return null;
}

/**
 * Get Cloudflare credentials
 */
async function getCredentials() {
  let apiToken = process.env.CLOUDFLARE_API_TOKEN;
  let accountId = process.env.CLOUDFLARE_ACCOUNT_ID;

  if (!apiToken) {
    const wranglerConfig = await readWranglerConfig();
    if (wranglerConfig) {
      apiToken = wranglerConfig.token;
      console.log(`Using OAuth token from: ${wranglerConfig.source}`);
    }
  }

  if (!accountId) {
    accountId = await getAccountIdFromWrangler();
    if (accountId) {
      console.log(`Using account ID from wrangler: ${accountId}`);
    }
  }

  if (!apiToken || !accountId) {
    console.error('Missing credentials:');
    if (!apiToken) console.error('  - No CLOUDFLARE_API_TOKEN and no wrangler OAuth token found');
    if (!accountId) console.error('  - No CLOUDFLARE_ACCOUNT_ID and wrangler whoami failed');
    console.error('\nEither set environment variables or run: wrangler login');
    process.exit(1);
  }

  return { apiToken, accountId };
}

/**
 * Generate embeddings via Workers AI REST API
 */
async function generateEmbeddings(texts, credentials, args) {
  if (args.dryRun) {
    return texts.map(() => new Array(CONFIG.dimensions).fill(0));
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${credentials.accountId}/ai/run/${CONFIG.embeddingModel}`;

  for (let attempt = 1; attempt <= CONFIG.maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${credentials.apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: texts }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(`AI API error: ${JSON.stringify(data.errors || data)}`);
      }

      if (!data.success || !data.result?.data) {
        throw new Error(`AI API failed: ${JSON.stringify(data)}`);
      }

      return data.result.data;
    } catch (error) {
      if (attempt < CONFIG.maxRetries) {
        console.log(`  Retry ${attempt}/${CONFIG.maxRetries}: ${error.message}`);
        await sleep(CONFIG.retryDelayMs * attempt);
      } else {
        throw error;
      }
    }
  }
}

/**
 * Delete all vectors from Vectorize index
 */
async function deleteAllVectors(credentials, args) {
  console.log('\nDeleting existing vectors from Vectorize...');

  if (args.dryRun) {
    console.log('DRY RUN - Would delete all vectors');
    return;
  }

  // Use wrangler to delete vectors (no direct API for bulk delete)
  try {
    const cmd = `cd ${CONFIG.workerDir} && npx wrangler vectorize delete-index ${CONFIG.vectorizeIndex} --force 2>/dev/null || true`;
    execSync(cmd, { stdio: 'pipe' });

    // Recreate the index
    const createCmd = `cd ${CONFIG.workerDir} && npx wrangler vectorize create ${CONFIG.vectorizeIndex} --dimensions=${CONFIG.dimensions} --metric=cosine 2>/dev/null || true`;
    execSync(createCmd, { stdio: 'pipe' });

    console.log('  Vectors deleted and index recreated');
  } catch (error) {
    console.log('  Note: Could not delete index, will upsert instead');
  }
}

/**
 * Insert vectors into Vectorize via wrangler
 */
async function insertVectors(vectors, credentials, args) {
  console.log(`\nInserting ${vectors.length} vectors into Vectorize...`);

  if (args.dryRun) {
    console.log('DRY RUN - Would insert vectors');
    return { inserted: vectors.length, errors: 0 };
  }

  // Write NDJSON file
  const ndjsonPath = path.join(CONFIG.extractedDir, 'vectors.ndjson');
  const lines = vectors.map(v => JSON.stringify({
    id: v.id,
    values: v.values,
    metadata: v.metadata,
  }));

  await fs.writeFile(ndjsonPath, lines.join('\n'));

  // Insert via wrangler in batches
  let inserted = 0;
  let errors = 0;

  const totalBatches = Math.ceil(vectors.length / CONFIG.vectorizeBatchSize);

  for (let i = 0; i < vectors.length; i += CONFIG.vectorizeBatchSize) {
    const batchNum = Math.floor(i / CONFIG.vectorizeBatchSize) + 1;
    const batch = vectors.slice(i, i + CONFIG.vectorizeBatchSize);
    const batchPath = path.join(CONFIG.extractedDir, `vectors_batch_${batchNum}.ndjson`);

    const batchLines = batch.map(v => JSON.stringify({
      id: v.id,
      values: v.values,
      metadata: v.metadata,
    }));

    await fs.writeFile(batchPath, batchLines.join('\n'));

    try {
      const cmd = `cd ${CONFIG.workerDir} && npx wrangler vectorize insert ${CONFIG.vectorizeIndex} --file=${path.resolve(batchPath)}`;
      execSync(cmd, { stdio: 'pipe' });
      inserted += batch.length;

      // Clean up batch file
      await fs.unlink(batchPath).catch(() => {});
    } catch (error) {
      console.error(`\n  Batch ${batchNum} error: ${error.message}`);
      errors += batch.length;
    }

    const pct = Math.round((inserted / vectors.length) * 100);
    process.stdout.write(`\r  Progress: ${inserted}/${vectors.length} (${pct}%) - Batch ${batchNum}/${totalBatches}`);
  }

  console.log('');
  return { inserted, errors };
}

/**
 * Prepare metadata for Vectorize
 */
function prepareMetadata(chunk) {
  // Vectorize metadata must be simple key-value pairs
  // Also map chunkType to 'type' for retriever compatibility
  const chunkType = chunk.metadata?.chunkType || chunk.chunkType || 'unknown';

  // Map chunk types to retriever-expected types
  let type = 'chunk';
  if (chunkType.includes('faq')) type = 'faq';
  else if (chunkType.includes('guide') || chunkType.includes('support')) type = 'guide';
  else if (chunkType.includes('product')) type = 'product';

  return {
    type,
    chunkType,
    content: (chunk.content || '').substring(0, 900), // Vectorize metadata limit ~1KB
    sourceUrl: chunk.metadata?.sourceUrl || '',
    category: chunk.metadata?.category || '',
    sku: chunk.metadata?.sku || '',
    name: chunk.metadata?.name || '',
    title: chunk.metadata?.title || '',
    // FAQ-specific metadata for personalized retrieval
    question: chunk.metadata?.question || '',
    useCases: chunk.metadata?.useCases || '',
  };
}

/**
 * Main process
 */
async function main() {
  const args = parseArgs();
  const credentials = await getCredentials();

  console.log('='.repeat(50));
  console.log('VECTORIZE EMBEDDING INSERTION');
  console.log('='.repeat(50));
  console.log(`Mode: ${args.dryRun ? 'DRY RUN' : 'LIVE'}`);
  console.log(`Embedding batch size: ${CONFIG.embeddingBatchSize}`);
  console.log(`Vectorize batch size: ${CONFIG.vectorizeBatchSize}`);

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

  // Delete existing vectors if requested
  if (args.deleteFirst) {
    await deleteAllVectors(credentials, args);
  }

  // Generate embeddings in batches
  console.log('\nGenerating embeddings...');
  const vectors = [];
  let embeddingErrors = 0;

  for (let i = 0; i < chunks.length; i += CONFIG.embeddingBatchSize) {
    const batch = chunks.slice(i, i + CONFIG.embeddingBatchSize);

    // Prepare texts for embedding (truncate to model limit ~512 tokens ≈ 2000 chars)
    const texts = batch.map(c => (c.content || '').substring(0, 2000));

    try {
      const embeddings = await generateEmbeddings(texts, credentials, args);

      for (let j = 0; j < batch.length; j++) {
        vectors.push({
          id: batch[j].id,
          values: embeddings[j],
          metadata: prepareMetadata(batch[j]),
        });
      }
    } catch (error) {
      console.error(`\n  Embedding batch error at ${i}: ${error.message}`);
      embeddingErrors += batch.length;
    }

    const pct = Math.round(((i + batch.length) / chunks.length) * 100);
    process.stdout.write(`\r  Progress: ${i + batch.length}/${chunks.length} (${pct}%)`);
  }

  console.log('');

  if (vectors.length === 0) {
    console.error('No embeddings generated. Cannot proceed.');
    process.exit(1);
  }

  console.log(`\nEmbeddings generated: ${vectors.length}`);
  if (embeddingErrors > 0) {
    console.log(`Embedding errors: ${embeddingErrors}`);
  }

  // Save vectors for debugging/backup
  const vectorsPath = path.join(CONFIG.extractedDir, 'vectors.json');
  await fs.writeFile(vectorsPath, JSON.stringify(vectors.slice(0, 10), null, 2)); // Save sample
  console.log(`Sample vectors saved to: ${vectorsPath}`);

  // Insert into Vectorize
  const insertResult = await insertVectors(vectors, credentials, args);

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('VECTORIZE INSERTION COMPLETE');
  console.log('='.repeat(50));
  console.log(`Chunks processed: ${chunks.length}`);
  console.log(`Embeddings generated: ${vectors.length}`);
  console.log(`Vectors inserted: ${insertResult.inserted}`);
  if (insertResult.errors > 0) {
    console.log(`Insert errors: ${insertResult.errors}`);
  }

  if (args.dryRun) {
    console.log('\n(DRY RUN - no data was actually inserted)');
  }
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
