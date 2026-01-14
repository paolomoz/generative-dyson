# Generative Dyson - Implementation Plan

## Goal

Build a generative website for dyson.com using the same architecture as pagepoof (Vitamix), adapting for Dyson's product categories, brand voice, and content structure.

## Overview

This plan adapts the pagepoof generative website architecture to Dyson, enabling:
- AI-powered query understanding and page generation
- Multi-model pipeline (Claude Opus 4.5 + Gemini + GPT-4o)
- Product database with official images (not generated)
- Imagen 3 for lifestyle/hero images (non-product)
- Multi-agent self-improvement system
- Shareable URLs via Document Authoring persistence

---

## Dyson-Specific Adaptations

### Product Categories (vs Vitamix blenders only)

| Category | Products | Key Specs |
|----------|----------|-----------|
| **Vacuums** | V15, V12, V11, V8, Gen5detect, Outsize | Suction (AW), runtime (min), bin size, weight |
| **Air Treatment** | Purifier, Humidifier, Hot+Cool, Big+Quiet | CADR, HEPA grade, coverage (sq ft), noise (dB) |
| **Hair Care** | Supersonic, Airwrap, Corrale, Airstrait | Temp settings, attachments, heat damage prevention |
| **Lighting** | Lightcycle Morph, Solarcycle | Lux, color temp range, lifespan |
| **Accessories** | Filters, attachments, batteries, stands | Compatibility, replacement cycle |

### Query Classification Types

| Type | Example Queries | Response Focus |
|------|-----------------|----------------|
| `product` | "best vacuum for pet hair" | Product comparison, recommendations |
| `comparison` | "V15 vs V12 differences" | Side-by-side specs table |
| `support` | "vacuum not charging" | Troubleshooting, contact info |
| `accessory` | "what attachments for V15" | Compatible accessories |
| `recipe` → `guide` | "how to clean mattress" | Cleaning guides, tips (like Vitamix recipes) |
| `commercial` | "vacuums for hotel cleaning" | Commercial product line |
| `general` | "is Dyson worth it" | Value proposition, warranty |

### Pattern Keywords for Classification

```typescript
// Vacuum-specific
const VACUUM_PATTERNS = [
  'suction', 'cordless', 'battery', 'runtime', 'bin', 'pet hair',
  'carpet', 'hardwood', 'allergen', 'HEPA', 'dustbin', 'motorbar'
];

// Air treatment-specific
const AIR_PATTERNS = [
  'purifier', 'air quality', 'HEPA', 'PM2.5', 'VOC', 'allergy',
  'asthma', 'pollen', 'humidity', 'heating', 'cooling', 'fan'
];

// Hair care-specific
const HAIR_PATTERNS = [
  'hair dryer', 'styling', 'curls', 'straightener', 'heat damage',
  'attachments', 'diffuser', 'concentrator', 'airwrap', 'supersonic'
];

// Accessibility (same as Vitamix)
const ACCESSIBILITY_PATTERNS = [
  'arthritis', 'grip', 'lightweight', 'easy to use', 'senior',
  'mobility', 'weight', 'heavy', 'maneuver'
];

// Budget (same as Vitamix)
const BUDGET_PATTERNS = [
  /\$\d+/, 'budget', 'affordable', 'cheap', 'worth it', 'refurbished'
];
```

---

## Dyson Design System

### Color Palette (adapted from Dyson brand)

Dyson uses a minimalist black/white aesthetic with bold product accent colors.

```css
/* styles/colors.css */
:root {
  /* Neutrals */
  --color-white: #ffffff;
  --color-black: #000000;
  --color-gray-100: #fafafa;
  --color-gray-200: #f5f5f5;
  --color-gray-300: #eeeeee;
  --color-gray-400: #e0e0e0;
  --color-gray-500: #bdbdbd;
  --color-gray-600: #757575;
  --color-gray-700: #616161;
  --color-gray-800: #424242;
  --color-gray-900: #212121;

  /* Dyson Brand Colors */
  --color-dyson-purple: #7b00ff;      /* Primary accent - technology/innovation */
  --color-dyson-orange: #ff6900;      /* Secondary accent - energy/power */
  --color-dyson-magenta: #e6007e;     /* Hair care accent */
  --color-dyson-silver: #c0c0c0;      /* Premium metallic */
  --color-dyson-copper: #b87333;      /* Premium accent */

  /* Functional Colors */
  --color-success: #22c55e;
  --color-warning: #f59e0b;
  --color-error: #ef4444;
  --color-info: #3b82f6;

  /* Shadows */
  --shadow-100: rgba(0 0 0 / 5%);
  --shadow-200: rgba(0 0 0 / 10%);
  --shadow-300: rgba(0 0 0 / 20%);
  --shadow-400: rgba(0 0 0 / 40%);

  /* Overlays */
  --overlay-light: rgba(255 255 255 / 90%);
  --overlay-dark: rgba(0 0 0 / 60%);
}
```

### Brand Color Mapping

