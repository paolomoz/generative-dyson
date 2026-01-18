# Dyson 2030: Conversational + Hyper-Personalized Web Experience

## Vision Statement

**"The last website you'll ever browse"** — In 2030, Dyson.co.uk isn't a website, it's a conversation that knows you. No pages, no navigation, no generic content. Every pixel is generated for you, adapting in real-time to your needs, context, and preferences.

---

## Core Concepts

### 1. Conversational-First Interface

**The Problem Today**: Websites are static trees of pages. Users must navigate a structure someone else designed, hunting for what they need.

**2030 Vision**: The homepage is a single input field (like your current hero-search), but it's the *only* interface. Everything flows from there.

#### Key Innovations:

**a) Intent-Driven Generation**
- User says: "I just moved into a Victorian terrace with two dogs"
- System generates: A complete page about hard floors, pet hair, older home challenges — with products ranked for THIS context

**b) Continuous Conversation**
- Follow-up: "What about the upstairs carpets?"
- System: Expands the page with carpet-specific content, updates recommendations

**c) Context Persistence**
- Come back tomorrow → "Welcome back. Still thinking about that V15 for your terrace?"
- System remembers floor types, pets, concerns across sessions

**d) No Dead Ends**
- Every piece of content has embedded follow-up prompts
- "Want to see how this compares to your current vacuum?" appears contextually

---

### 2. Hyper-Personalization Engine

**The Problem Today**: Same product descriptions, same imagery, same layout for everyone. Generic content doesn't resonate.

**2030 Vision**: Every element adapts — copy, images, layout, comparisons, pricing — all generated uniquely for each visitor.

#### Key Innovations:

**a) Adaptive Content Depth**
| User Type | Content Style |
|-----------|---------------|
| Tech Enthusiast | "125,000 RPM motor, 230AW suction, HEPA H13 filtration" |
| Casual Buyer | "Powerful enough for pet hair, quiet enough for naptime" |
| Eco-Conscious | "Made from 40% recycled materials, repairable for 10+ years" |
| Budget Seeker | "Best value per year of ownership, beats competitors at this price" |

**b) Generated Imagery**
- User in modern flat → Hero image shows V15 in minimalist space
- User with traditional home → Same product, shown in warmer, classic setting
- Pet owner → Image includes pet in scene

**c) Dynamic Layout**
- Quick researcher → Dense, scannable cards with specs
- Leisurely browser → Spacious, storytelling layout with videos
- Mobile user → Ultra-focused single-column with large tap targets

**d) Personalized Comparisons**
- System knows what you currently own (from conversation or account)
- "Compared to YOUR V8: 2x suction, 40% more runtime, same weight"

---

## Implementation Concepts for Demo

### Phase 1: Enhanced Conversational UI

Build on your existing `hero-search` block:

1. **Multi-Turn Context**
   - Track conversation state across queries
   - Show conversation history in sidebar
   - Allow "refine" and "compare" follow-ups

2. **Rich Input Modes**
   - Text (current)
   - Quick-fill profile: "Tell us about your home" → Floor types, pets, size
   - Image upload: "Show us your mess" → AI analyzes and recommends

3. **Streaming Conversation**
   - Current: Stream blocks
   - Enhanced: Stream with thinking indicators ("Analyzing your needs...")
   - Show AI reasoning: "Since you mentioned pets and allergies..."

### Phase 2: Personalization Engine

1. **User Profile System**
   - Implicit: Inferred from queries
   - Explicit: Optional profile builder
   - Persistent: Stored in KV, linked to session

2. **Content Adaptation Rules**
   ```
   if user.expertise === 'technical':
     show specs, motor details, engineering
   if user.concerns.includes('allergies'):
     emphasize HEPA, sealed system, air quality
   if user.budget:
     show value comparisons, cost-per-year
   ```

3. **Generated Copy Variants**
   - Prompt Claude with user context
   - Generate multiple versions of key content
   - Select based on user profile

4. **Adaptive Hero Images**
   - Use Imagen to generate lifestyle images matching user aesthetic
   - Style parameters: modern/traditional, minimal/cozy, urban/suburban

### Phase 3: Ambient Intelligence Features (2030 Vision)

1. **Proactive Suggestions**
   - "Based on your browsing, you seem interested in quiet operation. The HushJet was just released..."

2. **Time-Aware UI**
   - Evening: Darker, calmer interface
   - Morning: Brighter, more energetic
   - Weekend: More exploratory, leisurely pace

3. **Session Intelligence**
   - Detect hesitation → Offer chat support
   - Detect comparison behavior → Surface comparison tools
   - Detect purchase intent → Streamline to checkout

---

## What Makes This "2030"

| Today's Web | 2030 Dyson |
|------------|------------|
| Navigate to find | Describe what you need |
| Same page for everyone | Unique page for you |
| Static content | Generated content |
| Click through menus | Continuous conversation |
| Generic imagery | Personalized visuals |
| Responsive (device) | Adaptive (person) |
| Search then browse | Intent then flow |
| Pages as containers | Content as streams |

---

## Demo Scenarios

### Scenario 1: The New Homeowner
**Query**: "I just bought a 1930s house with original hardwood floors and two shedding labradors"

