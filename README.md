# Diabetes-Friendly High-Protein Recipe, Pantry & Receipt App (v1 Starter)

A starter framework for building the **At-Home Android + Desktop Caregiver Workbench** frontend in **Google AI Studio**, backed by a unified SQLite schema (`src/db/schema.sql`), strict TypeScript contracts (`src/types/contracts.ts`), and deterministic mock data (`src/db/seed.json`) ready to transition to a hosted backend.

## Repository Layout

```text
diabetes-recipe-app/
├── README.md
├── public/
│   └── mock-receipt-kroger.svg           # Mock Kroger receipt aligned to seed.json bounding boxes
├── docs/
│   ├── APPLICATION_PROFILE.md            # Unified product spec & 6 screen contracts
│   ├── AI_STUDIO_RULES.md                # Non-negotiable clinical, safety, accessibility & UX rules
│   ├── App Schema & Capability Checklist.md # Design-free capability brief for AI Studio
│   ├── Core Functionality Work List.md   # Phased engineering work list
│   └── Diabetes Recipe & Receipt App.md  # Full archival clinical & technical research
└── src/
    ├── types/
    │   └── contracts.ts                  # Unified TypeScript DTOs & ApiClient interface
    ├── db/
    │   ├── schema.sql                    # Unified SQLite DDL (14 tables, ready for sqlite3 / Turso / D1)
    │   └── seed.json                     # Deterministic mock data aligned to contracts.ts
    └── services/
        ├── mockApiClient.ts              # localStorage-backed adapter implementing full ApiClient
        ├── httpApiClient.ts              # HTTP adapter stub for future hosted API
        └── uploadQueue.ts                # Lightweight browser retry queue for offline uploads
```

## Step 1: Import into Google AI Studio

Import this repository into **Google AI Studio** and use this as your first prompt:

> Read `docs/APPLICATION_PROFILE.md`, `docs/App Schema & Capability Checklist.md`, `docs/AI_STUDIO_RULES.md`, `src/types/contracts.ts`, and `src/db/seed.json` (skip `docs/Diabetes Recipe & Receipt App.md` to preserve context).
> Wire the UI exclusively to `src/services/mockApiClient.ts` and `src/services/uploadQueue.ts`.
> Do not compute nutrition, glycemic load, yield, checksum, or insulin math in React components—render precomputed values from `mockApiClient`.
> Build all 6 routes defined in `docs/APPLICATION_PROFILE.md`: `/receipts/:id/review`, `/planner`, `/m/shop`, `/m/pantry`, `/m/receipt-upload`, and `/m/recipes/:id/cook`.

## Step 2: Transition to a Real Hosted SQLite Backend Later

When you are ready to connect a hosted backend (FastAPI, Node/Express, Cloudflare Workers + D1, or Turso):

```bash
sqlite3 app.db < src/db/schema.sql
```

Then swap your frontend service import from `mockApiClient` to `httpApiClient` without rewriting your React components.
