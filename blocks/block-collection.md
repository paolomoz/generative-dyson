# Dyson Block Collection

Top 20 reusable blocks identified for replicating the Dyson website.

---

## 1. Header (header)
**Purpose:** Global site navigation with utility links, primary navigation, search, and cart.
**Components:**
- Logo with home link
- Utility navigation (Refurbished, Newsletter, Find a store, For business, Register, Contact, Login)
- Primary navigation with mega-menu dropdowns
- Search overlay trigger
- Basket/cart link with item count
- Region/language selector

---

## 2. Hero Media (hero)
**Purpose:** Full-width hero section with video/image background and overlaid content.
**Variants:**
- Video background with autoplay toggle
- Static image background
- Product logo overlay
- Feature highlights list overlay
**Components:**
- Background media (video or image)
- Video transcript button
- Autoplay toggle button
- Overlay content area

---

## 3. Product Card (product-card)
**Purpose:** Display product in listing/grid with key info and add-to-cart action.
**Components:**
- Product image
- Badge (NEW, Only at Dyson, Latest technology)
- Product name/title
- Feature bullet list (with bold highlights)
- Star rating with count
- Attachment count
- Price (current, was, savings)
- Color/variant swatches
- Add to basket button
- Out of stock state

---

## 3b. Product Detail Card (product-detail-card)
**Purpose:** Rich product card for "Choose your model" sections with expanded features, color selection, and accessories drawer.
**Components:**
- Product image with optional video play button
- Award badges (e.g., Which? Best Buy, Good Housekeeping)
- Product title
- Star rating with review count (clickable)
- Feature bullet points with bold highlights
- Color selector with visual swatches
- Accessories count with expandable "See all" drawer
- Price display with optional original price and payment info (Pay in 3)
- Out of stock indicator
- Add to basket / Keep me updated button
- See details link
**Variants:**
- standard: Grid layout
- carousel: Horizontal scrolling
- dark: Dark background theme
**Events emitted:**
- `add-to-cart`: When CTA clicked (in stock)
- `notify-stock`: When CTA clicked (out of stock)
- `play-video`: When video play button clicked
**Cell structure:**
1. Image/Video
2. Badges (comma-separated or list)
3. Title
4. Rating (format: "4.6/5 (17310)")
5. Features (bullet list)
6. Colors (format: "Yellow|#FFD700, Gold|#D4AF37" or links with images)
7. Accessories (count + optional list)
8. Price (format: "£649.99|was £749.99|Pay in 3: £216.67")
9. CTA and details link

---

## 4. Product Listing Grid (product-listing)
**Purpose:** Filterable grid of product cards with sorting.
**Components:**
- Filter toggle button
- Product count
- Sort dropdown
- Filter sidebar (collapsible facet groups)
- Product grid
- "See more results" button

---

## 5. Filter Panel (filters)
**Purpose:** Sidebar with collapsible filter facet groups.
**Components:**
- Hide out of stock toggle
- Facet groups (Category, Best for, Colour, Battery run time, etc.)
- Checkbox filters with labels
- Expand/collapse per group

---

## 6. Breadcrumbs (breadcrumbs)
**Purpose:** Navigation trail showing page hierarchy.
**Components:**
- Linked path items with chevron separators
- Current page (non-linked)

---

## 7. Product Detail Hero (product-hero)
**Purpose:** Main product presentation with gallery, title, description, pricing, and purchase options.
**Components:**
- Image carousel with thumbnails
- Video slides with play button
- Product badges (NEW, Latest technology)
- Product logo
- Star rating button (links to reviews)
- Product title (h1)
- Subtitle/tagline (h2)
- Structured feature lists (heading + bullet points)
- Stock status
- Variant selector (options as pills)
- Price display
- Payment options (PayPal Pay in 3)
- Add to basket button
- Newsletter signup prompt

---

## 8. Feature Highlights Bar (feature-bar)
**Purpose:** Horizontal scrollable strip of key product features with icons/images.
**Components:**
- Feature items (image thumbnail + caption)
- Anchor links to page sections

---

