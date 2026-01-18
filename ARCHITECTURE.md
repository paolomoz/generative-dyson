# Generative Dyson - Architecture Documentation

An AI-powered content generation platform built on AEM Edge Delivery Services that creates personalized Dyson product pages, guides, and support content through real-time streaming.

## Table of Contents

- [System Overview](#system-overview)
- [Architecture Diagram](#architecture-diagram)
- [Core Components](#core-components)
- [Data Flow](#data-flow)
- [Technologies](#technologies)
- [AI Pipeline](#ai-pipeline)
- [Block System](#block-system)
- [Persistence Layer](#persistence-layer)
- [Key Design Decisions](#key-design-decisions)

---

## System Overview

The platform transforms natural language queries into fully-rendered, personalized web pages for Dyson products. Users ask questions like "What's the best vacuum for pet hair?" and receive AI-generated content featuring relevant products, comparisons, guides, and recommendations—all streamed in real-time and persisted to AEM Document Authoring.

**Key Capabilities:**
- Real-time SSE streaming for progressive page rendering
- Multi-stage AI reasoning (classification → retrieval → generation → rendering)
- Dyson-specific query classification (vacuums, air treatment, hair care, lighting)
- 14+ content atom types with Dyson design language
- Automatic persistence to AEM Document Authoring

**Product Categories:**
- **Vacuums**: Cordless stick (V series, Gen5detect), robot vacuums, uprights
- **Air Treatment**: Purifiers, heating/cooling fans, humidifiers
- **Hair Care**: Supersonic dryer, Airwrap styler, Corrale straightener, Airstrait
- **Lighting**: Lightcycle Morph task lights

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                                    USER BROWSER                                      │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                      │
│   ┌──────────────┐    ┌─────────────────┐    ┌──────────────────────────────────┐   │
│   │  Hero Search │───▶│  scripts.js     │───▶│  Stream Renderer                 │   │
│   │  Block       │    │  (Orchestrator) │    │  (SSE Handler + Block Decorator) │   │
│   └──────────────┘    └────────┬────────┘    └──────────────┬───────────────────┘   │
│                                │                            │                        │
│                                │ ?query=user+query          │ Progressive Render     │
│                                ▼                            ▼                        │
│   ┌────────────────────────────────────────────────────────────────────────────┐    │
│   │                         15 DECORATED BLOCKS                                 │    │
│   │  ┌─────────┐ ┌─────────────┐ ┌──────────────┐ ┌────────────┐ ┌──────────┐  │    │
│   │  │  Hero   │ │Product Cards│ │   Verdict    │ │ Comparison │ │Accordion │  │    │
│   │  └─────────┘ └─────────────┘ └──────────────┘ └────────────┘ └──────────┘  │    │
│   └────────────────────────────────────────────────────────────────────────────┘    │
│                                                                                      │
└─────────────────────────────────────────────────────────────────────────────────────┘
                                         │
                                         │ SSE Stream
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                           CLOUDFLARE WORKERS EDGE                                    │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                      │
│   ┌─────────────────────────────────────────────────────────────────────────────┐   │
│   │                   generative-dyson-api (Main Worker)                         │   │
│   │                                                                              │   │
│   │   ┌───────────────┐    ┌────────────────┐    ┌─────────────────────────┐    │   │
│   │   │   index.ts    │───▶│ orchestrator.ts│───▶│     generator.ts        │    │   │
│   │   │ (HTTP Router) │    │ (Pipeline Mgr) │    │  (Content Generation)   │    │   │
│   │   └───────────────┘    └───────┬────────┘    └─────────────────────────┘    │   │
│   │                                │                                             │   │
│   │                                ▼                                             │   │
│   │   ┌────────────────────────────────────────────────────────────────────┐    │   │
│   │   │                    AI MODEL FACTORY                                 │    │   │
│   │   │  ┌──────────────┐  ┌───────────────┐  ┌─────────────────────────┐  │    │   │
│   │   │  │ Claude Opus  │  │  Cerebras     │  │     Retriever           │  │    │   │
│   │   │  │ (Reasoning)  │  │  (Generation) │  │ (D1 + Vectorize RAG)    │  │    │   │
│   │   │  └──────────────┘  └───────────────┘  └─────────────────────────┘  │    │   │
│   │   └────────────────────────────────────────────────────────────────────┘    │   │
│   │                                                                              │   │
│   │   ┌────────────────┐    ┌──────────────────┐                                │   │
│   │   │  da-client.ts  │───▶│   classifier.ts  │                                │   │
│   │   │ (Persistence)  │    │ (Intent Detect)  │                                │   │
│   │   └────────────────┘    └──────────────────┘                                │   │
│   │                                                                              │   │
│   └─────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
│   ┌─────────────────────────────────────────────────────────────────────────────┐   │
│   │                      CLOUDFLARE SERVICES                                     │   │
│   │   ┌─────────────┐    ┌───────────────┐    ┌──────────────────────────────┐  │   │
│   │   │     KV      │    │   Vectorize   │    │        Workers AI            │  │   │
│   │   │  (Sessions) │    │ (RAG Search)  │    │    (BGE Embeddings)          │  │   │
│   │   └─────────────┘    └───────────────┘    └──────────────────────────────┘  │   │
│   │                                                                              │   │
│   │   ┌─────────────┐    ┌───────────────┐    ┌──────────────────────────────┐  │   │
│   │   │     D1      │    │      R2       │    │          AI                  │  │   │
│   │   │ (Products)  │    │   (Images)    │    │     (Embeddings)             │  │   │
│   │   └─────────────┘    └───────────────┘    └──────────────────────────────┘  │   │
│   └─────────────────────────────────────────────────────────────────────────────┘   │
│                                                                                      │
└─────────────────────────────────────────────────────────────────────────────────────┘
                                         │
                                         │ API Calls
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                           EXTERNAL SERVICES                                          │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                      │
│   ┌─────────────────────────┐    ┌──────────────────────────────────────────────┐   │
│   │    AI PROVIDERS         │    │      AEM DOCUMENT AUTHORING                   │   │
│   │                         │    │                                               │   │
│   │   ┌─────────────────┐   │    │   ┌───────────────┐    ┌─────────────────┐   │   │
│   │   │   Anthropic     │   │    │   │  admin.da.live│───▶│  Live Pages     │   │   │
│   │   │   Claude API    │   │    │   │  (Source API) │    │  (Published)    │   │   │
│   │   └─────────────────┘   │    │   └───────────────┘    └─────────────────┘   │   │
│   │                         │    │                                               │   │
│   │   ┌─────────────────┐   │    │   Authentication:                            │   │
│   │   │    Cerebras     │   │    │   - S2S Client Credentials                   │   │
│   │   │   Inference API │   │    │   - Adobe IMS JWT Tokens                     │   │
│   │   └─────────────────┘   │    │                                               │   │
│   │                         │    │   Content Storage:                            │   │
│   │                         │    │   - /source/{org}/{repo}/{path}.html         │   │
│   └─────────────────────────┘    └──────────────────────────────────────────────┘   │
│                                                                                      │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### Component Interaction Flow

```
┌────────────────────────────────────────────────────────────────────────────────────┐
│                              REQUEST FLOW                                           │
└────────────────────────────────────────────────────────────────────────────────────┘

  User Query                                                              Rendered Page
      │                                                                        ▲
      ▼                                                                        │
┌──────────┐   ┌─────────────┐   ┌───────────────┐   ┌──────────────┐   ┌──────────┐
│  Query   │──▶│  Intent     │──▶│    RAG        │──▶│   Content    │──▶│   SSE    │
│  Input   │   │Classification│  │  Retrieval    │   │  Generation  │   │ Streaming│
└──────────┘   └─────────────┘   └───────────────┘   └──────────────┘   └──────────┘
                Pattern-based     D1 + Vectorize      Cerebras 120B      EventSource
                (~10ms)           (parallel ~100ms)   + Claude Opus      (real-time)

                              ┌─────────────────┐
                              │ Session Context │
                              │ (Query history, │
                              │  user profile)  │
                              └────────┬────────┘
                                       │
                                       ▼
                              Personalized Recommendations
```

---

## Core Components

### Frontend (`/scripts/`)

| Component | File | Responsibility |
|-----------|------|----------------|
| **EDS Utilities** | `aem.js` | Block loading, decoration, image optimization, DOM manipulation |
| **Stream Renderer** | `stream-renderer.js` | SSE connection handling, progressive block rendering |
| **Delayed** | `delayed.js` | Lazy loading for non-critical resources |

### Blocks (`/blocks/`)

| Block | Purpose |
|-------|---------|
| **hero-search** | Main search interface with query input |
| **hero** | Hero banner with heading and imagery |
| **product-cards** | Product listings with price, features, images |
| **comparison-table** | Side-by-side product comparison |
| **verdict-card** | Expert recommendation card |
| **accordion** | Expandable FAQ sections |
| **carousel** | Image/content carousel |
| **video** | YouTube video embed |
| **category-cards** | Product category navigation |
| **analytics-dashboard** | Query analytics display |

### Workers (`/workers/`)

| Worker | URL | Purpose |
|--------|-----|---------|
| **generative-dyson-api** | `generative-dyson-api.workers.dev` | Main AI generation pipeline with Claude + Cerebras |

### Main Worker Architecture (`generative-dyson-api`)

```
workers/generative-dyson-api/src/
├── index.ts                 # HTTP routing, SSE stream creation
├── pipeline/
│   ├── orchestrator.ts      # Multi-stage pipeline coordinator
│   ├── classifier.ts        # Query intent classification
│   ├── retriever.ts         # D1 + Vectorize RAG retrieval
│   ├── generator.ts         # Content atom generation
│   └── renderer.ts          # HTML block rendering
├── ai-clients/
│   ├── model-factory.ts     # AI model abstraction (4 presets)
│   └── reasoning-engine.ts  # Claude integration
├── prompts/
│   ├── classification.ts    # Intent classification prompts
│   ├── content-atoms.ts     # Content generation prompts
│   └── layout-selection.ts  # Block layout prompts
├── lib/
│   ├── session.ts           # Session management
│   ├── tracking.ts          # Analytics tracking
│   └── da-client.ts         # Document Authoring API
└── types.ts                 # TypeScript type definitions
```

---

## Data Flow

### User Query Example

```
User Query: "What's the best vacuum for pet hair?"
     │
     ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│ STAGE 1: INTENT CLASSIFICATION (Pattern-based ~10ms)                             │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  Input:  "What's the best vacuum for pet hair?"                                 │
│                    │                                                             │
│                    ▼                                                             │
│            ┌────────────────────┐                                                │
│            │  classifier.ts     │                                                │
│            │  (Pattern matching)│                                                │
│            └──────────┬─────────┘                                                │
│                       │                                                          │
│                       ▼                                                          │
│  Output: {                                                                       │
│    "type": "product",                                                            │
│    "category": "vacuum",                                                         │
│    "confidence": 0.85,                                                           │
│    "isPetQuery": true,                                                           │
│    "keywords": ["vacuum", "pet", "hair"],                                        │
│    "ragFilters": { "collections": ["products", "faqs", "videos"], "topK": 8 }   │
│  }                                                                               │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
     │
     ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│ STAGE 2: RAG RETRIEVAL (Parallel ~100ms)                                         │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  Parallel queries:                                                               │
│                                                                                  │
│   ┌─────────────────┐   ┌─────────────────┐   ┌─────────────────┐              │
│   │    D1 Query     │   │    Vectorize    │   │    Vectorize    │              │
│   │   (Products)    │   │     (FAQs)      │   │    (Guides)     │              │
│   └────────┬────────┘   └────────┬────────┘   └────────┬────────┘              │
│            │                     │                     │                         │
│            ▼                     ▼                     ▼                         │
│   V15 Detect, Gen5       "How to remove..."    "Pet cleaning..."                │
│   (filtered by pet       (semantic match)      (semantic match)                 │
│    feature tags)                                                                 │
│                                                                                  │
│  Output: {                                                                       │
│    "products": [V15 Detect, Gen5 Detect, Outsize+],                             │
│    "faqs": [...pet hair removal FAQs...],                                        │
│    "guides": [...pet cleaning guides...],                                        │
│    "videos": [...how-to videos...]                                               │
│  }                                                                               │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
     │
     ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│ STAGE 3: CONTENT GENERATION (Cerebras 120B ~1-2s)                                │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  Input:  Query + Classification + RAG Context + Session Context                 │
│                    │                                                             │
│                    ▼                                                             │
│            ┌───────────────────┐                                                 │
│            │   Cerebras 120B   │                                                 │
│            │   (gpt-oss-120b)  │                                                 │
│            └─────────┬─────────┘                                                 │
│                      │                                                           │
│                      ▼                                                           │
│  Output: {                                                                       │
│    "title": "Best Dyson Vacuum for Pet Hair",                                   │
│    "description": "Expert recommendations for pet owners...",                    │
│    "slug": "best-vacuum-pet-hair",                                               │
│    "atoms": [                                                                    │
│      { "type": "hero", "content": {...} },                                       │
│      { "type": "product_card", "content": {...} },                               │
│      { "type": "feature_list", "content": {...} },                               │
│      { "type": "faq_list", "content": {...} },                                   │
│      { "type": "verdict", "content": {...} },                                    │
│      { "type": "cta", "content": {...} }                                         │
│    ]                                                                             │
│  }                                                                               │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
     │
     ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│ STAGE 4: BLOCK RENDERING (Local ~50ms)                                           │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  For each content atom:                                                          │
│                                                                                  │
│   ┌───────────┐   ┌───────────────┐   ┌──────────────┐   ┌─────────────┐        │
│   │   Hero    │   │ Product Cards │   │  Feature List│   │    FAQ      │        │
│   │           │   │               │   │              │   │             │        │
│   │ renderer  │   │   renderer    │   │   renderer   │   │  renderer   │        │
│   └─────┬─────┘   └───────┬───────┘   └──────┬───────┘   └──────┬──────┘        │
│         │                 │                  │                  │               │
│         ▼                 ▼                  ▼                  ▼               │
│      HTML #1           HTML #2            HTML #3            HTML #4            │
│                                                                                  │
│  Product images sourced from static Dyson CDN                                   │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
     │
     ▼ SSE Events
┌─────────────────────────────────────────────────────────────────────────────────┐
│ STAGE 5: SSE STREAMING                                                           │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  event: progress                                                                 │
│  data: {"step": "classification", "message": "Analyzing your query..."}         │
│                                                                                  │
│  event: classification                                                           │
│  data: {"type": "product", "category": "vacuum", "confidence": 0.85}            │
│                                                                                  │
│  event: retrieval                                                                │
│  data: {"products": 3, "faqs": 5, "guides": 2, "videos": 1}                     │
│                                                                                  │
│  event: block                                                                    │
│  data: {"index": 0, "type": "hero", "html": "<div class='hero'>...</div>"}      │
│                                                                                  │
│  event: block                                                                    │
│  data: {"index": 1, "type": "product_card", "html": "...", "sectionStyle": ""}  │
│                                                                                  │
│  event: complete                                                                 │
│  data: {"success": true, "totalBlocks": 6, "title": "...", "slug": "..."}       │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### Persistence Flow

```
Generated Page                 generative-dyson-api            Document Authoring
      │                               │                               │
      │  POST /api/persist            │                               │
      │  {title, blocks, slug}        │                               │
      │──────────────────────────────▶│                               │
      │                               │                               │
      │                               │  1. Get/refresh S2S token     │
      │                               │─────────────────────────────▶│
      │                               │◀─────────────────────────────│
      │                               │                               │
      │                               │  2. PUT /source/{org}/{repo}/ │
      │                               │     {category}/{slug}.html    │
      │                               │─────────────────────────────▶│
      │                               │                               │
      │                               │  3. Return preview/live URLs  │
      │                               │◀─────────────────────────────│
      │                               │                               │
      │  {previewUrl, liveUrl}        │                               │
      │◀──────────────────────────────│                               │
```

---

## Technologies

### Platform & Infrastructure

| Technology | Purpose |
|------------|---------|
| **AEM Edge Delivery Services** | Lightweight decoupling from AEM, block-based architecture |
| **Cloudflare Workers** | Serverless compute at the edge (TypeScript) |
| **Cloudflare KV** | Session persistence, cache storage |
| **Cloudflare Vectorize** | Vector database for semantic RAG search |
| **Cloudflare Workers AI** | BGE embedding generation |
| **Cloudflare D1** | SQLite database for products, FAQs, guides |
| **Cloudflare R2** | Object storage for images |

### AI/ML Services

| Service | Model | Use Case | Latency |
|---------|-------|----------|---------|
| **Anthropic** | Claude Opus 4.5 | Deep reasoning, complex decisions | ~2-4s |
| **Anthropic** | Claude Sonnet 4.5 | Fast reasoning (optional preset) | ~1-2s |
| **Cerebras** | GPT-OSS 120B | Content generation | ~1-2s |
| **Cloudflare** | BGE Base EN v1.5 | Embedding generation | ~50ms |

### Model Presets

```typescript
// Configured in model-factory.ts
const presets = {
  production: {
    reasoning: "claude-opus-4-5-20251101",    // Highest quality reasoning
    content: "cerebras/gpt-oss-120b",         // Fast content generation
    classification: "cerebras/gpt-oss-120b",  // Fast classification
    validation: "cerebras/gpt-oss-120b"       // Fast validation
  },
  fast: {
    reasoning: "claude-sonnet-4-5-20250929",  // 2x faster reasoning
    content: "cerebras/gpt-oss-120b",
    classification: "cerebras/gpt-oss-120b",
    validation: "cerebras/gpt-oss-120b"
  },
  "all-cerebras": {
    reasoning: "cerebras/gpt-oss-120b",       // Cost optimized
    content: "cerebras/gpt-oss-120b",
    classification: "cerebras/gpt-oss-120b",
    validation: "cerebras/gpt-oss-120b"
  },
  legacy: {
    reasoning: "claude-sonnet-4-5-20250929",  // Anthropic-only fallback
    content: "claude-sonnet-4-5-20250929",
    classification: "claude-sonnet-4-5-20250929",
    validation: "claude-sonnet-4-5-20250929"
  }
};
```

### Development Tools

| Tool | Purpose |
|------|---------|
| **Wrangler** | Cloudflare Workers CLI |
| **TypeScript** | Type safety in workers |
| **ESLint/Stylelint** | Code quality |
| **AEM CLI (`aem up`)** | Local development server |

---

## AI Pipeline

### Intent Classification

The classifier uses pattern-based matching optimized for Dyson product queries:

**Query Types:**
- `product` - Product recommendations
- `comparison` - Side-by-side comparisons
- `support` - Troubleshooting and help
- `accessory` - Attachments and accessories
- `guide` - How-to and cleaning guides
- `commercial` - Business/professional queries
- `general` - General information

**Product Categories:**
- `vacuum` - All vacuum cleaners
- `air` - Air treatment (purifiers, fans, heaters)
- `hair` - Hair care (dryers, stylers)
- `lighting` - Task lights
- `accessory` - Filters, attachments

**Special Context Detection:**
- Accessibility queries (arthritis, lightweight, ergonomic)
- Allergy/asthma queries (HEPA, filtration, allergens)
- Pet owner queries (pet hair, fur, dander)
- Budget constraints (price limits)

### Content Generation

The generator uses Cerebras 120B for fast, high-quality content:

**Content Atom Types (14 types):**
| Atom Type | Purpose |
|-----------|---------|
| `hero` | Page hero with heading and imagery |
| `heading` | Section headings |
| `product_card` | Product listings |
| `product_comparison` | Side-by-side comparison table |
| `feature_list` | Feature highlights |
| `specs_table` | Technical specifications |
| `cleaning_guide` | Step-by-step guides |
| `troubleshooting` | Problem-solution pairs |
| `faq_list` | Frequently asked questions |
| `video_embed` | YouTube video embed |
| `verdict` | Expert recommendation |
| `cta` | Call to action buttons |
| `text_block` | Body text paragraphs |

### RAG Retrieval

Parallel retrieval from multiple sources:

**D1 Database Tables:**
- `products` - Product catalog with features, specs, pricing
- `product_images` - Product imagery URLs
- `cleaning_guides` - Step-by-step cleaning guides
- `faqs` - Frequently asked questions
- `videos` - Video content metadata
- `accessories` - Attachments and accessories
- `support_articles` - Troubleshooting content
- `rag_chunks` - Pre-chunked content for embedding

**Vectorize Index:**
- Semantic search across all content types
- Filtered by content type prefix (p:, g:, f:, s:, r:)
- BGE Base EN v1.5 embeddings

---

## Block System

### Block Categories (15 Total)

| Category | Count | Examples |
|----------|-------|----------|
| **Search** | 1 | `hero-search` |
| **Layout** | 4 | `hero`, `columns`, `cards`, `carousel` |
| **Products** | 3 | `product-cards`, `comparison-table`, `verdict-card` |
| **Content** | 3 | `accordion`, `video`, `fragment` |
| **Navigation** | 2 | `header`, `footer` |
| **Analytics** | 1 | `analytics-dashboard` |
| **Categories** | 1 | `category-cards` |

**Total: 15 blocks** (1+4+3+3+2+1+1 = 15)

### Block Structure

```
blocks/{block-name}/
├── {block-name}.js    # Decorator function
└── {block-name}.css   # Block styles
```

### Decorator Pattern

```javascript
// blocks/product-cards/product-cards.js
export default function decorate(block) {
  const rows = [...block.children];

  // Transform DA table structure to presentational HTML
  block.innerHTML = `
    <div class="product-cards-container">
      ${rows.map(row => `
        <div class="product-card">
          <img src="${row.querySelector('img')?.src}" alt="...">
          <h3>${row.querySelector('h3')?.textContent}</h3>
          <p class="price">${row.querySelector('.price')?.textContent}</p>
          <a href="..." class="cta">Learn More</a>
        </div>
      `).join('')}
    </div>
  `;
}
```

### Dyson Design Language

All blocks follow Dyson's design system:
- **Colors**: Black (#000), White (#fff), Dyson Gray (#424242)
- **Typography**: Jost font family, clean sans-serif
- **Spacing**: Consistent 16px/24px/32px grid
- **Imagery**: Product images on clean backgrounds

---

## Persistence Layer

### Document Authoring Integration

The system persists generated pages to AEM Document Authoring:

**Base URL:** `https://admin.da.live`

**Authentication:** Service-to-Service (S2S)
- Client ID + Client Secret
- JWT token exchange via Adobe IMS
- Automatic token refresh on 401

**Endpoints:**
- `PUT /source/{org}/{repo}/{path}.html` - Create/update page
- `PUT` for media - Upload images alongside pages

### Path Generation

Pages are auto-categorized based on intent:

```
Intent: product
Query: "best vacuum for pet hair"
     │
     ▼
Path: /products/best-vacuum-pet-hair.html
```

Categories: `products`, `guides`, `support`, `comparisons`

---

## Key Design Decisions

1. **SSE over WebSockets**: Server-Sent Events provide simpler unidirectional streaming with automatic reconnection, ideal for progressive page rendering.

2. **Pattern-Based Classification**: Fast (~10ms) local classification enables immediate pipeline start while maintaining high accuracy for Dyson-specific queries. Can be upgraded to Cerebras 8B for AI-powered classification.

3. **Parallel RAG Retrieval**: D1 and Vectorize queries run concurrently, reducing total retrieval time from O(n) to O(1).

4. **Cerebras for Content**: Using Cerebras 120B for content generation provides fast inference (~1-2s) while maintaining quality comparable to larger models.

5. **Claude for Complex Reasoning**: Claude Opus 4.5 reserved for complex multi-step reasoning tasks where quality is paramount.

6. **Static Product Images**: Product images sourced from Dyson CDN rather than AI-generated, ensuring brand consistency and accuracy.

7. **Block-Based Architecture**: EDS blocks provide reusable, composable UI components that work identically for authored and AI-generated content.

8. **Session Context**: Query history enables personalized recommendations and conversational follow-ups.

---

## Environment Configuration

### Required Secrets

```bash
# AI Providers (Cerebras + Claude only)
ANTHROPIC_API_KEY=sk-ant-...
CEREBRAS_API_KEY=csk-...

# Document Authoring
DA_CLIENT_ID=...
DA_CLIENT_SECRET=...
DA_ORG=...
DA_REPO=...
```

### Wrangler Configuration

```toml
[vars]
MODEL_PRESET = "production"
DA_ORG = "ffroese"
DA_REPO = "generative-dyson"

[[kv_namespaces]]
binding = "CACHE"

[[kv_namespaces]]
binding = "ANALYTICS"

[[vectorize]]
binding = "VECTORIZE"
index_name = "dyson-content"

[[d1_databases]]
binding = "DB"
database_name = "dyson-products"

[[r2_buckets]]
binding = "IMAGES"
bucket_name = "dyson-images"

[ai]
binding = "AI"
```

---

## User Query Examples

| Query | Classification | Key Features |
|-------|----------------|--------------|
| "What's the best vacuum for pet hair?" | product/vacuum | Pet query, product recommendations |
| "Compare V15 vs Gen5 Detect" | comparison/vacuum | Side-by-side comparison |
| "My Dyson won't turn on" | support/vacuum | Troubleshooting flow |
| "How to clean my purifier filter" | guide/air | Step-by-step instructions |
| "Show me cordless vacuums under £400" | product/vacuum | Budget constraint |
| "Best air purifier for allergies" | product/air | Allergy context |
| "Lightweight vacuum for arthritis" | product/vacuum | Accessibility context |
