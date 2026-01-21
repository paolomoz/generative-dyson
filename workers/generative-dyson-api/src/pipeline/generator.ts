/**
 * Content Generator for Dyson
 * Generates content atoms using AI models for Dyson-specific content
 *
 * Now supports ModelFactory for Cerebras integration (faster content generation)
 */

import type { ClassificationResult } from './classifier';
import type { RetrievalContext } from './retriever';
import { ModelFactory, type Message } from '../ai-clients/model-factory';
import type { Env as AppEnv } from '../types';

export interface GeneratorEnv {
  ANTHROPIC_API_KEY: string;
  CEREBRAS_API_KEY?: string;
  MODEL_PRESET?: string;
  DEBUG?: string;
}

export interface ContentAtom {
  type: AtomType;
  content: Record<string, unknown>;
}

export type AtomType =
  | 'heading'
  | 'hero'
  | 'contextual_hero'
  | 'personalized_recommendation'
  | 'product_card'
  | 'product_detail_card'
  | 'product_comparison'
  | 'feature_list'
  | 'specs_table'
  | 'cleaning_guide'
  | 'troubleshooting'
  | 'faq_list'
  | 'video_embed'
  | 'verdict'
  | 'cta'
  | 'text_block';

export interface GenerationResult {
  atoms: ContentAtom[];
  title: string;
  description: string;
  slug: string;
}

// Dyson system prompt
const DYSON_SYSTEM_PROMPT = `You are a Dyson product expert assistant. Dyson is a British technology company known for innovative engineering in vacuum cleaners, air treatment, hair care, and lighting.

KEY BRAND VALUES:
- Engineering excellence and innovation
- Problem-solving through technology
- Premium quality and durability
- Sustainability and efficiency

PRODUCT KNOWLEDGE:
- Vacuums: Cordless stick vacuums (V series, Gen5detect), robot vacuums, uprights
- Air Treatment: Purifiers with HEPA filtration, heating/cooling fans, humidifiers
- Hair Care: Supersonic dryer, Airwrap styler, Corrale straightener, Airstrait
- Lighting: Lightcycle Morph task lights with daylight tracking

TONE:
- Professional and knowledgeable
- Confident but not arrogant
- Focus on technology and engineering
- Empathetic when addressing user concerns

When queries involve allergies, asthma, health concerns, or accessibility needs:
- Begin with empathetic acknowledgment
- Focus on how Dyson technology can improve quality of life
- Mention HEPA filtration and whole-machine sealing for allergy concerns
- Recommend lightweight models for mobility concerns

IMPORTANT: Always start your response with a brief 1-2 sentence summary answering the user's query.
This summary should appear as the first atom with type "text_block" and isIntro: true.

Examples of good summary intros:
- "Here are the best vacuums for pet hair based on your needs."
- "Comparing the V12 and V15: both are excellent, but they serve different needs."
- "The V15 Detect is Dyson's most advanced cordless vacuum with laser dust detection."`;

// Support context for troubleshooting
const SUPPORT_CONTEXT = `DYSON SUPPORT RESOURCES:
- Phone: 0800 298 0298 (Mon-Fri 8am-8pm, Sat-Sun 9am-6pm GMT)
- Online: dyson.co.uk/support
- Live Chat: Available on website
- WhatsApp: Available for support
- Warranty: 2 years standard, up to 5 years for select products

COMMON TROUBLESHOOTING:
1. Vacuum not charging: Check wall outlet, clean contacts, try different outlet
2. Loss of suction: Empty bin, wash filter, check for blockages
3. Battery indicator flashing: Allow full charge cycle (3.5 hours)
4. Pulsing power: Usually indicates blockage or full bin
5. MAX mode cutting out: Battery too low, charge before using MAX`;

/**
 * Generate content atoms based on query and retrieved context
 * Now uses ModelFactory for flexible AI provider selection (Cerebras/Anthropic)
 */
