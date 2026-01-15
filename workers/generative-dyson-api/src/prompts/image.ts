/**
 * Image Generation Prompts for Dyson
 * Prompts for Imagen 3 lifestyle image generation
 *
 * IMPORTANT: Never generate product images - always use official Dyson product photos
 * These prompts are for lifestyle, hero, and guide images only
 */

export const IMAGE_STYLE_GUIDE = {
  brand: 'minimalist, premium, clean lines, modern, sophisticated',
  photography: 'professional photography, high resolution, 8K quality',
  lighting: 'natural light, bright, airy, warm tones',
  setting: 'contemporary home, modern interior, Scandinavian influence',
  avoid: 'cluttered, dark, outdated, cheap-looking, product close-ups',
};

export const HERO_IMAGE_PROMPTS = {
  vacuum: `Modern minimalist living room with pristine hardwood floors and plush carpet,
    natural light streaming through large windows, contemporary furniture,
    sense of cleanliness and freshness. ${IMAGE_STYLE_GUIDE.photography}`,

  air: `Bright airy living space with large windows, healthy indoor plants,
    clean fresh atmosphere, modern interior with natural materials,
    sense of pure clean air and wellbeing. ${IMAGE_STYLE_GUIDE.photography}`,

  hair: `Elegant modern bathroom vanity or professional salon space,
    soft flattering lighting, contemporary mirrors,
    luxurious spa-like atmosphere. ${IMAGE_STYLE_GUIDE.photography}`,

  lighting: `Modern home office or reading nook,
    beautiful task lighting, comfortable workspace,
    warm inviting atmosphere with excellent illumination. ${IMAGE_STYLE_GUIDE.photography}`,

  general: `Contemporary modern home interior,
    clean organized space, premium design elements,
    lifestyle aspirational setting. ${IMAGE_STYLE_GUIDE.photography}`,
};

export const LIFESTYLE_IMAGE_PROMPTS = {
  family: `Modern family home interior, warm and welcoming atmosphere,
    clean organized living space, sense of comfort and care. ${IMAGE_STYLE_GUIDE.photography}`,

  pets: `Pet-friendly modern home, clean floors,
    cozy living space, sense of freshness despite having pets. ${IMAGE_STYLE_GUIDE.photography}`,

  allergies: `Ultra-clean modern interior, fresh air feeling,
    bright healthy environment, sense of pure allergen-free space. ${IMAGE_STYLE_GUIDE.photography}`,

  professional: `Elegant professional setting,
    premium quality environment, sophisticated atmosphere. ${IMAGE_STYLE_GUIDE.photography}`,
};

export const GUIDE_IMAGE_PROMPTS = {
  carpet: `Clean plush carpet in modern living room,
    professional cleaning perspective, bright lighting. ${IMAGE_STYLE_GUIDE.photography}`,

  hardwood: `Pristine hardwood floors in contemporary home,
    natural light reflection, sense of cleanliness. ${IMAGE_STYLE_GUIDE.photography}`,

  upholstery: `Modern sofa or furniture in clean living space,
    fabric texture detail, professional care setting. ${IMAGE_STYLE_GUIDE.photography}`,

  mattress: `Clean bedroom with modern bed,
    fresh linens, sense of hygiene and comfort. ${IMAGE_STYLE_GUIDE.photography}`,

  car: `Modern car interior, clean seats and dashboard,
    professional detailing perspective. ${IMAGE_STYLE_GUIDE.photography}`,
};

/**
 * Build image prompt based on context
 */
export function buildImagePrompt(
  type: 'hero' | 'lifestyle' | 'guide',
  category: string,
  context?: string
): string {
  let basePrompt = '';

  switch (type) {
    case 'hero':
      basePrompt = HERO_IMAGE_PROMPTS[category as keyof typeof HERO_IMAGE_PROMPTS]
        || HERO_IMAGE_PROMPTS.general;
      break;
    case 'lifestyle':
      basePrompt = LIFESTYLE_IMAGE_PROMPTS[category as keyof typeof LIFESTYLE_IMAGE_PROMPTS]
        || LIFESTYLE_IMAGE_PROMPTS.professional;
      break;
    case 'guide':
      basePrompt = GUIDE_IMAGE_PROMPTS[category as keyof typeof GUIDE_IMAGE_PROMPTS]
        || GUIDE_IMAGE_PROMPTS.carpet;
      break;
  }

  // Add context if provided
  if (context) {
    basePrompt = `${basePrompt} Context: ${context}`;
  }

  // Add brand styling
  return `${basePrompt} Style: ${IMAGE_STYLE_GUIDE.brand}. No text, no logos, no products.`;
}