```css
/* styles/styles.css - Map brand colors to semantic roles */
:root {
  /* Primary brand mapping */
  --color-brand-primary: var(--color-black);
  --color-brand-secondary: var(--color-dyson-purple);
  --color-brand-accent: var(--color-dyson-orange);

  /* Text colors */
  --color-text-primary: var(--color-black);
  --color-text-secondary: var(--color-gray-600);
  --color-text-inverse: var(--color-white);
  --color-text-link: var(--color-black);
  --color-text-link-hover: var(--color-dyson-purple);

  /* Background layers */
  --layer-base: var(--color-white);
  --layer-elevated: var(--color-gray-100);
  --layer-depth: var(--color-gray-200);

  /* Interactive elements */
  --color-cta-background: var(--color-black);
  --color-cta-text: var(--color-white);
  --color-cta-hover: var(--color-gray-800);
  --color-cta-secondary-background: transparent;
  --color-cta-secondary-border: var(--color-black);
  --color-cta-secondary-text: var(--color-black);

  /* Borders */
  --color-border: var(--color-gray-300);
  --color-border-hover: var(--color-black);
}
```

### Typography System

```css
/* styles/fonts.css */
@import url('https://fonts.googleapis.com/css2?family=Jost:wght@300;400;500;600;700&display=swap');

:root {
  /* Font families */
  --font-family-body: 'Jost', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --font-family-heading: 'Jost', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;

  /* Font weights */
  --font-weight-light: 300;
  --font-weight-regular: 400;
  --font-weight-medium: 500;
  --font-weight-semibold: 600;
  --font-weight-bold: 700;

  /* Font size scale */
  --font-size-xs: 12px;
  --font-size-sm: 14px;
  --font-size-base: 16px;
  --font-size-lg: 18px;
  --font-size-xl: 20px;
  --font-size-2xl: 24px;
  --font-size-3xl: 30px;
  --font-size-4xl: 36px;
  --font-size-5xl: 48px;
  --font-size-6xl: 60px;
  --font-size-7xl: 72px;

  /* Line heights */
  --line-height-tight: 1.1;
  --line-height-snug: 1.25;
  --line-height-normal: 1.5;
  --line-height-relaxed: 1.625;

  /* Letter spacing */
  --letter-spacing-tight: -0.025em;
  --letter-spacing-normal: 0;
  --letter-spacing-wide: 0.025em;
  --letter-spacing-wider: 0.05em;
  --letter-spacing-widest: 0.1em;
}
```

### Spacing & Layout System

```css
/* styles/containers.css */
:root {
  /* Spacing scale */
  --spacing-0: 0;
  --spacing-1: 4px;
  --spacing-2: 8px;
  --spacing-3: 12px;
  --spacing-4: 16px;
  --spacing-5: 20px;
  --spacing-6: 24px;
  --spacing-8: 32px;
  --spacing-10: 40px;
  --spacing-12: 48px;
  --spacing-16: 64px;
  --spacing-20: 80px;
  --spacing-24: 96px;

  /* Semantic spacing */
  --spacing-xs: var(--spacing-1);
  --spacing-sm: var(--spacing-2);
  --spacing-md: var(--spacing-4);
  --spacing-lg: var(--spacing-6);
  --spacing-xl: var(--spacing-8);
  --spacing-2xl: var(--spacing-12);
  --spacing-3xl: var(--spacing-16);

  /* Layout */
  --site-width: 1440px;
  --content-width: 1200px;
  --header-height: 72px;
  --horizontal-spacing: 24px;

  /* Border radius */
  --radius-none: 0;
  --radius-sm: 2px;
  --radius-md: 4px;
  --radius-lg: 8px;
  --radius-xl: 12px;
  --radius-full: 9999px;

  /* Borders */
  --border-width-sm: 1px;
  --border-width-md: 2px;
}

@media (min-width: 768px) {
  :root {
    --horizontal-spacing: 40px;
  }
}

@media (min-width: 1024px) {
  :root {
    --horizontal-spacing: 64px;
    --header-height: 80px;
  }
}
```

### Block Styling Patterns (Dyson-adapted)

#### Hero Block
```css
/* Dyson hero: Full-width, minimal, product-focused */
.hero {
  position: relative;
  min-height: 80vh;
  display: flex;
  align-items: center;
  background: var(--color-gray-100);
}

.hero.dark {
  background: var(--color-black);
  color: var(--color-white);
}

.hero h1 {
  font-size: var(--font-size-5xl);
  font-weight: var(--font-weight-light);
  letter-spacing: var(--letter-spacing-tight);
  line-height: var(--line-height-tight);
}

@media (min-width: 1024px) {
  .hero h1 {
    font-size: var(--font-size-7xl);
  }
}
```

#### Product Cards Block
```css
/* Dyson product cards: Clean, minimal, focus on product */
.product-cards {
  display: grid;
  gap: var(--spacing-8);
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
}

.product-card {
  background: var(--color-white);
  border: 1px solid var(--color-border);
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.product-card:hover {
  border-color: var(--color-black);
  box-shadow: 0 4px 20px var(--shadow-200);
}

.product-card-image {
  aspect-ratio: 1/1;
  background: var(--color-gray-100);
  padding: var(--spacing-6);
}

.product-card-info {
  padding: var(--spacing-6);
}

.product-card-name {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-medium);
  margin-bottom: var(--spacing-2);
}

.product-card-price {
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
}
```

