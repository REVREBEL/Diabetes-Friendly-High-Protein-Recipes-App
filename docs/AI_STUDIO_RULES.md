# Google AI Studio Build Rules & Guardrails

These rules are **non-negotiable** when generating or modifying UI code for the **Diabetes-Friendly High-Protein Recipe, Pantry & Receipt App**.

---

## 1. Authoritative Spec Files (Read These First)
Treat these files as the single source of truth:
1. `docs/APPLICATION_PROFILE.md` — Product scope, dual-role workflows, and 6 route contracts.
2. `docs/App Schema & Capability Checklist.md` — Full capability checklist and invariants.
3. `src/types/contracts.ts` — Canonical TypeScript DTOs and `ApiClient` interface.
4. `src/db/seed.json` — Deterministic mock data aligned with `contracts.ts` (includes clinical edge cases).
5. `src/services/mockApiClient.ts` & `src/services/uploadQueue.ts` — The **only** data layer React components may call.

> **Context Budget Note:** Do **not** ingest `docs/Diabetes Recipe & Receipt App.md` (161 KB archival research) unless explicitly asked about a specific clinical citation.

---

## 2. Hard Clinical & Regulatory Boundaries
- **General Wellness Only:** Meal planning, pantry tracking, and nutrition education only. **NEVER** generate insulin calculators, bolus suggestions, medication dosing inputs, or CGM/diagnostic alerts.
- **Zero Math in React Components:** Never compute macros, Glycemic Load (GL), carb-to-fiber ratios, leucine, raw-to-cooked yields, or receipt checksums in JSX/TSX. Always render precomputed values returned by `mockApiClient`.
- **Regional Carb Basis (`carbBasis`):** Always display the active basis (`Total Carbs` for `total_including_fiber` vs. `Available Carbs` for `available_excluding_fiber`) so dietary fiber is never double-subtracted.
- **Stage 1 Binary Exclusions:** Recipes with `clinicalBadges.stage1Exclusion.blocked === true` (including Peanut ↔ Lupin cross-reactivity) must be visually blocked/hidden with the exact reason(s) shown.
- **GLP-1 Mode Rules:** When `comorbidities.glp1Mode` is active, cap meal fat at **<12–15 g/meal** (to reduce delayed gastric emptying/nausea), surface **protein per 100 kcal**, and apply **"eat protein first"** card ordering.
- **SGLT2i Safety Rule:** When `comorbidities.sglt2Inhibitor` is active, **disable ketogenic / very-low-carb presets** and display a neutral educational banner enforcing a deterministic carbohydrate floor (**≥30–35% of energy/meal or ≥130 g/day**) to mitigate euglycemic DKA risk.
- **CKD Stages 3–5 Ceilings:** When `comorbidities.nonDialysisCkdG3ToG5` is active, enforce protein caps (`≤1.3 g/kg/day`), tighten meal sodium flags (`>650 mg/meal`), and surface daily ceilings for **Potassium (<2,000 mg/day)**, **Phosphorus (<1,000 mg/day)**, and KDIGO **Sodium (<2,000 mg/day)**.
- **Personal Notes Safety:** `personalMealAndMedicationNotes` is strictly user-only free text—never parse it for dosing or clinical logic.
- **Copyright-Safe Imports:** Enforce `importedFactsOnly: true` (ingredient facts and steps only; no scraped headnotes or third-party photos).
- **Food-Sequencing Suppression:** Never display `foodSequencingTip` if the active profile has `pediatricOrAdolescent` or `disorderedEatingFlag` set to `true`.

---

## 3. Surface Layouts & Interaction Patterns
- **Responsive Shell (`≥1024px` Desktop / `≤640px` Mobile):**
  - **Zone A (Collapsible Rail):** Primary navigation + persistent **Active Clinical Profile Pill** (e.g., `T2D · 30g+ Protein · Total Carbs · No Peanuts/Lupin`).
  - **Zone B (Fluid Center Canvas):** Split-screen Receipt Review Workbench or Planner grid.
  - **Zone C (Resizable Right Drawer):** Macro/Glycemic Profile Inspector & Recipe-to-List Diff panel.
  - **Zone D (Top/Bottom Chrome):** Global `Cmd/Ctrl+K` command palette and sync/checksum status.