**Generated Page**:
- Hero: "Your vintage home deserves powerful, gentle cleaning"
- Section 1: Why hardwood needs special care (soft roller heads)
- Section 2: Pet hair solutions (anti-tangle, HEPA)
- Section 3: Top picks for YOUR situation (V15 Detect, V12 Slim)
- Section 4: "Other 1930s homeowners use..." (social proof)

### Scenario 2: The Allergy Sufferer
**Query**: "My daughter has asthma and we need cleaner air"

**Generated Page**:
- Hero: "Breathe easier with hospital-grade filtration"
- Section 1: How Dyson purifiers help asthma (medical-style content)
- Section 2: Whole-home air quality strategy
- Section 3: Products ranked by air quality impact
- Section 4: Real data: "Reduces allergens by 99.97%"

### Scenario 3: The Tech Enthusiast
**Query**: "What's the most powerful cordless vacuum you make?"

**Generated Page**:
- Hero: Spec-forward with motor RPM, suction power
- Section 1: Engineering deep-dive on Hyperdymium motor
- Section 2: Performance benchmarks vs. competition
- Section 3: Teardown-style product exploration
- Section 4: "For maximum power, consider..." (with detailed specs)

---

## Technical Architecture (Building on Existing)

### Current Pipeline
```
Query → Classifier → Retriever → Generator → Renderer → SSE Stream
```

### Enhanced Pipeline
```
Query + Profile → Enhanced Classifier → Context-Aware Retriever →
Personalized Generator → Adaptive Renderer → SSE Stream
                ↓
        Profile Update (learn from interaction)
```

### New Components Needed

1. **Profile Service**
   - Store user context in KV
   - Track implicit signals (queries, time on page)
   - Merge explicit preferences

2. **Personalization Prompts**
   - Enhanced system prompts with user context
   - Style/tone modifiers based on profile
   - Content depth selection

3. **Adaptive Renderer**
   - Layout variations based on user type
   - Block ordering based on priorities
   - Image style parameters for Imagen

---

## Files to Modify

### Backend (workers/generative-dyson-api/)
- `src/pipeline/classifier.ts` - Add profile analysis
- `src/pipeline/generator.ts` - Add personalization context
- `src/pipeline/renderer.ts` - Add adaptive layouts
- `src/prompts/` - New personalized prompt templates
- New: `src/services/profile.ts` - User profile management

### Frontend
- `blocks/hero-search/` - Multi-turn conversation UI
- `scripts/generative.js` - Profile state management
- `styles/styles.css` - Adaptive theme variations
- New: `blocks/conversation-history/` - Show past queries
- New: `blocks/profile-builder/` - Optional home profile

---

## Verification Plan

1. **Conversational Flow**
   - Submit query → see generated page
   - Submit follow-up → see page expand/adapt
   - Return to site → see context remembered

2. **Personalization**
   - Same query, different profiles → different content
   - Verify copy adapts (technical vs. casual)
   - Verify imagery adapts (if Imagen enabled)

3. **Edge Cases**
   - No profile → sensible defaults
   - Conflicting signals → graceful handling
   - Session timeout → profile persists

---

## Design Decisions

1. **Profile System**: Both implicit + explicit
   - Start with implicit inference from queries/behavior
   - Offer optional "Tell us about your home" profile builder for refinement

2. **Personalization Transparency**: Yes, show reasoning
   - Display "Since you mentioned pets and allergies..." before relevant content
   - Makes the AI feel helpful, not creepy

3. **Conversation Flow**: Full regeneration per query
   - Each query generates a fresh page (maintains current architecture)
   - Profile/context persists across queries, but pages are distinct
   - Simpler UX, cleaner architecture

4. **Image Generation**: Per-request with caching
   - Generate personalized images on demand
   - Cache in R2 for returning visitors

---

## Implementation Summary

### What We'll Build

1. **Enhanced Hero Search Block**
   - Add "Profile yourself" optional accordion/modal
   - Show personalization reasoning below input

2. **Profile Service** (new)
   - KV-based user profile storage
   - Implicit profile extraction from queries
   - API for explicit profile updates

3. **Personalized Generator**
   - Inject profile context into Claude prompts
   - Generate "reasoning" atom explaining personalization
   - Adapt content depth based on inferred expertise

4. **Reasoning Block** (new)
   - Displays "Based on what you told us..." section
   - Shows how profile influenced recommendations

5. **Profile Builder Block** (new)
   - Optional home profile form
   - Floor types, pets, allergies, home size, preferences

### Key Files

| File | Change |
|------|--------|
| `workers/.../pipeline/generator.ts` | Add profile context to prompts |
| `workers/.../services/profile.ts` | New profile storage/retrieval |
| `workers/.../prompts/personalized.ts` | New prompt templates with reasoning |
| `blocks/hero-search/` | Add profile UI elements |
| `blocks/reasoning/` | New block for transparency |
| `blocks/profile-builder/` | New optional profile form |
| `scripts/generative.js` | Profile state management |

### Testing the Demo

1. Visit site → Submit query with context ("I have pets and allergies")
2. See reasoning: "Since you mentioned pets and allergies..."
3. See personalized content (HEPA emphasis, pet hair focus)
4. Optionally fill profile → See future queries adapt
5. Return later → Profile remembered