#### Comparison Table Block
```css
/* Dyson comparison: Clean table with feature highlights */
.comparison-table {
  max-width: var(--content-width);
  margin: 0 auto;
  overflow-x: auto;
}

.comparison-table th {
  background: var(--color-gray-100);
  font-weight: var(--font-weight-medium);
  padding: var(--spacing-4) var(--spacing-6);
  text-align: left;
  border-bottom: 2px solid var(--color-black);
}

.comparison-table td {
  padding: var(--spacing-4) var(--spacing-6);
  border-bottom: 1px solid var(--color-border);
}

.comparison-table .winner {
  background: rgba(123, 0, 255, 0.05);  /* Light purple tint */
  position: relative;
}

.comparison-table .winner::before {
  content: 'Best';
  position: absolute;
  top: var(--spacing-2);
  right: var(--spacing-2);
  background: var(--color-dyson-purple);
  color: var(--color-white);
  padding: 2px 8px;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  text-transform: uppercase;
}
```

#### Verdict Card Block
```css
/* Dyson verdict: Recommendation summary */
.verdict-card {
  background: var(--color-white);
  border: 2px solid var(--color-black);
  padding: var(--spacing-8);
  max-width: 800px;
  margin: 0 auto;
}

.verdict-card-header {
  display: flex;
  align-items: center;
  gap: var(--spacing-4);
  margin-bottom: var(--spacing-6);
}

.verdict-card-icon {
  width: 48px;
  height: 48px;
  background: var(--color-dyson-purple);
  border-radius: var(--radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-white);
}

.verdict-card-title {
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-semibold);
}

.verdict-card-recommendation {
  font-size: var(--font-size-lg);
  line-height: var(--line-height-relaxed);
}

.verdict-card-product {
  display: flex;
  align-items: center;
  gap: var(--spacing-4);
  padding: var(--spacing-4);
  background: var(--color-gray-100);
  margin-top: var(--spacing-4);
}
```

#### Button Styles (Dyson aesthetic)
```css
/* Primary CTA - Solid black */
.button, button[type="submit"] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: var(--spacing-4) var(--spacing-8);
  background: var(--color-cta-background);
  color: var(--color-cta-text);
  font-family: var(--font-family-body);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  text-transform: uppercase;
  letter-spacing: var(--letter-spacing-wider);
  border: none;
  cursor: pointer;
  transition: background 0.2s ease;
}

.button:hover {
  background: var(--color-cta-hover);
}

/* Secondary CTA - Outlined */
.button.secondary {
  background: var(--color-cta-secondary-background);
  color: var(--color-cta-secondary-text);
  border: var(--border-width-md) solid var(--color-cta-secondary-border);
}

.button.secondary:hover {
  background: var(--color-black);
  color: var(--color-white);
}

/* Accent CTA - Purple */
.button.accent {
  background: var(--color-dyson-purple);
}

.button.accent:hover {
  background: #6600cc;
}
```

### Section Theming

```css
/* Light section (default) */
.section {
  padding: var(--spacing-16) 0;
}

.section > div {
  max-width: var(--site-width);
  margin: 0 auto;
  padding: 0 var(--horizontal-spacing);
}

/* Dark section */
.section.dark {
  background: var(--color-black);
  color: var(--color-white);
}

.section.dark .button.secondary {
  border-color: var(--color-white);
  color: var(--color-white);
}

.section.dark .button.secondary:hover {
  background: var(--color-white);
  color: var(--color-black);
}

/* Gray section */
.section.light {
  background: var(--color-gray-100);
}

/* Accent section */
.section.accent {
  background: var(--color-dyson-purple);
  color: var(--color-white);
}
```

### Responsive Breakpoints

```css
/* Mobile first approach */
/* sm: 640px - Small tablets */
/* md: 768px - Tablets */
/* lg: 1024px - Desktop */
/* xl: 1280px - Wide desktop */
/* 2xl: 1536px - Extra wide */

@media (min-width: 640px) { /* sm */ }
@media (min-width: 768px) { /* md */ }
@media (min-width: 1024px) { /* lg */ }
@media (min-width: 1280px) { /* xl */ }
```

---

## EDS Block Skills Reference

Use these Claude Code skills during development:

### Block Development Skills
| Skill | When to Use |
|-------|-------------|
| `/block-inventory` | Before creating blocks - survey existing blocks |
| `/block-collection-and-party` | Find reference implementations |
| `/building-blocks` | Create or modify EDS blocks |
| `/content-modeling` | Design block content structure for DA |
| `/testing-blocks` | Run tests after changes |

### Content & Import Skills
| Skill | When to Use |
|-------|-------------|
| `/scrape-webpage` | Extract content from dyson.co.uk |
| `/identify-page-structure` | Analyze page sections |
| `/generate-import-html` | Create EDS-compatible HTML |
| `/preview-import` | Verify imported content |

### Documentation Skills
| Skill | When to Use |
|-------|-------------|
| `/docs-search` | Find EDS documentation |
| `/content-driven-development` | Apply CDD process |

---

## Project Structure

