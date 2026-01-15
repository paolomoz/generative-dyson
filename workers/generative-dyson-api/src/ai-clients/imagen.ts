/**
 * Imagen 3 Client for Dyson
 * Generates lifestyle images (not product images) using Google Imagen
 */

export interface ImagenEnv {
  GOOGLE_SERVICE_ACCOUNT_JSON?: string;
  VERTEX_PROJECT_ID?: string;
  VERTEX_LOCATION?: string;
  IMAGES: R2Bucket;
}

export interface ImageRequest {
  id: string;
  prompt: string;
  type: 'hero' | 'lifestyle' | 'guide';
  width?: number;
  height?: number;
}

export interface GeneratedImage {
  id: string;
  url: string;
  type: string;
  prompt: string;
}

// Dyson-specific image prompt templates
const DYSON_IMAGE_PROMPTS = {
  hero: 'Modern minimalist home interior, clean lines, natural light streaming through large windows, premium aesthetic, photorealistic, architectural photography style',
  lifestyle: 'Contemporary living space with {context}, bright and airy atmosphere, Scandinavian design influence, natural materials, warm lighting',
  guide: 'Clean and organized {context}, step-by-step visual, instructional style, bright lighting, clear composition',
  vacuum: 'Clean hardwood floors in a modern home, pristine carpet, sunlight highlighting cleanliness',
  air: 'Fresh clean air concept, bright living room with plants, natural ventilation, healthy home environment',
  hair: 'Professional salon aesthetic, modern bathroom vanity, elegant styling setup, soft flattering lighting',
};

/**
 * Generate images using Imagen 3
 * Note: Only for lifestyle/hero images - never generate product images
 */
export async function generateImages(
  requests: ImageRequest[],
  env: ImagenEnv,
  imageBaseUrl: string
): Promise<GeneratedImage[]> {
  if (!env.GOOGLE_SERVICE_ACCOUNT_JSON || !env.VERTEX_PROJECT_ID) {
    console.warn('Imagen not configured, skipping image generation');
    return requests.map(req => ({
      id: req.id,
      url: `${imageBaseUrl}/images/placeholder/${req.id}.png`,
      type: req.type,
      prompt: req.prompt,
    }));
  }

  const results: GeneratedImage[] = [];

  // Process images in parallel with rate limiting
  const BATCH_SIZE = 3;
  for (let i = 0; i < requests.length; i += BATCH_SIZE) {
    const batch = requests.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(req => generateSingleImage(req, env, imageBaseUrl))
    );
    results.push(...batchResults);
  }

  return results;
}

/**
 * Generate a single image
 */