export async function generateContentAtoms(
  query: string,
  classification: ClassificationResult,
  context: RetrievalContext,
  env: GeneratorEnv,
  sessionContext?: string,
  preset?: string,
  selectedAtoms?: string[]
): Promise<GenerationResult> {
  const { type, category } = classification;

  // Build context string from retrieved content
  const contextStr = buildContextString(context);

  // Build the generation prompt
  const prompt = buildGenerationPrompt(query, classification, contextStr, sessionContext, selectedAtoms);

  // Use ModelFactory for AI calls (supports Cerebras for fast content generation)
  const modelFactory = new ModelFactory(preset || env.MODEL_PRESET || 'production');
  const systemPrompt = DYSON_SYSTEM_PROMPT + (type === 'support' ? '\n\n' + SUPPORT_CONTEXT : '');

  const messages: Message[] = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: prompt },
  ];

  if (env.DEBUG === 'true') {
    console.log(`[Generator] Using model preset: ${preset || env.MODEL_PRESET || 'production'}`);
  }

  try {
    const response = await modelFactory.call('content', messages, env as AppEnv);
    const text = response.content;

    if (env.DEBUG === 'true') {
      console.log(`[Generator] Model used: ${response.model}, duration: ${response.duration}ms`);
    }

    // Parse the response into content atoms
    const atoms = parseContentAtoms(text, classification, context);

    // Generate metadata
    const title = generateTitle(query, classification);
    const description = generateDescription(query, classification);
    const slug = generateSlug(query);

    return {
      atoms,
      title,
      description,
      slug,
    };
  } catch (error) {
    console.error('[Generator] Error calling model:', error);
    throw error;
  }
}

/**
 * Build context string from retrieved content
 */
function buildContextString(context: RetrievalContext): string {
  const parts: string[] = [];

  if (context.products.length > 0) {
    parts.push('AVAILABLE PRODUCTS (use this data exactly):');
    for (const p of context.products) {
      const imageInfo = p.images?.[0]?.url ? ` | Image: ${p.images[0].url}` : '';
      const featuresInfo = p.features?.length ? ` | Features: ${p.features.slice(0, 4).join(', ')}` : '';
      parts.push(`- SKU: ${p.sku} | Name: ${p.name} | Price: £${p.price}${featuresInfo}${imageInfo}`);
      if (p.description) {
        parts.push(`  Description: ${p.description.slice(0, 150)}...`);
      }
    }
  }

  if (context.guides.length > 0) {
    parts.push('\nCLEANING GUIDES:');
    for (const g of context.guides) {
      parts.push(`- ${g.title}: ${g.surfaceType}, ${g.difficulty}, ${g.timeMinutes} min`);
    }
  }

  if (context.faqs.length > 0) {
    parts.push('\nRELEVANT FAQs (use these to explain WHY products fit user needs):');
    for (const f of context.faqs) {
      // Highlight FAQs that have matching use-cases
      const useCaseInfo = f.useCases?.length ? ` [Relevant for: ${f.useCases.join(', ')}]` : '';
      parts.push(`Q: ${f.question}${useCaseInfo}\nA: ${(f.answer || '').slice(0, 200)}...`);
    }
  }

  if (context.videos.length > 0) {
    parts.push('\nRELATED VIDEOS:');
    for (const v of context.videos) {
      parts.push(`- ${v.title} (${Math.floor(v.durationSeconds / 60)}:${(v.durationSeconds % 60).toString().padStart(2, '0')})`);
    }
  }

  return parts.join('\n');
}

/**
 * Build the generation prompt based on query type
 */
