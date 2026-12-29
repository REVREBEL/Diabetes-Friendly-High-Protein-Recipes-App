import seedData from '../db/seed.json';
import type {
  ApiClient,
  CommitTarget,
  MatchingMemoryEntry,
  PantryDelta,
  PantryItem,
  Receipt,
  Recipe,
  RecipeDiffResult,
  ShoppingListItem,
  UserClinicalProfile,
} from '../types/contracts';

const STORAGE_KEY = 'diabetes_app_mock_db_v1';

interface MockDatabase {
  userClinicalProfile: UserClinicalProfile;
  receipts: Receipt[];
  matchingMemory: MatchingMemoryEntry[];
  pantryItems: PantryItem[];
  pantryDeltas: PantryDelta[];
  recipes: Recipe[];
  shoppingListItems: ShoppingListItem[];
}

function cloneSeed(): MockDatabase {
  return JSON.parse(JSON.stringify(seedData)) as MockDatabase;
}

function loadDb(): MockDatabase {
  if (typeof window === 'undefined' || !window.localStorage) {
    return cloneSeed();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = cloneSeed();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as MockDatabase;
  } catch {
    return cloneSeed();
  }
}

function saveDb(db: MockDatabase): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function addDaysIsoDate(baseIsoDate: string, days: number): string {
  const d = new Date(baseIsoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const PANTRY_STAPLES = new Set(['olive_oil_extra_virgin', 'salt', 'black_pepper', 'garlic_powder']);

export const mockApiClient: ApiClient = {
  async getClinicalProfile(): Promise<UserClinicalProfile> {
    return loadDb().userClinicalProfile;
  },

  async updateClinicalProfile(patch: Partial<UserClinicalProfile>): Promise<UserClinicalProfile> {
    const db = loadDb();
    db.userClinicalProfile = {
      ...db.userClinicalProfile,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    saveDb(db);
    return db.userClinicalProfile;
  },

  async listReceipts(): Promise<Receipt[]> {
    return loadDb().receipts;
  },

  async getReceipt(receiptId: string): Promise<Receipt | null> {
    const db = loadDb();
    return db.receipts.find((r) => r.id === receiptId) ?? null;
  },

  async resolveReceiptLineItem(receiptId, lineItemId, selection): Promise<Receipt> {
    const db = loadDb();
    const receipt = db.receipts.find((r) => r.id === receiptId);
    if (!receipt) {
      throw new Error(`Receipt ${receiptId} not found`);
    }

    const line = receipt.lineItems.find((li) => li.id === lineItemId);
    if (!line) {
      throw new Error(`Receipt line item ${lineItemId} not found`);
    }

    line.canonicalIngredientId = selection.canonicalIngredientId;
    line.displayName = selection.displayName;
    line.macroVarianceFlagged = false;
    line.reviewStatus = 'approved';

    if (selection.saveToMatchingMemory && receipt.canonicalChainId) {
      const normalized = line.rawText.trim().toUpperCase();
      const existing = db.matchingMemory.find(
        (m) =>
          m.canonicalChainId === receipt.canonicalChainId &&
          m.rawTextNormalized === normalized
      );
      const now = new Date().toISOString();
      if (existing) {
        existing.canonicalIngredientId = selection.canonicalIngredientId;
        existing.displayName = selection.displayName;
        existing.lastUnitPrice = line.netLinePrice;
        existing.updatedAt = now;
      } else {
        db.matchingMemory.push({
          id: makeId('mem'),
          householdId: receipt.householdId,
          canonicalChainId: receipt.canonicalChainId,
          rawTextNormalized: normalized,
          canonicalIngredientId: selection.canonicalIngredientId,
          nutritionFoodId: selection.canonicalIngredientId,
          displayName: selection.displayName,
          lastUnitPrice: line.netLinePrice,
          updatedAt: now,
        });
      }
    }

    receipt.version += 1;
    receipt.updatedAt = new Date().toISOString();
    saveDb(db);
    return receipt;
  },

  async commitReceipt(receiptId: string, target: CommitTarget): Promise<Receipt> {
    const db = loadDb();
    const receipt = db.receipts.find((r) => r.id === receiptId);
    if (!receipt) {
      throw new Error(`Receipt ${receiptId} not found`);
    }

    const now = new Date().toISOString();
    const todayDate = now.slice(0, 10);

    const eligibleLines = receipt.lineItems.filter(
      (li) =>
        li.classification === 'edible_food' &&
        (li.reviewStatus === 'approved' || li.reviewStatus === 'auto_approved') &&
        li.canonicalIngredientId
    );

    if (target === 'fridge' || target === 'both') {
      for (const li of eligibleLines) {
        const qtyG = li.measuredWeightValue ?? 250;
        const existing = db.pantryItems.find(
          (p) => p.canonicalIngredientId === li.canonicalIngredientId && p.storageZone === 'fridge'
        );
        if (existing) {
          existing.quantityG += qtyG;
          existing.updatedAt = now;
          db.pantryDeltas.push({
            id: makeId('delta'),
            pantryItemId: existing.id,
            deltaG: qtyG,
            reason: 'RECEIPT_COMMIT',
            clientIdempotencyKey: makeId('idem'),
            createdAt: now,
          });
        } else {
          const newItem: PantryItem = {
            id: makeId('pantry'),
            householdId: receipt.householdId,
            canonicalIngredientId: li.canonicalIngredientId!,
            displayName: li.displayName,
            storageZone: 'fridge',
            quantityG: qtyG,
            purchasedAt: receipt.purchasedAt,
            estimatedExpiresOn: addDaysIsoDate(todayDate, 7),
            firstHourFreezePrompt: li.canonicalIngredientId!.includes('chicken'),
            sourceReceiptId: receipt.id,
            updatedAt: now,
          };
          db.pantryItems.push(newItem);
          db.pantryDeltas.push({
            id: makeId('delta'),
            pantryItemId: newItem.id,
            deltaG: qtyG,
            reason: 'RECEIPT_COMMIT',
            clientIdempotencyKey: makeId('idem'),
            createdAt: now,
          });
        }
      }
    }

    if (target === 'shopping_list' || target === 'both') {
      const committedIds = new Set(eligibleLines.map((li) => li.canonicalIngredientId));
      for (const item of db.shoppingListItems) {
        if (committedIds.has(item.canonicalIngredientId)) {
          item.checked = true;
          item.updatedAt = now;
        }
      }
    }

    receipt.state = 'COMMITTED_TO_INVENTORY';
    receipt.version += 1;
    receipt.updatedAt = now;
    saveDb(db);
    return receipt;
  },

  async listPantry(): Promise<PantryItem[]> {
    const db = loadDb();
    return [...db.pantryItems].sort((a, b) =>
      a.estimatedExpiresOn.localeCompare(b.estimatedExpiresOn)
    );
  },

  async freezePantryItem(pantryItemId: string): Promise<PantryItem> {
    const db = loadDb();
    const item = db.pantryItems.find((p) => p.id === pantryItemId);
    if (!item) {
      throw new Error(`Pantry item ${pantryItemId} not found`);
    }
    const now = new Date().toISOString();
    item.storageZone = 'freezer';
    item.firstHourFreezePrompt = false;
    item.estimatedExpiresOn = addDaysIsoDate(now.slice(0, 10), 90);
    item.updatedAt = now;

    db.pantryDeltas.push({
      id: makeId('delta'),
      pantryItemId: item.id,
      deltaG: 0,
      reason: 'FROZE_IT',
      clientIdempotencyKey: makeId('idem'),
      createdAt: now,
    });

    saveDb(db);
    return item;
  },

  async markPantryItemUsed(pantryItemId: string): Promise<void> {
    const db = loadDb();
    const idx = db.pantryItems.findIndex((p) => p.id === pantryItemId);
    if (idx === -1) return;
    const [removed] = db.pantryItems.splice(idx, 1);
    db.pantryDeltas.push({
      id: makeId('delta'),
      pantryItemId: removed.id,
      deltaG: -removed.quantityG,
      reason: 'MANUAL_AUDIT',
      clientIdempotencyKey: makeId('idem'),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
  },

  async listRecipes(): Promise<Recipe[]> {
    const db = loadDb();
    return [...db.recipes].sort((a, b) => b.fourPillarScore.total - a.fourPillarScore.total);
  },

  async getRecipe(recipeId: string): Promise<Recipe | null> {
    const db = loadDb();
    return db.recipes.find((r) => r.id === recipeId) ?? null;
  },

  async getRecipeDiff(recipeId: string): Promise<RecipeDiffResult> {
    const db = loadDb();
    const recipe = db.recipes.find((r) => r.id === recipeId);
    if (!recipe) {
      return { alreadyInPantry: [], needToBuy: [], verifyPantryStaple: [] };
    }

    const pantryByIngredient = new Map<string, number>();
    for (const p of db.pantryItems) {
      pantryByIngredient.set(
        p.canonicalIngredientId,
        (pantryByIngredient.get(p.canonicalIngredientId) ?? 0) + p.quantityG
      );
    }

    const alreadyInPantry = [];
    const needToBuy = [];
    const verifyPantryStaple = [];

    for (const ing of recipe.ingredients) {
      const available = pantryByIngredient.get(ing.canonicalIngredientId) ?? 0;
      if (available >= ing.weightG) {
        alreadyInPantry.push(ing);
      } else if (PANTRY_STAPLES.has(ing.canonicalIngredientId)) {
        verifyPantryStaple.push(ing);
      } else {
        needToBuy.push(ing);
      }
    }

    return { alreadyInPantry, needToBuy, verifyPantryStaple };
  },

  async applyCookDeduction(recipeId: string, scaleMultiplier: number): Promise<PantryDelta[]> {
    const db = loadDb();
    const recipe = db.recipes.find((r) => r.id === recipeId);
    if (!recipe) {
      throw new Error(`Recipe ${recipeId} not found`);
    }

    const now = new Date().toISOString();
    const deltas: PantryDelta[] = [];

    for (const ing of recipe.ingredients) {
      const neededG = Math.round(ing.weightG * scaleMultiplier);
      const pantryItem = db.pantryItems.find(
        (p) => p.canonicalIngredientId === ing.canonicalIngredientId
      );
      if (pantryItem) {
        const deductedG = Math.min(pantryItem.quantityG, neededG);
        pantryItem.quantityG = Math.max(0, pantryItem.quantityG - deductedG);
        pantryItem.updatedAt = now;
        const delta: PantryDelta = {
          id: makeId('delta'),
          pantryItemId: pantryItem.id,
          deltaG: -deductedG,
          reason: 'COOK_DEDUCTION',
          clientIdempotencyKey: makeId('idem'),
          createdAt: now,
        };
        db.pantryDeltas.push(delta);
        deltas.push(delta);
      }
    }

    db.pantryItems = db.pantryItems.filter((p) => p.quantityG > 0);
    saveDb(db);
    return deltas;
  },

  async listShoppingList(): Promise<ShoppingListItem[]> {
    return loadDb().shoppingListItems;
  },

  async toggleShoppingListItem(itemId: string, checked: boolean): Promise<ShoppingListItem> {
    const db = loadDb();
    const item = db.shoppingListItems.find((s) => s.id === itemId);
    if (!item) {
      throw new Error(`Shopping list item ${itemId} not found`);
    }
    item.checked = checked;
    item.updatedAt = new Date().toISOString();
    saveDb(db);
    return item;
  },

  async resetDemoData(): Promise<void> {
    const fresh = cloneSeed();
    saveDb(fresh);
  },
};
