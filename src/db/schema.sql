PRAGMA foreign_keys = ON;

-- ============================================================================
-- Unified SQLite Schema for the Diabetes-Friendly High-Protein
-- Recipe, Pantry & Receipt App (v1 Hosted-DB Edition — Merged)
-- Aligned with unified contracts.ts and seed.json
-- ============================================================================

-- 1. Clinical & Dietary Profile (Stage 1 Hard Gates, Targets & Comorbidities)
CREATE TABLE user_clinical_profile (
  id TEXT PRIMARY KEY,                         -- UUIDv7
  household_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  diabetes_type TEXT NOT NULL
    CHECK (diabetes_type IN ('type_1', 'type_2', 't1d', 't2d', 'lada', 'prediabetes', 'none')),
  age_band TEXT NOT NULL DEFAULT 'under_50'
    CHECK (age_band IN ('under_50', '50_plus')),
  carb_basis_preference TEXT NOT NULL DEFAULT 'total_including_fiber'
    CHECK (carb_basis_preference IN ('total_including_fiber', 'available_excluding_fiber')),
  protein_target_g_per_meal INTEGER NOT NULL DEFAULT 30,
  fiber_floor_g_per_meal INTEGER NOT NULL DEFAULT 5,
  targets_json TEXT NOT NULL DEFAULT '{}',     -- ClinicalTargets JSON (leucine, GL, C:F, sodium, satFat)
  glp1_mode INTEGER NOT NULL DEFAULT 0,        -- 0/1 boolean
  ckd_non_dialysis INTEGER NOT NULL DEFAULT 0, -- caps protein <= 1.3 g/kg/day
  ckd_protein_cap_g_per_kg_day REAL,
  sglt2_inhibitor INTEGER NOT NULL DEFAULT 0,  -- enforces carb floor >= 50g/day
  sglt2i_carb_floor_g_per_day REAL,
  pregnancy_high_mercury_exclusion INTEGER NOT NULL DEFAULT 0,
  pediatric_or_adolescent INTEGER NOT NULL DEFAULT 0,
  disordered_eating_flag INTEGER NOT NULL DEFAULT 0,
  halal_strict INTEGER NOT NULL DEFAULT 0,
  halal_strictness TEXT NOT NULL DEFAULT 'off'
    CHECK (halal_strictness IN ('off', 'warn_mashbooh', 'strict_block')),
  food_sequencing_tips_enabled INTEGER NOT NULL DEFAULT 1,
  allergens_json TEXT NOT NULL DEFAULT '[]',   -- US-9 + EU-14 codes (e.g. ["peanut","lupin"])
  version INTEGER NOT NULL DEFAULT 1,
  claimed_by_device_id TEXT,
  client_idempotency_key TEXT UNIQUE,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_clinical_profile_household ON user_clinical_profile(household_id);

-- 2. Offline Sync & Receipt Upload Queue
CREATE TABLE upload_queue_items (
  id TEXT PRIMARY KEY,                         -- UUIDv7
  idempotency_key TEXT UNIQUE NOT NULL,
  kind TEXT NOT NULL
    CHECK (kind IN ('RECEIPT_UPLOAD', 'SHOPPING_CHECKOFF', 'COOK_DEDUCTION', 'PANTRY_DELTA', 'AMAZON_SYNC')),
  payload_json TEXT NOT NULL DEFAULT '{}',
  file_name TEXT,                              -- optional file-level receipt metadata
  file_size_bytes INTEGER,
  document_order_status TEXT
    CHECK (document_order_status IS NULL OR document_order_status IN ('final_settled', 'estimated_checkout_warning')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'syncing', 'failed', 'synced')),
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_upload_queue_status ON upload_queue_items(status, created_at);

-- 3. User-Defined Core Substitutions (Auto-Swap Rules)
CREATE TABLE core_substitution_rules (
  id TEXT PRIMARY KEY,                         -- UUIDv7
  household_id TEXT NOT NULL,
  source_ingredient_pattern TEXT NOT NULL,     -- e.g. "sugar", "white rice"
  source_food_id TEXT,
  target_food_id TEXT NOT NULL,
  target_display_name TEXT NOT NULL,           -- e.g. "Allulose"
  conversion_ratio REAL NOT NULL DEFAULT 1.0,
  unit_override TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  auto_apply_on_import_and_plan INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  claimed_by_device_id TEXT,
  client_idempotency_key TEXT UNIQUE,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_core_substitutions_household ON core_substitution_rules(household_id, enabled);

-- 4. Receipts & Checksum State
CREATE TABLE receipts (
  id TEXT PRIMARY KEY,                         -- UUIDv7
  household_id TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'NEEDS_USER_REVIEW'
    CHECK (state IN ('CAPTURED_LOCAL', 'NEEDS_USER_REVIEW', 'COMMITTED_TO_INVENTORY')),
  status TEXT NOT NULL DEFAULT 'needs_review'
    CHECK (status IN ('uploading', 'ocr_processing', 'needs_review', 'ready_to_commit', 'committed')),
  merchant_raw_name TEXT NOT NULL,
  canonical_chain_id TEXT,
  document_order_status TEXT NOT NULL DEFAULT 'final_settled'
    CHECK (document_order_status IN ('final_settled', 'estimated_checkout_warning')),
  purchased_at TEXT NOT NULL,
  image_uri TEXT,
  image_urls_json TEXT NOT NULL DEFAULT '[]',  -- multi-page / panoramic support
  is_panoramic_stitch INTEGER NOT NULL DEFAULT 0,
  is_estimated_checkout INTEGER NOT NULL DEFAULT 0,
  printed_total REAL NOT NULL,
  computed_total REAL NOT NULL,
  checksum_delta REAL NOT NULL,                -- > 0.05 triggers NEEDS_USER_REVIEW
  checksum_passed INTEGER NOT NULL,
  subtotal_cents INTEGER,
  tax_cents INTEGER,
  total_cents INTEGER,
  computed_total_cents INTEGER,
  checksum_drift_cents INTEGER,
  version INTEGER NOT NULL DEFAULT 1,
  claimed_by_device_id TEXT,
  client_idempotency_key TEXT UNIQUE NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_receipts_household_purchased ON receipts(household_id, purchased_at DESC);

-- 5. Receipt Line Items & HITL Macro-Variance Gating
CREATE TABLE receipt_line_items (
  id TEXT PRIMARY KEY,                         -- UUIDv7
  receipt_id TEXT NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  line_index INTEGER NOT NULL,
  classification TEXT NOT NULL
    CHECK (classification IN (
      'edible_food', 'tax_or_fee', 'fee_or_bottle_deposit',
      'non_food', 'non_food_merchandise', 'void_or_discount', 'discount_coupon'
    )),
  raw_text TEXT NOT NULL,
  bounding_box_json TEXT,                      -- {pageIndex, x, y, width, height}
  plu_code TEXT,                               -- 5-digit 9xxxx organic PLU
  upc_code TEXT,                               -- 8-14 digit UPC/EAN
  multi_pack_count INTEGER,                    -- e.g. 4PK -> 4
  quantity_count REAL NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'ea',
  measured_weight_value REAL,
  measured_weight_unit TEXT
    CHECK (measured_weight_unit IS NULL OR measured_weight_unit IN ('g', 'kg', 'oz', 'lb')),
  net_line_price REAL NOT NULL,
  unit_price_cents INTEGER,
  line_total_cents INTEGER,
  canonical_ingredient_id TEXT,
  display_name TEXT NOT NULL,
  ocr_confidence REAL NOT NULL,                -- < 0.85 triggers review
  needs_review INTEGER NOT NULL DEFAULT 0,
  hitl_reasons_json TEXT NOT NULL DEFAULT '[]',
  macro_variance_flagged INTEGER NOT NULL DEFAULT 0,
  carb_spread_per_100g REAL NOT NULL DEFAULT 0,
  protein_spread_per_100g REAL NOT NULL DEFAULT 0,
  selected_candidate_json TEXT,
  candidate_options_json TEXT NOT NULL DEFAULT '[]',
  review_status TEXT NOT NULL DEFAULT 'auto_approved'
    CHECK (review_status IN ('auto_approved', 'needs_review', 'approved', 'excluded')),
  user_resolution TEXT
    CHECK (user_resolution IS NULL OR user_resolution IN ('accepted', 'remapped', 'excluded')),
  save_to_personal_memory INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_receipt_line_items_receipt ON receipt_line_items(receipt_id, line_index);

-- 6. Tier 1 Personal Matching Memory (Learns from Desktop Overrides)
CREATE TABLE matching_memory (
  id TEXT PRIMARY KEY,                         -- UUIDv7
  household_id TEXT NOT NULL,
  store_chain TEXT,
  canonical_chain_id TEXT NOT NULL,
  raw_text_normalized TEXT NOT NULL,
  canonical_ingredient_id TEXT NOT NULL,
  nutrition_food_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  last_unit_price REAL,
  last_unit_price_cents INTEGER,
  version INTEGER NOT NULL DEFAULT 1,
  claimed_by_device_id TEXT,
  client_idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(household_id, canonical_chain_id, raw_text_normalized)
);

-- 7. Historical Store Price Ledger (Supports Cost Analytics & Cents/g Protein)
CREATE TABLE store_price_history (
  id TEXT PRIMARY KEY,                         -- UUIDv7
  store_chain TEXT NOT NULL,
  food_id TEXT NOT NULL,
  unit_price_cents INTEGER NOT NULL,
  unit TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  receipt_id TEXT NOT NULL REFERENCES receipts(id) ON DELETE CASCADE
);

CREATE INDEX idx_store_price_history_lookup ON store_price_history(store_chain, food_id, observed_at DESC);

-- 8. Expiry-First Pantry Ledger + Signed Delta Log
CREATE TABLE pantry_items (
  id TEXT PRIMARY KEY,                         -- UUIDv7
  household_id TEXT NOT NULL,
  canonical_ingredient_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  storage_zone TEXT NOT NULL
    CHECK (storage_zone IN ('fridge', 'freezer', 'pantry')),
  quantity REAL,
  unit TEXT NOT NULL DEFAULT 'g',
  quantity_g REAL NOT NULL,
  purchased_at TEXT NOT NULL,
  estimated_expires_on TEXT NOT NULL,          -- Seeded from USDA FoodKeeper
  urgency TEXT NOT NULL DEFAULT 'fresh'
    CHECK (urgency IN ('urgent_72h', 'soon', 'fresh', 'leftover_countdown')),
  is_leftover INTEGER NOT NULL DEFAULT 0,
  first_hour_freeze_prompt INTEGER NOT NULL DEFAULT 0,
  source_receipt_id TEXT REFERENCES receipts(id),
  added_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  claimed_by_device_id TEXT,
  client_idempotency_key TEXT UNIQUE,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_pantry_items_expiry ON pantry_items(household_id, estimated_expires_on);

CREATE TABLE pantry_deltas (
  id TEXT PRIMARY KEY,                         -- UUIDv7
  pantry_item_id TEXT NOT NULL REFERENCES pantry_items(id) ON DELETE CASCADE,
  delta_g REAL NOT NULL,                       -- +qty (receipt) or -qty (cook mode)
  unit TEXT NOT NULL DEFAULT 'g',
  reason TEXT NOT NULL
    CHECK (reason IN ('RECEIPT_COMMIT', 'COOK_DEDUCTION', 'FROZE_IT', 'MANUAL_AUDIT', 'FRIDGE_SCAN_CONFIRM')),
  new_storage_zone TEXT
    CHECK (new_storage_zone IS NULL OR new_storage_zone IN ('fridge', 'freezer', 'pantry')),
  device_id TEXT,
  client_idempotency_key TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_pantry_deltas_item ON pantry_deltas(pantry_item_id, created_at DESC);

-- 9. Fridge Photo Scan Proposals
CREATE TABLE fridge_scan_proposals (
  scan_id TEXT PRIMARY KEY,                    -- UUIDv7
  household_id TEXT NOT NULL,
  image_url TEXT NOT NULL,
  proposed_items_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

-- 10. Recipes (Server-Computed Deterministic Nutrition)
CREATE TABLE recipes (
  id TEXT PRIMARY KEY,                         -- UUIDv7
  household_id TEXT NOT NULL,
  title TEXT NOT NULL,
  origin TEXT NOT NULL DEFAULT 'curated'
    CHECK (origin IN ('curated', 'url_import', 'ai_draft', 'user_manual')),
  tags_json TEXT NOT NULL DEFAULT '[]',
  source_url TEXT,
  servings INTEGER NOT NULL DEFAULT 2,
  prep_minutes INTEGER NOT NULL,
  cook_minutes INTEGER NOT NULL,
  imported_facts_only INTEGER NOT NULL DEFAULT 1,
  ingredients_json TEXT NOT NULL,              -- RecipeIngredient[] / IngredientLine[]
  steps_json TEXT NOT NULL,                    -- RecipeStep[] with timerSeconds
  gi_prep_modifiers_json TEXT NOT NULL DEFAULT '[]',
  food_sequencing_tip TEXT,
  nutrition_per_serving_json TEXT NOT NULL,    -- NutrientProfilePerServing (read-only in UI)
  glycemic_profile_json TEXT NOT NULL DEFAULT '{}',
  clinical_badges_json TEXT NOT NULL DEFAULT '{}',
  four_pillar_score_json TEXT NOT NULL DEFAULT '{}',
  schema_org_json_ld TEXT,
  personal_notes TEXT DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  claimed_by_device_id TEXT,
  client_idempotency_key TEXT UNIQUE,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_recipes_household ON recipes(household_id);

-- 11. Weekly Batch Meal Plans
CREATE TABLE batch_meal_plans (
  id TEXT PRIMARY KEY,                         -- UUIDv7
  household_id TEXT NOT NULL,
  profile_id TEXT NOT NULL REFERENCES user_clinical_profile(id) ON DELETE CASCADE,
  days INTEGER NOT NULL CHECK (days BETWEEN 1 AND 7),
  slots_json TEXT NOT NULL DEFAULT '[]',       -- BatchPlanSlot[]
  shared_ingredient_overlap_score REAL NOT NULL DEFAULT 0,
  unique_shopping_sku_count INTEGER NOT NULL DEFAULT 0,
  pantry_staples_to_verify_json TEXT NOT NULL DEFAULT '[]',
  cut_consolidation_suggestions_json TEXT NOT NULL DEFAULT '[]',
  version INTEGER NOT NULL DEFAULT 1,
  claimed_by_device_id TEXT,
  client_idempotency_key TEXT UNIQUE,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_batch_meal_plans_household ON batch_meal_plans(household_id, updated_at DESC);

-- 12. Shopping List Items (Pack-Consolidated)
CREATE TABLE shopping_list_items (
  id TEXT PRIMARY KEY,                         -- UUIDv7
  household_id TEXT NOT NULL,
  batch_meal_plan_id TEXT REFERENCES batch_meal_plans(id) ON DELETE SET NULL,
  canonical_ingredient_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  aisle_category TEXT NOT NULL,
  recipe_names_json TEXT NOT NULL DEFAULT '[]',
  required_raw_qty REAL,
  required_unit TEXT DEFAULT 'g',
  pack_label TEXT NOT NULL,                    -- e.g. "1 x 1 lb tray"
  target_weight_g REAL NOT NULL,
  waste_tolerance_scale_down_available INTEGER NOT NULL DEFAULT 0,
  estimated_price_cents INTEGER,
  checked INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'manual'
    CHECK (source IN ('meal_plan', 'barcode_scan', 'voice_add', 'manual')),
  version INTEGER NOT NULL DEFAULT 1,
  claimed_by_device_id TEXT,
  client_idempotency_key TEXT UNIQUE NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_shopping_list_household ON shopping_list_items(household_id, checked);

-- 13. Amazon Shopping List / Fresh / Whole Foods Sync Audit Log
CREATE TABLE amazon_sync_logs (
  id TEXT PRIMARY KEY,                         -- UUIDv7
  household_id TEXT NOT NULL,
  item_ids_json TEXT NOT NULL DEFAULT '[]',
  target_channel TEXT NOT NULL
    CHECK (target_channel IN ('amazon_shopping_list', 'amazon_fresh', 'whole_foods')),
  user_confirmed_at TEXT NOT NULL,
  idempotency_key TEXT UNIQUE NOT NULL,
  synced_count INTEGER NOT NULL DEFAULT 0,
  external_list_url TEXT,
  unmatched_items_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE INDEX idx_amazon_sync_household ON amazon_sync_logs(household_id, created_at DESC);