## 9. Media + Text Section (media-text)
**Purpose:** Split layout with media on one side and text content on the other.
**Variants:**
- Image left / text right
- Image right / text left
- Video with text overlay
- Full-width background image with text overlay
**Components:**
- Image or video
- Video controls (play, transcript, autoplay toggle)
- Heading (h2)
- Subheading (h3)
- Body paragraph
- Optional CTA link

---

## 10. Feature Carousel (carousel)
**Purpose:** Horizontal carousel of feature cards with navigation.
**Components:**
- Previous/Next buttons
- Slide groups (image + heading + description)
- Dot pagination indicators
- Optional intro video tile

---

## 11. In The Box (in-the-box)
**Purpose:** Display all items included with product purchase.
**Components:**
- Section heading
- Main product image with label
- Accessory list with expandable detail buttons
- Accessory thumbnails

---

## 12. Reviews Summary (reviews)
**Purpose:** Display aggregated reviews with featured review excerpt.
**Components:**
- Product name
- Overall rating (stars + numeric)
- Rating count
- Recommendation percentage
- "Read all reviews" link
- Featured review card (author, date, location, badge, rating, excerpt)

---

## 13. FAQ Accordion (faq)
**Purpose:** Expandable list of frequently asked questions.
**Components:**
- Section heading
- Accordion items (question button + expand icon)
- Expanded answer content

---

## 14. Benefits Bar (benefits-bar)
**Purpose:** Horizontal bar of value propositions/benefits.
**Components:**
- Benefit buttons with icon, title, and subtitle
- Expandable details on click
**Examples:**
- Free next-day delivery
- Spread the cost
- Best Price Guarantee
- Money back guarantee

---

## 15. Owner Support Links (support-links)
**Purpose:** Grid of support action cards for product owners.
**Components:**
- Section heading
- Link cards with icon and label
**Examples:**
- Register your machine
- Explore accessories
- Find the right part
- Expert support

---

## 16. Shop The Range (category-cards)
**Purpose:** Grid of category/action cards linking to related sections.
**Components:**
- Section heading
- Cards with image, label, and link

---

## 17. Promo Banner (promo-banner)
**Purpose:** Dismissible promotional banner at top of page.
**Components:**
- Message text
- Close button

---

## 18. Sticky Product Bar (sticky-bar)
**Purpose:** Secondary navigation that appears on scroll with product name, price, and CTA.
**Components:**
- Product name + price
- Add to basket button

---

## 19. Footer (footer)
**Purpose:** Global site footer with navigation columns and legal links.
**Components:**
- Column groups (Products, Dyson Support, Account, For Business, About Dyson)
- Link lists per column
- Legal/policy links row
- Region selector
- Copyright notice
- Payment disclaimer

---

## 20. Contact Section (contact)
**Purpose:** Contact information and support options.
**Components:**
- Contact heading
- Support page link
- Helpline hours
- Contact methods list (chat, phone, order tracking)

---

## Block Variants Summary

| Block | Variants |
|-------|----------|
| hero | video-bg, image-bg, product-logo |
| product-card | standard, deal, out-of-stock, new |
| media-text | left, right, overlay, fullwidth |
| carousel | feature, additional-features |
| reviews | summary, full |
| benefits-bar | 4-item, expandable |

---

## Design Tokens Identified

**Colors:**
- Primary: Dark gray/black backgrounds
- Accent: Brand colors for badges (copper, purple for "NEW")
- Text: White on dark, dark on light

**Typography:**
- Headings: Sans-serif, varied weights
- Body: Clean sans-serif
- Feature highlights: Bold emphasis on key terms

**Spacing:**
- Consistent section padding
- Grid gaps in product listings

**Badges:**
- "NEW" - accent color pill
- "Latest technology" - secondary badge
- "Only at Dyson" - exclusive badge

---

## Implementation Priority

1. **header** - Required for all pages
2. **footer** - Required for all pages
3. **breadcrumbs** - Required for navigation
4. **product-card** - Core for listings
5. **product-listing** - Core for category pages
6. **product-hero** - Core for PDP
7. **hero** - High impact for marketing pages
8. **media-text** - Versatile content block
9. **carousel** - Feature presentation
10. **benefits-bar** - Trust signals
