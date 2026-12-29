# Core Functionality Work List-v3

# Core Functionality Work List (v1 Hosted-DB Edition)

Synthesized from the **Mealie**, **Groly**, and **KitchenOwl** codebase audits alongside the **Diabetes Recipe & Receipt App** research, **Application Profile-v2**, and user additions. Each item notes whether it adapts an existing donor pattern or is a net-new build.

---

## Phase 1: Core Data Safety, Outbox Sync & Clinical Engine (Backend + Contracts)

- [ ] **TypeScript Contracts & Mock Seam (`src/types/contracts.ts`, `src/services/mockApiClient.ts`)** — *Net-New*
  - Define UUIDv7 identifiers, `syncMeta` optimistic locking (`version` + `claimedByDeviceId`), `carbBasis` enum, and strict zero-clinical-math-in-React boundaries.
- [ ] **Lightweight Offline Outbox (`uploadQueue`)** — *Adapted from Groly (`pendingMutations.ts`, `apiTimeout.ts`)*
  - Queue offline receipt uploads, shopping check-offs, and cook deductions with client-generated **UUIDv7 idempotency keys** and **signed `-qty`/`+qty` delta events** (`RECEIPT_COMMIT`, `COOK_DEDUCTION`, `MANUAL_AUDIT`) instead of Last-Write-Wins overwrites.
- [ ] **Deterministic Nutrition & Yield Engine** — *Net-New (Replaces Mealie flat nutrition strings & Groly/KitchenOwl naive macro sums)*
  - Compute macros from authoritative national tables (USDA FDC, CNF, CoFID, CIQUAL, AFCD) with unrounded summation and single-end display rounding (FDA 21 CFR 101.9).
  - Enforce explicit regional `carbBasis` (`total_including_fiber` vs. `available_excluding_fiber`), USDA raw-to-cooked yield factors, Leucine lookup (≥2.5 g/serving; ≥3.0 g for age 50+) + Gorissen plant fractions, and ISO 26642 GI evidence coverage.
- [ ] **Stage 1 Hard Binary Clinical & Safety Gates** — *Net-New*
  - Block recipes violating non-dialysis CKD protein caps (≤1.3 g/kg/day), SGLT2i carb floors (≥50 g/day), pregnancy high-mercury fish limits, **US-9 + EU-14 allergen derivative graph** (lupin↔peanut, tahini→sesame), and **Halal** rules (*haram* blocks + *mashbooh* flags).
  - Enforce General Wellness boundary (zero insulin/medication dosing calculators).
- [ ] **Phenotype, GLP-1 & Cardiometabolic Guardrails** — *Net-New*
  - Trigger neutral **T1D/LADA Delayed Glucose Rise** badge (≥30 g fat + carbs, ≥40 g protein + carbs, or ≥50 g protein with <10 g carbs).
  - Support **GLP-1 Mode** (smaller 20–30 g high-density plates tracked by protein per 100 kcal), **sodium** (>750 mg/meal; >650 mg in CKD) and **saturated fat** (≥10% kcal) flags, opt-in **food-sequencing** tips (auto-suppressed for pediatric/disordered-eating profiles), and GI prep modifiers (*al dente*, cook-and-cool resistant starch).

---

## Phase 2: Receipt Ingestion, Matching Memory & Audit Workbench

- [ ] **Hybrid Receipt OCR & Semantic Parser** — *Net-New*
  - Cloud layout OCR + deterministic semantic parser + VLM fallback (~15% degraded thermal tail).
  - Parse `9xxxx` organic PLUs, multi-pack counts (`4PK`, `12CT`), and 8–14 digit UPCs; strip taxes, fees, non-food lines, and voids; verify receipt checksums.
- [ ] **4-Tier Store-Scoped Matching Memory & Price History** — *Adapted from Mealie (`use-search.ts`), Groly (`itemResolver.ts`), & KitchenOwl (`merge_item_id`)*
  - Resolve store strings via Tier 1 Personal Exact → Tier 2 Personal Fuzzy (≥85%) → Tier 3 Global Store Exact → Tier 4 Global Store Fuzzy (≥90%) + Hybrid Vector fallback.
  - Capture actual historical receipt unit prices per store chain to replace static national benchmarks.
- [ ] **HITL Macro-Variance Gating** — *Net-New*
  - Flag `needs_review` whenever OCR confidence <0.85, entity similarity <0.88, checksum drift >$0.05, candidate food matches vary by >5 g carbs or >4 g protein per 100 g, or allergen/halal status diverges.
- [ ] **Desktop Receipt Review Workbench (`/receipts/:id/review`)** — *Net-New*
  - Split-screen high-DPI receipt image with bounding boxes + WAI-ARIA `role="grid"` with roving tabindex and keyboard triage (`↑/↓`, `Enter`, `A`, `M`, `X`, `[/]`, `Cmd/Ctrl+Enter`).
  - Exception-first `needs_review` filter, 4-tier inline SKU mapper, expandable non-food/tax audit drawer, and one-click **Apply to Fridge** / **Check Off List** / **Confirm Both**.
- [ ] **Mobile Receipt Capture (`/m/receipt-upload`)** — *Net-New*
  - Guided viewfinder (blur/glare/crease alerts + auto-torch), downward panoramic stitching for long thermal rolls, single-thumb ambiguity chips with **Handoff to Desktop**, and settled vs. estimated checkout warning.