```
generative-dyson/
├── blocks/                          # EDS blocks (extend from boilerplate)
│   ├── header/                      # Modified: add query input
│   ├── footer/                      # From Dyson styling
│   ├── hero/                        # Enhanced for generative
│   ├── cards/                       # Product cards
│   ├── columns/                     # Existing
│   ├── fragment/                    # Existing
│   ├── accordion/                   # NEW: FAQ display
│   ├── carousel/                    # NEW: Product gallery
│   ├── comparison-table/            # NEW: Side-by-side specs
│   ├── product-cards/               # NEW: Product listings
│   ├── product-detail/              # NEW: PDP-style block
│   ├── specs-table/                 # NEW: Technical specifications
│   ├── video/                       # NEW: YouTube embeds
│   ├── cleaning-guide/              # NEW: How-to guides (like recipes)
│   ├── troubleshooting/             # NEW: Support content
│   └── verdict-card/                # NEW: Recommendation summary
├── scripts/
│   ├── aem.js                       # Existing EDS core
│   ├── scripts.js                   # Existing, extend
│   ├── delayed.js                   # Existing stub
│   └── generative.js                # NEW: SSE client, streaming
├── styles/
│   ├── styles.css                   # Existing, extend for Dyson brand
│   ├── fonts.css                    # Update for Dyson fonts
│   ├── lazy-styles.css              # Existing
│   └── generative.css               # NEW: AI-generated content styles
├── workers/
│   ├── generative-dyson-api/        # NEW: Main generation worker
│   │   └── src/
│   │       ├── index.ts
│   │       ├── routes/
│   │       │   ├── stream.ts        # SSE generation
│   │       │   ├── persist.ts       # DA persistence
│   │       │   └── images.ts        # R2 image serving
│   │       ├── pipeline/
│   │       │   ├── orchestrator.ts
│   │       │   ├── classifier.ts    # Query classification
│   │       │   ├── retriever.ts     # RAG + DB retrieval
│   │       │   ├── generator.ts     # Content atoms
│   │       │   └── renderer.ts      # Block HTML rendering
│   │       ├── ai-clients/
│   │       │   ├── claude.ts
│   │       │   ├── gemini.ts
│   │       │   ├── openai.ts
│   │       │   └── imagen.ts
│   │       └── prompts/
│   │           ├── classification.ts
│   │           ├── content-atoms.ts
│   │           ├── layout-selection.ts
│   │           └── image.ts
│   └── generative-dyson-analytics/  # NEW: Self-improvement worker
│       └── src/
│           ├── index.ts
│           ├── handlers/
│           └── agents/
├── icons/                           # Dyson icons/logos
├── content/                         # Static content seeds
│   ├── products.json
│   ├── accessories.json
│   └── guides.json
└── scripts/                         # Data seeding scripts
    ├── seed-products.js
    ├── seed-images.js
    ├── seed-videos.js
    └── seed-guides.js
```

---

## Database Schema (D1)

### Products Table
```sql
CREATE TABLE products (
  sku TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,        -- 'vacuum', 'air', 'hair', 'lighting'
  subcategory TEXT,              -- 'cordless', 'robot', 'purifier', etc.
  series TEXT,                   -- 'V15', 'Gen5', 'Supersonic', etc.
  model TEXT,
  price REAL,
  regular_price REAL,
  description TEXT,
  features TEXT,                 -- JSON array
  feature_tags TEXT,             -- Searchable tags: 'pet-hair,lightweight,quiet'
  specs TEXT,                    -- JSON object
  warranty_years INTEGER,
  in_stock BOOLEAN,
  product_line TEXT DEFAULT 'consumer',  -- 'consumer', 'commercial'
  url TEXT
);
```

### Product Specifications Table
```sql
CREATE TABLE product_specs (
  sku TEXT PRIMARY KEY REFERENCES products(sku),
  -- Vacuum specs
  suction_aw INTEGER,            -- Air watts
  runtime_minutes INTEGER,
  runtime_eco_minutes INTEGER,
  bin_capacity_liters REAL,
  weight_kg REAL,
  filtration TEXT,               -- 'Whole-machine HEPA'
  cleaner_head TEXT,             -- 'Motorbar, Fluffy, etc.'
  -- Air specs
  cadr_m3h INTEGER,
  coverage_sqft INTEGER,
  hepa_grade TEXT,
  noise_db REAL,
  -- Hair specs
  heat_settings INTEGER,
  speed_settings INTEGER,
  attachments_included TEXT,     -- JSON array
  -- Common
  dimensions TEXT,
  cord_length_m REAL,
  color_options TEXT             -- JSON array
);
```

### Product Images Table
```sql
CREATE TABLE product_images (
  id INTEGER PRIMARY KEY,
  sku TEXT REFERENCES products(sku),
  image_url TEXT NOT NULL,
  image_type TEXT,               -- 'hero', 'gallery', 'lifestyle', 'detail', 'exploded'
  alt_text TEXT,
  sort_order INTEGER
);
```

### Accessories Table
```sql
CREATE TABLE accessories (
  sku TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT,                 -- 'filter', 'attachment', 'battery', 'stand'
  price REAL,
  compatible_products TEXT,      -- JSON array of product SKUs
  replacement_cycle_months INTEGER,
  image_url TEXT
);
```

