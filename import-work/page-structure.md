# Homepage Structure Analysis

## Section Boundaries (Level 1)

Based on visual analysis of the screenshot:

| Section | Background | Overview |
|---------|------------|----------|
| 1 | Dark (black) | Hero banner with product promotion |
| 2 | Light (white) | Product offers grid with pricing |
| 3 | Light (white) | Category navigation tiles |
| 4 | Light (white) | Benefits/trust signals bar |
| 5 | Light (white) | Featured product showcase (vacuum) |
| 6 | Light (white) | Featured product showcase (beauty) |
| 7 | Grey (#f5f5f5) | Newsletter signup |
| 8 | Light (white) | Information cards grid |
| 9 | Dark (black) | Contact information |
| 10 | Dark (black) | Footer (auto-populated) |

---

## Content Sequences per Section (Level 2)

### Section 1: Hero (dark)
- **Sequence 1**: Full-width background image with product
- **Sequence 2**: Product logo/badge, heading "Compact and powerful. Yet quiet.", subheading, CTA button

### Section 2: Product Offers (light)
- **Sequence 1**: Section heading "Your exclusive offers"
- **Sequence 2**: Grid of 4 product items, each with: image, product name, star rating, pricing (current/was/save), CTA button

### Section 3: Category Tiles (light)
- **Sequence 1**: Grid of 6 category images with labels (Floorcare, Hair care, Air treatment, Hair care products, Headphones, Lighting)

### Section 4: Benefits Bar (light)
- **Sequence 1**: Heading "Buy from Dyson.co.uk"
- **Sequence 2**: Row of 4 icons with text (Price Guarantee, Free Delivery, Spread Cost, Money Back)

### Section 5: Feature Showcase - Vacuum (light)
- **Sequence 1**: Large product image with person holding vacuum
- **Sequence 2**: Product logo, heading, description, CTA button

### Section 6: Feature Showcase - Beauty (light)
- **Sequence 1**: Large lifestyle image with beauty product range
- **Sequence 2**: Heading, description, CTA button

### Section 7: Newsletter (grey)
- **Sequence 1**: Background image with form overlay
- **Sequence 2**: Heading, description, email input, submit button

### Section 8: Info Cards (light)
- **Sequence 1**: Grid of 4 cards, each with: image, heading, description, link

### Section 9: Contact (dark)
- **Sequence 1**: Heading "Contact us"
- **Sequence 2**: Contact details (phone, hours)
- **Sequence 3**: Additional links

---

## Available Blocks

### Local Blocks (in project)
| Block | Purpose |
|-------|---------|
| hero | Large heading, image, text, buttons for page intro |
| cards | Grid of items with images and text |
| columns | Side-by-side content layout |
| header | Site navigation (auto-populated) |
| footer | Site footer (auto-populated) |
| fragment | Reusable content sections |

### Blocks Needed (not yet available)
| Block | For Section | Description |
|-------|-------------|-------------|
| product-cards | Section 2 | Product cards with pricing, ratings, CTAs |
| category-tiles | Section 3 | Image tiles linking to categories |
| icon-list | Section 4 | Icons with text in a row |
| feature-banner | Section 5, 6 | Large image with text overlay |
| info-cards | Section 8 | Simple cards with image, heading, link |

---

## Authoring Recommendations

### Section 1: Hero
- **Block**: `hero` (existing)
- **Variant**: `hero (dark)` for black background

### Section 2: Product Offers
- **Block**: `cards` (existing) OR new `product-cards`
- **Note**: Current cards block may need enhancement for pricing display

### Section 3: Category Tiles
- **Block**: `cards` (existing)
- **Variant**: Image-focused card variant

### Section 4: Benefits Bar
- **Block**: `columns` (existing) with icons
- **Alternative**: New `icon-list` block

### Section 5-6: Feature Showcases
- **Block**: `hero` (existing) or `columns`
- **Alternative**: New `feature-banner` block

### Section 7: Newsletter
- **Block**: Custom form block needed
- **Alternative**: Use default content with form embed

### Section 8: Info Cards
- **Block**: `cards` (existing)

### Section 9: Contact
- **Block**: Default content in dark section
