import type {
  CarbBasis,
  ClinicalProfile,
  GlycemicLoadBand,
  NutritionSourceTable,
} from '../types/contracts';

export const DEFAULT_HOUSEHOLD_ID = '01940f00-0000-7000-8000-000000000001';
export const DEFAULT_RECEIPT_ID = '01940f00-0002-7000-8000-000000000001';
export const DEFAULT_RECIPE_ID = '01940f00-0005-7000-8000-000000000001';

export function formatCurrencyCents(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '—';
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}$${(abs / 100).toFixed(2)}`;
}

export function formatShortDate(iso: string | undefined): string {
  if (!iso) return '—';
  const datePart = iso.slice(0, 10);
  const d = new Date(`${datePart}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return datePart;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function makeIdempotencyKey(prefix = 'idem'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function sourceTableLabel(table: NutritionSourceTable | undefined): string {
  switch (table) {
    case 'USDA_FDC':
      return 'USDA FoodData Central';
    case 'CNF':
      return 'Canadian Nutrient File';
    case 'COFID':
      return 'UK CoFID';
    case 'CIQUAL':
      return 'French CIQUAL';
    case 'AFCD':
      return 'Australian Food Composition Database';
    default:
      return 'national reference tables';
  }
}

export function carbBasisShortLabel(basis: CarbBasis): string {
  return basis === 'available_excluding_fiber' ? 'Available Carbs' : 'Total Carbs';
}

export function carbBasisToken(basis: CarbBasis): string {
  return basis === 'available_excluding_fiber' ? 'AC' : 'TC';
}

export function carbBasisRegionNote(basis: CarbBasis): string {
  return basis === 'available_excluding_fiber'
    ? 'Available carbs (excluding fiber · EU/UK/ANZ)'
    : 'Total carbs (including fiber · US/Canada ADA/FDA)';
}

export function glBandLabel(band: GlycemicLoadBand | undefined): string {
  if (band === 'high') return 'High';
  if (band === 'medium') return 'Med';
  return 'Low';
}

export function diabetesTypeLabel(dt: ClinicalProfile['diabetesType']): string {
  switch (dt) {
    case 'type_1':
    case 't1d':
      return 'T1D';
    case 'type_2':
    case 't2d':
      return 'T2D';
    case 'lada':
      return 'LADA';
    case 'prediabetes':
      return 'Prediabetes';
    default:
      return 'Wellness';
  }
}

export function formatProfilePill(profile: ClinicalProfile): string {
  const parts: string[] = [
    diabetesTypeLabel(profile.diabetesType),
    `${profile.targets.proteinMinGPerMeal}g+ Protein`,
    carbBasisShortLabel(profile.carbBasis),
  ];
  if (profile.comorbidities.glp1Mode) {
    parts.push('GLP-1');
  }
  if (profile.comorbidities.sglt2Inhibitor) {
    parts.push('SGLT2i');
  }
  if (profile.comorbidities.nonDialysisCkdG3ToG5) {
    parts.push('CKD G3-5');
  }
  if (profile.allergens.length > 0) {
    const label = profile.allergens
      .map((a) => a.replace(/_/g, ' '))
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join('/');
    parts.push(`No ${label}`);
  }
  return parts.join(' · ');
}

export function matchingTierLabel(tier: string): string {
  switch (tier) {
    case 'tier1_personal_exact':
      return 'Tier 1 · Personal Exact';
    case 'tier2_personal_fuzzy':
      return 'Tier 2 · Personal Fuzzy';
    case 'tier3_global_exact':
      return 'Tier 3 · Global Store Exact';
    case 'tier4_global_fuzzy_vector':
      return 'Tier 4 · Global Fuzzy/Vector';
    default:
      return tier;
  }
}

export function hitlReasonLabel(reason: string): string {
  switch (reason) {
    case 'macro_variance':
      return 'Macro variance (>5g carbs or >4g protein / 100g)';
    case 'low_ocr_confidence':
      return 'OCR confidence below 85%';
    case 'low_entity_similarity':
      return 'Entity similarity below 88%';
    case 'checksum_drift':
      return 'Receipt checksum drift exceeds $0.05';
    case 'allergen_or_halal_divergence':
      return 'Allergen or halal status diverges across candidates';
    default:
      return reason;
  }
}

export function isFoodSequencingSuppressed(profile: ClinicalProfile | null): boolean {
  if (!profile) return true;
  if (!profile.foodSequencingTipsEnabled) return true;
  return Boolean(
    profile.comorbidities.pediatricOrAdolescent || profile.comorbidities.disorderedEatingFlag
  );
}
