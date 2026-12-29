# Application Profile (Unified): Diabetes-Friendly High-Protein Recipe, Pantry & Receipt App

## 1. Product Identity & Target Users

- **Working Name:** Diabetes-Friendly High-Protein Recipe, Pantry & Receipt App
- **Core Mission:** Help adults managing diabetes (Type 1, Type 2, LADA, or prediabetes) hit steady blood-glucose and high-protein targets using what they actually bought—eliminating manual pantry entry through receipt scanning and eliminating LLM nutrition hallucinations through deterministic math.
- **Primary Users (Single Responsive Web App):**
  - Adults and household members managing diabetes across both **desktop** (high-density planning, receipt auditing, analytics, and printing) and **mobile** (in-store shopping, pantry rescue, receipt/fridge capture, and hands-free **Cook Mode**), with switchable household clinical profiles.
- **Regulatory & Tone Posture:** Operates strictly inside the **General Wellness** boundary (meal planning and nutrition education only—zero insulin or medication dosing calculators) using neutral, person-centered, non-shaming language and colorblind-safe badges. Includes a user-only **Personal Meal & Medication Notes** field that is never parsed for dosing, and enforces copyright-safe URL imports (`importedFactsOnly: true`—facts only, no scraped headnotes or photos).

---

## 2. Core Value Loop

1. **Ingest & Audit (Receipt → Pantry):** Snap a grocery receipt on Android (with blur/glare/crease guidance and downward panoramic stitching) or upload a PDF/email/image on desktop. The pipeline parses line items (including 5-digit `9xxxx` organic PLUs, multi-pack counts like `4PK`/`12CT`, and stripped 8–14 digit UPCs), strips taxes/fees/non-food/voids, verifies the receipt checksum, and resolves items through a **4-tier store-scoped Matching Memory** (Personal Exact → Personal Fuzzy ≥85% → Global Store Exact → Global Store Fuzzy ≥90% + Hybrid Vector fallback). It flags *only* ambiguous or high-macro-variance items (e.g., `STORE YOG 32OZ`) for human review. Confirming commits edible items to the pantry with conservative **USDA FoodKeeper** expiry windows, triggers **First-Hour Freeze** prompts for 1–2 day raw meat/fish, records **actual historical store prices**, and saves store-brand overrides to **Tier 1 Personal Matching Memory**.
2. **Plan & Diff (Pantry → Recipes):** The Meal Planner automatically applies enabled **Core Substitution Rules** (e.g., swapping sugar → allulose or white rice → cauliflower rice on import/plan), scores candidate recipes deterministically across four weighted pillars, and outputs a structured diff (*Already in Pantry*, *Need to Buy*, *Verify Pantry Staples*, and *Optional Smart Swaps*):
   - **Glycemic Stability (30%):** GL ≤ 10, Carb:Fiber ≤ 10:1, Fiber ≥ 5 g, and ISO 26642 GI evidence coverage (with inter-individual variability disclaimer).
   - **Protein & Leucine Parity (25%):** ≥2.5 g leucine per serving (≥3.0 g for age 50+) and protein density per 100 kcal (for GLP-1 mode).
   - **Pantry Expiry Rescue (25%):** Prioritizes ingredients within the **72-hour** urgent USDA FoodKeeper window.
   - **Cost & Prep Fit (20%):** Uses actual historical receipt unit pricing and minimizes missing shopping list items.
3. **Shop, Consolidate & Sync (Recipes → List):** Aggregates normalized raw purchase weights (accounting for raw-to-cooked yield factors), consolidates fragmented cuts into retail packs (with a 10% waste-tolerance scale-down option), and supports user-confirmed, idempotent export to **Amazon Shopping List**, **Amazon Fresh**, or **Whole Foods**.
4. **Cook & Deduct (Kitchen → Pantry):** The user opens **Cook Mode** with screen wake-lock, inline timers, push-to-talk voice control, and macro/sodium-verified swaps, then taps **Finish & Deduct** to emit signed `-qty` inventory deltas and auto-generate **3–4 day leftover countdown chips**.

---

## 3. Platform & Technical Architecture (v1 Hosted-DB Edition)

