import React from 'react';
import {
  AlertTriangle,
  Ban,
  Info,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { ClinicalProfile, Recipe } from '../types/contracts';

interface ClinicalBadgesRowProps {
  recipe: Recipe;
  profile: ClinicalProfile | null;
}

export const ClinicalBadgesRow: React.FC<ClinicalBadgesRowProps> = ({ recipe, profile }) => {
  const { clinicalBadges, nutritionPerServing } = recipe;
  const ckdActive = Boolean(profile?.comorbidities.nonDialysisCkdG3ToG5);
  const glp1Active = Boolean(profile?.comorbidities.glp1Mode);

  // Use precomputed flag or CKD threshold comparison (display check only)
  const highSodiumFlag =
    clinicalBadges.highSodium.active ||
    (ckdActive && nutritionPerServing.sodiumMg > 650);
  const sodiumThreshold = ckdActive ? 650 : clinicalBadges.highSodium.thresholdMg;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {clinicalBadges.stage1Exclusion.blocked && (
        <span className="inline-flex items-center gap-1 rounded border border-[#B42318]/40 bg-[#FEF3F2] px-2 py-0.5 text-xs font-semibold text-[#912018]">
          <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Stage 1 Blocked
        </span>
      )}

      {clinicalBadges.delayedGlucoseRise.active && (
        <span
          className="inline-flex items-center gap-1 rounded border border-[#0072B2]/35 bg-[#0072B2]/8 px-2 py-0.5 text-xs font-medium text-[#005485]"
          title="Neutral T1D/LADA info: higher protein or fat combined with carbs may extend post-meal glucose rise."
        >
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {clinicalBadges.delayedGlucoseRise.label || 'Higher protein + carb meal (info)'}
        </span>
      )}

      {highSodiumFlag && (
        <span
          className="inline-flex items-center gap-1 rounded border border-[#E69F00]/60 bg-[#E69F00]/12 px-2 py-0.5 text-xs font-semibold text-[#7A4F00]"
          title={`Sodium exceeds ${sodiumThreshold} mg/meal threshold.`}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Sodium {nutritionPerServing.sodiumMg}mg (&gt;{sodiumThreshold}mg)
        </span>
      )}

      {clinicalBadges.highSaturatedFat.active && (
        <span className="inline-flex items-center gap-1 rounded border border-[#E69F00]/60 bg-[#E69F00]/12 px-2 py-0.5 text-xs font-semibold text-[#7A4F00]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Sat Fat {nutritionPerServing.saturatedFatPctKcal}% kcal
        </span>
      )}

      {glp1Active && (
        <span className="inline-flex items-center gap-1 rounded border border-[#0072B2]/35 bg-[#0072B2]/8 px-2 py-0.5 text-xs font-medium text-[#005485] tabular-nums">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {nutritionPerServing.proteinPer100Kcal}g P / 100 kcal
          {nutritionPerServing.fatG > 15 ? ' · Higher fat (>15g)' : ''}
        </span>
      )}

      {profile && profile.ageBand === '50_plus' && (
        <span
          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium tabular-nums ${
            nutritionPerServing.leucineG >= profile.targets.leucineMinGPerMeal
              ? 'border-[#009E73]/40 bg-[#009E73]/10 text-[#006B4E]'
              : 'border-[#E69F00]/50 bg-[#E69F00]/10 text-[#7A4F00]'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Leucine {nutritionPerServing.leucineG}g
        </span>
      )}

      {clinicalBadges.halalStatus === 'mashbooh' && (
        <span className="inline-flex items-center gap-1 rounded border border-[#E69F00]/60 bg-[#E69F00]/12 px-2 py-0.5 text-xs font-medium text-[#7A4F00]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Halal: Verify (Mashbooh)
        </span>
      )}
    </div>
  );
};
