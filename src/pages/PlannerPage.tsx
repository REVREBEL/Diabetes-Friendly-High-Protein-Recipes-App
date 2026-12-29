import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRightLeft,
  Ban,
  BarChart3,
  Bookmark,
  Calendar,
  CheckCircle2,
  ChefHat,
  ExternalLink,
  Link2,
  Printer,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { mockApiClient } from '../services/mockApiClient';
import { NutritionBadge } from '../components/NutritionBadge';
import { ClinicalBadgesRow } from '../components/ClinicalBadgesRow';
import { ConfirmModal } from '../components/ConfirmModal';
import type {
  BatchMealPlan,
  CoreSubstitutionRule,
  NutritionCostAnalytics,
  Recipe,
  RecipeDiffBucket,
} from '../types/contracts';
import {
  carbBasisRegionNote,
  formatCurrencyCents,
  formatShortDate,
  isFoodSequencingSuppressed,
  makeIdempotencyKey,
  sourceTableLabel,
} from '../utils/format';

type PlannerTab = 'recipes' | 'batch' | 'substitutions' | 'memory' | 'analytics';

export const PlannerPage: React.FC = () => {
  const {
    householdId,
    activeProfile,
    updateActiveProfile,
    recipes,
    substitutions,
    matchingMemory,
    shoppingItems,
    refreshAll,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<PlannerTab>('recipes');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [diffMultiplier, setDiffMultiplier] = useState<0.5 | 1 | 2>(1);
  const [recipeDiff, setRecipeDiff] = useState<RecipeDiffBucket | null>(null);
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [showJsonLd, setShowJsonLd] = useState(false);
  const [personalNotes, setPersonalNotes] = useState<Record<string, string>>({});

  // Batch Plan state
  const [planDays, setPlanDays] = useState<3 | 4 | 5 | 6 | 7>(3);
  const [batchPlan, setBatchPlan] = useState<BatchMealPlan | null>(null);
  const [amazonModalOpen, setAmazonModalOpen] = useState(false);
  const [amazonChannel, setAmazonChannel] = useState<
    'amazon_shopping_list' | 'amazon_fresh' | 'whole_foods'
  >('amazon_shopping_list');
  const [amazonResultUrl, setAmazonResultUrl] = useState<string | null>(null);

  // Core Substitution form
  const [newSubPattern, setNewSubPattern] = useState('');
  const [newSubTarget, setNewSubTarget] = useState('');
  const [newSubRatio, setNewSubRatio] = useState('1.0');

  // Analytics state
  const [periodDays, setPeriodDays] = useState<30 | 90>(30);
  const [analytics, setAnalytics] = useState<NutritionCostAnalytics | null>(null);

  const selectedRecipe: Recipe | null =
    recipes.find((r) => r.id === selectedRecipeId) ?? recipes[0] ?? null;

  useEffect(() => {
    if (!selectedRecipe && recipes[0]) {
      setSelectedRecipeId(recipes[0].id);
    }
  }, [recipes, selectedRecipe]);

  useEffect(() => {
    if (!selectedRecipe) return;
    setPersonalNotes((prev) =>
      prev[selectedRecipe.id] !== undefined
        ? prev
        : { ...prev, [selectedRecipe.id]: selectedRecipe.personalMealAndMedicationNotes ?? '' }
    );
  }, [selectedRecipe]);

  useEffect(() => {
    if (!selectedRecipe || !activeProfile) return;
    let mounted = true;
    mockApiClient
      .getRecipeDiff(selectedRecipe.id, activeProfile.id, diffMultiplier)
      .then((diff) => {
        if (mounted) setRecipeDiff(diff);
      });
    return () => {
      mounted = false;
    };
  }, [activeProfile, diffMultiplier, selectedRecipe]);

  useEffect(() => {
    if (tab !== 'analytics') return;
    let mounted = true;
    mockApiClient.getNutritionCostAnalytics(householdId, periodDays).then((data) => {
      if (mounted) setAnalytics(data);
    });
    return () => {
      mounted = false;
    };
  }, [householdId, periodDays, tab]);

  const handleImportRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = importUrl.trim();
    if (!cleaned) return;
    setImporting(true);
    try {
      const normalizedUrl = cleaned.startsWith('http') ? cleaned : `https://${cleaned}`;
      const imported = await mockApiClient.importRecipeUrl(normalizedUrl, householdId);
      await refreshAll();
      setSelectedRecipeId(imported.id);
      setImportUrl('');
      showToast('Recipe facts imported (copyright-safe, no scraped headnotes/photos)', 'success');
    } catch {
      showToast('Please enter a valid recipe URL', 'warning');
    } finally {
      setImporting(false);
    }
  };

  const handleGenerateBatch = async () => {
    if (!activeProfile) return;
    const plan = await mockApiClient.generateBatchPlan({
      householdId,
      profileId: activeProfile.id,
      days: planDays,
      optimizeSharedIngredients: true,
      prioritizeExpiryRescue: true,
    });
    setBatchPlan(plan);
    showToast(`Generated ${planDays}-day batch meal plan`, 'success');
  };

  const handleConfirmAmazonSync = async () => {
    const uncheckedIds = shoppingItems.filter((s) => !s.checked).map((s) => s.id);
    const result = await mockApiClient.syncToAmazonList({
      householdId,
      itemIds: uncheckedIds,
      targetChannel: amazonChannel,
      userConfirmedAt: new Date().toISOString(),
      idempotencyKey: makeIdempotencyKey('amz'),
    });
    setAmazonModalOpen(false);
    setAmazonResultUrl(result.externalListUrl ?? null);
    showToast(`Synced ${result.syncedCount} consolidated item(s) to Amazon`, 'success');
  };

  const handleToggleSub = async (rule: CoreSubstitutionRule) => {
    await mockApiClient.upsertCoreSubstitution({
      ...rule,
      enabled: !rule.enabled,
    });
    await refreshAll();
    showToast(
      !rule.enabled ? `Enabled auto-swap: ${rule.sourceIngredientPattern}` : `Paused auto-swap`,
      'info'
    );
  };

  const handleAddSub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubPattern.trim() || !newSubTarget.trim()) return;
    const ratio = Number.parseFloat(newSubRatio);
    await mockApiClient.upsertCoreSubstitution({
      id: makeIdempotencyKey('sub'),
      householdId,
      sourceIngredientPattern: newSubPattern.trim().toLowerCase(),
      targetFoodId: newSubTarget.trim().toLowerCase().replace(/\s+/g, '_'),
      targetDisplayName: newSubTarget.trim(),
      conversionRatio: Number.isFinite(ratio) && ratio > 0 ? ratio : 1.0,
      enabled: true,
      autoApplyOnImportAndPlan: true,
      syncMeta: {
        version: 1,
        updatedAt: new Date().toISOString(),
        idempotencyKey: makeIdempotencyKey('idem'),
      },
    });
    setNewSubPattern('');
    setNewSubTarget('');
    setNewSubRatio('1.0');
    await refreshAll();
    showToast('Added Core Substitution Rule', 'success');
  };

  const carbBasis = activeProfile?.carbBasis ?? 'total_including_fiber';
  const glp1Active = Boolean(activeProfile?.comorbidities.glp1Mode);
  const sglt2Active = Boolean(activeProfile?.comorbidities.sglt2Inhibitor);
  const ckdActive = Boolean(activeProfile?.comorbidities.nonDialysisCkdG3ToG5);
  const hideFoodSequencing = isFoodSequencingSuppressed(activeProfile);

  // Ordered recipes: GLP-1 mode prioritizes highest proteinPer100Kcal ("eat protein first")
  const orderedRecipes = glp1Active
    ? [...recipes].sort(
        (a, b) =>
          b.nutritionPerServing.proteinPer100Kcal - a.nutritionPerServing.proteinPer100Kcal
      )
    : recipes;

  const builtJsonLd = selectedRecipe
    ? {
        '@context': 'https://schema.org',
        '@type': 'Recipe',
        name: selectedRecipe.title,
        recipeYield: `${selectedRecipe.servingsBase} servings`,
        prepTime: `PT${selectedRecipe.prepMinutes}M`,
        cookTime: `PT${selectedRecipe.cookMinutes}M`,
        nutrition: {
          '@type': 'NutritionInformation',
          calories: `${selectedRecipe.nutritionPerServing.caloriesKcal} kcal`,
          proteinContent: `${selectedRecipe.nutritionPerServing.proteinG} g`,
          carbohydrateContent: `${
            carbBasis === 'available_excluding_fiber'
              ? selectedRecipe.nutritionPerServing.availableCarbsG
              : selectedRecipe.nutritionPerServing.totalCarbsG
          } g`,
          fiberContent: `${selectedRecipe.nutritionPerServing.dietaryFiberG} g`,
          sodiumContent: `${selectedRecipe.nutritionPerServing.sodiumMg} mg`,
        },
        recipeInstructions: selectedRecipe.steps.map((s) => ({
          '@type': 'HowToStep',
          position: s.stepNumber,
          text: s.instruction,
        })),
      }
    : null;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Constraint Ribbon */}
      <header className="no-print border-b border-[#DCE2EA] bg-white px-4 py-3 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-[#111827]">
              Caregiver Meal Planner &amp; Diff Workbench
            </h1>
            <p className="text-xs text-[#4B5563]">
              Deterministic 4-pillar ranking · {carbBasisRegionNote(carbBasis)}
            </p>
          </div>
          {activeProfile && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void updateActiveProfile({
                    carbBasis:
                      carbBasis === 'total_including_fiber'
                        ? 'available_excluding_fiber'
                        : 'total_including_fiber',
                  })
                }
                className="min-h-[36px] rounded-md border border-[#009E73]/45 bg-[#009E73]/10 px-2.5 text-xs font-semibold text-[#006B4E] hover:bg-[#009E73]/15"
              >
                Basis: {carbBasis === 'available_excluding_fiber' ? 'Available (EU/UK)' : 'Total (US/CA)'}
              </button>
              <button
                type="button"
                onClick={() =>
                  void updateActiveProfile({
                    comorbidities: {
                      ...activeProfile.comorbidities,
                      glp1Mode: !glp1Active,
                    },
                  })
                }
                aria-pressed={glp1Active}
                className={`min-h-[36px] rounded-md border px-2.5 text-xs font-semibold ${
                  glp1Active
                    ? 'border-[#0072B2] bg-[#0072B2] text-white'
                    : 'border-[#D1D5DB] bg-[#F9FAFB] text-[#374151]'
                }`}
              >
                GLP-1 Mode
              </button>
              <button
                type="button"
                onClick={() =>
                  void updateActiveProfile({
                    comorbidities: {
                      ...activeProfile.comorbidities,
                      sglt2Inhibitor: !sglt2Active,
                    },
                  })
                }
                aria-pressed={sglt2Active}
                className={`min-h-[36px] rounded-md border px-2.5 text-xs font-semibold ${
                  sglt2Active
                    ? 'border-[#8A5A00] bg-[#8A5A00] text-white'
                    : 'border-[#D1D5DB] bg-[#F9FAFB] text-[#374151]'
                }`}
              >
                SGLT2i Safety
              </button>
              <button
                type="button"
                onClick={() =>
                  void updateActiveProfile({
                    comorbidities: {
                      ...activeProfile.comorbidities,
                      nonDialysisCkdG3ToG5: !ckdActive,
                    },
                  })
                }
                aria-pressed={ckdActive}
                className={`min-h-[36px] rounded-md border px-2.5 text-xs font-semibold ${
                  ckdActive
                    ? 'border-[#8A5A00] bg-[#8A5A00] text-white'
                    : 'border-[#D1D5DB] bg-[#F9FAFB] text-[#374151]'
                }`}
              >
                CKD G3–5
              </button>
            </div>
          )}
        </div>

        {/* Clinical Guardrail Banners */}
        {(sglt2Active || ckdActive || glp1Active) && (
          <div className="mt-3 space-y-2">
            {sglt2Active && (
              <div className="flex items-start gap-2 rounded-lg border border-[#E69F00]/60 bg-[#E69F00]/12 px-3 py-2 text-xs text-[#7A4F00]">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>SGLT2i Safety Rule Active:</strong> Ketogenic and very-low-carb presets
                  are disabled. Meals honor a deterministic carbohydrate floor (≥30–35% energy/meal
                  or ≥130 g/day) to help mitigate euglycemic DKA risk.
                </span>
              </div>
            )}
            {ckdActive && (
              <div className="flex items-start gap-2 rounded-lg border border-[#E69F00]/60 bg-[#E69F00]/12 px-3 py-2 text-xs text-[#7A4F00]">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>CKD Stages 3–5 Ceilings Active:</strong> Protein cap ≤1.3 g/kg/day · Meal
                  sodium flag tightened to &gt;650 mg · Daily reference ceilings: Potassium &lt;2,000
                  mg, Phosphorus &lt;1,000 mg, KDIGO Sodium &lt;2,000 mg.
                </span>
              </div>
            )}
            {glp1Active && (
              <div className="flex items-start gap-2 rounded-lg border border-[#0072B2]/35 bg-[#0072B2]/8 px-3 py-2 text-xs text-[#005485]">
                <Sparkles className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>GLP-1 Mode Active:</strong> Cards ordered by protein density (protein per
                  100 kcal — eat protein first). Meal fat guidance &lt;12–15 g/meal to support
                  gastric comfort.
                </span>
              </div>
            )}
          </div>
        )}

        {/* Sub-view tabs */}
        <div className="mt-3 flex flex-wrap gap-1 border-t border-[#ECEFF3] pt-2.5">
          {(
            [
              ['recipes', 'Recipes & 3-Bucket Diff', ChefHat],
              ['batch', 'Batch Plan (3–7 Days)', Calendar],
              ['substitutions', 'Core Substitutions', ArrowRightLeft],
              ['memory', 'Matching Memory', Bookmark],
              ['analytics', 'Nutrition & Cost Analytics', BarChart3],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === key
                  ? 'bg-[#0072B2]/10 text-[#005485] border border-[#0072B2]/30'
                  : 'text-[#4B5563] hover:bg-[#F3F4F6] border border-transparent'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Tab Body */}
      <div className="flex-1 p-4 lg:p-6">
        {tab === 'recipes' && (
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left Center Canvas: Recipe Cards */}
            <div className="no-print xl:col-span-7 space-y-4">
              {/* Copyright-Safe URL Import */}
              <form
                onSubmit={(e) => void handleImportRecipe(e)}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-[#DCE2EA] bg-white p-3"
              >
                <div className="flex flex-1 min-w-[200px] items-center gap-2 rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-3">
                  <Link2 className="h-4 w-4 text-[#6B7280]" aria-hidden="true" />
                  <input
                    type="text"
                    value={importUrl}
                    onChange={(e) => setImportUrl(e.target.value)}
                    placeholder="Import recipe URL (facts only — no scraped headnotes/photos)…"
                    className="min-h-[40px] w-full bg-transparent text-xs text-[#111827] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={importing || !importUrl.trim()}
                  className="min-h-[40px] rounded-lg bg-[#0072B2] px-4 text-xs font-semibold text-white hover:bg-[#005485] disabled:opacity-50"
                >
                  {importing ? 'Importing…' : 'Import Facts'}
                </button>
                <button
                  type="button"
                  disabled={sglt2Active}
                  title={
                    sglt2Active
                      ? 'Disabled while SGLT2i safety guardrail is active'
                      : 'Very-low-carb preset filter'
                  }
                  className="min-h-[40px] rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-medium text-[#374151] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Keto Preset {sglt2Active ? '(Disabled)' : ''}
                </button>
              </form>

              <div className="grid gap-3">
                {orderedRecipes.map((recipe) => {
                  const isSelected = selectedRecipe?.id === recipe.id;
                  const blocked = recipe.clinicalBadges.stage1Exclusion.blocked;
                  const score = recipe.fourPillarScore;
                  return (
                    <article
                      key={recipe.id}
                      className={`rounded-xl border bg-white p-4 transition-all ${
                        blocked
                          ? 'border-[#B42318]/40 bg-[#FEF3F2]/40'
                          : isSelected
                            ? 'border-[#0072B2] ring-2 ring-[#0072B2]/20'
                            : 'border-[#DCE2EA] hover:border-[#9CA3AF]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedRecipeId(recipe.id)}
                          className="text-left min-w-0 flex-1"
                        >
                          <h2 className="text-base font-bold text-[#111827] leading-snug">
                            {recipe.title}
                          </h2>
                          <p className="mt-0.5 text-xs text-[#4B5563]">
                            {recipe.prepMinutes}m prep · {recipe.cookMinutes}m cook ·{' '}
                            {recipe.servingsBase} servings
                          </p>
                        </button>
                        {score && !blocked && (
                          <div className="text-right shrink-0">
                            <div className="font-mono text-xl font-bold text-[#005485] tabular-nums leading-none">
                              {score.totalScore}
                            </div>
                            <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#4B5563]">
                              4-Pillar Score
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="mt-3">
                        <NutritionBadge
                          nutrition={recipe.nutritionPerServing}
                          carbBasis={carbBasis}
                        />
                      </div>

                      <div className="mt-2.5">
                        <ClinicalBadgesRow recipe={recipe} profile={activeProfile} />
                      </div>

                      {blocked && (
                        <div className="mt-3 rounded-lg border border-[#B42318]/35 bg-[#FEF3F2] px-3 py-2 text-xs text-[#912018]">
                          <strong className="inline-flex items-center gap-1">
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            Excluded by active clinical profile:
                          </strong>
                          <ul className="mt-1 list-disc pl-5 space-y-0.5">
                            {recipe.clinicalBadges.stage1Exclusion.reasons.map((reason) => (
                              <li key={reason}>{reason}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {score && !blocked && (
                        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-[#ECEFF3] pt-2.5 text-[11px] tabular-nums">
                          <div>
                            <span className="text-[#4B5563]">Glycemic (30%)</span>
                            <div className="font-semibold text-[#006B4E]">
                              {score.glycemicStability30}
                            </div>
                          </div>
                          <div>
                            <span className="text-[#4B5563]">Protein/Leu (25%)</span>
                            <div className="font-semibold text-[#005485]">
                              {score.proteinLeucineParity25}
                            </div>
                          </div>
                          <div>
                            <span className="text-[#4B5563]">Expiry Rescue (25%)</span>
                            <div className="font-semibold text-[#8A5A00]">
                              {score.pantryExpiryRescue25}
                            </div>
                          </div>
                          <div>
                            <span className="text-[#4B5563]">Cost/Prep (20%)</span>
                            <div className="font-semibold text-[#374151]">
                              {score.costPrepFit20}
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedRecipeId(recipe.id)}
                          className="min-h-[38px] rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6]"
                        >
                          Inspect 3-Bucket Diff
                        </button>
                        {!blocked && (
                          <Link
                            to={`/m/recipes/${recipe.id}/cook`}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#009E73] px-3.5 text-xs font-semibold text-white hover:bg-[#006B4E]"
                          >
                            <ChefHat className="h-3.5 w-3.5" aria-hidden="true" />
                            Open Cook Mode
                          </Link>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Right Zone C: Inspector & 3-Bucket Diff Drawer (also clean print view) */}
            <aside className="xl:col-span-5">
              {selectedRecipe && (
                <div className="rounded-xl border border-[#DCE2EA] bg-white p-4 lg:p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#005485]">
                        Inspector &amp; 3-Bucket Diff
                      </p>
                      <h2 className="text-lg font-bold text-[#111827]">{selectedRecipe.title}</h2>
                    </div>
                    <div className="no-print flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[#D1D5DB] bg-white px-2.5 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        Print PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowJsonLd((s) => !s)}
                        className="min-h-[36px] rounded-md border border-[#D1D5DB] bg-white px-2.5 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                      >
                        JSON-LD
                      </button>
                    </div>
                  </div>

                  {/* Macro / Glycemic Summary Box (print-avoid-break) */}
                  <div className="print-avoid-break rounded-lg border border-[#DCE2EA] bg-[#F7F8FA] p-3 space-y-2">
                    <NutritionBadge
                      nutrition={selectedRecipe.nutritionPerServing}
                      carbBasis={carbBasis}
                      size="md"
                    />
                    <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums">
                      <div>
                        <span className="text-[#4B5563]">Calories</span>
                        <div className="font-semibold">
                          {selectedRecipe.nutritionPerServing.caloriesKcal} kcal
                        </div>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">Leucine</span>
                        <div className="font-semibold">
                          {selectedRecipe.nutritionPerServing.leucineG} g
                        </div>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">Carb:Fiber</span>
                        <div className="font-semibold">
                          {selectedRecipe.nutritionPerServing.carbToFiberRatio ?? '—'}:1
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#4B5563]">
                      Provenance:{' '}
                      {sourceTableLabel(
                        selectedRecipe.nutritionPerServing.provenance[0]?.sourceTable
                      )}{' '}
                      ({selectedRecipe.nutritionPerServing.confidenceTier ?? 'reference'}) ·{' '}
                      {selectedRecipe.nutritionPerServing.provenance[0]?.giVariabilityDisclaimer}
                    </p>
                  </div>

                  {/* Food-Sequencing Tip (suppressed if pediatricOrAdolescent or disorderedEatingFlag) */}
                  {!hideFoodSequencing && selectedRecipe.foodSequencingTip && (
                    <div className="print-avoid-break rounded-lg border border-[#009E73]/35 bg-[#009E73]/8 px-3 py-2 text-xs text-[#00523C]">
                      <strong>Optional Meal-Order Tip:</strong> {selectedRecipe.foodSequencingTip}
                    </div>
                  )}

                  {selectedRecipe.giPrepModifiers.length > 0 && (
                    <div className="print-avoid-break text-xs text-[#374151]">
                      <strong>GI Prep Modifier:</strong>{' '}
                      {selectedRecipe.giPrepModifiers.join(' · ')}
                    </div>
                  )}

                  {/* Serving multiplier for 3-bucket diff */}
                  <div className="no-print flex items-center justify-between border-t border-[#ECEFF3] pt-3">
                    <span className="text-xs font-semibold text-[#374151]">
                      3-Bucket Pantry Diff Scale
                    </span>
                    <div className="flex gap-1">
                      {([0.5, 1, 2] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setDiffMultiplier(m)}
                          className={`rounded px-2.5 py-1 text-xs font-semibold tabular-nums ${
                            diffMultiplier === m
                              ? 'bg-[#0072B2] text-white'
                              : 'bg-[#F3F4F6] text-[#374151]'
                          }`}
                        >
                          {m}x
                        </button>
                      ))}
                    </div>
                  </div>

                  {recipeDiff && (
                    <div className="print-avoid-break space-y-2.5 text-xs">
                      <div className="rounded-lg border border-[#009E73]/35 bg-[#009E73]/6 p-2.5">
                        <div className="font-semibold text-[#006B4E]">
                          Already in Pantry ({recipeDiff.alreadyInPantry.length})
                        </div>
                        {recipeDiff.alreadyInPantry.length === 0 ? (
                          <p className="mt-1 text-[#4B5563]">None matched current pantry stock.</p>
                        ) : (
                          <ul className="mt-1 space-y-0.5 text-[#111827]">
                            {recipeDiff.alreadyInPantry.map((ing) => (
                              <li key={ing.id}>• {ing.displayName} ({ing.quantity} {ing.unit})</li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="rounded-lg border border-[#E69F00]/45 bg-[#E69F00]/8 p-2.5">
                        <div className="font-semibold text-[#7A4F00]">
                          Need to Buy ({recipeDiff.needToBuy.length})
                        </div>
                        {recipeDiff.needToBuy.length === 0 ? (
                          <p className="mt-1 text-[#4B5563]">Everything is on hand.</p>
                        ) : (
                          <ul className="mt-1 space-y-0.5 text-[#111827]">
                            {recipeDiff.needToBuy.map((item) => (
                              <li key={item.id}>
                                • {item.displayName} — {item.retailPackLabel}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {recipeDiff.verifyPantryStaple.length > 0 && (
                        <div className="rounded-lg border border-[#DCE2EA] bg-[#F9FAFB] p-2.5">
                          <div className="font-semibold text-[#374151]">
                            Verify Pantry Staples ({recipeDiff.verifyPantryStaple.length})
                          </div>
                          <ul className="mt-1 space-y-0.5 text-[#4B5563]">
                            {recipeDiff.verifyPantryStaple.map((ing) => (
                              <li key={ing.id}>• {ing.displayName}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {recipeDiff.optionalSmartSwaps.length > 0 && (
                        <div className="rounded-lg border border-[#0072B2]/30 bg-[#0072B2]/6 p-2.5">
                          <div className="font-semibold text-[#005485]">Optional Smart Swaps</div>
                          {recipeDiff.optionalSmartSwaps.map((sw) => (
                            <p key={sw.swapFoodId} className="mt-1 text-[#111827]">
                              <strong>{sw.swapDisplayName}:</strong> {sw.reason}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* User-only Personal Meal & Medication Notes */}
                  <div className="no-print border-t border-[#ECEFF3] pt-3">
                    <label
                      htmlFor="personal-notes-field"
                      className="block text-xs font-semibold text-[#111827]"
                    >
                      Personal Meal &amp; Medication Notes (user-only)
                    </label>
                    <p className="mt-0.5 text-[11px] text-[#4B5563]">
                      Saved locally as plain text. Never parsed for insulin or medication dosing.
                    </p>
                    <textarea
                      id="personal-notes-field"
                      rows={2}
                      value={personalNotes[selectedRecipe.id] ?? ''}
                      onChange={(e) =>
                        setPersonalNotes((prev) => ({
                          ...prev,
                          [selectedRecipe.id]: e.target.value,
                        }))
                      }
                      className="mt-1.5 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#111827]"
                    />
                  </div>

                  {/* Print-only Cook Mode Steps & QR Link */}
                  <div className="print-only space-y-3 border-t border-[#D1D5DB] pt-3">
                    <div className="print-avoid-break">
                      <h3 className="text-sm font-bold">Cooking Steps</h3>
                      <ol className="mt-1 list-decimal pl-5 space-y-1 text-xs">
                        {selectedRecipe.steps.map((s) => (
                          <li key={s.stepNumber}>{s.instruction}</li>
                        ))}
                      </ol>
                    </div>
                    <p className="text-[11px] text-[#4B5563]">
                      Mobile Cook Mode link: /m/recipes/{selectedRecipe.id}/cook
                    </p>
                  </div>

                  {showJsonLd && builtJsonLd && (
                    <pre className="no-print max-h-48 overflow-auto rounded-lg bg-[#111827] p-3 font-mono text-[10px] text-[#E5E7EB]">
                      {JSON.stringify(builtJsonLd, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </aside>
          </div>
        )}

        {tab === 'batch' && (
          <div className="space-y-4 max-w-4xl">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE2EA] bg-white p-4">
              <div>
                <h2 className="text-base font-bold text-[#111827]">
                  Shared-Ingredient Batch Meal Plan
                </h2>
                <p className="text-xs text-[#4B5563]">
                  Consolidates poultry trays, shared greens, and herbs to reduce unique SKUs and
                  waste.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Number of days"
                  value={planDays}
                  onChange={(e) => setPlanDays(Number(e.target.value) as 3 | 4 | 5 | 6 | 7)}
                  className="min-h-[40px] rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-xs font-semibold"
                >
                  {[3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={d}>
                      {d} Days
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleGenerateBatch()}
                  className="min-h-[40px] rounded-lg bg-[#0072B2] px-4 text-xs font-semibold text-white hover:bg-[#005485]"
                >
                  Generate Plan
                </button>
                <button
                  type="button"
                  onClick={() => setAmazonModalOpen(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#009E73]/50 bg-[#009E73]/10 px-4 text-xs font-semibold text-[#006B4E] hover:bg-[#009E73]/15"
                >
                  <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                  Sync to Amazon
                </button>
              </div>
            </div>

            {amazonResultUrl && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#009E73]/40 bg-[#ECFDF5] px-4 py-2.5 text-xs text-[#006B4E]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Consolidated list synced (mock adapter).
                </span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <ExternalLink className="h-3.5 w-3.5" />
                  {amazonResultUrl}
                </span>
              </div>
            )}

            {batchPlan && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[#DCE2EA] bg-white p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#111827]">
                      {batchPlan.days}-Day Schedule
                    </h3>
                    <span className="rounded bg-[#009E73]/12 px-2 py-0.5 text-[11px] font-semibold text-[#006B4E] tabular-nums">
                      Overlap {Math.round(batchPlan.sharedIngredientOverlapScore * 100)}%
                    </span>
                  </div>
                  <div className="divide-y divide-[#ECEFF3]">
                    {batchPlan.slots.map((slot, idx) => {
                      const rec = recipes.find((r) => r.id === slot.recipeId);
                      return (
                        <div key={idx} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-semibold text-[#005485]">
                              Day {slot.dayIndex + 1} · {slot.mealSlot}
                            </span>
                            <div className="font-medium text-[#111827]">
                              {rec?.title ?? slot.recipeId}
                            </div>
                          </div>
                          <span className="font-mono text-[#4B5563]">{slot.servingMultiplier}x</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-[#DCE2EA] bg-white p-4 space-y-3">
                  <h3 className="text-sm font-bold text-[#111827]">
                    Pack &amp; Cut Consolidation
                  </h3>
                  {batchPlan.cutConsolidationSuggestions.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-lg border border-[#0072B2]/30 bg-[#0072B2]/6 p-3 text-xs text-[#005485]"
                    >
                      <p className="font-medium">{s.description}</p>
                      <p className="mt-1 font-mono text-[11px]">
                        Waste saved: {s.wasteSavedGrams} g
                      </p>
                    </div>
                  ))}
                  <div className="border-t border-[#ECEFF3] pt-2">
                    <div className="text-xs font-semibold text-[#374151]">
                      Consolidated Shopping List ({batchPlan.consolidatedShoppingList.length} SKUs)
                    </div>
                    <ul className="mt-1.5 space-y-1 text-xs text-[#111827]">
                      {batchPlan.consolidatedShoppingList.map((item) => (
                        <li key={item.id} className="flex justify-between gap-2">
                          <span>{item.displayName}</span>
                          <span className="font-mono text-[#4B5563]">{item.retailPackLabel}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'substitutions' && (
          <div className="max-w-3xl space-y-4">
            <form
              onSubmit={(e) => void handleAddSub(e)}
              className="rounded-xl border border-[#DCE2EA] bg-white p-4 space-y-3"
            >
              <h2 className="text-base font-bold text-[#111827]">
                Core Substitution Rules (Auto-Swap on Import &amp; Plan)
              </h2>
              <div className="grid gap-2 sm:grid-cols-4">
                <input
                  type="text"
                  value={newSubPattern}
                  onChange={(e) => setNewSubPattern(e.target.value)}
                  placeholder="Replace (e.g. sugar)"
                  className="min-h-[42px] rounded-lg border border-[#D1D5DB] px-3 text-xs sm:col-span-1"
                />
                <input
                  type="text"
                  value={newSubTarget}
                  onChange={(e) => setNewSubTarget(e.target.value)}
                  placeholder="With preferred ingredient…"
                  className="min-h-[42px] rounded-lg border border-[#D1D5DB] px-3 text-xs sm:col-span-2"
                />
                <input
                  type="text"
                  value={newSubRatio}
                  onChange={(e) => setNewSubRatio(e.target.value)}
                  placeholder="Ratio (1.0)"
                  className="min-h-[42px] rounded-lg border border-[#D1D5DB] px-3 font-mono text-xs"
                />
              </div>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-[#0072B2] px-4 text-xs font-semibold text-white hover:bg-[#005485]"
              >
                Add Auto-Swap Rule
              </button>
            </form>

            <div className="divide-y divide-[#ECEFF3] rounded-xl border border-[#DCE2EA] bg-white">
              {substitutions.map((rule) => (
                <div
                  key={rule.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#111827]">
                      &ldquo;{rule.sourceIngredientPattern}&rdquo; → {rule.targetDisplayName}
                    </div>
                    <div className="mt-0.5 text-[#4B5563]">
                      Ratio {rule.conversionRatio}x · Auto-apply on import &amp; plan
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleSub(rule)}
                    className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold ${
                      rule.enabled
                        ? 'border-[#009E73]/40 bg-[#009E73]/10 text-[#006B4E]'
                        : 'border-[#D1D5DB] bg-[#F3F4F6] text-[#4B5563]'
                    }`}
                  >
                    {rule.enabled ? 'Enabled' : 'Paused'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'memory' && (
          <div className="max-w-4xl rounded-xl border border-[#DCE2EA] bg-white overflow-hidden">
            <div className="border-b border-[#E5E7EB] px-4 py-3">
              <h2 className="text-base font-bold text-[#111827]">
                Tier 1 Personal Matching Memory
              </h2>
              <p className="text-xs text-[#4B5563]">
                Store-scoped raw receipt overrides saved automatically when you confirm receipt
                audits.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F9FAFB] text-[11px] uppercase tracking-wide text-[#4B5563]">
                  <tr>
                    <th className="px-4 py-2.5">Store Chain</th>
                    <th className="px-4 py-2.5">Raw Store String</th>
                    <th className="px-4 py-2.5">Mapped Canonical Food</th>
                    <th className="px-4 py-2.5 text-right">Last Price</th>
                    <th className="px-4 py-2.5 text-right">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFF3]">
                  {matchingMemory.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-3 font-medium text-[#111827]">{m.storeChain}</td>
                      <td className="px-4 py-3 font-mono text-[#374151]">{m.rawStoreString}</td>
                      <td className="px-4 py-3 font-medium text-[#005485]">
                        {m.mappedCanonicalName}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatCurrencyCents(m.lastUnitPriceCents)}
                      </td>
                      <td className="px-4 py-3 text-right text-[#4B5563]">
                        {formatShortDate(m.syncMeta.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'analytics' && (
          <div className="max-w-4xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#111827]">Nutrition &amp; Cost Analytics</h2>
              <div className="flex gap-1.5">
                {([30, 90] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setPeriodDays(days)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                      periodDays === days
                        ? 'bg-[#0072B2] text-white'
                        : 'bg-white border border-[#D1D5DB] text-[#374151]'
                    }`}
                  >
                    {days} days
                  </button>
                ))}
              </div>
            </div>
            {analytics && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-[#DCE2EA] bg-white p-4">
                  <div className="text-xs font-medium text-[#4B5563]">Cost per Gram of Protein</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#005485] tabular-nums">
                    {analytics.centsPerGramOfProtein}¢/g
                  </div>
                </div>
                <div className="rounded-xl border border-[#DCE2EA] bg-white p-4">
                  <div className="text-xs font-medium text-[#4B5563]">Total Spend ({analytics.periodDays}d)</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#111827] tabular-nums">
                    {formatCurrencyCents(analytics.totalSpendCents)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#DCE2EA] bg-white p-4">
                  <div className="text-xs font-medium text-[#4B5563]">Average Meal GL</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#006B4E] tabular-nums">
                    {analytics.averageMealGlycemicLoad}
                  </div>
                </div>
                <div className="rounded-xl border border-[#DCE2EA] bg-white p-4">
                  <div className="text-xs font-medium text-[#4B5563]">Pantry Waste Avoided</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#8A5A00] tabular-nums">
                    {analytics.pantryWasteAvoidedCount} items
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Explicit User Confirmation Modal before Amazon Sync */}
      <ConfirmModal
        open={amazonModalOpen}
        title="Confirm Amazon Shopping List Sync"
        description="This will export your unchecked, pack-consolidated shopping list items via the outbound adapter. No orders are placed automatically."
        confirmLabel="Confirm & Sync"
        onConfirm={() => void handleConfirmAmazonSync()}
        onCancel={() => setAmazonModalOpen(false)}
      >
        <div className="space-y-2">
          <label htmlFor="amazon-channel" className="block text-xs font-semibold text-[#374151]">
            Target Channel
          </label>
          <select
            id="amazon-channel"
            value={amazonChannel}
            onChange={(e) =>
              setAmazonChannel(
                e.target.value as 'amazon_shopping_list' | 'amazon_fresh' | 'whole_foods'
              )
            }
            className="min-h-[42px] w-full rounded-lg border border-[#D1D5DB] px-3 text-sm"
          >
            <option value="amazon_shopping_list">Amazon Shopping List</option>
            <option value="amazon_fresh">Amazon Fresh</option>
            <option value="whole_foods">Whole Foods Market</option>
          </select>
        </div>
      </ConfirmModal>
    </div>
  );
};