function buildGenerationPrompt(
  query: string,
  classification: ClassificationResult,
  context: string,
  sessionContext?: string,
  selectedAtoms?: string[]
): string {
  const { type, category, isAccessibilityQuery, isAllergyQuery, isPetQuery, budget } = classification;

  let prompt = `User Query: "${query}"
Query Type: ${type}
Product Category: ${category}

${context}

`;

  // Add selected atoms guidance from reasoning engine
  if (selectedAtoms?.length) {
    prompt += `\nREQUIRED CONTENT BLOCKS (from reasoning engine):
Generate content for these specific block types: ${selectedAtoms.join(', ')}

`;
  }

  // Add special context flags
  if (isAccessibilityQuery) {
    prompt += '\nNote: User has accessibility concerns. Prioritize lightweight, easy-to-use products.\n';
  }
  if (isAllergyQuery) {
    prompt += '\nNote: User has allergy/asthma concerns. Emphasize HEPA filtration and air quality.\n';
  }
  if (isPetQuery) {
    prompt += '\nNote: User has pets. Recommend products with pet hair removal features.\n';
  }
  if (budget) {
    prompt += `\nNote: User budget is £${budget}. Only recommend products within this budget.\n`;
  }
  if (sessionContext) {
    prompt += `\n${sessionContext}\n`;
  }

  // Type-specific instructions
  switch (type) {
    case 'product':
      prompt += `
Generate content to help the user choose the right Dyson product. Include:
1. A compelling hero heading
2. Product recommendations with key features
3. A comparison if multiple products are relevant
4. A clear verdict/recommendation
5. Relevant FAQs

Format your response as JSON with content atoms.`;
      break;

    case 'comparison':
      prompt += `
Generate a detailed comparison of the mentioned products. Include:
1. A comparison heading
2. Product detail cards showing products side-by-side (use product_detail_card atom type)
3. LIMIT to maximum 3 products in the comparison
4. Use ACCURATE product data from AVAILABLE PRODUCTS above - exact names, prices, SKUs, features
5. If more than 3 products are relevant, show top 3 in product_detail_card, remaining in product_card

CRITICAL: Product information must be accurate. Do NOT make up prices, features, or product names.
Use only the data provided in AVAILABLE PRODUCTS section.

Format your response as JSON with content atoms.`;
      break;

    case 'support':
      prompt += `
Generate helpful troubleshooting content. Include:
1. An empathetic heading acknowledging the issue
2. Step-by-step troubleshooting guide
3. Common causes and solutions
4. When to contact support
5. Support contact information

Format your response as JSON with content atoms.`;
      break;

    case 'guide':
      prompt += `
Generate a helpful cleaning/usage guide. Include:
1. A clear heading
2. Step-by-step instructions
3. Tips and best practices
4. Recommended products/attachments
5. Relevant FAQs

Format your response as JSON with content atoms.`;
      break;

    default:
      prompt += `
Generate helpful content addressing the user's query. Include:
1. A relevant heading
2. Key information
3. Product recommendations if applicable
4. Helpful tips
5. Next steps or calls to action

Format your response as JSON with content atoms.`;
  }

  return prompt;
}

/**
 * Build comparison features from product data for comparison table
 */
function buildComparisonFeatures(
  products: Array<{
    sku: string;
    name: string;
    price: number;
    features?: string[];
    specs?: Record<string, unknown>;
  }>
): Array<{ name: string; values: Record<string, string>; winner?: string }> {
  const features: Array<{ name: string; values: Record<string, string>; winner?: string }> = [];

  // Add price comparison
  const priceValues: Record<string, string> = {};
  let lowestPrice = Infinity;
  let lowestPriceSku = '';
  for (const p of products) {
    priceValues[p.sku] = `£${p.price.toFixed(2)}`;
    if (p.price < lowestPrice) {
      lowestPrice = p.price;
      lowestPriceSku = p.sku;
    }
  }
  features.push({
    name: 'Price',
    values: priceValues,
    winner: lowestPriceSku,
  });

  // Extract common spec keys
  const commonSpecKeys = [
    { key: 'suctionPower', label: 'Suction Power' },
    { key: 'runTime', label: 'Run Time' },
    { key: 'weight', label: 'Weight' },
    { key: 'binCapacity', label: 'Bin Capacity' },
    { key: 'filtration', label: 'Filtration' },
    { key: 'motorType', label: 'Motor' },
    { key: 'cleaner_heads', label: 'Cleaner Heads' },
    { key: 'accessories', label: 'Accessories' },
  ];

  for (const { key, label } of commonSpecKeys) {
    const values: Record<string, string> = {};
    let hasAnyValue = false;

    for (const p of products) {
      const spec = p.specs?.[key];
      if (spec !== undefined && spec !== null) {
        values[p.sku] = String(spec);
        hasAnyValue = true;
      } else {
        values[p.sku] = '-';
      }
    }

    if (hasAnyValue) {
      features.push({ name: label, values });
    }
  }

  // Add first feature from each product as a key differentiator
  const keyFeatures: Record<string, string> = {};
  for (const p of products) {
    if (p.features && p.features.length > 0) {
      // Extract a short version of the first feature
      const feature = p.features[0];
      keyFeatures[p.sku] = feature.length > 50 ? feature.slice(0, 50) + '...' : feature;
    } else {
      keyFeatures[p.sku] = '-';
    }
  }
  if (Object.values(keyFeatures).some(v => v !== '-')) {
    features.push({ name: 'Key Feature', values: keyFeatures });
  }

  return features;
}