### Videos Table
```sql
CREATE TABLE videos (
  id TEXT PRIMARY KEY,           -- YouTube video ID
  title TEXT NOT NULL,
  description TEXT,
  thumbnail_url TEXT,
  duration_seconds INTEGER,
  published_at TEXT,
  categories TEXT,               -- JSON: ['how-to', 'product', 'comparison', 'unboxing']
  products_mentioned TEXT,       -- JSON array of SKUs
  embedding BLOB
);
```

### Cleaning Guides Table (like Vitamix recipes)
```sql
CREATE TABLE cleaning_guides (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  surface_type TEXT,             -- 'carpet', 'hardwood', 'upholstery', 'mattress'
  difficulty TEXT,               -- 'easy', 'medium', 'thorough'
  time_minutes INTEGER,
  products_recommended TEXT,     -- JSON array of SKUs
  steps TEXT,                    -- JSON array of step objects
  tips TEXT,
  embedding BLOB
);
```

### FAQs Table
```sql
CREATE TABLE faqs (
  id INTEGER PRIMARY KEY,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  category TEXT,                 -- 'warranty', 'troubleshooting', 'maintenance', 'purchase'
  topic_tags TEXT,               -- 'battery,charging,runtime'
  products_related TEXT,         -- JSON array of SKUs
  embedding BLOB
);
```

### Comparison Features Table
```sql
CREATE TABLE comparison_features (
  category TEXT NOT NULL,        -- 'vacuum', 'air', 'hair'
  feature_name TEXT NOT NULL,
  feature_description TEXT,
  unit TEXT,                     -- 'AW', 'min', 'dB', etc.
  sort_order INTEGER,
  PRIMARY KEY (category, feature_name)
);
```

---

## Model Strategy (Quality-Optimized)

| Task | Model | Rationale |
|------|-------|-----------|
| Query Classification | Claude Opus 4.5 | Best intent understanding |
| Content Atoms | Claude Opus 4.5 | Highest quality content |
| Layout Selection | Gemini 1.5 Pro | Cross-model validation |
| Content Validation | GPT-4o | Cross-model validation |
| Image Generation | Imagen 3 | Best image quality (non-product only) |
| Self-Improvement | Claude + Gemini + GPT-4o | Multi-perspective analysis |
| Synthesis | Claude Opus 4.5 | Best reasoning for synthesis |

---

## Data Flow

```
USER QUERY ("best vacuum for pet hair under $600")
    │
    ▼
┌─────────────────────┐
│ 1. CLASSIFICATION   │  Claude Opus 4.5
│  → type: product    │  → category: vacuum
│  → budget: $600     │  → keywords: [pet, hair]
└─────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────────────────────────┐
│ 2. DATA RETRIEVAL (parallel)                                    │
│  ├── RAG: Vectorize → relevant content, guides, FAQs            │
│  ├── Products: D1 → vacuums with 'pet-hair' tag, price <= $600  │
│  ├── Product Images: D1 → official high-fidelity images         │
│  ├── Accessories: D1 → pet grooming attachments                 │
│  └── Videos: Vectorize → pet hair cleaning demos                │
└─────────────────────────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────┐
│ 3. CONTENT ATOMS    │  Claude Opus 4.5
│  - heading          │  - comparison (products)
│  - feature_set      │  - recommendation
│  - product_detail   │  - faq_set
└─────────────────────┘
    │
    ▼
┌─────────────────────┐
│ 4. LAYOUT SELECTION │  Gemini 1.5 Pro (cross-model)
│  [hero, comparison- │
│   table, product-   │
│   cards, accordion] │
└─────────────────────┘
    │
    ▼
┌─────────────────────┐
│ 5. VALIDATION       │  GPT-4o (cross-model)
└─────────────────────┘
    │
    ▼
┌─────────────────────┐
│ 6. BLOCK RENDERING  │  Template engine → EDS HTML
└─────────────────────┘
    │
    ├───────────────────────┐
    ▼                       ▼
┌─────────────────┐   ┌─────────────────┐
│ SSE STREAMING   │   │ IMAGEN 3        │  (parallel)
│ Stream blocks   │   │ Lifestyle only  │
└─────────────────┘   └─────────────────┘
```

---

## Implementation Phases

### Phase 1: Foundation (Infrastructure)

**Goal**: Set up Cloudflare resources and copy/adapt base blocks.

**Cloudflare Resources (NEW - Dyson-specific names):**
```bash
# Create R2 bucket for generated images
wrangler r2 bucket create generative-dyson-images

# Create KV namespaces
wrangler kv namespace create generative-dyson-cache      # Session/response cache
wrangler kv namespace create generative-dyson-analytics  # Analytics data

# Create Vectorize index for RAG
wrangler vectorize create generative-dyson-rag --dimensions 768 --metric cosine

# Create D1 database for products/content
wrangler d1 create generative-dyson-db
```

**Worker Names:**
- `generative-dyson-api` - Main generation worker
- `generative-dyson-analytics` - Self-improvement analytics worker