- **Desktop Receipt Audit Grid (`/receipts/:id/review`):**
  - Left 42% receipt image with **outline-style bounding boxes** (never opaque highlights); Right 58% WAI-ARIA `role="grid"` with **roving tabindex** and keyboard triage (`↑/↓`, `Enter`, `A`, `M`, `X`, `[/]`, `Cmd/Ctrl+Enter`).
  - **Fixed Column Order:** `[Status] · [Raw Receipt Text] · [Mapped Ingredient / SKU] · [Qty & Normalized Weight] · [Net Price & Discount] · [Storage Zone & Est. Shelf Life] · [Action]`.
  - Render `needs_review` status with an **amber diamond icon** and a hover tooltip showing the macro-variance rationale (e.g., `"Ambiguous yogurt: 3.6 g vs. 19.0 g carbs / 100 g"`).
- **Mobile Viewports (`≤640px`):**
  - Symmetrical **5-slot bottom navigation bar** clustered in the lower thumb arc: **Shop**, **Pantry**, **Capture**, **Cook**, **Plan**.
  - **≥48px** minimum tap target height on all rows, checkboxes, and action chips, with **expanded hit padding toward screen edges and corners** where thumb reach accuracy drops.
  - **18–20px** body copy in Cook Mode with Screen Wake Lock (`visibilitychange` re-acquire) and a visible `"Screen Awake"` indicator.
  - **Push-to-Talk Voice Control:** Always use a **hold-to-speak** pattern with a **visual transcript confirmation** before executing—never continuous open-mic listening.

---

## 4. Accessibility, Tone, Print & Visual Direction
- **Tone:** Neutral, calm, person-centered, non-shaming ADA/ADCES language (never `"good/bad food"`, `"cheat"`, or `"failed"`). Example: *"Faster-digesting carbohydrate—would you like to pair with extra greens?"*
- **WCAG 2.2 AA+ Contrast:** ≥4.5:1 for normal text, ≥3:1 for large text, UI controls, and ≥2 px visible focus rings. Support 200% zoom reflow.
- **Colorblind-Safe Palette (Okabe-Ito):** Pair every status color with text and/or a geometric icon:
  - `#0072B2` Blue — Protein / Primary Info
  - `#009E73` Bluish-Green — Total Carbohydrate / Fiber / Fresh / On-Target
  - `#E69F00` Amber-Orange — Glycemic Load / Needs Review / Urgent 72h
- **4-Token Numeric Nutrition Badge:**
  - Format: `34g P · 28g TC · 9g Fib · GL 8 (Low)` using `font-variant-numeric: tabular-nums`.
  - Set `aria-hidden="true"` on the abbreviated tokens and wrap the badge in a descriptive `aria-label` citing the national reference table (e.g., `"Per serving: 34 grams protein, 28 grams total carbohydrate, 9 grams dietary fiber, estimated low glycemic load of 8. Nutrition calculated from USDA FoodData Central."`).
- **Print / PDF CSS (`@media print`):**
  - Enforce `@page { size: auto; margin: 14mm; }` and apply `break-inside: avoid` to the **Macro/Glycemic Summary Box**, **Ingredient Checklist**, **Food-Sequencing Note**, and **Step Cards**.
- **Aesthetic Direction:** Clean, high-contrast light theme optimized for bright kitchen counters and grocery store aisles.

---

## 5. Architecture & Code Hygiene
- Do not modify `src/types/contracts.ts` or drop fields from `ApiClient` to work around UI shortcuts.
- All external sync actions (such as `syncToAmazonList`) must require an explicit user confirmation step before firing.
- Never hardcode API keys or secrets in frontend components.