- **Deployment Model:** Single **mobile-responsive React/TypeScript web app** (PWA-ready for Android Chrome) backed by **one hosted backend + central SQLite database** (`schema.sql`).
- **Why This Architecture for v1:** For simplicity and reliability, v1 skips native Kotlin/Swift builds and heavy multi-device CRDT/PowerSync engines.
- **Lightweight Outbox Reliability (`uploadQueue.ts`):** A lightweight browser outbox handles temporary Wi-Fi drops for receipt uploads, shopping check-offs, cook deductions, pantry deltas, and Amazon syncs. Every outbound write attaches a client-generated **UUIDv7 idempotency key**; pantry stock mutations emit **signed `-qty` / `+qty` delta events** (`RECEIPT_COMMIT`, `COOK_DEDUCTION`, `FROZE_IT`, `MANUAL_AUDIT`, `FRIDGE_SCAN_CONFIRM`) rather than raw stock overwrites, and receipt review sessions use **optimistic version locking** (`version` + `claimedByDeviceId`).
- **Neuro-Symbolic Separation:**
  - **AI / Perception Layer (Backend):** Hybrid receipt OCR + VLM fallback for degraded thermal slips, fridge photo draft proposals, and LLM culinary drafting.
  - **Deterministic Engine Layer (Backend):** Sole authority over receipt checksums, regional carbohydrate math (`carbBasis`), Glycemic Load (GL), leucine thresholds, raw-to-cooked yield conversions, allergen/comorbidity gates, auto-substitution conversions, and USDA FoodKeeper shelf-life clocks.
- **Google AI Studio Build Seam:** The frontend is built first against strict TypeScript contracts (`src/types/contracts.ts`) and deterministic mock adapters (`src/services/mockApiClient.ts`), with zero clinical math or secrets inside React components.

---

## 4. Exact Routes & Screen Contracts by Surface

| Surface | Route | Viewport | Required Layout & Core Capabilities |
| :--- | :--- | :--- | :--- |
| **Responsive (Desktop-Optimized)** | `/receipts/:id/review` | ≥1024px | Split-screen (**Left 42%** receipt image + outline bounding boxes; **Right 58%** exception-first table filtered to `needs_review` + expandable `excluded` non-food/tax drawer); Top checksum bar (`printedTotal`, `computedTotal`, `checksumDelta`); WAI-ARIA `role="grid"` with **roving tabindex** and keyboard triage (`↑/↓`, `Enter`, `A`, `M`, `X`, `[/]`, `Cmd/Ctrl+Enter`); 4-tier inline SKU mapper; Footer actions: `Apply to Fridge`, `Check Off List`, `Confirm Both`. |
| **Responsive (Desktop & Mobile)** | `/recipes` | All viewports | Dedicated **Recipe Library** covering all 4 sourcing paths: search & filter by `origin` (`curated`, `url_import`, `ai_draft`, `user_manual`), prep time, pantry rescue, and Stage-1 blocked toggle; unified **+ Add Recipe** flows (**Import URL**, **Draft from Pantry (AI)**, and **Manual Entry**); 4-token nutrition & clinical badges; 1-click **Cook**, **Inspect Diff**, or **Add to Plan**. |
| **Responsive (Desktop-Optimized)** | `/planner` (plus Memory, Substitutions & Analytics) | ≥1024px | Global `Cmd/Ctrl+K` command palette; persistent active clinical profile pill; constraint ribbon (protein target, fiber, GL, carb basis badge, GLP-1 mode, dietary/allergen chips); 4-pillar recipe cards + compact nutrition badges; 3–7 day batch meal-plan generator (keyboard/single-pointer slot moves); Right diff drawer (`alreadyInPantry`, `needToBuy`, `verifyPantryStaple`, `optionalSmartSwaps`); pack consolidation & Amazon sync trigger; **Core Substitution Rules**, **Personal Matching Memory**, & **Nutrition/Cost Analytics** (`centsPerGramOfProtein`); clean print/PDF export (`@media print`) with QR link to Cook Mode and **Schema.org JSON-LD** (`Recipe`, `NutritionInformation`, `HowToStep`) on shared links. |
| **Responsive (Mobile-First)** | `/shop` | ≤640px | Offline-first **Store Aisle Order** / **Recipe Grouping** toggle; ≥48px check-off rows with retail pack-quantity sublabels; **Barcode + Nutrition Facts Panel OCR** (Native Vision / ZXing-WASM fallback + manual input); **push-to-talk voice add**; optional Amazon list sync status. |
| **Responsive (Mobile-First)** | `/pantry` | ≤640px | Sorted by `estimatedExpiresOn` (72h Urgent / Soon / Fresh / Leftover Countdown); ≥48px rows; **First-Hour Freeze** prompts on commit; **fridge photo draft scan** (tap-to-confirm chip deck); 1-tap actions: `Cook`, `Froze It` (extends FoodKeeper clock), and `Used It`; top `Pending uploads` retry chip if offline queue is non-empty. |
| **Responsive (Mobile-First)** | `/receipts/upload` | ≤640px | File/camera picker with guided viewfinder (**blur/glare/crease guidance** and **downward panoramic stitching** for long thermal rolls); `documentOrderStatus` selector (`final_settled` vs. `estimated_checkout_warning`); **single-thumb ambiguity chips** with **Handoff to Desktop** button; local retry queue list. |
| **Responsive (Mobile-First)** | `/recipes/:id/cook` | ≤640px | Large-type step cards (18–20px); Screen Wake Lock toggle + `visibilitychange` re-acquire; `0.5x / 1x / 2x` serving scaler; step checkboxes; inline tap-to-start timers; **hands-free push-to-talk voice control**; macro + sodium-verified swap drawer; `Finish & Deduct` action (no dosing math) + auto-generated **3–4 day leftover countdown chips**. |

