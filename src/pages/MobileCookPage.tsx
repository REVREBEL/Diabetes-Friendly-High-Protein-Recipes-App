import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeftRight,
  CheckCircle2,
  CheckSquare,
  Play,
  RotateCcw,
  Square,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { mockApiClient } from '../services/mockApiClient';
import { NutritionBadge } from '../components/NutritionBadge';
import { VoiceControlButton } from '../components/VoiceControlButton';
import type { Recipe, RecipeDiffBucket } from '../types/contracts';
import {
  DEFAULT_RECIPE_ID,
  formatTimer,
  isFoodSequencingSuppressed,
  makeIdempotencyKey,
} from '../utils/format';

export const MobileCookPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { activeProfile, recipes, refreshAll, showToast } = useApp();

  const recipeId = id ?? recipes[0]?.id ?? DEFAULT_RECIPE_ID;
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [diff, setDiff] = useState<RecipeDiffBucket | null>(null);
  const [scale, setScale] = useState<0.5 | 1 | 2>(1);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [activeTimerStep, setActiveTimerStep] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [wakeLockOn, setWakeLockOn] = useState(false);
  const [swapDrawerOpen, setSwapDrawerOpen] = useState(false);
  const [createLeftover, setCreateLeftover] = useState(true);
  const [finished, setFinished] = useState(false);

  const wakeLockSentinel = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => {
    let mounted = true;
    mockApiClient.getRecipe(recipeId).then((r) => {
      if (mounted) setRecipe(r);
    });
    return () => {
      mounted = false;
    };
  }, [recipeId]);

  useEffect(() => {
    if (!recipe || !activeProfile) return;
    let mounted = true;
    mockApiClient.getRecipeDiff(recipe.id, activeProfile.id, scale).then((d) => {
      if (mounted) setDiff(d);
    });
    return () => {
      mounted = false;
    };
  }, [activeProfile, recipe, scale]);

  // Countdown timer tick
  useEffect(() => {
    if (!timerRunning || secondsLeft <= 0) return;
    const t = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          showToast('Kitchen timer complete!', 'success');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [secondsLeft, showToast, timerRunning]);

  // Screen Wake Lock API + visibilitychange re-acquire
  const acquireWakeLock = async () => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock) {
      try {
        wakeLockSentinel.current = await nav.wakeLock.request('screen');
      } catch {
        // Fallback indicator still reflects preference in preview iframe
      }
    }
  };

  useEffect(() => {
    if (!wakeLockOn) {
      wakeLockSentinel.current?.release().catch(() => {});
      wakeLockSentinel.current = null;
      return;
    }
    void acquireWakeLock();
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && wakeLockOn) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      wakeLockSentinel.current?.release().catch(() => {});
      wakeLockSentinel.current = null;
    };
  }, [wakeLockOn]);

  const startStepTimer = (stepNumber: number, seconds: number) => {
    setActiveTimerStep(stepNumber);
    setSecondsLeft(seconds);
    setTimerRunning(true);
  };

  const handleVoiceCommand = (transcript: string) => {
    if (!recipe) return;
    const lower = transcript.toLowerCase();
    if (lower.includes('next') || lower.includes('done')) {
      const nextStep = recipe.steps.find((s) => !checkedSteps[s.stepNumber]);
      if (nextStep) {
        setCheckedSteps((prev) => ({ ...prev, [nextStep.stepNumber]: true }));
        showToast(`Marked step ${nextStep.stepNumber} done`, 'success');
      }
    } else if (lower.includes('timer')) {
      const stepWithTimer =
        recipe.steps.find((s) => !checkedSteps[s.stepNumber] && s.timerSeconds) ??
        recipe.steps.find((s) => s.timerSeconds);
      if (stepWithTimer?.timerSeconds) {
        startStepTimer(stepWithTimer.stepNumber, stepWithTimer.timerSeconds);
        showToast(`Started timer for step ${stepWithTimer.stepNumber}`, 'info');
      }
    } else if (lower.includes('swap')) {
      setSwapDrawerOpen(true);
    } else {
      showToast(`Confirmed command: "${transcript}"`, 'info');
    }
  };

  const handleFinishAndDeduct = async () => {
    if (!recipe) return;
    const res = await mockApiClient.finishAndDeductCook({
      recipeId: recipe.id,
      servingMultiplier: scale,
      createLeftoverItem: createLeftover,
      idempotencyKey: makeIdempotencyKey('cook'),
      deviceId: 'cook-mode',
    });
    await refreshAll();
    setFinished(true);
    showToast(
      `Deducted ${res.deductedCount} ingredient(s)${
        res.leftoverItem ? ' + created 4-day leftover countdown' : ''
      }`,
      'success'
    );
  };

  if (!recipe) {
    return (
      <div className="mx-auto max-w-4xl p-6 text-sm text-[#4B5563]">
        Loading recipe for Cook Mode…
      </div>
    );
  }

  const carbBasis = activeProfile?.carbBasis ?? 'total_including_fiber';
  const hideFoodSequencing = isFoodSequencingSuppressed(activeProfile);

  return (
    <div className="mx-auto max-w-4xl p-4 lg:p-6 space-y-5">
      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#006B4E]">
              Hands-Free Cook Mode
            </p>
            <h1 className="text-xl lg:text-2xl font-bold tracking-tight text-[#111827] leading-snug">
              {recipe.title}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setWakeLockOn((w) => !w)}
            aria-pressed={wakeLockOn}
            className={`inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold ${
              wakeLockOn
                ? 'border-[#009E73] bg-[#009E73] text-white'
                : 'border-[#D1D5DB] bg-white text-[#374151]'
            }`}
          >
            <Sun className="h-4 w-4" aria-hidden="true" />
            <span>{wakeLockOn ? 'Screen Awake' : 'Keep Awake'}</span>
          </button>
        </div>

        <NutritionBadge nutrition={recipe.nutritionPerServing} carbBasis={carbBasis} size="md" />

        {/* Serving Scaler + Swap Drawer + Voice Control */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-center">
          <div className="md:col-span-6 flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-[#DCE2EA] bg-white p-1">
              {([0.5, 1, 2] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setScale(m)}
                  className={`min-h-[44px] min-w-[52px] rounded-md text-sm font-bold tabular-nums ${
                    scale === m ? 'bg-[#0072B2] text-white' : 'text-[#374151]'
                  }`}
                >
                  {m}x
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setSwapDrawerOpen(true)}
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-lg border border-[#0072B2]/45 bg-[#0072B2]/8 px-3.5 text-xs font-semibold text-[#005485]"
            >
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
              Verified Swaps
            </button>
          </div>

          <div className="md:col-span-6">
            <VoiceControlButton
              label="Hold to Control (Voice)"
              suggestedCommands={['Mark next step done', 'Start timer', 'Open swaps']}
              onConfirmTranscript={handleVoiceCommand}
            />
          </div>
        </div>
      </header>

      {/* Active Timer Banner */}
      {activeTimerStep !== null && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E69F00]/60 bg-[#E69F00]/15 px-4 py-3 text-[#7A4F00]">
          <div className="flex items-center gap-2">
            <Timer className="h-5 w-5" aria-hidden="true" />
            <span className="font-mono text-2xl font-bold tabular-nums">
              {formatTimer(secondsLeft)}
            </span>
            <span className="text-xs font-semibold">Step {activeTimerStep}</span>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="min-h-[44px] rounded-lg bg-white px-3 text-xs font-semibold text-[#111827] border border-[#D1D5DB]"
            >
              {timerRunning ? 'Pause' : 'Resume'}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTimerStep(null);
                setTimerRunning(false);
              }}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white border border-[#D1D5DB]"
              aria-label="Clear timer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Large-Type Step Cards (18–20px) */}
      <section className="space-y-3" aria-label="Cooking steps">
        {recipe.steps.map((step) => {
          const done = Boolean(checkedSteps[step.stepNumber]);
          return (
            <article
              key={step.stepNumber}
              className={`rounded-xl border p-4 transition-colors ${
                done ? 'border-[#009E73]/40 bg-[#ECFDF5]/60' : 'border-[#DCE2EA] bg-white'
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setCheckedSteps((prev) => ({
                    ...prev,
                    [step.stepNumber]: !prev[step.stepNumber],
                  }))
                }
                className="flex w-full items-start gap-3 text-left"
              >
                {done ? (
                  <CheckSquare className="mt-1 h-7 w-7 shrink-0 text-[#009E73]" aria-hidden="true" />
                ) : (
                  <Square className="mt-1 h-7 w-7 shrink-0 text-[#4B5563]" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold uppercase tracking-wide text-[#005485]">
                    Step {step.stepNumber}
                  </div>
                  <p
                    className={`mt-1 text-[19px] leading-relaxed font-medium ${
                      done ? 'line-through text-[#4B5563]' : 'text-[#111827]'
                    }`}
                  >
                    {step.instruction}
                  </p>
                </div>
              </button>

              {step.timerSeconds && (
                <div className="mt-3 pl-10">
                  <button
                    type="button"
                    onClick={() => startStepTimer(step.stepNumber, step.timerSeconds!)}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-[#E69F00]/60 bg-[#E69F00]/12 px-4 text-sm font-semibold text-[#7A4F00]"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Start {formatTimer(step.timerSeconds)} Timer
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </section>

      {!hideFoodSequencing && recipe.foodSequencingTip && (
        <div className="rounded-xl border border-[#009E73]/35 bg-[#009E73]/8 p-4 text-sm text-[#00523C]">
          <strong>Optional Meal-Order Tip:</strong> {recipe.foodSequencingTip}
        </div>
      )}

      {/* Finish & Deduct */}
      <section className="rounded-xl border border-[#DCE2EA] bg-white p-4 space-y-3">
        <label className="flex min-h-[48px] items-center justify-between gap-2 text-sm font-medium text-[#111827]">
          <span>Create 4-day leftover countdown chip in Pantry</span>
          <input
            type="checkbox"
            checked={createLeftover}
            onChange={(e) => setCreateLeftover(e.target.checked)}
            className="h-5 w-5"
          />
        </label>

        {finished ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 rounded-lg bg-[#ECFDF5] px-4 py-3 text-sm font-semibold text-[#006B4E]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              Logged signed pantry deductions!
            </div>
            <Link
              to="/pantry"
              className="flex min-h-[48px] items-center justify-center rounded-lg bg-[#0072B2] text-sm font-semibold text-white"
            >
              View Pantry &amp; Leftover Countdown
            </Link>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void handleFinishAndDeduct()}
            className="min-h-[52px] w-full rounded-lg bg-[#009E73] text-base font-bold text-white hover:bg-[#006B4E]"
          >
            Finish &amp; Deduct ({scale}x)
          </button>
        )}
      </section>

      {/* Macro & Sodium-Verified Swap Drawer */}
      {swapDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111827]/45 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Macro and sodium-verified swaps"
        >
          <div className="w-full max-w-md rounded-t-2xl sm:rounded-xl border border-[#D1D5DB] bg-white p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#111827]">
                Macro- &amp; Sodium-Verified Swaps
              </h2>
              <button
                type="button"
                onClick={() => setSwapDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-[#F3F4F6]"
                aria-label="Close swaps drawer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {diff?.optionalSmartSwaps.map((sw) => (
              <div
                key={sw.swapFoodId}
                className="rounded-lg border border-[#009E73]/40 bg-[#009E73]/8 p-3 text-sm"
              >
                <div className="font-bold text-[#006B4E]">{sw.swapDisplayName}</div>
                <p className="mt-1 text-xs text-[#111827]">{sw.reason}</p>
                {sw.preservesGuardrails && (
                  <span className="mt-2 inline-block text-[11px] font-semibold text-[#006B4E]">
                    ✓ Preserves glycemic, protein &amp; sodium guardrails
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
