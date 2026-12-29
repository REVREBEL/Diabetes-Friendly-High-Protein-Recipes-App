import seedData from '../db/seed.json';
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
  PantryDeltaEvent,
  PantryItem,
  PersonalMatchingMemoryEntry,
  ReceiptRecord,
  Recipe,
  RecipeDiffBucket,
  StorePriceHistoryEntry,
  UUIDv7,
} from '../types/contracts';

const STORAGE_KEY = 'diabetes_app_mock_db_v2';

interface MockDatabase {
  activeProfileId: UUIDv7;
  clinicalProfiles: ClinicalProfile[];
  coreSubstitutions: CoreSubstitutionRule[];
  receipts: ReceiptRecord[];
  matchingMemory: PersonalMatchingMemoryEntry[];
  storePriceHistory: StorePriceHistoryEntry[];
  pantryItems: PantryItem[];
  pantryDeltas: PantryDeltaEvent[];
  recipes: Recipe[];
  shoppingItems: ConsolidatedShoppingItem[];
  batchMealPlans: BatchMealPlan[];
  nutritionCostAnalytics: NutritionCostAnalytics;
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

function makeId(prefix: string): UUIDv7 {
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

export const mockApiClient: ApiClient = {
  // --------------------------------------------------------------------------
  // Profiles & Core Substitutions
  // --------------------------------------------------------------------------
  async listClinicalProfiles(householdId: UUIDv7): Promise<ClinicalProfile[]> {
    return loadDb().clinicalProfiles.filter((p) => p.householdId === householdId);
  },

  async getClinicalProfile(profileId: UUIDv7): Promise<ClinicalProfile | null> {
    const db = loadDb();
    return db.clinicalProfiles.find((p) => p.id === profileId) ?? null;
  },

  async setActiveClinicalProfile(profileId: UUIDv7): Promise<ClinicalProfile> {
    const db = loadDb();
    const profile = db.clinicalProfiles.find((p) => p.id === profileId);
    if (!profile) {
      throw new Error(`Clinical profile ${profileId} not found`);
    }
    db.activeProfileId = profile.id;
    saveDb(db);
    return profile;
  },

  async updateClinicalProfile(
    profileId: UUIDv7,
    patch: Partial<ClinicalProfile>
  ): Promise<ClinicalProfile> {
    const db = loadDb();
    const idx = db.clinicalProfiles.findIndex((p) => p.id === profileId);
    if (idx === -1) {
      throw new Error(`Clinical profile ${profileId} not found`);
    }
    const existing = db.clinicalProfiles[idx];
    const now = new Date().toISOString();
    const updated: ClinicalProfile = {
      ...existing,
      ...patch,
      syncMeta: {
        ...existing.syncMeta,
        version: existing.syncMeta.version + 1,
        updatedAt: now,
        idempotencyKey: makeId('idem'),
      },
    };
    db.clinicalProfiles[idx] = updated;
    saveDb(db);
    return updated;
  },

  async listCoreSubstitutions(householdId: UUIDv7): Promise<CoreSubstitutionRule[]> {
    return loadDb().coreSubstitutions.filter((r) => r.householdId === householdId);
  },

  async upsertCoreSubstitution(rule: CoreSubstitutionRule): Promise<CoreSubstitutionRule> {
    const db = loadDb();
    const now = new Date().toISOString();
    const idx = db.coreSubstitutions.findIndex((r) => r.id === rule.id);
    const saved: CoreSubstitutionRule = {
      ...rule,
      syncMeta: {
        ...rule.syncMeta,
        version: idx === -1 ? 1 : db.coreSubstitutions[idx].syncMeta.version + 1,
        updatedAt: now,
      },
    };
    if (idx === -1) {
      db.coreSubstitutions.push(saved);
    } else {
      db.coreSubstitutions[idx] = saved;
    }
    saveDb(db);
    return saved;
  },

  // --------------------------------------------------------------------------
  // Receipt Ingestion & Audit
  // --------------------------------------------------------------------------
  async listReceipts(householdId: UUIDv7): Promise<ReceiptRecord[]> {
    return loadDb().receipts.filter((r) => r.householdId === householdId);
  },

  async uploadReceipt(formData: FormData, idempotencyKey: UUIDv7): Promise<ReceiptRecord> {
    const db = loadDb();
    const existing = db.receipts.find((r) => r.syncMeta.idempotencyKey === idempotencyKey);
    if (existing) return existing;

    const now = new Date().toISOString();
    const file = formData.get('file');
    const storeName =
      typeof file === 'object' && file && 'name' in file
        ? `UPLOADED: ${String(file.name)}`
        : 'GROCERY RECEIPT';

    const newReceipt: ReceiptRecord = {
      id: makeId('rcpt'),
      householdId: db.clinicalProfiles[0]?.householdId ?? '01940f00-0000-7000-8000-000000000001',
      storeChain: storeName,
      canonicalChainId: null,
      purchasedAt: now,
      imageUrls: ['/mock-receipt-kroger.svg'],
      isPanoramicStitch: false,
      isEstimatedCheckout: false,
      documentOrderStatus: 'final_settled',
      subtotalCents: 0,
      taxCents: 0,
      totalCents: 0,
      computedTotalCents: 0,
      checksumDriftCents: 0,
      checksumPassed: true,
      status: 'needs_review',
      state: 'NEEDS_USER_REVIEW',
      lines: [],
      syncMeta: {
        version: 1,
        updatedAt: now,
        idempotencyKey,
      },
    };
    db.receipts.unshift(newReceipt);
    saveDb(db);
    return newReceipt;
  },

  async getReceipt(receiptId: UUIDv7): Promise<ReceiptRecord | null> {
    return loadDb().receipts.find((r) => r.id === receiptId) ?? null;
  },

  async resolveReceiptLineItem(receiptId, lineItemId, selection): Promise<ReceiptRecord> {
    const db = loadDb();
    const receipt = db.receipts.find((r) => r.id === receiptId);
    if (!receipt) throw new Error(`Receipt ${receiptId} not found`);

    const line = receipt.lines.find((li) => li.id === lineItemId);
    if (!line) throw new Error(`Receipt line ${lineItemId} not found`);

    const matchedCandidate = line.candidates.find((c) => c.foodId === selection.selectedFoodId);
    line.selectedCandidate = matchedCandidate ?? {
      foodId: selection.selectedFoodId,
      canonicalName: selection.displayName,
      tier: 'tier1_personal_exact',
      similarityScore: 1,
      carbsPer100g: 0,
      proteinPer100g: 0,
      allergens: [],
      halalStatus: 'halal',
    };
    line.needsReview = false;
    line.macroVarianceFlagged = false;
    line.reviewStatus = 'approved';
    line.userResolution = 'remapped';
    line.saveToPersonalMemory = Boolean(selection.saveToPersonalMemory);

    const now = new Date().toISOString();
    if (selection.saveToPersonalMemory) {
      const normalized = line.rawText.trim().toUpperCase();
      const existingMem = db.matchingMemory.find(
        (m) => m.storeChain === receipt.storeChain && m.rawStoreString === normalized
      );
      if (existingMem) {
        existingMem.mappedFoodId = selection.selectedFoodId;
        existingMem.mappedCanonicalName = selection.displayName;
        existingMem.lastUnitPriceCents = line.unitPriceCents;
        existingMem.syncMeta.version += 1;
        existingMem.syncMeta.updatedAt = now;
      } else {
        db.matchingMemory.push({
          id: makeId('mem'),
          householdId: receipt.householdId,
          storeChain: receipt.storeChain,
          canonicalChainId: receipt.canonicalChainId ?? undefined,
          rawStoreString: normalized,
          mappedFoodId: selection.selectedFoodId,
          mappedCanonicalName: selection.displayName,
          lastUnitPriceCents: line.unitPriceCents,
          createdAt: now,
          syncMeta: {
            version: 1,
            updatedAt: now,
            idempotencyKey: makeId('idem'),
          },
        });
      }
    }

    receipt.syncMeta.version += 1;
    receipt.syncMeta.updatedAt = now;
    saveDb(db);
    return receipt;
  },

  async commitReceiptAudit(params): Promise<{
    receipt: ReceiptRecord;
    firstHourFreezeItemIds: UUIDv7[];
  }> {
    const db = loadDb();
    const receipt = db.receipts.find((r) => r.id === params.receiptId);
    if (!receipt) throw new Error(`Receipt ${params.receiptId} not found`);

    const now = new Date().toISOString();
    const todayDate = now.slice(0, 10);
    const firstHourFreezeItemIds: UUIDv7[] = [];

    for (const res of params.resolutions) {
      const line = receipt.lines.find((l) => l.id === res.lineId);
      if (!line) continue;
      line.userResolution = res.userResolution;
      line.needsReview = false;
      line.reviewStatus = res.userResolution === 'excluded' ? 'excluded' : 'approved';
      line.saveToPersonalMemory = res.saveToPersonalMemory;

      if (res.selectedFoodId) {
        const candidate = line.candidates.find((c) => c.foodId === res.selectedFoodId);
        if (candidate) {
          line.selectedCandidate = candidate;
        }
      }

      if (res.saveToPersonalMemory && line.selectedCandidate) {
        const normalized = line.rawText.trim().toUpperCase();
        if (!db.matchingMemory.some((m) => m.rawStoreString === normalized)) {
          db.matchingMemory.push({
            id: makeId('mem'),
            householdId: receipt.householdId,
            storeChain: receipt.storeChain,
            canonicalChainId: receipt.canonicalChainId ?? undefined,
            rawStoreString: normalized,
            mappedFoodId: line.selectedCandidate.foodId,
            mappedCanonicalName: line.selectedCandidate.canonicalName,
            lastUnitPriceCents: line.unitPriceCents,
            createdAt: now,
            syncMeta: {
              version: 1,
              updatedAt: now,
              idempotencyKey: makeId('idem'),
            },
          });
        }
      }
    }

    const eligibleLines = receipt.lines.filter(
      (l) =>
        l.classification === 'edible_food' &&
        l.userResolution !== 'excluded' &&
        l.selectedCandidate
    );

    if (params.applyToPantry) {
      for (const line of eligibleLines) {
        const food = line.selectedCandidate!;
        const qty = line.measuredWeightValue ?? line.quantity;
        const unit = line.measuredWeightUnit ?? line.unit;
        const isRawMeat =
          food.foodId.includes('chicken') ||
          food.foodId.includes('beef') ||
          food.foodId.includes('fish') ||
          food.foodId.includes('salmon');

        const existing = db.pantryItems.find(
          (p) => p.foodId === food.foodId && p.storageLocation === 'fridge'
        );

        if (existing) {
          existing.quantity += qty;
          existing.syncMeta.version += 1;
          existing.syncMeta.updatedAt = now;
          db.pantryDeltas.push({
            id: makeId('delta'),
            idempotencyKey: makeId('idem'),
            pantryItemId: existing.id,
            eventType: 'RECEIPT_COMMIT',
            deltaQty: qty,
            unit,
            occurredAt: now,
            deviceId: params.deviceId,
          });
          if (isRawMeat) firstHourFreezeItemIds.push(existing.id);
        } else {
          const itemId = makeId('pantry');
          const newItem: PantryItem = {
            id: itemId,
            householdId: receipt.householdId,
            foodId: food.foodId,
            displayName: food.canonicalName,
            quantity: qty,
            unit,
            storageLocation: 'fridge',
            purchasedAt: receipt.purchasedAt,
            foodKeeperExpiresAt: addDaysIsoDate(todayDate, isRawMeat ? 2 : 7),
            urgency: isRawMeat ? 'urgent_72h' : 'fresh',
            isLeftover: false,
            firstHourFreezeRecommended: isRawMeat,
            sourceReceiptId: receipt.id,
            addedAt: now,
            syncMeta: {
              version: 1,
              updatedAt: now,
              idempotencyKey: makeId('idem'),
            },
          };
          db.pantryItems.push(newItem);
          db.pantryDeltas.push({
            id: makeId('delta'),
            idempotencyKey: makeId('idem'),
            pantryItemId: itemId,
            eventType: 'RECEIPT_COMMIT',
            deltaQty: qty,
            unit,
            occurredAt: now,
            deviceId: params.deviceId,
          });
          if (isRawMeat) firstHourFreezeItemIds.push(itemId);
        }
      }
    }

    if (params.checkOffShoppingList) {
      const committedFoodIds = new Set(eligibleLines.map((l) => l.selectedCandidate!.foodId));
      for (const item of db.shoppingItems) {
        if (committedFoodIds.has(item.foodId)) {
          item.checked = true;
          item.syncMeta.version += 1;
          item.syncMeta.updatedAt = now;
        }
      }
    }

    receipt.status = 'committed';
    receipt.state = 'COMMITTED_TO_INVENTORY';
    receipt.syncMeta.version = params.expectedVersion + 1;
    receipt.syncMeta.claimedByDeviceId = params.deviceId;
    receipt.syncMeta.updatedAt = now;
    saveDb(db);
    return { receipt, firstHourFreezeItemIds };
  },

  // --------------------------------------------------------------------------
  // Personal Matching Memory
  // --------------------------------------------------------------------------
  async listMatchingMemory(householdId: UUIDv7): Promise<PersonalMatchingMemoryEntry[]> {
    return loadDb().matchingMemory.filter((m) => m.householdId === householdId);
  },

  // --------------------------------------------------------------------------
  // Pantry & Fridge Scan
  // --------------------------------------------------------------------------
  async listPantryItems(householdId: UUIDv7): Promise<PantryItem[]> {
    return loadDb()
      .pantryItems.filter((p) => p.householdId === householdId)
      .sort((a, b) => a.foodKeeperExpiresAt.localeCompare(b.foodKeeperExpiresAt));
  },

  async applyPantryDelta(event): Promise<PantryItem> {
    const db = loadDb();
    const item = db.pantryItems.find((p) => p.id === event.pantryItemId);
    if (!item) throw new Error(`Pantry item ${event.pantryItemId} not found`);

    const now = new Date().toISOString();
    item.quantity = Math.max(0, item.quantity + event.deltaQty);
    if (event.newStorageLocation) {
      item.storageLocation = event.newStorageLocation;
      if (event.newStorageLocation === 'freezer') {
        item.firstHourFreezeRecommended = false;
        item.foodKeeperExpiresAt = addDaysIsoDate(now.slice(0, 10), 90);
        item.urgency = 'fresh';
      }
    }
    item.syncMeta.version += 1;
    item.syncMeta.updatedAt = now;

    db.pantryDeltas.push({
      ...event,
      id: makeId('delta'),
      occurredAt: now,
    });

    if (item.quantity === 0) {
      db.pantryItems = db.pantryItems.filter((p) => p.id !== item.id);
    }

    saveDb(db);
    return item;
  },

  async freezePantryItem(pantryItemId: UUIDv7, idempotencyKey: UUIDv7): Promise<PantryItem> {
    return this.applyPantryDelta({
      pantryItemId,
      idempotencyKey,
      eventType: 'FROZE_IT',
      deltaQty: 0,
      unit: 'g',
      newStorageLocation: 'freezer',
      deviceId: 'local-browser',
    });
  },

  async markPantryItemUsed(pantryItemId: UUIDv7, idempotencyKey: UUIDv7): Promise<void> {
    const db = loadDb();
    const item = db.pantryItems.find((p) => p.id === pantryItemId);
    if (!item) return;
    await this.applyPantryDelta({
      pantryItemId,
      idempotencyKey,
      eventType: 'MANUAL_AUDIT',
      deltaQty: -item.quantity,
      unit: item.unit,
      deviceId: 'local-browser',
    });
  },

  async scanFridgePhoto(_formData: FormData): Promise<FridgeScanProposal> {
    return {
      scanId: makeId('scan'),
      imageUrl: '/mock-receipt-kroger.svg',
      proposedItems: [
        {
          proposalId: makeId('prop'),
          foodId: 'yogurt_greek_plain_nonfat',
          displayName: 'Plain Nonfat Greek Yogurt',
          estimatedQty: 907,
          unit: 'g',
          confidence: 0.91,
          confirmed: false,
        },
        {
          proposalId: makeId('prop'),
          foodId: 'broccoli_florets',
          displayName: 'Broccoli Florets',
          estimatedQty: 340,
          unit: 'g',
          confidence: 0.87,
          confirmed: false,
        },
      ],
    };
  },

  // --------------------------------------------------------------------------
  // Recipes, Scoring & Diff
  // --------------------------------------------------------------------------
  async importRecipeUrl(url: string, householdId: UUIDv7): Promise<Recipe> {
    const db = loadDb();
    const base = db.recipes[0];
    const now = new Date().toISOString();
    const imported: Recipe = {
      ...JSON.parse(JSON.stringify(base)),
      id: makeId('rcp'),
      householdId,
      origin: 'url_import',
      tags: ['imported', 'low-gl'],
      sourceUrl: url,
      title: `Imported Recipe (${new URL(url).hostname})`,
      importedFactsOnly: true,
      syncMeta: {
        version: 1,
        updatedAt: now,
        idempotencyKey: makeId('idem'),
      },
    };
    db.recipes.unshift(imported);
    saveDb(db);
    return imported;
  },

  async createManualRecipe(input: ManualRecipeInput): Promise<Recipe> {
    const db = loadDb();
    const template = db.recipes[0];
    const now = new Date().toISOString();
    const created: Recipe = {
      ...JSON.parse(JSON.stringify(template)),
      id: makeId('rcp'),
      householdId: input.householdId,
      title: input.title.trim(),
      origin: 'user_manual',
      tags: input.tags?.length ? input.tags : ['family-recipe', 'high-protein'],
      sourceUrl: undefined,
      importedFactsOnly: true,
      servingsBase: input.servingsBase,
      prepMinutes: input.prepMinutes,
      cookMinutes: input.cookMinutes,
      ingredients: input.ingredients.map((ing) => ({
        id: makeId('ing'),
        rawLine: ing.rawLine,
        foodId: ing.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        displayName: ing.displayName,
        quantity: ing.quantity,
        unit: ing.unit,
        weightG: ing.unit === 'g' ? ing.quantity : undefined,
        rawToCookedYieldFactor: 1.0,
        isPantryStaple: Boolean(ing.isPantryStaple),
      })),
      steps: input.steps,
      personalMealAndMedicationNotes: input.personalMealAndMedicationNotes ?? '',
      syncMeta: {
        version: 1,
        updatedAt: now,
        idempotencyKey: makeId('idem'),
      },
    };
    db.recipes.unshift(created);
    saveDb(db);
    return created;
  },

  async draftRecipeFromPantry(request: PantryDraftRequest): Promise<Recipe> {
    const db = loadDb();
    const template = db.recipes.find((r) => !r.clinicalBadges.stage1Exclusion.blocked) ?? db.recipes[0];
    const selectedItems = db.pantryItems.filter((p) => request.pantryItemIds.includes(p.id));
    const names = selectedItems.map((p) => p.displayName.split(',')[0]);
    const titleBase =
      names.length > 0
        ? `Pantry Rescue: ${names.slice(0, 2).join(' & ')}${request.cuisinePreference ? ` (${request.cuisinePreference})` : ''}`
        : 'Pantry Rescue High-Protein Skillet';

    const now = new Date().toISOString();
    const drafted: Recipe = {
      ...JSON.parse(JSON.stringify(template)),
      id: makeId('rcp-ai'),
      householdId: request.householdId,
      title: titleBase,
      origin: 'ai_draft',
      tags: ['ai-draft', 'pantry-rescue', 'high-protein', 'low-gl'],
      sourceUrl: undefined,
      importedFactsOnly: true,
      prepMinutes: Math.min(request.maxPrepMinutes ?? 15, 15),
      personalMealAndMedicationNotes:
        'AI-drafted from expiring pantry items and validated against deterministic nutrition & clinical safety gates.',
      syncMeta: {
        version: 1,
        updatedAt: now,
        idempotencyKey: makeId('idem'),
      },
    };
    db.recipes.unshift(drafted);
    saveDb(db);
    return drafted;
  },

  async listRankedRecipes(householdId: UUIDv7, _profileId: UUIDv7): Promise<Recipe[]> {
    return loadDb()
      .recipes.filter((r) => r.householdId === householdId)
      .sort((a, b) => (b.fourPillarScore?.totalScore ?? 0) - (a.fourPillarScore?.totalScore ?? 0));
  },

  async getRecipe(recipeId: UUIDv7): Promise<Recipe | null> {
    return loadDb().recipes.find((r) => r.id === recipeId) ?? null;
  },

  async getRecipeDiff(
    recipeId: UUIDv7,
    _profileId: UUIDv7,
    servingMultiplier: 0.5 | 1 | 2
  ): Promise<RecipeDiffBucket> {
    const db = loadDb();
    const recipe = db.recipes.find((r) => r.id === recipeId);
    if (!recipe) {
      return {
        recipeId,
        servingMultiplier,
        alreadyInPantry: [],
        needToBuy: [],
        verifyPantryStaple: [],
        optionalSmartSwaps: [],
      };
    }

    const pantryByFood = new Map<string, number>();
    for (const p of db.pantryItems) {
      pantryByFood.set(p.foodId, (pantryByFood.get(p.foodId) ?? 0) + p.quantity);
    }

    const alreadyInPantry = [];
    const needToBuy: ConsolidatedShoppingItem[] = [];
    const verifyPantryStaple = [];
    const now = new Date().toISOString();

    for (const ing of recipe.ingredients) {
      const scaledQty = Math.round(ing.quantity * servingMultiplier);
      const available = pantryByFood.get(ing.foodId) ?? 0;

      if (ing.isPantryStaple) {
        verifyPantryStaple.push(ing);
      } else if (available >= scaledQty) {
        alreadyInPantry.push(ing);
      } else {
        needToBuy.push({
          id: makeId('shop'),
          householdId: recipe.householdId,
          foodId: ing.foodId,
          displayName: ing.displayName,
          aisle: 'Grocery',
          recipeNames: [recipe.title],
          requiredRawQty: Math.max(0, scaledQty - available),
          requiredUnit: ing.unit,
          targetWeightG: Math.max(0, scaledQty - available),
          retailPackLabel: `1 x ${Math.max(0, scaledQty - available)} ${ing.unit}`,
          wasteToleranceScaleDownAvailable: false,
          checked: false,
          source: 'meal_plan',
          syncMeta: {
            version: 1,
            updatedAt: now,
            idempotencyKey: makeId('idem'),
          },
        });
      }
    }

    return {
      recipeId,
      servingMultiplier,
      alreadyInPantry,
      needToBuy,
      verifyPantryStaple,
      optionalSmartSwaps: [
        {
          originalFoodId: 'edamame_spaghetti_dry',
          swapFoodId: 'zucchini_spirals_fresh',
          swapDisplayName: 'Fresh Zucchini Noodles',
          reason: 'Further reduces total carbohydrates while keeping prep under 15 minutes.',
          preservesGuardrails: true,
        },
      ],
    };
  },

  // --------------------------------------------------------------------------
  // Batch Planner, Shopping & Amazon Sync
  // --------------------------------------------------------------------------
  async generateBatchPlan(request: BatchPlanRequest): Promise<BatchMealPlan> {
    const db = loadDb();
    const now = new Date().toISOString();
    const existing = db.batchMealPlans[0];
    const plan: BatchMealPlan = {
      ...JSON.parse(JSON.stringify(existing)),
      id: makeId('plan'),
      householdId: request.householdId,
      profileId: request.profileId,
      days: request.days,
      consolidatedShoppingList: db.shoppingItems,
      syncMeta: {
        version: 1,
        updatedAt: now,
        idempotencyKey: makeId('idem'),
      },
    };
    db.batchMealPlans.unshift(plan);
    saveDb(db);
    return plan;
  },

  async listShoppingItems(householdId: UUIDv7): Promise<ConsolidatedShoppingItem[]> {
    return loadDb().shoppingItems.filter((s) => !s.householdId || s.householdId === householdId);
  },

  async toggleShoppingItem(
    itemId: UUIDv7,
    checked: boolean,
    idempotencyKey: UUIDv7
  ): Promise<ConsolidatedShoppingItem> {
    const db = loadDb();
    const item = db.shoppingItems.find((s) => s.id === itemId);
    if (!item) throw new Error(`Shopping item ${itemId} not found`);

    item.checked = checked;
    item.syncMeta.version += 1;
    item.syncMeta.updatedAt = new Date().toISOString();
    item.syncMeta.idempotencyKey = idempotencyKey;
    saveDb(db);
    return item;
  },

  async syncToAmazonList(request: AmazonSyncRequest): Promise<AmazonSyncResult> {
    return {
      syncedCount: request.itemIds.length,
      externalListUrl: 'https://www.amazon.com/hz/wishlist/ls/mock-diabetes-app',
      unmatchedItems: [],
    };
  },

  // --------------------------------------------------------------------------
  // Cook Mode & Analytics
  // --------------------------------------------------------------------------
  async finishAndDeductCook(params): Promise<{
    deductedCount: number;
    leftoverItem?: PantryItem;
  }> {
    const db = loadDb();
    const recipe = db.recipes.find((r) => r.id === params.recipeId);
    if (!recipe) throw new Error(`Recipe ${params.recipeId} not found`);

    const now = new Date().toISOString();
    let deductedCount = 0;

    for (const ing of recipe.ingredients) {
      const needed = Math.round(ing.quantity * params.servingMultiplier);
      const pantryItem = db.pantryItems.find((p) => p.foodId === ing.foodId);
      if (pantryItem) {
        const deducted = Math.min(pantryItem.quantity, needed);
        pantryItem.quantity = Math.max(0, pantryItem.quantity - deducted);
        pantryItem.syncMeta.version += 1;
        pantryItem.syncMeta.updatedAt = now;
        db.pantryDeltas.push({
          id: makeId('delta'),
          idempotencyKey: makeId('idem'),
          pantryItemId: pantryItem.id,
          eventType: 'COOK_DEDUCTION',
          deltaQty: -deducted,
          unit: pantryItem.unit,
          occurredAt: now,
          deviceId: params.deviceId,
        });
        deductedCount += 1;
      }
    }

    db.pantryItems = db.pantryItems.filter((p) => p.quantity > 0);

    let leftoverItem: PantryItem | undefined;
    if (params.createLeftoverItem) {
      leftoverItem = {
        id: makeId('leftover'),
        householdId: recipe.householdId,
        foodId: `leftover_${recipe.id}`,
        displayName: `Leftovers: ${recipe.title}`,
        quantity: 1,
        unit: 'portion',
        storageLocation: 'fridge',
        foodKeeperExpiresAt: addDaysIsoDate(now.slice(0, 10), 4),
        urgency: 'leftover_countdown',
        isLeftover: true,
        firstHourFreezeRecommended: false,
        addedAt: now,
        syncMeta: {
          version: 1,
          updatedAt: now,
          idempotencyKey: params.idempotencyKey,
        },
      };
      db.pantryItems.push(leftoverItem);
    }

    saveDb(db);
    return { deductedCount, leftoverItem };
  },

  async getNutritionCostAnalytics(
    _householdId: UUIDv7,
    periodDays: number
  ): Promise<NutritionCostAnalytics> {
    const db = loadDb();
    return {
      ...db.nutritionCostAnalytics,
      periodDays,
    };
  },

  async resetDemoData(): Promise<void> {
    saveDb(cloneSeed());
  },
};
