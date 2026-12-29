# App Schema & Capability Checklist

# App Schema & Capability Checklist (AI Studio Design Brief)

**Purpose:** This document defines *what* the application must do, *what data* it must track, and *what safety/UX invariants* it must enforce—**without prescribing rigid menus, tabs, or pixel layouts**. Google AI Studio has full creative freedom over navigation, visual hierarchy, and component arrangement, provided every capability below is accessible and every invariant holds.

---

## 1. Non-Negotiable System & Clinical Invariants (Apply Everywhere)

- [ ] **General Wellness Boundary:** Meal planning and nutrition education only. **Zero** insulin, bolus, or medication dosing calculators, and no diagnostic/CGM alert logic.
- [ ] **Neuro-Symbolic Separation (Zero Math in UI):** React components never compute macros, glycemic load, yields, or checksums. All nutrition, clinical gates, and currency math come from backend/service contracts (`src/types/contracts.ts`, `src/services/mockApiClient.ts`).
- [ ] **Regional Carb Basis (`carbBasis`):** Explicit toggle and persistent disclosure between `total_including_fiber` (US/Canada default) and `available_excluding_fiber` (EU/UK/ANZ) so fiber is never double-subtracted.
- [ ] **Deterministic Nutrition Provenance:** Macros, fiber, sodium, saturated fat, and leucine trace to national reference tables (USDA FDC, CNF, CoFID, CIQUAL, AFCD) with unrounded summation and single-end display rounding.
- [ ] **Stage 1 Hard Binary Exclusions:** Recipes violating active profile gates are blocked/hidden with a clear reason:
  - Non-dialysis CKD protein cap (≤1.3 g/kg/day)
  - SGLT2i carbohydrate floor (≥50 g/day)
  - Pregnancy high-mercury fish limits
  - US-9 + EU-14 allergen derivative graph (e.g., lupin↔peanut, tahini→sesame)
  - Halal rules (*haram* blocks + *mashbooh* flags)
- [ ] **Phenotype, GLP-1 & Cardiometabolic Badges:**
  - **T1D/LADA Delayed Glucose Rise Badge:** Neutral info badge when meal hits ≥30 g fat + carbs, ≥40 g protein + carbs, or ≥50 g protein with <10 g carbs.
  - **GLP-1 Mode:** Scales to smaller 20–30 g high-density plates tracked by protein per 100 kcal.
  - **Cardiometabolic Flags:** High sodium (>750 mg/meal; >650 mg in CKD) and high saturated fat (≥10% kcal).
  - **Food-Sequencing & GI Prep:** Opt-in meal-order tips (auto-suppressed for pediatric/adolescent profiles or disordered-eating flags) and GI prep modifiers (*al dente*, cook-and-cool resistant starch).
- [ ] **Accessibility & Tone:** WCAG 2.2 AA+ contrast (≥4.5:1 text, ≥3:1 controls, ≥2px focus rings), 200% reflow zoom, 44–48px touch targets on mobile, Okabe-Ito colorblind-safe accents paired with text/icons, descriptive `aria-label`s on compact nutrition badges, and neutral, non-shaming ADA/ADCES language.

---

## 2. Core Data Entities & Sync Contracts

