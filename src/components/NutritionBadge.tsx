import React from 'react';
import type { CarbBasis, NutrientProfilePerServing } from '../types/contracts';
import {
  carbBasisShortLabel,
  carbBasisToken,
  glBandLabel,
  sourceTableLabel,
} from '../utils/format';

interface NutritionBadgeProps {
  nutrition: NutrientProfilePerServing;
  carbBasis: CarbBasis;
  size?: 'sm' | 'md';
}

/**
 * 4-Token Numeric Nutrition Badge per AI_STUDIO_RULES.md:
 * Format: "34g P · 28g TC · 9g Fib · GL 8 (Low)"
 * Zero arithmetic: reads precomputed totalCarbsG vs availableCarbsG directly from DTO.
 */
export const NutritionBadge: React.FC<NutritionBadgeProps> = ({
  nutrition,
  carbBasis,
  size = 'sm',
}) => {
  const carbValue =
    carbBasis === 'available_excluding_fiber'
      ? nutrition.availableCarbsG
      : nutrition.totalCarbsG;
  const carbToken = carbBasisToken(carbBasis);
  const carbFullLabel = carbBasisShortLabel(carbBasis).toLowerCase();
  const glText = glBandLabel(nutrition.glBand);
  const primarySource = sourceTableLabel(nutrition.provenance[0]?.sourceTable);

  const ariaLabel = `Per serving: ${nutrition.proteinG} grams protein, ${carbValue} grams ${carbFullLabel}, ${nutrition.dietaryFiberG} grams dietary fiber, estimated ${glText.toLowerCase()} glycemic load of ${nutrition.glycemicLoad}. Nutrition calculated from ${primarySource}.`;

  const textSize = size === 'md' ? 'text-sm px-3 py-1.5' : 'text-xs px-2.5 py-1';

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-md border border-[#DCE2EA] bg-white font-mono tabular-nums font-medium text-[#111827] ${textSize}`}
    >
      <span aria-hidden="true" className="text-[#005485] font-semibold">
        {nutrition.proteinG}g P
      </span>
      <span aria-hidden="true" className="text-[#9CA3AF]">
        ·
      </span>
      <span aria-hidden="true" className="text-[#006B4E] font-semibold">
        {carbValue}g {carbToken}
      </span>
      <span aria-hidden="true" className="text-[#9CA3AF]">
        ·
      </span>
      <span aria-hidden="true" className="text-[#006B4E]">
        {nutrition.dietaryFiberG}g Fib
      </span>
      <span aria-hidden="true" className="text-[#9CA3AF]">
        ·
      </span>
      <span aria-hidden="true" className="text-[#8A5A00] font-semibold">
        GL {nutrition.glycemicLoad} ({glText})
      </span>
    </div>
  );
};
