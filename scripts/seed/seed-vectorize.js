#!/usr/bin/env node
/**
 * Seed script for Vectorize RAG index
 * Usage: node scripts/seed/seed-vectorize.js
 *
 * This script generates embeddings and indexes content for semantic search.
 * Requires: CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID environment variables
 *
 * The script creates embeddings using Workers AI and upserts to Vectorize.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const contentDir = join(__dirname, '../../content');
const scrapedDir = join(__dirname, '../scrape/data');
const outputFile = join(__dirname, 'vectorize-data.json');

// Vectorize configuration
const VECTORIZE_INDEX = 'dyson-products-index';
const EMBEDDING_MODEL = '@cf/baai/bge-base-en-v1.5';
const EMBEDDING_DIMENSIONS = 768;

/**
 * Prepare documents for vectorization
 * Each document has: id, text (for embedding), metadata (for filtering/retrieval)
 */
function prepareDocuments() {
  const documents = [];

  // Load all content files
  const products = JSON.parse(readFileSync(join(contentDir, 'products.json'), 'utf-8'));
  const specs = JSON.parse(readFileSync(join(contentDir, 'product-specs.json'), 'utf-8'));
  const accessories = JSON.parse(readFileSync(join(contentDir, 'accessories.json'), 'utf-8'));
  const guides = JSON.parse(readFileSync(join(contentDir, 'guides.json'), 'utf-8'));
  const faqs = JSON.parse(readFileSync(join(contentDir, 'faqs.json'), 'utf-8'));
  const videos = JSON.parse(readFileSync(join(contentDir, 'videos.json'), 'utf-8'));

  // Create specs lookup
  const specsMap = new Map(specs.specs.map((s) => [s.sku, s]));

  // Index products
  for (const product of products.products) {
    const productSpecs = specsMap.get(product.sku) || {};

    // Create rich text for embedding
    const text = [
      `Product: ${product.name}`,
      `Category: ${product.category} - ${product.subcategory}`,
      `Series: ${product.series}`,
      product.description,
      `Features: ${Array.isArray(product.features) ? product.features.join(', ') : product.features}`,
      `Tags: ${product.feature_tags}`,
      productSpecs.suction_aw ? `Suction power: ${productSpecs.suction_aw} AW` : '',
      productSpecs.runtime_minutes ? `Runtime: ${productSpecs.runtime_minutes} minutes` : '',
      productSpecs.weight_kg ? `Weight: ${productSpecs.weight_kg} kg` : '',
      productSpecs.filtration ? `Filtration: ${productSpecs.filtration}` : '',
    ]
      .filter(Boolean)
      .join('. ');

    documents.push({
      id: `product-${product.sku}`,
      text,
      metadata: {
        type: 'product',
        sku: product.sku,
        name: product.name,
        category: product.category,
        subcategory: product.subcategory,
        series: product.series,
        price: product.price,
        feature_tags: product.feature_tags,
      },
    });
  }

  // Index accessories
  for (const accessory of accessories.accessories) {
    const text = [
      `Accessory: ${accessory.name}`,
      `Category: ${accessory.category}`,
      accessory.description,
      `Compatible with: ${JSON.stringify(accessory.compatible_products)}`,
      accessory.replacement_cycle_months
        ? `Replace every ${accessory.replacement_cycle_months} months`
        : '',
    ]
      .filter(Boolean)
      .join('. ');

    documents.push({
      id: `accessory-${accessory.sku}`,
      text,
      metadata: {
        type: 'accessory',
        sku: accessory.sku,
        name: accessory.name,
        category: accessory.category,
        price: accessory.price,
        compatible_products: JSON.stringify(accessory.compatible_products),
      },
    });
  }

  // Index cleaning guides
  for (const guide of guides.guides) {
    const stepsText = guide.steps.map((s) => `${s.order}. ${s.instruction}`).join(' ');

    const text = [
      `Cleaning Guide: ${guide.title}`,
      `Surface type: ${guide.surface_type}`,
      `Difficulty: ${guide.difficulty}`,
      `Time required: ${guide.time_minutes} minutes`,
      `Steps: ${stepsText}`,
      `Tips: ${guide.tips}`,
      `Recommended products: ${JSON.stringify(guide.products_recommended)}`,
    ]
      .filter(Boolean)
      .join('. ');

    documents.push({
      id: `guide-${guide.slug}`,
      text,
      metadata: {
        type: 'guide',
        title: guide.title,
        slug: guide.slug,
        surface_type: guide.surface_type,
        difficulty: guide.difficulty,
        time_minutes: guide.time_minutes,
      },
    });
  }

  // Index FAQs
  for (const faq of faqs.faqs) {
    const text = [
      `FAQ: ${faq.question}`,
      `Answer: ${faq.answer}`,
      `Category: ${faq.category} - ${faq.subcategory}`,
      `Topics: ${faq.topic_tags}`,
    ]
      .filter(Boolean)
      .join('. ');

    documents.push({
      id: `faq-${faq.id}`,
      text,
      metadata: {
        type: 'faq',
        question: faq.question,
        category: faq.category,
        subcategory: faq.subcategory,
        topic_tags: faq.topic_tags,
        products_related: JSON.stringify(faq.products_related),
      },
    });
  }

  // Index videos
  for (const video of videos.videos) {
    const text = [
      `Video: ${video.title}`,
      video.description,
      `Categories: ${JSON.stringify(video.categories)}`,
      `Products featured: ${JSON.stringify(video.products_mentioned)}`,
      `Duration: ${Math.floor(video.duration_seconds / 60)} minutes`,
    ]
      .filter(Boolean)
      .join('. ');

    documents.push({
      id: `video-${video.id}`,
      text,
      metadata: {
        type: 'video',
        title: video.title,
        video_id: video.id,
        duration_seconds: video.duration_seconds,
        categories: JSON.stringify(video.categories),
        products_mentioned: JSON.stringify(video.products_mentioned),
      },
    });
  }

  return documents;
}