**Tasks:**
1. Create `workers/generative-dyson-api/` directory structure
2. Initialize wrangler.toml with bindings for generative-dyson-* resources
3. Create D1 schema (tables above)
4. Extend existing blocks with generative capabilities
5. Add new blocks from pagepoof reference:
   - `accordion/` - from ../pagepoof or ../vitamix
   - `carousel/` - from ../pagepoof or ../vitamix
   - `comparison-table/` - from ../pagepoof/blocks/comparison-table
   - `product-cards/` - from ../pagepoof/blocks/product-cards
   - `video/` - from ../pagepoof or ../vitamix
   - `verdict-card/` - from ../pagepoof/blocks/verdict-card
6. Create `scripts/generative.js` for SSE client
7. Implement Dyson design system (see "Dyson Design System" section above)
   - Create `styles/colors.css` with color palette
   - Update `styles/fonts.css` with Jost font
   - Create `styles/containers.css` with spacing system
   - Apply block styling patterns

**Files to Reference:**
- `../pagepoof/blocks/` - Block implementations
- `../pagepoof/workers/pagepoof-api/src/` - Worker structure
- `../pagepoof/scripts/generative.js` - SSE client

---

### Phase 2: Data Seeding & RAG Indexing

**Goal**: Populate database with Dyson products and create comprehensive Vectorize index for RAG-based content generation.

#### 2A. Product Data (D1 Database)

1. **Products & Specs** (`scripts/seed-products.js`):
   - Scrape all product pages from dyson.co.uk using Playwright
   - Extract: name, price, specs, features, images, descriptions
   - Populate: `products`, `product_specs`, `product_images` tables
   - Categories: vacuums, air treatment, hair care, lighting

2. **Accessories** (`scripts/seed-accessories.js`):
   - Scrape spare parts and accessories pages
   - Map compatibility to product SKUs
   - Populate: `accessories` table

3. **Comparison Features** (`scripts/seed-comparison.js`):
   - Extract comparison matrices from dyson.co.uk/compare pages
   - Populate: `comparison_features` table

#### 2B. RAG Content Index (Vectorize: `generative-dyson-rag`)

Create comprehensive vector embeddings for semantic search across ALL website content:

**Content Types to Index:**

| Content Type | Source | Embedding Strategy |
|--------------|--------|-------------------|
| Product descriptions | Product pages | Full description + key features |
| Technical specifications | Product specs | Structured spec text with units |
| Feature explanations | Feature pages | Feature name + detailed explanation |
| Support articles | /support section | Title + full article body |
| FAQ content | FAQ pages | Question + answer pairs |
| Cleaning guides | Support/guides | Title + steps + tips |
| Troubleshooting guides | Support section | Problem + solution steps |
| Technology explainers | Technology pages | Tech name + how it works |
| User manuals (sections) | PDF manuals | Section headers + content |
| Blog/news articles | Newsroom | Title + article summary |
| Video transcripts | YouTube | Title + description + auto-captions |
| Comparison content | Compare pages | Feature-by-feature comparisons |
| Warranty information | Warranty pages | Terms and conditions |
| Buying guides | Buying guide pages | Recommendations + criteria |

**Vectorize Schema:**
```typescript
interface VectorDocument {
  id: string;                    // Unique document ID
  embedding: number[];           // 768-dim vector (Workers AI)
  metadata: {
    type: 'product' | 'support' | 'faq' | 'guide' | 'video' | 'tech' | 'blog' | 'comparison';
    category: 'vacuum' | 'air' | 'hair' | 'lighting' | 'accessory' | 'general';
    product_skus: string[];      // Related product SKUs
    title: string;
    url: string;
    content_preview: string;     // First 200 chars for display
    last_updated: string;
  };
}
```

**Seeding Scripts:**

4. **Support Content** (`scripts/seed-support.js`):
   - Crawl entire /support section
   - Index: troubleshooting articles, maintenance guides, user guides
   - Generate embeddings for each article
   - Store in Vectorize with type='support'

5. **FAQ Content** (`scripts/seed-faqs.js`):
   - Extract all FAQ pages
   - Index: question + answer pairs
   - Populate D1 `faqs` table AND Vectorize

6. **Technology Pages** (`scripts/seed-technology.js`):
   - Index: /technology section content
   - Dyson-specific tech explanations (Hyperdymium, Root Cyclone, HEPA, etc.)
   - Critical for answering "how does X work" queries

7. **Cleaning/Usage Guides** (`scripts/seed-guides.js`):
   - Create guides for common surfaces/scenarios
   - Index existing how-to content from dyson.co.uk
   - Populate D1 `cleaning_guides` table AND Vectorize

8. **Video Content** (`scripts/seed-videos.js`):
   - Index Dyson YouTube channel
   - Extract: title, description, auto-generated captions
   - Categorize by content type
   - Store embeddings in Vectorize

9. **Blog/News** (`scripts/seed-news.js`):
   - Crawl newsroom/blog section
   - Index article content for context

**Embedding Generation:**
```typescript
// Using Workers AI for embeddings
const embedding = await env.AI.run('@cf/baai/bge-base-en-v1.5', {
  text: documentContent
});

// Store in Vectorize
await env.VECTORIZE.upsert([{
  id: documentId,
  values: embedding.data[0],
  metadata: { type, category, title, url, ... }
}]);
```