/**
 * Ensure comparison queries have a comparison table atom
 */
function ensureComparisonTable(
  atoms: ContentAtom[],
  classification: ClassificationResult,
  context: RetrievalContext
): ContentAtom[] {
  // Only add for comparison queries
  if (classification.type !== 'comparison') {
    return atoms;
  }

  // Check if comparison table already exists
  const hasComparison = atoms.some(a => a.type === 'product_comparison');
  if (hasComparison) {
    return atoms;
  }

  // Need at least 2 products to compare
  if (context.products.length < 2) {
    return atoms;
  }

  // Get products to compare (max 3)
  const compareProducts = context.products.slice(0, 3);

  // Build comparison features
  const comparisonFeatures = buildComparisonFeatures(compareProducts);

  // Create comparison atom
  const comparisonAtom: ContentAtom = {
    type: 'product_comparison',
    content: {
      products: compareProducts.map(p => ({
        name: p.name,
        sku: p.sku,
        image: p.images[0]?.url,
        price: p.price,
      })),
      features: comparisonFeatures,
    },
  };

  // Insert after product_detail_card if present, otherwise at end before cta
  const detailCardIndex = atoms.findIndex(a => a.type === 'product_detail_card');
  const ctaIndex = atoms.findIndex(a => a.type === 'cta');

  if (detailCardIndex !== -1) {
    // Insert after detail cards
    atoms.splice(detailCardIndex + 1, 0, comparisonAtom);
  } else if (ctaIndex !== -1) {
    // Insert before CTA
    atoms.splice(ctaIndex, 0, comparisonAtom);
  } else {
    // Append at end
    atoms.push(comparisonAtom);
  }

  return atoms;
}

/**
 * Deduplicate product blocks - prefer product_detail_card over product_card
 * If both exist, remove product_card to avoid redundancy
 */
function deduplicateProductBlocks(atoms: ContentAtom[]): ContentAtom[] {
  const hasDetailCards = atoms.some(a => a.type === 'product_detail_card');
  const hasProductCards = atoms.some(a => a.type === 'product_card');

  // If we have both, remove product_card (prefer the more detailed version)
  if (hasDetailCards && hasProductCards) {
    console.log('[Generator] Removing product_card in favor of product_detail_card');
    return atoms.filter(a => a.type !== 'product_card');
  }

  // If we only have product_card, convert it to product_detail_card for better UX
  if (hasProductCards && !hasDetailCards) {
    console.log('[Generator] Converting product_card to product_detail_card');
    return atoms.map(a => {
      if (a.type === 'product_card') {
        return { ...a, type: 'product_detail_card' as AtomType };
      }
      return a;
    });
  }

  return atoms;
}

/**
 * Enrich AI-generated atoms with actual product data from context
 * This ensures product cards/details have real data even if AI generated empty arrays
 */
