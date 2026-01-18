/**
 * Content Chunker for Vector Embeddings
 *
 * Prepares scraped content for indexing in Cloudflare Vectorize.
 * Chunks content into optimal sizes for BGE embeddings (768 dimensions).
 */

import fs from 'fs/promises';
import path from 'path';
import { config } from './config.js';

// Optimal chunk size for BGE embeddings (in characters, ~500-1000 tokens)
const MAX_CHUNK_SIZE = 2000;
const OVERLAP_SIZE = 200;

/**
 * Generate a unique ID for a chunk
 */
function generateChunkId(type, sourceId, chunkIndex = 0) {
  return `${type}_${sourceId}_${chunkIndex}`.toLowerCase().replace(/[^a-z0-9_]/g, '_');
}

/**
 * Split text into chunks with overlap
 */
function splitTextIntoChunks(text, maxSize = MAX_CHUNK_SIZE, overlap = OVERLAP_SIZE) {
  if (!text || text.length <= maxSize) {
    return [text];
  }

  const chunks = [];
  let start = 0;

  while (start < text.length) {
    let end = start + maxSize;

    // Try to break at sentence boundary
    if (end < text.length) {
      const sentenceEnd = text.lastIndexOf('. ', end);
      if (sentenceEnd > start + maxSize / 2) {
        end = sentenceEnd + 1;
      }
    }

    chunks.push(text.slice(start, end).trim());
    start = end - overlap;
  }

  return chunks.filter(c => c.length > 50);  // Filter out very short chunks
}

/**
 * Chunk a product for vector indexing
 */
function chunkProduct(product) {
  const chunks = [];

  // Main product chunk (name + description + features)
  const mainText = [
    product.name,
    product.description,
    product.features?.join('. '),
  ].filter(Boolean).join('\n\n');

  const mainChunks = splitTextIntoChunks(mainText);
  mainChunks.forEach((text, i) => {
    chunks.push({
      id: generateChunkId('product', product.sku, i),
      text,
      metadata: {
        type: 'product',
        sku: product.sku,
        name: product.name,
        category: product.category,
        series: product.series,
        price: product.price,
        feature_tags: product.feature_tags,
        source_url: product.source_url,
        chunk_index: i,
      },
    });
  });

  // Specs chunk (if substantial)
  if (product.specs && Object.keys(product.specs).length > 3) {
    const specsText = `${product.name} Specifications:\n` +
      Object.entries(product.specs)
        .map(([key, value]) => `${key}: ${value}`)
        .join('\n');

    chunks.push({
      id: generateChunkId('product_specs', product.sku),
      text: specsText,
      metadata: {
        type: 'product_specs',
        sku: product.sku,
        name: product.name,
        category: product.category,
      },
    });
  }

  return chunks;
}

/**
 * Chunk a support article for vector indexing
 */
function chunkSupport(support) {
  const chunks = [];

  // Combine title, symptoms, and solution
  const fullText = [
    support.title,
    support.symptoms?.length ? `Symptoms: ${support.symptoms.join(', ')}` : '',
    support.solution,
  ].filter(Boolean).join('\n\n');

  const textChunks = splitTextIntoChunks(fullText);
  textChunks.forEach((text, i) => {
    chunks.push({
      id: generateChunkId('support', support.title?.slice(0, 30), i),
      text,
      metadata: {
        type: 'support',
        title: support.title,
        category: support.category,
        symptoms: support.symptoms?.join(','),
        source_url: support.source_url,
        chunk_index: i,
      },
    });
  });

  return chunks;
}

/**
 * Chunk an FAQ for vector indexing
 * Each Q&A pair becomes one chunk
 */
function chunkFaq(faq) {
  const text = `Question: ${faq.question}\n\nAnswer: ${faq.answer}`;

  return [{
    id: generateChunkId('faq', faq.question?.slice(0, 30)),
    text,
    metadata: {
      type: 'faq',
      question: faq.question,
      category: faq.category,
      topic_tags: faq.topic_tags,
      related_products: faq.related_products,
      source_url: faq.source_url,
    },
  }];
}

/**
 * Chunk a guide for vector indexing
 */