**RAG Retrieval Strategy:**
```typescript
// At query time
const queryEmbedding = await generateEmbedding(userQuery);

const results = await env.VECTORIZE.query(queryEmbedding, {
  topK: 10,
  filter: {
    // Optional: filter by category based on classification
    category: classifiedCategory
  },
  returnMetadata: true
});

// Use top results as context for content generation
const context = results.matches.map(m => m.metadata.content_preview);
```

**Reference Dyson URLs (UK) for Crawling:**
- Vacuums: https://www.dyson.co.uk/vacuum-cleaners
- Air Treatment: https://www.dyson.co.uk/air-treatment
- Hair Care: https://www.dyson.co.uk/hair-care
- Lighting: https://www.dyson.co.uk/lighting
- Comparison: https://www.dyson.co.uk/vacuum-cleaners/cordless/compare
- Support Hub: https://www.dyson.co.uk/support
- Technology: https://www.dyson.co.uk/technology
- Newsroom: https://www.dyson.co.uk/newsroom
- YouTube: https://www.youtube.com/@Dyson

**Crawling Workflow:**
1. Use Playwright MCP for JavaScript-rendered pages
2. Respect robots.txt and rate limiting
3. Store raw HTML in R2 for re-indexing
4. Generate embeddings in batches
5. Track last-crawled timestamps for incremental updates

---

### Phase 3: Core Generation Pipeline

**Goal**: Implement the AI pipeline for query → content generation.

**Tasks:**
1. **Classifier** (`src/pipeline/classifier.ts`):
   - Port from `../pagepoof/workers/pagepoof-api/src/pipeline/classifier.ts`
   - Add Dyson-specific patterns (vacuum, air, hair, lighting)
   - Add category detection (which product category)
   - Implement budget extraction
   - Add accessibility patterns (lightweight, easy grip)

2. **Retriever** (`src/pipeline/retriever.ts`):
   - Port from pagepoof
   - Query products by category + tags + budget
   - Retrieve official product images from D1
   - Semantic search guides/FAQs from Vectorize
   - Get relevant YouTube videos

3. **Generator** (`src/pipeline/generator.ts`):
   - Port from pagepoof
   - Update system prompt for Dyson context
   - Add Dyson-specific content atoms:
     - `cleaning_guide` (like recipe_detail)
     - `accessory_list`
     - `troubleshooting_steps`
   - Add recommendation logic per category

4. **Renderer** (`src/pipeline/renderer.ts`):
   - Port from pagepoof
   - Map atoms to Dyson blocks
   - Implement `isEmptyBlock()` check
   - Add Dyson-specific block renderers

5. **Orchestrator** (`src/pipeline/orchestrator.ts`):
   - Port from pagepoof
   - Wire up SSE streaming
   - Handle parallel image generation

**Reference Files:**
- `../pagepoof/workers/pagepoof-api/src/pipeline/` - All pipeline files
- `../adaptive-web/workers/src/lib/query-classifier.js` - Original classifier
- `../adaptive-web/workers/src/lib/claude.js` - Content atoms prompt

---

### Phase 4: Image Generation

**Goal**: Integrate Imagen 3 for lifestyle images (not product images).

**Tasks:**
1. Port `ai-clients/imagen.ts` from `../pagepoof/workers/pagepoof-api/src/ai-clients/`
2. Create Dyson-specific image prompts:
   - Lifestyle: modern home with Dyson products
   - Hero: clean spaces, premium aesthetic
   - Guide: step-by-step cleaning visuals
3. Implement progressive delivery:
   - Placeholder → SSE `image-ready` → Update
4. Store generated images in R2 (`generative-dyson-images`)
5. **Never generate product images** - always use official images from D1

**Image Prompt Templates:**
```typescript
const DYSON_IMAGE_PROMPTS = {
  lifestyle: 'Modern minimalist home interior with {product}, clean lines, natural light, premium aesthetic',
  hero: 'Clean {surface_type} surface, bright and airy space, sense of freshness and cleanliness',
  guide: 'Step-by-step cleaning illustration, {step_description}, clean design'
};
```

---

### Phase 5: Self-Improvement System

**Goal**: Implement multi-agent analysis for continuous improvement.

**Tasks:**
1. Create `workers/generative-dyson-analytics/` directory
2. Port analytics worker from `../pagepoof/workers/pagepoof-analytics/`
3. Implement handlers:
   - `/api/track` - Event tracking
   - `/api/analytics/summary` - 30-day summary
   - `/api/analytics/analyze` - Batch analysis
   - `/api/analytics/analyze-page` - Single page analysis
4. Implement multi-agent analysis:
   - Claude: Content quality, accuracy
   - Gemini: Layout effectiveness
   - GPT-4o: User intent match
5. Implement synthesis (Claude Opus 4.5)
6. Generate Claude Code prompts for fixes

**Reference:**
- `../pagepoof/workers/pagepoof-analytics/src/`
- `../vitamix-poc/workers/vitamix-analytics/src/`

---

### Phase 6: Integration & UI

**Goal**: Connect frontend to generation pipeline.