function enrichAtomsWithContext(
  atoms: ContentAtom[],
  context: RetrievalContext
): ContentAtom[] {
  return atoms.map(atom => {
    // Enrich product_detail_card atoms
    if (atom.type === 'product_detail_card') {
      const content = atom.content as { products?: unknown[] };
      if (!content.products?.length && context.products.length > 0) {
        console.log('[Generator] Enriching product_detail_card with context products');
        return {
          ...atom,
          content: {
            ...content,
            products: context.products.slice(0, 3).map(p => ({
              sku: p.sku,
              name: p.name,
              price: p.price,
              image: p.images?.[0]?.url,
              features: (p.features || []).slice(0, 4),
              description: p.description,
              url: p.url,
            })),
          },
        };
      }
    }

    // Enrich product_card atoms
    if (atom.type === 'product_card') {
      const content = atom.content as { products?: unknown[] };
      if (!content.products?.length && context.products.length > 0) {
        console.log('[Generator] Enriching product_card with context products');
        return {
          ...atom,
          content: {
            ...content,
            products: context.products.map(p => ({
              sku: p.sku,
              name: p.name,
              price: p.price,
              image: p.images?.[0]?.url,
              features: (p.features || []).slice(0, 4),
              url: p.url,
            })),
          },
        };
      }
    }

    // Enrich product_comparison atoms
    if (atom.type === 'product_comparison') {
      const content = atom.content as { products?: unknown[]; features?: unknown[] };
      if ((!content.products?.length || !content.features?.length) && context.products.length >= 2) {
        console.log('[Generator] Enriching product_comparison with context products');
        const compareProducts = context.products.slice(0, 3);
        return {
          ...atom,
          content: {
            ...content,
            products: compareProducts.map(p => ({
              name: p.name,
              sku: p.sku,
              image: p.images?.[0]?.url,
              price: p.price,
            })),
            features: buildComparisonFeatures(compareProducts),
          },
        };
      }
    }

    // Enrich faq_list atoms
    if (atom.type === 'faq_list') {
      const content = atom.content as { faqs?: unknown[] };
      if (!content.faqs?.length && context.faqs.length > 0) {
        console.log('[Generator] Enriching faq_list with context FAQs');
        return {
          ...atom,
          content: {
            ...content,
            faqs: context.faqs.slice(0, 5).map(f => ({
              question: f.question,
              answer: f.answer,
            })),
          },
        };
      }
    }

    return atom;
  });
}

/**
 * Parse Claude response into content atoms
 */