/**
 * Load and prepare scraped content for vectorization
 * This supplements the static content with dynamically scraped data
 */
function prepareScrapedDocuments() {
  const documents = [];

  // Check if scraped data exists
  const chunksFile = join(scrapedDir, 'vectorize-chunks.json');
  if (existsSync(chunksFile)) {
    console.log('Loading pre-chunked scraped data...');
    const chunks = JSON.parse(readFileSync(chunksFile, 'utf-8'));
    for (const chunk of chunks) {
      documents.push({
        id: `scraped-${chunk.id}`,
        text: chunk.text,
        metadata: {
          ...chunk.metadata,
          source: 'scraped',
        },
      });
    }
    return documents;
  }

  // Otherwise, load raw scraped data files
  console.log('Loading raw scraped data files...');

  // Scraped products
  const productsFile = join(scrapedDir, 'scraped-products.json');
  if (existsSync(productsFile)) {
    const products = JSON.parse(readFileSync(productsFile, 'utf-8'));
    for (const product of products) {
      const text = [
        `Product: ${product.name}`,
        `Category: ${product.category}`,
        product.series ? `Series: ${product.series}` : '',
        product.description,
        product.feature_tags ? `Features: ${product.feature_tags}` : '',
      ].filter(Boolean).join('. ');

      documents.push({
        id: `scraped-product-${product.sku || Date.now()}`,
        text,
        metadata: {
          type: 'product',
          source: 'scraped',
          sku: product.sku,
          name: product.name,
          category: product.category,
          price: product.price,
          source_url: product.source_url,
        },
      });
    }
  }

  // Scraped FAQs
  const faqsFile = join(scrapedDir, 'scraped-faqs.json');
  if (existsSync(faqsFile)) {
    const faqs = JSON.parse(readFileSync(faqsFile, 'utf-8'));
    for (const faq of faqs) {
      const text = [
        `FAQ: ${faq.question}`,
        `Answer: ${faq.answer}`,
        faq.category ? `Category: ${faq.category}` : '',
      ].filter(Boolean).join('. ');

      documents.push({
        id: `scraped-faq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        text,
        metadata: {
          type: 'faq',
          source: 'scraped',
          question: faq.question,
          category: faq.category,
          topic_tags: faq.topic_tags,
          source_url: faq.source_url,
        },
      });
    }
  }

  // Scraped support articles
  const supportFile = join(scrapedDir, 'scraped-support.json');
  if (existsSync(supportFile)) {
    const support = JSON.parse(readFileSync(supportFile, 'utf-8'));
    for (const article of support) {
      const text = [
        `Support: ${article.title}`,
        article.symptoms ? `Symptoms: ${article.symptoms}` : '',
        article.solution,
      ].filter(Boolean).join('. ');

      documents.push({
        id: `scraped-support-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        text,
        metadata: {
          type: 'support',
          source: 'scraped',
          title: article.title,
          category: article.category,
          source_url: article.source_url,
        },
      });
    }
  }

  // Scraped guides
  const guidesFile = join(scrapedDir, 'scraped-guides.json');
  if (existsSync(guidesFile)) {
    const guides = JSON.parse(readFileSync(guidesFile, 'utf-8'));
    for (const guide of guides) {
      const text = [
        `Guide: ${guide.title}`,
        guide.surface_type ? `Surface: ${guide.surface_type}` : '',
        guide.difficulty ? `Difficulty: ${guide.difficulty}` : '',
        guide.time_minutes ? `Time: ${guide.time_minutes} minutes` : '',
        guide.steps_json || '',
      ].filter(Boolean).join('. ');

      documents.push({
        id: `scraped-guide-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        text,
        metadata: {
          type: 'guide',
          source: 'scraped',
          title: guide.title,
          surface_type: guide.surface_type,
          difficulty: guide.difficulty,
          source_url: guide.source_url,
        },
      });
    }
  }

  return documents;
}

/**
 * Generate the vectorize worker code that can be deployed to seed the index
 */
function generateWorkerCode(documents) {
  return `
// Vectorize Seeding Worker
// Deploy this worker and call it once to seed the Vectorize index

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') {
      return new Response('POST to this endpoint to seed Vectorize', { status: 405 });
    }

    const documents = ${JSON.stringify(documents, null, 2)};

    const results = [];
    const batchSize = 10;

    for (let i = 0; i < documents.length; i += batchSize) {
      const batch = documents.slice(i, i + batchSize);

      // Generate embeddings for batch
      const texts = batch.map(d => d.text);
      const embeddings = await env.AI.run('${EMBEDDING_MODEL}', { text: texts });

      // Prepare vectors for upsert
      const vectors = batch.map((doc, idx) => ({
        id: doc.id,
        values: embeddings.data[idx],
        metadata: doc.metadata,
      }));

      // Upsert to Vectorize
      await env.VECTORIZE.upsert(vectors);
      results.push({ batch: i / batchSize + 1, count: vectors.length });
    }

    return Response.json({
      success: true,
      indexed: documents.length,
      batches: results,
    });
  },
};
`;
}

// Main execution
const staticDocuments = prepareDocuments();
const scrapedDocuments = prepareScrapedDocuments();
const documents = [...staticDocuments, ...scrapedDocuments];

// Output summary
console.log('Vectorize Document Summary:');
console.log('---------------------------');
console.log('Static content:');
const staticCounts = staticDocuments.reduce((acc, doc) => {
  acc[doc.metadata.type] = (acc[doc.metadata.type] || 0) + 1;
  return acc;
}, {});
Object.entries(staticCounts).forEach(([type, count]) => {
  console.log(`  ${type}: ${count} documents`);
});
console.log(`  Subtotal: ${staticDocuments.length} documents`);
console.log('');

if (scrapedDocuments.length > 0) {
  console.log('Scraped content:');
  const scrapedCounts = scrapedDocuments.reduce((acc, doc) => {
    acc[doc.metadata.type] = (acc[doc.metadata.type] || 0) + 1;
    return acc;
  }, {});
  Object.entries(scrapedCounts).forEach(([type, count]) => {
    console.log(`  ${type}: ${count} documents`);
  });
  console.log(`  Subtotal: ${scrapedDocuments.length} documents`);
  console.log('');
}

console.log(`Total: ${documents.length} documents`);
console.log('');

// Write documents to JSON for review/manual upload
writeFileSync(outputFile, JSON.stringify(documents, null, 2));
console.log(`Documents written to: ${outputFile}`);
console.log('');

// Write worker code
const workerCode = generateWorkerCode(documents);
const workerFile = join(__dirname, 'vectorize-worker.js');
writeFileSync(workerFile, workerCode);
console.log(`Seeding worker written to: ${workerFile}`);
console.log('');
console.log('To seed Vectorize:');
console.log('1. Add the worker to your wrangler.jsonc with AI and VECTORIZE bindings');
console.log('2. Deploy: wrangler deploy scripts/seed/vectorize-worker.js');
console.log('3. Call: curl -X POST https://your-worker.workers.dev');
console.log('');
console.log('Or integrate the seeding logic into your main API worker.');