- [ ] **Household & Clinical Profiles:** Dual-role household (At-Home Cook + Caregiver/Planner) with switchable active clinical profile, allergen/halal rules, `carbBasis`, GLP-1 toggle, and age-band (for ≥2.5 g vs. ≥3.0 g leucine target).
- [ ] **Core Substitution Rules (`CoreSubstitutionRule`):** User-defined household auto-swaps (e.g., `sugar` → `"preferred sugar name"` + optional conversion ratio) that automatically replace ingredients on import/plan and trigger deterministic macro/clinical recalculation.
- [ ] **Receipt & Audit Records:** Raw image/PDF, bounding-box coordinates, parsed line items (with `9xxxx` organic PLUs, `4PK`/`12CT` multi-packs, 8–14 digit UPCs), stripped tax/fee/void lines, checksum drift, `needs_review` flags, and optimistic locking (`version` + `claimedByDeviceId`).
- [ ] **4-Tier Matching Memory & Price History:** Store-scoped mapping table (Tier 1 Personal Exact → Tier 2 Personal Fuzzy ≥85% → Tier 3 Global Store Exact → Tier 4 Global Store Fuzzy ≥90% + Vector fallback) plus actual historical unit prices per store chain.
- [ ] **Pantry Ledger (Delta-Based):** Items with USDA FoodKeeper expiry windows (72h Urgent / Soon / Fresh), storage state (fridge/freezer/pantry), and append-only signed `-qty`/`+qty` delta events (`RECEIPT_COMMIT`, `COOK_DEDUCTION`, `MANUAL_AUDIT`).
- [ ] **Recipes & Meal Plans:** Copyright-safe imported facts (`importedFactsOnly: true`—no scraped headnotes/photos), user-only **Personal Meal & Medication Notes** (never parsed for dosing), 4-pillar scores, 3-bucket pantry diffs, and 3–7 day batch plans.
- [ ] **Offline Outbox (`uploadQueue`):** Queues receipt uploads, shopping check-offs, and cook deductions with **UUIDv7 idempotency keys** and visible pending-sync status.

---

## 3. Capability Checklist (Design-Free by User Intent)

*AI Studio may organize these capabilities into any navigation structure (tabs, drawers, modals, command palettes, or split views) suited to desktop vs. mobile.*

### A. Clinical Profile & Core Substitutions
- [ ] View and switch the **Active Clinical Profile** at a glance (showing active constraints like protein target, GL limit, `carbBasis`, GLP-1 mode, allergens).
- [ ] Manage **Core Substitutions**: add, edit, or toggle default ingredient auto-swaps (e.g., `sugar` → `"preferred sugar name"`) with automatic macro/GL recalculation.

### B. Receipt Capture, Ingestion & Audit
- [ ] **Mobile Capture:** Guided camera/file upload with blur/glare/crease alerts, downward panoramic stitching for long thermal receipts, settled vs. estimated checkout warning, and offline retry queue.
- [ ] **Quick Mobile Triage:** Single-thumb ambiguity chips for quick fixes, plus a **Handoff to Desktop** action for complex receipts.
- [ ] **Desktop Audit:** Split-view receipt image with bounding boxes alongside an exception-first (`needs_review`) line-item grid; keyboard triage (`↑/↓`, `Enter`, `A`, `M`, `X`, `[/]`, `Cmd/Ctrl+Enter`); inline 4-tier SKU matcher; expandable non-food/tax/void drawer.
- [ ] **HITL Triggers:** Automatically flag lines when OCR confidence <0.85, entity similarity <0.88, checksum drift >$0.05, candidate macro variance >5 g carbs or >4 g protein/100 g, or allergen/halal status diverges.
- [ ] **Commit Actions:** One-click **Apply to Pantry**, **Check Off Shopping List**, or **Confirm Both**—saving overrides to Tier 1 Personal Matching Memory, updating historical prices, and triggering **First-Hour Freeze** prompts for 1–2 day raw meat/fish.

### C. Expiry-First Pantry & Fridge Rescue
- [ ] **Expiry-Sorted Inventory:** Surface items by urgency (**72h Urgent** / **Soon** / **Fresh**) plus **3–4 day leftover countdown chips**.
- [ ] **1-Tap Stock Actions:** **Cook** (filter matching recipes), **Froze It** (extend FoodKeeper clock), and **Used It** (emit `-qty` delta).
- [ ] **Fridge Photo Draft Scan:** Snap fridge/shelf photo → tap-to-confirm chip deck to log items without manual typing.

