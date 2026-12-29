import type {
  ApiClient,
  CommitTarget,
  PantryDelta,
  PantryItem,
  Receipt,
  Recipe,
  RecipeDiffResult,
  ShoppingListItem,
  UserClinicalProfile,
} from '../types/contracts';

const API_BASE = '/api';
const REQUEST_TIMEOUT_MS = 8000;

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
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
  getClinicalProfile: () => fetchJson<UserClinicalProfile>('/profile'),

  updateClinicalProfile: (patch) =>
    fetchJson<UserClinicalProfile>('/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  listReceipts: () => fetchJson<Receipt[]>('/receipts'),

  getReceipt: (receiptId) => fetchJson<Receipt | null>(`/receipts/${receiptId}`),

  resolveReceiptLineItem: (receiptId, lineItemId, selection) =>
    fetchJson<Receipt>(`/receipts/${receiptId}/lines/${lineItemId}/resolve`, {
      method: 'POST',
      body: JSON.stringify(selection),
    }),

  commitReceipt: (receiptId: string, target: CommitTarget) =>
    fetchJson<Receipt>(`/receipts/${receiptId}/commit`, {
      method: 'POST',
      body: JSON.stringify({ target }),
    }),

  listPantry: () => fetchJson<PantryItem[]>('/pantry'),

  freezePantryItem: (pantryItemId) =>
    fetchJson<PantryItem>(`/pantry/${pantryItemId}/freeze`, { method: 'POST' }),

  markPantryItemUsed: async (pantryItemId) => {
    await fetchJson<void>(`/pantry/${pantryItemId}/used`, { method: 'POST' });
  },

  listRecipes: () => fetchJson<Recipe[]>('/recipes'),

  getRecipe: (recipeId) => fetchJson<Recipe | null>(`/recipes/${recipeId}`),

  getRecipeDiff: (recipeId) => fetchJson<RecipeDiffResult>(`/recipes/${recipeId}/diff`),

  applyCookDeduction: (recipeId, scaleMultiplier) =>
    fetchJson<PantryDelta[]>(`/recipes/${recipeId}/cook-deduction`, {
      method: 'POST',
      body: JSON.stringify({ scaleMultiplier }),
    }),

  listShoppingList: () => fetchJson<ShoppingListItem[]>('/shopping-list'),

  toggleShoppingListItem: (itemId, checked) =>
    fetchJson<ShoppingListItem>(`/shopping-list/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ checked }),
    }),
};