---

## Phase 3: Expiry-First Pantry, Recipe Engine & Desktop Planner

- [ ] **USDA FoodKeeper Pantry Ledger** — *Net-New (Replaces Mealie static join tables & KitchenOwl usage counters)*
  - Seed conservative USDA FoodKeeper expiration windows (72h Urgent / Soon / Fresh), automated **First-Hour Freeze** prompts on receipt commit for 1–2 day raw meat/fish, **Froze It** clock extension, and **3–4 day leftover countdown chips**.
- [ ] **Recipe Parsing, Scaling & Copyright-Safe Import** — *Adapted from Mealie (`NLPParser`, `BruteForceParser`, `RecipeScale`, `PillowMinifier`) & KitchenOwl (`@` tagging)*
  - Normalize ingredients and scale yields; enforce copyright-safe URL imports (`importedFactsOnly: true`—facts only, no scraped headnotes/photos) and a user-only **Personal Meal & Medication Notes** field (never parsed for dosing).
- [ ] **User-Defined Core Substitutions (Auto-Swap Rules)** — *Adapted from Mealie (`IngredientFoodSubstitution`, `RecipeDataSubstitutionManagerDialog.vue`) + Net-New Deterministic Recalculation*
  - Allow users to configure household-level default swaps (e.g., `sugar` → `"preferred sugar name"` with optional conversion ratio) so the app automatically substitutes them in imported/planned recipes, deterministically recalculates macros, GL, and allergen/clinical gates, and sends the preferred item to the **Need to Buy** list.
- [ ] **4-Pillar Deterministic Recipe Scoring & 3-Bucket Diff** — *Net-New*
  - Score recipes across **Glycemic Stability (30%)**, **Protein & Leucine Parity (25%)**, **Pantry Expiry Rescue (25%)**, and **Cost & Prep Fit (20%)**.
  - Output 3-bucket diff (*Already in Fridge/Pantry*, *Need to Buy*, *Optional Smart Swaps*).
- [ ] **Shared-Ingredient Batch Optimization (Weekly Basket Overlap)** — *Net-New (Extends Mealie `RecipeSuggestionMixin` & Blueprint 4-Pillar Scorer)*
  - Optimize 3–7 day meal plans as a unified batch to maximize shared perishable ingredients (greens, herbs, proteins) across the week and minimize unique SKUs on the **Need to Buy** list.
- [ ] **Desktop Planner, Memory & Analytics (`/planner`)** — *Adapted from Mealie (`useMealplans`) & KitchenOwl (`ViewsEnum.planner`)*
  - Persistent **Active Clinical Profile Pill**, global `Cmd/Ctrl+K` command palette, constraint ribbon, 3–7 day batch meal-plan generator, retail meat/protein pack consolidation, **Personal Matching Memory** trainer, and **Nutrition/Cost Analytics** (spending per gram of protein).
  - Clean `@media print` / PDF export (adapted from Mealie `RecipePdfRenderer`) with Cook Mode QR code and **Schema.org JSON-LD** (`Recipe`, `NutritionInformation`, `HowToStep`) on shared links.

---

## Phase 4: Mobile Shop, Pantry Rescue & Hands-Free Cook Mode

- [ ] **Mobile Shop View (`/m/shop`)** — *Adapted from Groly (offline lists, `BarcodeDetector`/WASM fallback) & KitchenOwl (`description_splitter.py`)*
  - Offline-first **Store Aisle Order** / **Recipe Grouping** toggle, 48px check-off rows with retail pack-quantity sublabels, **Barcode + Nutrition Facts Panel OCR** (Native Vision / ZXing-WASM fallback + manual input), and **push-to-talk voice add**.
- [ ] **Amazon Shopping List Integration** — *Net-New (Outbound webhook scaffolding adapted from Mealie `WebhookOut`)*
  - Export or sync consolidated "Need to Buy" items (with pack-aware quantities) to an Amazon Shopping List / Amazon Fresh / Whole Foods cart via outbound webhook or integration adapter, with explicit user confirmation before external sync.
- [ ] **Mobile Pantry Rescue (`/m/pantry`)** — *Net-New*
  - Expiry-first sorted list, 1-tap **Cook / Froze It / Used It** chips, **fridge photo draft scan** (tap-to-confirm chip deck), and top `Pending uploads` retry chip.
- [ ] **Mobile Cook Mode (`/m/recipes/:id/cook`)** — *Net-New (Upgrades Groly basic `wakeLockRecipes`)*
  - Large-type step cards (18–20px), Screen Wake Lock (`visibilitychange` re-acquire), `0.5x / 1x / 2x` serving scaler, inline tap-to-start timers, **hands-free push-to-talk voice control**, macro + sodium-verified swap drawer, and **Finish & Deduct** (`-qty` delta + leftover chips).
- [ ] **Accessibility & Inclusive UX** — *Net-New*
  - WCAG 2.2 AA+ contrast (≥4.5:1 text, ≥3:1 controls, ≥2px focus rings), 200% reflow zoom, 44–48px mobile tap targets, **Okabe-Ito** colorblind-safe 4-token nutrition badges with descriptive `aria-label`s, and neutral, non-shaming ADA/ADCES language.