### D. Recipe Import, Scoring & 3-Bucket Diff
- [ ] **Copyright-Safe Import & Scaling:** Import recipe URLs (`importedFactsOnly: true`), parse/normalize ingredients, apply **Core Substitutions** automatically, and scale servings (`0.5x / 1x / 2x`).
- [ ] **Personal Meal & Medication Notes:** Free-text note field on recipes (user-only, never parsed for dosing).
- [ ] **4-Pillar Deterministic Scoring:** Rank recipes by **Glycemic Stability (30%)**, **Protein & Leucine Parity (25%)**, **Pantry Expiry Rescue (25%)**, and **Cost & Prep Fit (20%)**.
- [ ] **3-Bucket Recipe Diff:** Show *Already in Fridge/Pantry*, *Need to Buy*, and *Optional Smart Swaps* for any recipe or plan.

### E. Weekly Batch Planning & Consolidation
- [ ] **3–7 Day Batch Planner:** Generate or adjust multi-day plans using **Shared-Ingredient Batch Optimization** (maximizing shared greens, herbs, and proteins across the week to minimize unique SKUs).
- [ ] **Pack & Cut Consolidation:** Aggregate raw purchase weights (using USDA raw-to-cooked yield factors), unify fragmented cuts (e.g., breast + thighs → single tray), and quantize to retail pack sizes (with 10% waste-tolerance scale-down suggestions).

### F. Smart Shopping & Amazon Sync
- [ ] **Offline-First Shopping List:** Toggle between **Store Aisle Order** and **Recipe Grouping**, with 48px check-off rows, retail pack-quantity sublabels, and a collapsible **"Verify Pantry Staples"** reminder.
- [ ] **In-Store Capture:** **Barcode + Nutrition Facts Panel OCR** (Native Vision / ZXing-WASM fallback + manual entry) and **push-to-talk voice add**.
- [ ] **Amazon Shopping List Integration:** One-click export/sync of consolidated **Need to Buy** items (pack-aware) to Amazon Shopping List / Amazon Fresh / Whole Foods via outbound webhook/adapter, with explicit user confirmation before external sync.

### G. Hands-Free Cooking & Stock Deduction
- [ ] **Kitchen Cook Mode:** Large-type step cards (18–20px), Screen Wake Lock (`visibilitychange` re-acquire), `0.5x / 1x / 2x` scaler, inline tap-to-start timers, and **hands-free push-to-talk voice control**.
- [ ] **Macro- & Sodium-Verified Swaps:** In-cook swap drawer that preserves glycemic, protein, and sodium guardrails.
- [ ] **Finish & Deduct:** Emit signed `-qty` pantry deltas and auto-generate **3–4 day leftover countdown chips**.

### H. Power-User, Analytics, Print & Share
- [ ] **Desktop Power Tools:** Global `Cmd/Ctrl+K` command palette, **Personal Matching Memory** manager, and **Nutrition/Cost Analytics** (including spending per gram of protein).
- [ ] **Print & Share:** Clean `@media print` / PDF recipe sheets with a QR link to mobile Cook Mode, plus **Schema.org JSON-LD** (`Recipe`, `NutritionInformation`, `HowToStep`) on shared read-only links.

---

## 4. Responsive Surface Expectations (Constraints, Not Layouts)

* **Desktop Workbench (`≥1024px`):** Optimized for keyboard-first triage, side-by-side receipt/diff inspection, multi-day planning, memory training, and analytics.
* **Mobile Companion (`≤640px`):** Optimized for one-thumb in-store shopping, receipt/fridge photo capture, expiry triage, and hands-free kitchen cooking (44–48px tap targets, minimal typing).

---

## 5. Explicit v1 Non-Goals (Do Not Design UI For)

* Insulin/bolus/medication dosing calculators or diagnostic/CGM alerts.
* Native iOS/Android app-store shells or CRDT/PowerSync conflict-resolution UIs.
* Multi-tenant admin/RBAC consoles beyond Mom + Caregiver household access.