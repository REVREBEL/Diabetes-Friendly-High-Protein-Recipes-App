/**
 * Unified Core TypeScript Contracts for the Diabetes-Friendly High-Protein
 * Recipe, Pantry & Receipt App (v1 Hosted-DB Edition — Merged)
 *
 * Consolidated from `contracts.ts` and `contracts-2.ts` to ensure complete
 * coverage of all domain types, fields, safety gates, and API client methods.
 *
 * Architectural Invariants:
 * 1. Zero clinical, nutrition, yield, or currency math in React components.
 *    All computed values come from the backend / mockApiClient implementing this contract.
 * 2. General Wellness boundary: zero insulin, bolus, or medication dosing fields.
 * 3. Offline reliability: client-generated UUIDv7 idempotency keys + signed -qty/+qty pantry deltas
 *    + optimistic version locking on receipt review sessions.
 */

// ============================================================================
// 1. Primitives, Identifiers & Sync Metadata
// ============================================================================

export type UUIDv7 = string;
export type ISODateString = string;
export type CurrencyCents = number;

export interface SyncMeta {
  version: number;
  claimedByDeviceId?: string;
  updatedAt: ISODateString;
  idempotencyKey: UUIDv7;
}

export type UploadQueueKind =
  | 'RECEIPT_UPLOAD'
  | 'SHOPPING_CHECKOFF'
  | 'COOK_DEDUCTION'
  | 'PANTRY_DELTA'
  | 'AMAZON_SYNC';

export type UploadQueueStatus = 'pending' | 'syncing' | 'failed' | 'synced';

export interface UploadQueueItem<TPayload = unknown> {
  id: UUIDv7;
  idempotencyKey: UUIDv7;
  kind: UploadQueueKind;
  payload: TPayload;
  status: UploadQueueStatus;
  retryCount: number;
  createdAt: ISODateString;
  lastError?: string;
}

/** Local file-level receipt upload queue entry (from offline capture queue) */
export interface QueuedUpload {
  id: UUIDv7;
  fileName: string;
  fileSizeBytes: number;
  documentOrderStatus: DocumentOrderStatus;
  createdAt: ISODateString;
  status: UploadQueueStatus;
  errorMessage?: string;
}

// ============================================================================
// 2. Clinical Profiles, Regional Carb Basis & Safety Gates
// ============================================================================

export type DiabetesType =
  | 'type_1'
  | 'type_2'
  | 't1d'
  | 't2d'
  | 'lada'
  | 'prediabetes'
  | 'none';

/**
 * Explicit regional carbohydrate basis to prevent double-subtracting dietary fiber:
 * - 'total_including_fiber': US / Canada (ADA/FDA default)
 * - 'available_excluding_fiber': EU / UK / ANZ
 */
export type CarbBasis = 'total_including_fiber' | 'available_excluding_fiber';

export type AllergenCode =
  // US-9
  | 'milk'
  | 'eggs'
  | 'fish'
  | 'crustacean_shellfish'
  | 'tree_nuts'
  | 'peanuts'
  | 'wheat'
  | 'soybeans'
  | 'sesame'
  // EU-14 additions
  | 'celery'
  | 'mustard'
  | 'lupin'
  | 'molluscs'
  | 'sulfites';

export type HalalComplianceStatus = 'halal' | 'mashbooh' | 'haram';

export interface ComorbidityFlags {
  nonDialysisCkdG3ToG5: boolean;
  /** e.g., <= 1.3 g/kg/day when nonDialysisCkdG3ToG5 is true */
  ckdProteinCapGPerKgDay?: number;
  /** Explicit flag indicating SGLT2 inhibitor therapy */
  sglt2Inhibitor?: boolean;
  /** e.g., >= 50 g/day when on SGLT2i */
  sglt2iCarbohydrateFloorGPerDay?: number;
  pregnancyHighMercuryExclusion: boolean;
  glp1Mode: boolean;
  /** Suppresses food-sequencing tips automatically when true */
  pediatricOrAdolescent: boolean;
  /** Suppresses food-sequencing tips automatically when true */
  disorderedEatingFlag: boolean;
}