function chunkGuide(guide) {
  const chunks = [];

  // Overview chunk
  const overviewText = [
    guide.title,
    guide.description,
    `Difficulty: ${guide.difficulty}`,
    `Time: ${guide.time_minutes} minutes`,
    guide.tips?.length ? `Tips: ${guide.tips.join('. ')}` : '',
  ].filter(Boolean).join('\n\n');

  chunks.push({
    id: generateChunkId('guide', guide.title?.slice(0, 30), 0),
    text: overviewText,
    metadata: {
      type: 'guide',
      title: guide.title,
      surface_type: guide.surface_type,
      difficulty: guide.difficulty,
      time_minutes: guide.time_minutes,
      products_recommended: guide.products_recommended,
      source_url: guide.source_url,
      chunk_index: 0,
    },
  });

  // Steps chunk (if there are steps)
  if (guide.steps?.length > 0) {
    const stepsText = `${guide.title} - Steps:\n\n` +
      guide.steps.map((step, i) => {
        if (typeof step === 'string') {
          return `${i + 1}. ${step}`;
        }
        return `${step.number || i + 1}. ${step.instruction}`;
      }).join('\n');

    const stepChunks = splitTextIntoChunks(stepsText);
    stepChunks.forEach((text, i) => {
      chunks.push({
        id: generateChunkId('guide_steps', guide.title?.slice(0, 30), i + 1),
        text,
        metadata: {
          type: 'guide_steps',
          title: guide.title,
          surface_type: guide.surface_type,
          chunk_index: i + 1,
        },
      });
    });
  }

  return chunks;
}

/**
 * Process all scraped data and create chunks for vectorization
 */
export async function processScrapedData(dataDir = config.output.dataDir) {
  console.log('Processing scraped data for vectorization...');

  const allChunks = [];

  // Process products
  try {
    const productsPath = path.join(dataDir, 'scraped-products.json');
    const products = JSON.parse(await fs.readFile(productsPath, 'utf-8'));
    console.log(`Processing ${products.length} products...`);

    for (const product of products) {
      const chunks = chunkProduct(product);
      allChunks.push(...chunks);
    }
  } catch (e) {
    console.log('No products file found or error:', e.message);
  }

  // Process support articles
  try {
    const supportPath = path.join(dataDir, 'scraped-support.json');
    const support = JSON.parse(await fs.readFile(supportPath, 'utf-8'));
    console.log(`Processing ${support.length} support articles...`);

    for (const article of support) {
      const chunks = chunkSupport(article);
      allChunks.push(...chunks);
    }
  } catch (e) {
    console.log('No support file found or error:', e.message);
  }

  // Process FAQs
  try {
    const faqsPath = path.join(dataDir, 'scraped-faqs.json');
    const faqs = JSON.parse(await fs.readFile(faqsPath, 'utf-8'));
    console.log(`Processing ${faqs.length} FAQs...`);

    for (const faq of faqs) {
      const chunks = chunkFaq(faq);
      allChunks.push(...chunks);
    }
  } catch (e) {
    console.log('No FAQs file found or error:', e.message);
  }

  // Process guides
  try {
    const guidesPath = path.join(dataDir, 'scraped-guides.json');
    const guides = JSON.parse(await fs.readFile(guidesPath, 'utf-8'));
    console.log(`Processing ${guides.length} guides...`);

    for (const guide of guides) {
      const chunks = chunkGuide(guide);
      allChunks.push(...chunks);
    }
  } catch (e) {
    console.log('No guides file found or error:', e.message);
  }

  console.log(`\nTotal chunks created: ${allChunks.length}`);

  // Save chunks for vectorization
  const chunksPath = path.join(dataDir, 'vectorize-chunks.json');
  await fs.writeFile(chunksPath, JSON.stringify(allChunks, null, 2));
  console.log(`Chunks saved to: ${chunksPath}`);

  // Generate summary by type
  const typeCounts = {};
  for (const chunk of allChunks) {
    const type = chunk.metadata.type;
    typeCounts[type] = (typeCounts[type] || 0) + 1;
  }

  console.log('\nChunks by type:');
  for (const [type, count] of Object.entries(typeCounts)) {
    console.log(`  ${type}: ${count}`);
  }

  return allChunks;
}

/**
 * Main entry point
 */
async function main() {
  const dataDir = process.argv[2] || config.output.dataDir;
  await processScrapedData(dataDir);
}

// CLI entry point
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}

export {
  chunkProduct,
  chunkSupport,
  chunkFaq,
  chunkGuide,
  splitTextIntoChunks,
  generateChunkId,
};