---

## 5. Clinical, Safety & UX Guardrails

- **Regional Carb Basis (`carbBasis`):** Defaults to **Total Carbohydrate** (ADA/FDA) with an opt-in **Available ("Net") Carbohydrate** toggle and mandatory regional disclosure tracking `total_including_fiber` (US/Canada) vs. `available_excluding_fiber` (EU/UK/ANZ) so fiber is never double-subtracted.
- **Deterministic Nutrition Provenance:** Every macro and GL figure comes from authoritative national reference tables (USDA FDC, CNF, CoFID, CIQUAL, AFCD) with explicit confidence tiers (`lab_reference`, `branded_label`, `estimated_composite`), unrounded summation, and single-end display rounding—never LLM-guessed numbers.
- **Stage 1 Hard Binary Exclusions:** Automatically blocks recipes violating declared **US-9 + EU-14 allergens** (including lupin↔peanut cross-reactivity and derivatives like tahini→sesame), **Halal** rules (*haram* blocks + *mashbooh* warnings), **Non-Dialysis CKD** protein caps (≤1.3 g/kg/day), **SGLT2i** carbohydrate floors (≥50 g/day), and pregnancy high-mercury fish limits.
- **Phenotype, GLP-1 & Cardiometabolic Guardrails:**
  - **Type 1 / LADA Delayed Glucose Rise Badge:** Neutral informational badge when meals hit **≥30 g fat + carbs**, **≥40 g protein + carbs**, or **≥50 g protein with <10 g carbs**.
  - **GLP-1 Mode & Cardiometabolic Limits:** Auto-scales to smaller 20–30 g high-density plates tracked by **protein per 100 kcal**; flags **high sodium** (>750 mg/meal, or >650 mg in CKD mode) and **high saturated fat** (≥10% kcal).
  - **Food-Sequencing & GI Prep Modifiers:** Opt-in meal-order tips (non-starchy veg and protein before starches—**automatically suppressed** for pediatric/adolescent profiles or disordered-eating flags) and GI prep modifiers (*al dente* pasta, cook-and-cool resistant starch).
- **HITL Macro-Variance Gating:** Forces human review (`needs_review`) whenever **OCR confidence <0.85**, **entity similarity <0.88**, **receipt checksum drift >$0.05**, candidate food matches vary by **>5 g carbs or >4 g protein per 100 g**, or any allergen/halal boundary diverges across top candidates.
- **Accessibility:** WCAG 2.2 AA+ contrast (≥4.5:1 normal text, ≥3:1 large text, UI controls, and ≥2 px focus rings), 200% reflow zoom, ≥48px mobile tap targets (44px minimum), Okabe-Ito colorblind-safe accents (`#0072B2` blue, `#009E73` bluish-green, `#E69F00` amber-orange) paired with text/icons, and descriptive `aria-label` strings on compact nutrition badges.

---

## 6. Explicit v1 Non-Goals (Out of Scope)

- **No insulin, bolus, or medication dosing calculators** (and no diagnostic/CGM alert logic).
- **No native Android/iOS apps** or app-store pipelines in v1.
- **No multi-device CRDT / PowerSync sync engine** (replaced by hosted SQLite DB + `uploadQueue.ts` with UUIDv7 idempotency keys and signed deltas).
- **No code-level fork** of Mealie, Groly, or KitchenOwl (patterns only).
- **No complex multi-tenant admin/RBAC panels** beyond simple switchable household profiles.