export interface ClinicalTargets {
  proteinMinGPerMeal: number;
  /** >= 2.5 g for under_50, >= 3.0 g for 50_plus */
  leucineMinGPerMeal: number;
  /** Default <= 10 */
  glycemicLoadMaxPerMeal: number;
  /** Default >= 5 g */
  fiberMinGPerMeal: number;
  /** Default <= 10:1 */
  carbToFiberMaxRatio: number;
  /** Default > 750 mg flagged (> 650 mg in CKD mode) */
  sodiumMaxMgPerMeal: number;
  /** Default >= 10% kcal flagged */
  saturatedFatMaxPctKcal: number;
}

export interface ClinicalProfile {
  id: UUIDv7;
  householdId: UUIDv7;
  displayName: string;
  diabetesType: DiabetesType;
  ageBand: 'under_50' | '50_plus';
  carbBasis: CarbBasis;
  targets: ClinicalTargets;
  allergens: AllergenCode[];
  halalStrictness: 'off' | 'warn_mashbooh' | 'strict_block';
  comorbidities: ComorbidityFlags;
  foodSequencingTipsEnabled: boolean;
  syncMeta: SyncMeta;
}

// ============================================================================
// 3. Deterministic Nutrition Provenance & Clinical Badges
// ============================================================================

export type NutritionSourceTable = 'USDA_FDC' | 'CNF' | 'COFID' | 'CIQUAL' | 'AFCD';

export type NutritionConfidenceTier =
  | 'lab_reference'
  | 'branded_label'
  | 'estimated_composite';

export type GlycemicLoadBand = 'low' | 'medium' | 'high';

export interface NutritionProvenance {
  sourceTable: NutritionSourceTable;
  sourceFoodId: string;
  dataSource?: string;
  confidenceTier?: NutritionConfidenceTier;
  iso26642GiCovered: boolean;
  giVariabilityDisclaimer: string;
}

export interface NutrientProfilePerServing {
  caloriesKcal: number;
  totalCarbsG: number;
  availableCarbsG: number;
  dietaryFiberG: number;
  /** Pre-selected display value matching active profile carbBasis */
  displayCarbsG: number;
  carbBasisUsed: CarbBasis;
  proteinG: number;
  leucineG: number;
  /** Key metric for GLP-1 Mode */
  proteinPer100Kcal: number;
  fatG: number;
  saturatedFatG: number;
  saturatedFatPctKcal: number;
  sodiumMg: number;
  glycemicLoad: number;
  glBand?: GlycemicLoadBand;
  carbToFiberRatio: number | null;
  confidenceTier?: NutritionConfidenceTier;
  provenance: NutritionProvenance[];
}

export interface ClinicalBadges {
  /** Neutral info badge for T1D/LADA: >=30g fat+carbs, >=40g protein+carbs, or >=50g protein & <10g carbs */
  delayedGlucoseRise: {
    active: boolean;
    trigger?: 'high_fat_carb' | 'high_protein_carb' | 'very_high_protein_low_carb';
    label: string;
  };
  highSodium: {
    active: boolean;
    thresholdMg: number;
  };
  highSaturatedFat: {
    active: boolean;
  };
  halalStatus: HalalComplianceStatus;
  /** Stage 1 hard binary exclusion gate result */
  stage1Exclusion: {
    blocked: boolean;
    reasons: string[];
  };
}

// ============================================================================
// 4. User-Defined Core Substitutions (Auto-Swap Rules)
// ============================================================================

export interface CoreSubstitutionRule {
  id: UUIDv7;
  householdId: UUIDv7;
  /** Normalized ingredient name or pattern (e.g., "sugar", "white rice") */
  sourceIngredientPattern: string;
  sourceFoodId?: string;
  targetFoodId: string;
  /** User's preferred replacement name (e.g., "Allulose", "Preferred Sugar Name") */
  targetDisplayName: string;
  /** Multiplier applied to original quantity (default 1.0) */
  conversionRatio: number;
  unitOverride?: string;
  enabled: boolean;
  autoApplyOnImportAndPlan: boolean;
  syncMeta: SyncMeta;
}

// ============================================================================
// 5. Receipt Ingestion, 4-Tier Matching Memory & HITL Audit
// ============================================================================

export type ReceiptStatus =
  | 'uploading'
  | 'ocr_processing'
  | 'needs_review'
  | 'ready_to_commit'
  | 'committed';