**Tasks:**
1. Modify `blocks/header/` to add query input:
   ```javascript
   const queryForm = document.createElement('div');
   queryForm.className = 'header-query-form';
   queryForm.innerHTML = `
     <form id="dyson-query">
       <input type="text" placeholder="Ask anything about Dyson..." />
       <button type="submit">Generate</button>
     </form>
   `;
   ```

2. Create `scripts/generative.js`:
   - SSE client for `/api/stream`
   - Progressive block rendering
   - Image placeholder → ready handling
   - Share button functionality

3. Create `styles/generative.css`:
   - Loading states
   - Streaming animations
   - Block reveal transitions

4. Implement share functionality:
   - `persistToDA()` function
   - Copy-to-clipboard for shareable URL
   - Share button in header

5. Create analytics page (`/agent-self-improve`)

**Reference:**
- `../pagepoof/scripts/generative.js`
- `../pagepoof/blocks/header/header.js`

---

## API Endpoints

### generative-dyson-api Worker

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET/POST | `/api/stream` | SSE page generation |
| POST | `/api/persist` | Save to Document Authoring |
| GET | `/images/{slug}/{id}.png` | Serve R2 images |

### generative-dyson-analytics Worker

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/track` | Event tracking |
| GET | `/api/analytics/summary` | 30-day summary |
| POST | `/api/analytics/analyze` | Batch analysis |
| POST | `/api/analytics/analyze-page` | Single page analysis |

---

## Prompt Customizations for Dyson

### System Context
```
You are a Dyson product expert assistant. Dyson is a British technology company
known for innovative engineering in vacuum cleaners, air treatment, hair care,
and lighting.

KEY BRAND VALUES:
- Engineering excellence and innovation
- Problem-solving through technology
- Premium quality and durability
- Sustainability and efficiency

PRODUCT KNOWLEDGE:
- Vacuums: Cordless stick vacuums (V series, Gen5), robot vacuums, uprights
- Air: Purifiers with HEPA filtration, heating/cooling, humidifiers
- Hair: Supersonic dryer, Airwrap styler, Corrale straightener
- Lighting: Lightcycle task lights with daylight tracking
```

### Support Context (UK)
```
DYSON SUPPORT RESOURCES:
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
```

### Empathetic Tone (same as Vitamix)
```
When queries involve allergies, asthma, health concerns, or accessibility needs:
- Begin with empathetic acknowledgment
- Focus on how Dyson technology can improve quality of life
- Mention HEPA filtration and whole-machine sealing for allergy concerns
- Recommend lightweight models for mobility concerns
```

---

## Verification Plan

| Test | Steps | Expected Result |
|------|-------|-----------------|
| 1. Block rendering | Run `aem up`, verify blocks render | All blocks display correctly |
| 2. Product data | Query "V15 specs" | Exact specs from dyson.com |
| 3. Product images | Check product blocks | Official images, not generated |
| 4. Classification | Test "best vacuum for pet hair" | type: product, category: vacuum |
| 5. Budget handling | Query "vacuum under $400" | Only products ≤$400 shown |
| 6. Comparison | Query "V15 vs V12" | Side-by-side specs table |
| 7. Support routing | Query "vacuum not charging" | Troubleshooting + contact info |
| 8. Guide retrieval | Query "how to clean carpet" | Cleaning guide displayed |
| 9. Video inclusion | Query about cleaning | Relevant YouTube video embedded |
| 10. Image generation | Non-product images | Imagen 3 lifestyle images |
| 11. SSE streaming | Submit query | Progressive block delivery |
| 12. Share | Generate page → Share | Shareable URL works |
| 13. Self-improvement | Run analysis | Multi-agent scores + suggestions |

---

## Critical Reference Files

| Component | Source Reference |
|-----------|------------------|
| Worker structure | `../pagepoof/workers/pagepoof-api/src/` |
| Classifier | `../pagepoof/workers/pagepoof-api/src/pipeline/classifier.ts` |
| Retriever | `../pagepoof/workers/pagepoof-api/src/pipeline/retriever.ts` |
| Generator | `../pagepoof/workers/pagepoof-api/src/pipeline/generator.ts` |
| Renderer | `../pagepoof/workers/pagepoof-api/src/pipeline/renderer.ts` |
| Imagen 3 | `../pagepoof/workers/pagepoof-api/src/ai-clients/imagen.ts` |
| Image prompts | `../materialised-web/workers/generative/src/prompts/image.ts` |
| Analytics | `../pagepoof/workers/pagepoof-analytics/src/` |
| SSE client | `../pagepoof/scripts/generative.js` |
| Comparison table | `../pagepoof/blocks/comparison-table/` |
| Product cards | `../pagepoof/blocks/product-cards/` |
| Verdict card | `../pagepoof/blocks/verdict-card/` |

---

## Execution Summary

1. **Phase 1**: Create Cloudflare resources, set up worker structure, copy/adapt blocks
2. **Phase 2**: Scrape dyson.co.uk, populate database with products/images/videos/guides, create full RAG index
3. **Phase 3**: Implement AI pipeline (classifier → retriever → generator → renderer)
4. **Phase 4**: Integrate Imagen 3 for lifestyle images
5. **Phase 5**: Implement multi-agent self-improvement system
6. **Phase 6**: Connect frontend, add share functionality, create analytics page