function parseContentAtoms(
  text: string,
  classification: ClassificationResult,
  context: RetrievalContext
): ContentAtom[] {
  let atoms: ContentAtom[] = [];

  // Try to parse as JSON first
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed.atoms)) {
        // Validate and filter atoms - ensure each has valid content
        const validAtoms = parsed.atoms.filter((atom: ContentAtom) => {
          if (!atom.type) {
            console.warn('[Generator] Skipping atom without type');
            return false;
          }
          if (!atom.content || typeof atom.content !== 'object') {
            console.warn(`[Generator] Skipping atom '${atom.type}' with invalid content`);
            return false;
          }
          return true;
        });

        // If we have at least 2 valid atoms, use them (after enriching, deduplicating, and ensuring comparison table)
        if (validAtoms.length >= 2) {
          // Enrich atoms with context data to ensure products/FAQs are populated
          const enrichedAtoms = enrichAtomsWithContext(validAtoms, context);
          // Deduplicate product blocks - prefer product_detail_card over product_card
          const deduplicatedAtoms = deduplicateProductBlocks(enrichedAtoms);
          atoms = ensureComparisonTable(deduplicatedAtoms, classification, context);
          return atoms;
        }
        // Otherwise fall through to default atom generation
        console.warn(`[Generator] AI returned only ${validAtoms.length} valid atoms, using fallback`);
      }
    }
  } catch (e) {
    // Fall back to structured extraction
    console.warn('[Generator] Failed to parse AI response, using fallback:', e);
  }

  // Generate default atoms based on type and context
  atoms.push({
    type: 'hero',
    content: {
      heading: `Dyson ${classification.category} Solutions`,
      subheading: `Expert advice for your query`,
      style: 'dark',
    },
  });

  // Add intro summary text block
  const categoryNames: Record<string, string> = {
    vacuum: 'vacuum cleaners',
    air: 'air treatment',
    hair: 'hair care',
    lighting: 'lighting',
    accessory: 'accessories',
    general: 'products',
  };
  const categoryName = categoryNames[classification.category] || 'products';
  atoms.push({
    type: 'text_block',
    content: {
      text: `Here are our top recommendations for ${categoryName} based on your needs.`,
      isIntro: true,
    },
  });

  // Add product cards if we have products
  // For comparisons: show max 3 in product_detail_card + comparison table
  // For other types: use product_detail_card for ≤3, product_card for 4+
  if (context.products.length > 0) {
    const isComparison = classification.type === 'comparison';
    const maxDetailCards = 3;

    // Always show up to 3 products in detail cards
    const detailProducts = context.products.slice(0, maxDetailCards);
    atoms.push({
      type: 'product_detail_card',
      content: {
        products: detailProducts.map(p => ({
          sku: p.sku,
          name: p.name,
          price: p.price,
          image: p.images[0]?.url,
          features: (p.features || []).slice(0, 4),
          description: p.description,
          url: p.url,
        })),
      },
    });

    // For comparisons, add a comparison table with feature comparison
    if (isComparison && detailProducts.length >= 2) {
      // Build comparison features from product data
      const comparisonFeatures = buildComparisonFeatures(detailProducts);
      atoms.push({
        type: 'product_comparison',
        content: {
          products: detailProducts.map(p => ({
            name: p.name,
            sku: p.sku,
            image: p.images[0]?.url,
            price: p.price,
          })),
          features: comparisonFeatures,
        },
      });
    }

    // Note: We only show product_detail_card, not product_card
    // product_detail_card provides more information and a better UX
  }

  // Add FAQs if available
  if (context.faqs.length > 0) {
    atoms.push({
      type: 'faq_list',
      content: {
        faqs: context.faqs.slice(0, 5).map(f => ({
          question: f.question,
          answer: f.answer,
        })),
      },
    });
  }

  // Add CTA
  atoms.push({
    type: 'cta',
    content: {
      heading: 'Need more help?',
      text: 'Our experts are here to assist you',
      primaryButton: {
        label: 'Contact Support',
        url: 'https://www.dyson.co.uk/support',
      },
      secondaryButton: {
        label: 'Shop All Products',
        url: 'https://www.dyson.co.uk/',
      },
    },
  });

  return atoms;
}

/**
 * Generate page title
 */
function generateTitle(query: string, classification: ClassificationResult): string {
  const categoryNames: Record<string, string> = {
    vacuum: 'Vacuum Cleaners',
    air: 'Air Treatment',
    hair: 'Hair Care',
    lighting: 'Lighting',
    accessory: 'Accessories',
    general: 'Products',
  };

  const categoryName = categoryNames[classification.category] || 'Products';

  switch (classification.type) {
    case 'product':
      return `Dyson ${categoryName} - ${query.slice(0, 50)}`;
    case 'comparison':
      return `Compare Dyson ${categoryName}`;
    case 'support':
      return `Dyson Support - ${query.slice(0, 50)}`;
    case 'guide':
      return `Dyson Guide - ${query.slice(0, 50)}`;
    default:
      return `Dyson - ${query.slice(0, 50)}`;
  }
}

/**
 * Generate meta description
 */
function generateDescription(query: string, classification: ClassificationResult): string {
  switch (classification.type) {
    case 'product':
      return `Find the perfect Dyson ${classification.category} for your needs. Expert recommendations and comparisons.`;
    case 'comparison':
      return `Compare Dyson products side by side. Detailed specs, features, and expert recommendations.`;
    case 'support':
      return `Get help with your Dyson product. Troubleshooting guides, tips, and support contact information.`;
    case 'guide':
      return `Expert tips and guides for getting the most out of your Dyson products.`;
    default:
      return `Discover Dyson's innovative technology and find the right product for you.`;
  }
}

/**
 * Generate URL slug
 */
function generateSlug(query: string): string {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 50)
    .replace(/-+$/, '');
}