async function generateSingleImage(
  request: ImageRequest,
  env: ImagenEnv,
  imageBaseUrl: string
): Promise<GeneratedImage> {
  try {
    // Get access token
    const accessToken = await getAccessToken(env.GOOGLE_SERVICE_ACCOUNT_JSON!);

    // Enhance prompt with Dyson styling
    const enhancedPrompt = enhancePrompt(request.prompt, request.type);

    // Call Imagen API
    const location = env.VERTEX_LOCATION || 'us-central1';
    const endpoint = `https://${location}-aiplatform.googleapis.com/v1/projects/${env.VERTEX_PROJECT_ID}/locations/${location}/publishers/google/models/imagen-3.0-generate-001:predict`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        instances: [{
          prompt: enhancedPrompt,
        }],
        parameters: {
          sampleCount: 1,
          aspectRatio: getAspectRatio(request.type, request.width, request.height),
          safetyFilterLevel: 'block_some',
          personGeneration: 'dont_allow',
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Imagen API error: ${response.status}`);
    }

    const result = await response.json() as {
      predictions?: Array<{ bytesBase64Encoded?: string }>;
    };

    const imageData = result.predictions?.[0]?.bytesBase64Encoded;
    if (!imageData) {
      throw new Error('No image data in response');
    }

    // Decode and store in R2
    const imageBuffer = Uint8Array.from(atob(imageData), c => c.charCodeAt(0));
    const imagePath = `generated/${request.id}.png`;

    await env.IMAGES.put(imagePath, imageBuffer, {
      httpMetadata: {
        contentType: 'image/png',
      },
    });

    return {
      id: request.id,
      url: `${imageBaseUrl}/images/${imagePath}`,
      type: request.type,
      prompt: request.prompt,
    };
  } catch (error) {
    console.error('Image generation error:', error);
    // Return placeholder on error
    return {
      id: request.id,
      url: `${imageBaseUrl}/images/placeholder/${request.id}.png`,
      type: request.type,
      prompt: request.prompt,
    };
  }
}

/**
 * Enhance prompt with Dyson-specific styling
 */
function enhancePrompt(prompt: string, type: 'hero' | 'lifestyle' | 'guide'): string {
  const baseStyle = DYSON_IMAGE_PROMPTS[type] || DYSON_IMAGE_PROMPTS.lifestyle;

  // Add Dyson brand aesthetics
  const brandStyle = 'minimalist, premium quality, clean design, professional photography';

  // Combine with negative prompt guidance
  const fullPrompt = `${prompt}. Style: ${baseStyle}. ${brandStyle}. High resolution, 8K quality.`;

  return fullPrompt;
}

/**
 * Get aspect ratio based on image type
 */
function getAspectRatio(
  type: 'hero' | 'lifestyle' | 'guide',
  width?: number,
  height?: number
): string {
  if (width && height) {
    const ratio = width / height;
    if (ratio > 2) return '16:9';
    if (ratio > 1.5) return '3:2';
    if (ratio > 1.2) return '4:3';
    if (ratio < 0.8) return '3:4';
    return '1:1';
  }

  switch (type) {
    case 'hero':
      return '16:9';
    case 'lifestyle':
      return '3:2';
    case 'guide':
      return '4:3';
    default:
      return '1:1';
  }
}

/**
 * Get Google Cloud access token from service account
 */
async function getAccessToken(serviceAccountJson: string): Promise<string> {
  const serviceAccount = JSON.parse(serviceAccountJson);

  // Create JWT
  const header = {
    alg: 'RS256',
    typ: 'JWT',
  };

  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: serviceAccount.client_email,
    sub: serviceAccount.client_email,
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
  };

  // Sign JWT (simplified - in production use proper JWT library)
  const encodedHeader = btoa(JSON.stringify(header));
  const encodedClaims = btoa(JSON.stringify(claims));
  const signatureInput = `${encodedHeader}.${encodedClaims}`;

  // Import private key and sign
  const privateKey = await importPrivateKey(serviceAccount.private_key);
  const signature = await sign(signatureInput, privateKey);
  const encodedSignature = btoa(String.fromCharCode(...new Uint8Array(signature)));

  const jwt = `${encodedHeader}.${encodedClaims}.${encodedSignature}`;

  // Exchange JWT for access token
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });

  if (!response.ok) {
    throw new Error(`Token exchange failed: ${response.status}`);
  }

  const tokenData = await response.json() as { access_token: string };
  return tokenData.access_token;
}

/**
 * Import RSA private key for signing
 */
async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const pemContents = pem
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s/g, '');

  const binaryKey = Uint8Array.from(atob(pemContents), c => c.charCodeAt(0));

  return await crypto.subtle.importKey(
    'pkcs8',
    binaryKey,
    {
      name: 'RSASSA-PKCS1-v1_5',
      hash: 'SHA-256',
    },
    false,
    ['sign']
  );
}

/**
 * Sign data with private key
 */
async function sign(data: string, key: CryptoKey): Promise<ArrayBuffer> {
  const encoder = new TextEncoder();
  return await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    encoder.encode(data)
  );
}

/**
 * Extract image requests from content atoms
 */
export function extractImageRequests(
  atoms: Array<{ type: string; content: Record<string, unknown> }>,
  slug: string
): ImageRequest[] {
  const requests: ImageRequest[] = [];
  let imageIndex = 0;

  for (const atom of atoms) {
    // Check for hero images
    if (atom.type === 'hero' && !atom.content.image) {
      requests.push({
        id: `${slug}/hero-${imageIndex++}`,
        prompt: String(atom.content.heading || 'Modern home interior'),
        type: 'hero',
        width: 2000,
        height: 800,
      });
    }

    // Check for lifestyle images in guides
    if (atom.type === 'cleaning_guide' || atom.type === 'guide') {
      requests.push({
        id: `${slug}/guide-${imageIndex++}`,
        prompt: String(atom.content.title || 'Cleaning guide'),
        type: 'guide',
        width: 800,
        height: 600,
      });
    }
  }

  return requests;
}
