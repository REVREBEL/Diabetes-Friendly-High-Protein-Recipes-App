# Diabetes-Friendly High-Protein Recipe, Pantry & Receipt App (v1 Starter)

A starter framework for building the **At-Home Android + Desktop Caregiver Workbench** frontend in **Google AI Studio**, backed by a real SQLite schema (`src/db/schema.sql`) and deterministic mock data (`src/db/seed.json`) ready to transition to a hosted backend.

## Repository Layout

```text
diabetes-recipe-app/
├── README.md
├── docs/
│   ├── APPLICATION_PROFILE.md      # Concrete v1 product spec & 5 screen contracts
│   └── AI_STUDIO_RULES.md          # Non-negotiable clinical, safety & UX guardrails
└── src/
    ├── types/
    │   └── contracts.ts            # Shared TypeScript DTOs & ApiClient interface
    ├── db/
    │   ├── schema.sql              # Real SQLite DDL (ready for sqlite3 / Turso / D1)
    │   └── seed.json               # Deterministic mock data with clinical edge cases
    └── services/
        ├── mockApiClient.ts        # localStorage-backed adapter for Google AI Studio
        ├── httpApiClient.ts        # Placeholder HTTP adapter for future hosted API
        └── uploadQueue.ts          # Lightweight browser retry queue for offline uploads
```

## Step 1: Import into Google AI Studio

Push this repository to GitHub, import it into **Google AI Studio**, and use this as your first prompt:

> Read `docs/APPLICATION_PROFILE.md`, `docs/AI_STUDIO_RULES.md`, `src/types/contracts.ts`, `src/db/schema.sql`, and `src/db/seed.json`.
> Wire the UI exclusively to `src/services/mockApiClient.ts` and `src/services/uploadQueue.ts`.
> Do not compute nutrition, glycemic load, or insulin math in React components—render precomputed values from `mockApiClient`.
> Build the 5 routes defined in `docs/APPLICATION_PROFILE.md`: `/receipts/:id/review`, `/planner`, `/m/pantry`, `/m/receipt-upload`, and `/m/recipes/:id/cook`.

## Step 2: Transition to a Real Hosted SQLite Backend Later

When you are ready to connect a hosted backend (FastAPI, Node/Express, Cloudflare Workers + D1, or Turso):

```bash
sqlite3 app.db < src/db/schema.sql
```

Then swap your frontend service import from `mockApiClient` to `httpApiClient` without rewriting your React components.