/** Coarse local capture lifecycle state */
export type ReceiptState =
  | 'CAPTURED_LOCAL'
  | 'NEEDS_USER_REVIEW'
  | 'COMMITTED_TO_INVENTORY';

export type DocumentOrderStatus =
  | 'final_settled'
  | 'estimated_checkout_warning';

export type MatchingTier =
  | 'tier1_personal_exact'
  | 'tier2_personal_fuzzy'
  | 'tier3_global_exact'
  | 'tier4_global_fuzzy_vector';

export type ReceiptLineClassification =
  | 'edible_food'
  | 'tax_or_fee'
  | 'fee_or_bottle_deposit'
  | 'non_food'
  | 'non_food_merchandise'
  | 'void_or_discount'
  | 'discount_coupon';

export type ReviewStatus =
  | 'auto_approved'
  | 'needs_review'
  | 'approved'
  | 'excluded';

export type HitlTriggerReason =
  | 'low_ocr_confidence' // < 0.85
  | 'low_entity_similarity' // < 0.88
  | 'checksum_drift' // > $0.05
  | 'macro_variance' // > 5g carbs or > 4g protein per 100g
  | 'allergen_or_halal_divergence';

export type CommitTarget = 'fridge' | 'shopping_list' | 'both';

export interface BoundingBox {
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FoodMatchCandidate {
  foodId: string;
  canonicalName: string;
  tier: MatchingTier;
  similarityScore: number;
  carbsPer100g: number;
  proteinPer100g: number;
  allergens: AllergenCode[];
  halalStatus: HalalComplianceStatus;
}

export interface ReceiptLineItem {
  id: UUIDv7;
  receiptId?: UUIDv7;
  lineIndex?: number;
  rawText: string;
  boundingBox?: BoundingBox | null;
  classification: ReceiptLineClassification;
  /** 5-digit 9xxxx organic PLU if present */
  pluCode?: string;
  /** 8-14 digit UPC/EAN if present */
  upcCode?: string;
  /** Parsed multi-pack count (e.g., 4PK -> 4, 12CT -> 12) */
  multiPackCount?: number;
  quantity: number;
  unit: string;
  measuredWeightValue?: number | null;
  measuredWeightUnit?: 'g' | 'kg' | 'oz' | 'lb' | null;
  unitPriceCents: CurrencyCents;
  lineTotalCents: CurrencyCents;
  ocrConfidence: number;
  needsReview: boolean;
  reviewStatus?: ReviewStatus;
  hitlReasons: HitlTriggerReason[];
  macroVarianceFlagged?: boolean;
  carbSpreadPer100g?: number;
  proteinSpreadPer100g?: number;
  selectedCandidate?: FoodMatchCandidate;
  candidates: FoodMatchCandidate[];
  userResolution?: 'accepted' | 'remapped' | 'excluded';
  saveToPersonalMemory: boolean;
}

export interface ReceiptRecord {
  id: UUIDv7;
  householdId: UUIDv7;
  storeChain: string;
  canonicalChainId?: string | null;
  purchasedAt: ISODateString;
  imageUrls: string[];
  isPanoramicStitch: boolean;
  isEstimatedCheckout: boolean;
  documentOrderStatus?: DocumentOrderStatus;
  subtotalCents: CurrencyCents;
  taxCents: CurrencyCents;
  totalCents: CurrencyCents;
  computedTotalCents?: CurrencyCents;
  checksumDriftCents: CurrencyCents;
  checksumPassed?: boolean;
  status: ReceiptStatus;
  state?: ReceiptState;
  lines: ReceiptLineItem[];
  syncMeta: SyncMeta;
}

export interface PersonalMatchingMemoryEntry {
  id: UUIDv7;
  householdId: UUIDv7;
  storeChain: string;
  canonicalChainId?: string;
  rawStoreString: string;
  mappedFoodId: string;
  nutritionFoodId?: string;
  mappedCanonicalName: string;
  lastUnitPriceCents?: CurrencyCents | null;
  createdAt: ISODateString;
  syncMeta: SyncMeta;
}

export interface StorePriceHistoryEntry {
  id: UUIDv7;
  storeChain: string;
  foodId: string;
  unitPriceCents: CurrencyCents;
  unit: string;
  observedAt: ISODateString;
  receiptId: UUIDv7;
}

// ============================================================================
// 6. Expiry-First Pantry Ledger (Signed Deltas & USDA FoodKeeper)
// ============================================================================

export type StorageLocation = 'fridge' | 'freezer' | 'pantry';
export type StorageZone = StorageLocation;
export type ExpiryUrgency = 'urgent_72h' | 'soon' | 'fresh' | 'leftover_countdown';

export type PantryDeltaEventType =
  | 'RECEIPT_COMMIT'
  | 'COOK_DEDUCTION'
  | 'FROZE_IT'
  | 'MANUAL_AUDIT'
  | 'FRIDGE_SCAN_CONFIRM';

export type PantryDeltaReason = PantryDeltaEventType;

export interface PantryDeltaEvent {
  id: UUIDv7;
  idempotencyKey: UUIDv7;
  pantryItemId: UUIDv7;
  eventType: PantryDeltaEventType;
  /** Signed quantity mutation (+qty for additions, -qty for deductions) */
  deltaQty: number;
  unit: string;
  newStorageLocation?: StorageLocation;
  occurredAt: ISODateString;
  deviceId: string;
}

export interface PantryItem {
  id: UUIDv7;
  householdId: UUIDv7;
  foodId: string;
  displayName: string;
  quantity: number;
  unit: string;
  storageLocation: StorageLocation;
  purchasedAt?: ISODateString;
  foodKeeperExpiresAt: ISODateString;
  urgency: ExpiryUrgency;
  isLeftover: boolean;
  /** True for 1-2 day raw meat/fish committed from a receipt */
  firstHourFreezeRecommended: boolean;
  sourceReceiptId?: UUIDv7 | null;
  addedAt: ISODateString;
  syncMeta: SyncMeta;
}

export interface FridgeScanProposal {
  scanId: UUIDv7;
  imageUrl: string;
  proposedItems: Array<{
    proposalId: UUIDv7;
    foodId: string;
    displayName: string;
    estimatedQty: number;
    unit: string;
    confidence: number;
    confirmed: boolean;
  }>;
}

// ============================================================================
// 7. Recipes, 4-Pillar Scoring & 3-Bucket Diff
// ============================================================================

export interface RecipeIngredient {
  id: UUIDv7;
  rawLine: string;
  foodId: string;
  displayName: string;
  quantity: number;
  unit: string;
  weightG?: number;
  rawToCookedYieldFactor: number;
  appliedSubstitutionRuleId?: UUIDv7;
  originalIngredientName?: string;
  /** True for oils/seasonings separated into "Verify Pantry Staples" */
  isPantryStaple: boolean;
}

export interface RecipeStep {
  stepNumber: number;
  instruction: string;
  timerSeconds?: number | null;
}

export interface FourPillarScore {
  /** Weighted total 0-100 */
  totalScore: number;
  /** 30% weight */
  glycemicStability30: number;
  /** 25% weight */
  proteinLeucineParity25: number;
  /** 25% weight */
  pantryExpiryRescue25: number;
  /** 20% weight */
  costPrepFit20: number;
}

export type RecipeOrigin = 'curated' | 'url_import' | 'ai_draft' | 'user_manual';

export interface ManualRecipeInput {
  householdId: UUIDv7;
  title: string;
  servingsBase: number;
  prepMinutes: number;
  cookMinutes: number;
  ingredients: Array<{
    rawLine: string;
    displayName: string;
    quantity: number;
    unit: string;
    isPantryStaple?: boolean;
  }>;
  steps: RecipeStep[];
  personalMealAndMedicationNotes?: string;
  tags?: string[];
}

export interface PantryDraftRequest {
  householdId: UUIDv7;
  profileId: UUIDv7;
  pantryItemIds: UUIDv7[];
  cuisinePreference?: string;
  maxPrepMinutes?: number;
}

export interface Recipe {
  id: UUIDv7;
  householdId: UUIDv7;
  title: string;
  origin?: RecipeOrigin;
  tags?: string[];
  sourceUrl?: string;
  /** Enforces copyright-safe import (facts only, no scraped headnotes/photos) */
  importedFactsOnly: true;
  servingsBase: number;
  prepMinutes: number;
  cookMinutes: number;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  /** e.g., "Cook pasta al dente", "Cook-and-cool rice for resistant starch" */
  giPrepModifiers: string[];
  /** Automatically omitted by backend if pediatricOrAdolescent or disorderedEatingFlag */
  foodSequencingTip?: string;
  /** User-only free text; never parsed for dosing */
  personalMealAndMedicationNotes?: string;
  nutritionPerServing: NutrientProfilePerServing;
  clinicalBadges: ClinicalBadges;
  fourPillarScore?: FourPillarScore;
  schemaOrgJsonLd?: Record<string, unknown>;
  syncMeta: SyncMeta;
}

export interface RecipeDiffBucket {
  recipeId: UUIDv7;
  servingMultiplier: 0.5 | 1 | 2;
  alreadyInPantry: RecipeIngredient[];
  needToBuy: ConsolidatedShoppingItem[];
  /** Oils, spices, and pantry staples separated for quick manual verification */
  verifyPantryStaple: RecipeIngredient[];
  optionalSmartSwaps: Array<{
    originalFoodId: string;
    swapFoodId: string;
    swapDisplayName: string;
    reason: string;
    preservesGuardrails: boolean;
  }>;
}

// ============================================================================
// 8. Weekly Batch Planner, Pack Consolidation, Shopping & Amazon Sync
// ============================================================================

export interface BatchPlanRequest {
  householdId: UUIDv7;
  profileId: UUIDv7;
  days: 3 | 4 | 5 | 6 | 7;
  optimizeSharedIngredients: boolean;
  prioritizeExpiryRescue: boolean;
}

export interface BatchPlanSlot {
  dayIndex: number;
  mealSlot: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  recipeId: UUIDv7;
  servingMultiplier: 0.5 | 1 | 2;
}

export interface CutConsolidationSuggestion {
  id: UUIDv7;
  fromFoodId: string;
  toFoodId: string;
  description: string;
  wasteSavedGrams: number;
}

export interface ConsolidatedShoppingItem {
  id: UUIDv7;
  householdId?: UUIDv7;
  foodId: string;
  displayName: string;
  aisle: string;
  recipeNames: string[];
  requiredRawQty: number;
  requiredUnit: string;
  targetWeightG?: number;
  retailPackLabel: string;
  /** True when requiredRawQty slightly exceeds a standard pack (within 10% tolerance) */
  wasteToleranceScaleDownAvailable: boolean;
  estimatedPriceCents?: CurrencyCents;
  checked: boolean;
  source: 'meal_plan' | 'barcode_scan' | 'voice_add' | 'manual';
  syncMeta: SyncMeta;
}

export interface BatchMealPlan {
  id: UUIDv7;
  householdId: UUIDv7;
  profileId: UUIDv7;
  days: number;
  slots: BatchPlanSlot[];
  sharedIngredientOverlapScore: number;
  uniqueShoppingSkuCount: number;
  consolidatedShoppingList: ConsolidatedShoppingItem[];
  pantryStaplesToVerify: RecipeIngredient[];
  cutConsolidationSuggestions: CutConsolidationSuggestion[];
  syncMeta: SyncMeta;
}

export interface AmazonSyncRequest {
  householdId: UUIDv7;
  itemIds: UUIDv7[];
  targetChannel: 'amazon_shopping_list' | 'amazon_fresh' | 'whole_foods';
  userConfirmedAt: ISODateString;
  idempotencyKey: UUIDv7;
}

export interface AmazonSyncResult {
  syncedCount: number;
  externalListUrl?: string;
  unmatchedItems: Array<{
    itemId: UUIDv7;
    displayName: string;
    reason: string;
  }>;
}

export interface NutritionCostAnalytics {
  periodDays: number;
  totalSpendCents: CurrencyCents;
  totalProteinGrams: number;
  /** Primary cost-efficiency KPI */
  centsPerGramOfProtein: number;
  averageMealGlycemicLoad: number;
  pantryWasteAvoidedCount: number;
}

// ============================================================================
// 9. API Client Seam (Implemented by mockApiClient.ts & Hosted Backend)
// ============================================================================

export interface ApiClient {
  // Profiles & Core Substitutions
  listClinicalProfiles(householdId: UUIDv7): Promise<ClinicalProfile[]>;
  getClinicalProfile(profileId: UUIDv7): Promise<ClinicalProfile | null>;
  setActiveClinicalProfile(profileId: UUIDv7): Promise<ClinicalProfile>;
  updateClinicalProfile(
    profileId: UUIDv7,
    patch: Partial<ClinicalProfile>
  ): Promise<ClinicalProfile>;
  listCoreSubstitutions(householdId: UUIDv7): Promise<CoreSubstitutionRule[]>;
  upsertCoreSubstitution(rule: CoreSubstitutionRule): Promise<CoreSubstitutionRule>;

