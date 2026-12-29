import type {
  AmazonSyncRequest,
  AmazonSyncResult,
  ApiClient,
  BatchMealPlan,
  BatchPlanRequest,
  ClinicalProfile,
  ConsolidatedShoppingItem,
  CoreSubstitutionRule,
  FridgeScanProposal,
  ManualRecipeInput,
  PantryDraftRequest,
  NutritionCostAnalytics,
  PantryItem,
  PersonalMatchingMemoryEntry,
  ReceiptRecord,
  Recipe,
  RecipeDiffBucket,
  UUIDv7,
} from '../types/contracts';

const API_BASE = '/api';
const REQUEST_TIMEOUT_MS = 8000;

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`API ${res.status}: ${res.statusText}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeoutId);
  }
}

export const httpApiClient: ApiClient = {
  // Profiles & Core Substitutions
  listClinicalProfiles: (householdId) =>
    fetchJson<ClinicalProfile[]>(`/households/${householdId}/profiles`),

  getClinicalProfile: (profileId) => fetchJson<ClinicalProfile | null>(`/profiles/${profileId}`),

  setActiveClinicalProfile: (profileId) =>
    fetchJson<ClinicalProfile>(`/profiles/${profileId}/activate`, { method: 'POST' }),

  updateClinicalProfile: (profileId, patch) =>
    fetchJson<ClinicalProfile>(`/profiles/${profileId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  listCoreSubstitutions: (householdId) =>
    fetchJson<CoreSubstitutionRule[]>(`/households/${householdId}/substitutions`),

  upsertCoreSubstitution: (rule) =>
    fetchJson<CoreSubstitutionRule>(`/substitutions/${rule.id}`, {
      method: 'PUT',
      body: JSON.stringify(rule),
    }),

  // Receipt Ingestion & Audit
  listReceipts: (householdId) =>
    fetchJson<ReceiptRecord[]>(`/households/${householdId}/receipts`),

  uploadReceipt: (formData, idempotencyKey) =>
    fetchJson<ReceiptRecord>('/receipts/upload', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: formData,
    }),

  getReceipt: (receiptId) => fetchJson<ReceiptRecord | null>(`/receipts/${receiptId}`),

  resolveReceiptLineItem: (receiptId, lineItemId, selection) =>
    fetchJson<ReceiptRecord>(`/receipts/${receiptId}/lines/${lineItemId}/resolve`, {
      method: 'POST',
      body: JSON.stringify(selection),
    }),

  commitReceiptAudit: (params) =>
    fetchJson<{ receipt: ReceiptRecord; firstHourFreezeItemIds: UUIDv7[] }>(
      `/receipts/${params.receiptId}/commit`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': params.idempotencyKey },
        body: JSON.stringify(params),
      }
    ),

  // Personal Matching Memory
  listMatchingMemory: (householdId) =>
    fetchJson<PersonalMatchingMemoryEntry[]>(`/households/${householdId}/matching-memory`),

  // Pantry & Fridge Scan
  listPantryItems: (householdId) =>
    fetchJson<PantryItem[]>(`/households/${householdId}/pantry`),

  applyPantryDelta: (event) =>
    fetchJson<PantryItem>(`/pantry/${event.pantryItemId}/delta`, {
      method: 'POST',
      headers: { 'Idempotency-Key': event.idempotencyKey },
      body: JSON.stringify(event),
    }),

  freezePantryItem: (pantryItemId, idempotencyKey) =>
    fetchJson<PantryItem>(`/pantry/${pantryItemId}/freeze`, {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
    }),

  markPantryItemUsed: async (pantryItemId, idempotencyKey) => {
    await fetchJson<void>(`/pantry/${pantryItemId}/used`, {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  },

  scanFridgePhoto: (formData) =>
    fetchJson<FridgeScanProposal>('/pantry/fridge-scan', {
      method: 'POST',
      body: formData,
    }),

  // Recipes, Scoring & Diff
  importRecipeUrl: (url, householdId) =>
    fetchJson<Recipe>(`/households/${householdId}/recipes/import`, {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),

  createManualRecipe: (input: ManualRecipeInput) =>
    fetchJson<Recipe>(`/households/${input.householdId}/recipes`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  draftRecipeFromPantry: (request: PantryDraftRequest) =>
    fetchJson<Recipe>(`/households/${request.householdId}/recipes/draft-from-pantry`, {
      method: 'POST',
      body: JSON.stringify(request),
    }),

  listRankedRecipes: (householdId, profileId) =>
    fetchJson<Recipe[]>(`/households/${householdId}/recipes?profileId=${profileId}`),

  getRecipe: (recipeId) => fetchJson<Recipe | null>(`/recipes/${recipeId}`),

  getRecipeDiff: (recipeId, profileId, servingMultiplier) =>
    fetchJson<RecipeDiffBucket>(
      `/recipes/${recipeId}/diff?profileId=${profileId}&multiplier=${servingMultiplier}`
    ),

  // Batch Planner, Shopping & Amazon Sync
  generateBatchPlan: (request: BatchPlanRequest) =>
    fetchJson<BatchMealPlan>('/batch-plans/generate', {
      method: 'POST',
      body: JSON.stringify(request),
    }),

  listShoppingItems: (householdId) =>
    fetchJson<ConsolidatedShoppingItem[]>(`/households/${householdId}/shopping-list`),

  toggleShoppingItem: (itemId, checked, idempotencyKey) =>
    fetchJson<ConsolidatedShoppingItem>(`/shopping-list/${itemId}`, {
      method: 'PATCH',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ checked }),
    }),

  syncToAmazonList: (request: AmazonSyncRequest) =>
    fetchJson<AmazonSyncResult>('/shopping-list/amazon-sync', {
      method: 'POST',
      headers: { 'Idempotency-Key': request.idempotencyKey },
      body: JSON.stringify(request),
    }),

  // Cook Mode & Analytics
  finishAndDeductCook: (params) =>
    fetchJson<{ deductedCount: number; leftoverItem?: PantryItem }>(
      `/recipes/${params.recipeId}/cook-deduction`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': params.idempotencyKey },
        body: JSON.stringify(params),
      }
    ),

  getNutritionCostAnalytics: (householdId, periodDays) =>
    fetchJson<NutritionCostAnalytics>(
      `/households/${householdId}/analytics/nutrition-cost?periodDays=${periodDays}`
    ),
};
