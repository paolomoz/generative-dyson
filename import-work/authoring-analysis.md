# Authoring Analysis - Dyson Homepage

## Authoring Decisions by Section

### Section 1: Hero (dark)
- **Sequence 1**: Large background image with product, heading, subheading, CTA button
  - Decision: **HERO block**
  - Reason: Full-width hero with background image, needs block structure
  - Variant: Default hero (dark styling via background image)

### Section 2: Product Offers (light)
- **Sequence 1**: Section heading "Your exclusive offers"
  - Decision: **DEFAULT CONTENT**
  - Reason: Just a heading, author types it

- **Sequence 2**: Grid of 4 product items with image, name, price, CTA
  - Decision: **CARDS block**
  - Reason: Repeating structured pattern with images
  - Note: Pricing display may need CSS enhancement

### Section 3: Category Tiles (light)
- **Sequence 1**: Grid of 6 category images with labels
  - Decision: **CARDS block**
  - Reason: Repeating pattern with images and text
  - Note: Could use variant for image-focused cards

### Section 4: Benefits Bar (light)
- **Sequence 1**: Heading "Buy from Dyson.co.uk"
  - Decision: **DEFAULT CONTENT**
  - Reason: Just a heading

- **Sequence 2**: Row of 4 icons with text
  - Decision: **COLUMNS block** (4 columns)
  - Reason: Side-by-side layout with icons
  - Alternative: Could be cards, but columns simpler for 4 items

### Section 5: Feature Showcase - Vacuum (light)
- **Sequence 1**: Large product image with text overlay
  - Decision: **COLUMNS block** (2 columns) OR **HERO block**
  - Reason: Image + text side by side
  - Note: Using columns for flexibility

### Section 6: Feature Showcase - Beauty (light)
- **Sequence 1**: Large lifestyle image with text
  - Decision: **COLUMNS block** (2 columns)
  - Reason: Image + text layout

### Section 7: Newsletter (grey)
- **Sequence 1**: Background image with signup form
  - Decision: **DEFAULT CONTENT** (simplified)
  - Reason: Form functionality complex for POC
  - Note: Show text content, skip form for now

### Section 8: Info Cards (light)
- **Sequence 1**: Grid of 4 cards with image, heading, link
  - Decision: **CARDS block**
  - Reason: Repeating structured pattern

### Section 9: Contact (dark)
- **Sequence 1**: Contact heading and details
  - Decision: **DEFAULT CONTENT** in dark section
  - Reason: Simple text content

---

## Section Styling Validation (Step 3e)

### Single-block sections requiring validation:

**Section 1 (Hero):**
- Block: Hero
- Background: Full-width dark image
- Layout: Edge-to-edge, full-bleed
- Decision: **SKIP section-metadata**
- Reason: Background is hero's intrinsic design

**Section 7 (Newsletter):**
- Block: Default content
- Background: Grey solid color
- Layout: Content centered with padding
- Decision: **KEEP section-metadata style="light"**
- Reason: Section provides container styling

**Section 9 (Contact):**
- Block: Default content
- Background: Dark solid color
- Layout: Content centered with padding
- Decision: **KEEP section-metadata style="dark"**
- Reason: Section provides container styling

---

## Block HTML Structures

### Hero Block
```html
<div class="hero">
  <div>
    <picture>...</picture>
  </div>
  <div>
    <h1>Heading</h1>
    <p>Description</p>
    <p><a href="...">CTA Button</a></p>
  </div>
</div>
```

### Cards Block
```html
<div class="cards">
  <div>
    <div><picture>...</picture></div>
    <div>
      <h3>Title</h3>
      <p>Description</p>
    </div>
  </div>
  <!-- repeat for each card -->
</div>
```

### Columns Block
```html
<div class="columns">
  <div>
    <div>Column 1 content</div>
    <div>Column 2 content</div>
  </div>
</div>
```

---

## Summary

| Section | Content Type | Block/Default |
|---------|--------------|---------------|
| 1 | Hero banner | Hero block |
| 2 | Heading + Products | Default + Cards |
| 3 | Category tiles | Cards |
| 4 | Benefits | Default + Columns |
| 5 | Feature showcase | Columns |
| 6 | Feature showcase | Columns |
| 7 | Newsletter | Default (light section) |
| 8 | Info cards | Cards |
| 9 | Contact | Default (dark section) |