  // Receipt Ingestion & Audit
  listReceipts(householdId: UUIDv7): Promise<ReceiptRecord[]>;
  uploadReceipt(formData: FormData, idempotencyKey: UUIDv7): Promise<ReceiptRecord>;
  getReceipt(receiptId: UUIDv7): Promise<ReceiptRecord | null>;
  resolveReceiptLineItem(
    receiptId: UUIDv7,
    lineItemId: UUIDv7,
    selection: {
      selectedFoodId: string;
      displayName: string;
      saveToPersonalMemory?: boolean;
    }
  ): Promise<ReceiptRecord>;
  commitReceiptAudit(params: {
    receiptId: UUIDv7;
    expectedVersion: number;
    deviceId: string;
    applyToPantry: boolean;
    checkOffShoppingList: boolean;
    commitTarget?: CommitTarget;
    resolutions: Array<{
      lineId: UUIDv7;
      userResolution: 'accepted' | 'remapped' | 'excluded';
      selectedFoodId?: string;
      saveToPersonalMemory: boolean;
    }>;
    idempotencyKey: UUIDv7;
  }): Promise<{ receipt: ReceiptRecord; firstHourFreezeItemIds: UUIDv7[] }>;

  // Personal Matching Memory
  listMatchingMemory(householdId: UUIDv7): Promise<PersonalMatchingMemoryEntry[]>;

