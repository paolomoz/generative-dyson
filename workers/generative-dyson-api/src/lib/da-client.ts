/**
 * Document Authoring Client for Dyson
 * Handles persistence to AEM Document Authoring
 */

export interface DAEnv {
  DA_ORG?: string;
  DA_REPO?: string;
  DA_TOKEN?: string;
}

export interface PersistResult {
  success: boolean;
  error?: string;
  urls?: {
    live: string;
    preview: string;
  };
}

export interface Block {
  html: string;
  sectionStyle?: string;
}

/**
 * Persist generated page to Document Authoring and publish
 */
export async function persistAndPublish(
  path: string,
  html: string,
  env: DAEnv
): Promise<PersistResult> {
  const { DA_ORG, DA_REPO, DA_TOKEN } = env;

  if (!DA_ORG || !DA_REPO) {
    return {
      success: false,
      error: 'DA credentials not configured',
    };
  }

  try {
    // Save to DA
    const daUrl = `https://admin.da.live/source/${DA_ORG}/${DA_REPO}${path}.html`;

    const saveResponse = await fetch(daUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'text/html',
        ...(DA_TOKEN ? { 'Authorization': `Bearer ${DA_TOKEN}` } : {}),
      },
      body: html,
    });

    if (!saveResponse.ok) {
      return {
        success: false,
        error: `Failed to save to DA: ${saveResponse.status}`,
      };
    }

    // Trigger preview
    const previewUrl = `https://admin.hlx.page/preview/${DA_ORG}/${DA_REPO}/main${path}`;
    await fetch(previewUrl, { method: 'POST' });

    // Trigger live publish
    const liveUrl = `https://admin.hlx.page/live/${DA_ORG}/${DA_REPO}/main${path}`;
    await fetch(liveUrl, { method: 'POST' });

    return {
      success: true,
      urls: {
        live: `https://main--${DA_REPO}--${DA_ORG}.aem.live${path}`,
        preview: `https://main--${DA_REPO}--${DA_ORG}.aem.page${path}`,
      },
    };
  } catch (error) {
    return {
      success: false,
      error: String(error),
    };
  }
}

/**
 * Build HTML page from blocks for DA persistence
 */
export function buildDAPageHtml(
  title: string,
  description: string,
  blocks: Block[]
): string {
  const blocksHtml = blocks.map(block => {
    // Wrap each block in a section with appropriate class
    const sectionClass = block.sectionStyle ? ` class="${block.sectionStyle}"` : '';
    return `<div${sectionClass}>${block.html}</div>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
</head>
<body>
  <header></header>
  <main>
    ${blocksHtml}
  </main>
  <footer></footer>
</body>
</html>`;
}

/**
 * Escape HTML special characters
 */
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
