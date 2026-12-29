# Google AI Studio Build Rules & Guardrails

These rules are **non-negotiable** when generating or modifying UI code for the **Diabetes-Friendly High-Protein Recipe, Pantry & Receipt App**.

---

## 1. Authoritative Spec Files (Read These First)
Treat these files as the single source of truth:
1. `docs/APPLICATION_PROFILE.md` — Product scope, dual-role workflows, and 6 route contracts.
2. `docs/App Schema & Capability Checklist.md` — Full capability checklist and invariants.
3. `src/types/contracts.ts` — Canonical TypeScript DTOs and `ApiClient` interface.
4. `src/db/seed.json` — Deterministic mock data aligned with `contracts.ts`.
5. `src/services/mockApiClient.ts` & `src/services/uploadQueue.ts` — The **only** data layer React components may call.

> **Context Budget Note:** Do **not** ingest `docs/Diabetes Recipe & Receipt App.md` (161 KB archival research) unless explicitly asked about a specific clinical citation.

---

## 2. Hard Clinical & Regulatory Boundaries
- **General Wellness Only:** Meal planning, pantry tracking, and nutrition education only. **NEVER** generate insulin calculators, bolus suggestions, medication dosing inputs, or CGM/diagnostic alerts.
- **Zero Math in React Components:** Never compute macros, Glycemic Load (GL), carb-to-fiber ratios, leucine, raw-to-cooked yields, or receipt checksums in JSX/TSX. Always render precomputed values returned by `mockApiClient`.
- **Regional Carb Basis (`carbBasis`):** Always display the active basis (`Total Carbs` for `total_including_fiber` vs. `Available Carbs` for `available_excluding_fiber`) so dietary fiber is never double-subtracted.
- **Stage 1 Binary Exclusions:** Recipes with `clinicalBadges.stage1Exclusion.blocked === true` must be visually blocked/hidden with the exact reason(s) shown.
- **Personal Notes Safety:** `personalMealAndMedicationNotes` is strictly user-only free text—never parse it for dosing or clinical logic.
- **Copyright-Safe Imports:** Enforce `importedFactsOnly: true` (ingredient facts and steps only; no scraped headnotes or third-party photos).
- **Food-Sequencing Suppression:** Never display `foodSequencingTip` if the active profile has `pediatricOrAdolescent` or `disorderedEatingFlag` set to `true`.

---

## 3. Accessibility, Tone & Visual Direction
- **Tone:** Neutral, calm, person-centered, non-shaming ADA/ADCES language (never "good/bad food", "cheat", or alarmist red guilt indicators).
- **WCAG 2.2 AA+ Contrast:** ≥4.5:1 for normal text, ≥3:1 for large text, UI controls, and ≥2 px visible focus rings. Support 200% zoom reflow.
- **Colorblind-Safe Palette (Okabe-Ito):** Pair every status color with text and/or an icon:
  - Primary / Info: `#0072B2` (Blue)
  - Positive / Fresh / On-Target: `#009E73` (Bluish-Green)
  - Warning / Needs Review / Urgent 72h: `#E69F00` (Amber-Orange)
- **Touch & Kitchen Ergonomics:**
  - Mobile routes (`/m/*`, ≤640px): **≥48px** minimum tap target height on all rows, checkboxes, and action chips; **18–20px** body copy in Cook Mode.
  - Desktop Receipt Audit (`/receipts/:id/review`, ≥1024px): WAI-ARIA `role="grid"` with roving tabindex and keyboard shortcuts (`↑/↓`, `Enter`, `A`, `M`, `X`, `[/]`, `Cmd/Ctrl+Enter`).
- **Aesthetic Direction:** Clean, high-contrast light theme optimized for bright kitchen counters and grocery store aisles. Use `font-variant-numeric: tabular-nums` on all macro badges, weights, timers, and currency totals, and add descriptive `aria-label` attributes to compact nutrition pills.

---

## 4. Architecture & Code Hygiene
- Do not modify `src/types/contracts.ts` or drop fields from `ApiClient` to work around UI shortcuts.
- All external sync actions (such as `syncToAmazonList`) must require an explicit user confirmation step before firing.
- Never hardcode API keys or secrets in frontend components.