  // Pantry & Fridge Scan
  listPantryItems(householdId: UUIDv7): Promise<PantryItem[]>;
  applyPantryDelta(event: Omit<PantryDeltaEvent, 'id' | 'occurredAt'>): Promise<PantryItem>;
  freezePantryItem?(pantryItemId: UUIDv7, idempotencyKey: UUIDv7): Promise<PantryItem>;
  markPantryItemUsed?(pantryItemId: UUIDv7, idempotencyKey: UUIDv7): Promise<void>;
  scanFridgePhoto(formData: FormData): Promise<FridgeScanProposal>;

  // Recipes, Library, Scoring & Diff
  importRecipeUrl(url: string, householdId: UUIDv7): Promise<Recipe>;
  createManualRecipe(input: ManualRecipeInput): Promise<Recipe>;
  draftRecipeFromPantry(request: PantryDraftRequest): Promise<Recipe>;
  listRankedRecipes(householdId: UUIDv7, profileId: UUIDv7): Promise<Recipe[]>;
  getRecipe(recipeId: UUIDv7): Promise<Recipe | null>;
  getRecipeDiff(
    recipeId: UUIDv7,
    profileId: UUIDv7,
    servingMultiplier: 0.5 | 1 | 2
  ): Promise<RecipeDiffBucket>;

  // Batch Planner, Shopping & Amazon Sync
  generateBatchPlan(request: BatchPlanRequest): Promise<BatchMealPlan>;
  listShoppingItems(householdId: UUIDv7): Promise<ConsolidatedShoppingItem[]>;
  toggleShoppingItem(
    itemId: UUIDv7,
    checked: boolean,
    idempotencyKey: UUIDv7
  ): Promise<ConsolidatedShoppingItem>;
  syncToAmazonList(request: AmazonSyncRequest): Promise<AmazonSyncResult>;

  // Cook Mode & Analytics
  finishAndDeductCook(params: {
    recipeId: UUIDv7;
    servingMultiplier: 0.5 | 1 | 2;
    createLeftoverItem: boolean;
    idempotencyKey: UUIDv7;
    deviceId: string;
  }): Promise<{ deductedCount: number; leftoverItem?: PantryItem }>;
  getNutritionCostAnalytics(householdId: UUIDv7, periodDays: number): Promise<NutritionCostAnalytics>;

  // Demo / Local Mock Utilities
  resetDemoData?(): Promise<void>;
}
