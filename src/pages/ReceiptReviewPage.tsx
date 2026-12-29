import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Diamond,
  Keyboard,
  Lock,
  Snowflake,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { mockApiClient } from '../services/mockApiClient';
import type { CommitTarget, ReceiptLineItem, ReceiptRecord } from '../types/contracts';
import {
  DEFAULT_RECEIPT_ID,
  formatCurrencyCents,
  formatShortDate,
  hitlReasonLabel,
  makeIdempotencyKey,
  matchingTierLabel,
} from '../utils/format';

function estimateZoneAndShelf(line: ReceiptLineItem): { zone: string; shelf: string } {
  const id = (line.selectedCandidate?.foodId ?? line.rawText).toLowerCase();
  if (id.includes('chicken') || id.includes('beef') || id.includes('fish') || id.includes('salmon')) {
    return { zone: 'Fridge (or Freeze)', shelf: '1–2 days (FoodKeeper)' };
  }
  if (id.includes('yogurt') || id.includes('yog') || id.includes('milk')) {
    return { zone: 'Fridge', shelf: '7–14 days' };
  }
  if (id.includes('spinach') || id.includes('broccoli')) {
    return { zone: 'Fridge Crisper', shelf: '3–5 days' };
  }
  if (line.classification !== 'edible_food') {
    return { zone: 'Non-food', shelf: 'Excluded' };
  }
  return { zone: 'Pantry / Fridge', shelf: 'Est. 7 days' };
}

function macroVarianceTooltip(line: ReceiptLineItem): string {
  if (line.candidates.length >= 2) {
    const [a, b] = line.candidates;
    return `Ambiguous match: ${a.carbsPer100g}g vs. ${b.carbsPer100g}g carbs / 100g (${a.proteinPer100g}g vs. ${b.proteinPer100g}g protein / 100g)`;
  }
  return line.hitlReasons.map(hitlReasonLabel).join('; ') || 'Needs review';
}

export const ReceiptReviewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { receipts, refreshAll, showToast } = useApp();

  const receiptId = id ?? receipts[0]?.id ?? DEFAULT_RECEIPT_ID;
  const [receipt, setReceipt] = useState<ReceiptRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [focusedLineId, setFocusedLineId] = useState<string | null>(null);
  const [mapperOpenId, setMapperOpenId] = useState<string | null>(null);
  const [showExcluded, setShowExcluded] = useState(false);
  const [filterMode, setFilterMode] = useState<'exception_first' | 'needs_review_only' | 'all'>(
    'exception_first'
  );
  const [committing, setCommitting] = useState(false);
  const [freezeAlertIds, setFreezeAlertIds] = useState<string[]>([]);
  const [memoryDraft, setMemoryDraft] = useState<Record<string, boolean>>({});
  const [excludedDraft, setExcludedDraft] = useState<Record<string, boolean>>({});
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  const loadReceipt = useCallback(async () => {
    setLoading(true);
    const data = await mockApiClient.getReceipt(receiptId);
    setReceipt(data);
    if (data) {
      const memMap: Record<string, boolean> = {};
      const excMap: Record<string, boolean> = {};
      for (const l of data.lines) {
        memMap[l.id] = l.saveToPersonalMemory;
        excMap[l.id] = l.classification !== 'edible_food' || l.userResolution === 'excluded';
      }
      setMemoryDraft(memMap);
      setExcludedDraft(excMap);
      const firstNeedsReview = data.lines.find((l) => l.needsReview);
      setFocusedLineId(firstNeedsReview?.id ?? data.lines[0]?.id ?? null);
    }
    setLoading(false);
  }, [receiptId]);

  useEffect(() => {
    void loadReceipt();
  }, [loadReceipt]);

  const { mainRows, excludedRows } = useMemo(() => {
    if (!receipt) return { mainRows: [], excludedRows: [] };
    const excluded = receipt.lines.filter(
      (l) => l.classification !== 'edible_food' || excludedDraft[l.id]
    );
    let main = receipt.lines.filter(
      (l) => l.classification === 'edible_food' && !excludedDraft[l.id]
    );
    if (filterMode === 'needs_review_only') {
      main = main.filter((l) => l.needsReview);
    } else if (filterMode === 'all') {
      main = receipt.lines;
    }
    // Exception-first ordering: needs_review rows float to the top
    main = [...main].sort((a, b) => Number(b.needsReview) - Number(a.needsReview));
    return { mainRows: main, excludedRows: excluded };
  }, [excludedDraft, filterMode, receipt]);

  const needsReviewCount = receipt?.lines.filter((l) => l.needsReview && !excludedDraft[l.id]).length ?? 0;

  const handleSelectCandidate = useCallback(
    async (line: ReceiptLineItem, foodId: string, canonicalName: string) => {
      if (!receipt) return;
      const updated = await mockApiClient.resolveReceiptLineItem(receipt.id, line.id, {
        selectedFoodId: foodId,
        displayName: canonicalName,
        saveToPersonalMemory: memoryDraft[line.id] ?? true,
      });
      setReceipt(updated);
      setMapperOpenId(null);
      await refreshAll();
      showToast(`Mapped "${line.rawText}" → ${canonicalName}`, 'success');
    },
    [memoryDraft, receipt, refreshAll, showToast]
  );

  const handleCommit = useCallback(
    async (target: CommitTarget) => {
      if (!receipt || committing) return;
      setCommitting(true);
      try {
        const resolutions = receipt.lines.map((l) => {
          const isExc = excludedDraft[l.id] || l.classification !== 'edible_food';
          return {
            lineId: l.id,
            userResolution: isExc
              ? ('excluded' as const)
              : l.userResolution === 'remapped'
                ? ('remapped' as const)
                : ('accepted' as const),
            selectedFoodId: l.selectedCandidate?.foodId,
            saveToPersonalMemory: Boolean(memoryDraft[l.id]),
          };
        });
        const result = await mockApiClient.commitReceiptAudit({
          receiptId: receipt.id,
          expectedVersion: receipt.syncMeta.version,
          deviceId: 'desktop-workbench',
          applyToPantry: target === 'fridge' || target === 'both',
          checkOffShoppingList: target === 'shopping_list' || target === 'both',
          commitTarget: target,
          resolutions,
          idempotencyKey: makeIdempotencyKey('commit'),
        });
        setReceipt(result.receipt);
        setFreezeAlertIds(result.firstHourFreezeItemIds);
        await refreshAll();
        showToast(
          target === 'both'
            ? 'Receipt committed to Pantry & Shopping List'
            : target === 'fridge'
              ? 'Receipt applied to Fridge/Pantry'
              : 'Matching Shopping List items checked off',
          'success'
        );
      } finally {
        setCommitting(false);
      }
    },
    [committing, excludedDraft, memoryDraft, receipt, refreshAll, showToast]
  );

  // Keyboard triage for WAI-ARIA role="grid" with roving tabindex
  const onGridKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleCommit('both');
      return;
    }

    const activeTag = (e.target as HTMLElement)?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'SELECT' || activeTag === 'TEXTAREA') {
      return;
    }

    if (mainRows.length === 0) return;
    const currentIdx = Math.max(
      0,
      mainRows.findIndex((r) => r.id === focusedLineId)
    );
    const activeLine = mainRows[currentIdx];

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = mainRows[Math.min(currentIdx + 1, mainRows.length - 1)];
      setFocusedLineId(next.id);
      rowRefs.current[next.id]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = mainRows[Math.max(currentIdx - 1, 0)];
      setFocusedLineId(prev.id);
      rowRefs.current[prev.id]?.focus();
    } else if (e.key === 'Enter' && activeLine) {
      e.preventDefault();
      setMapperOpenId((prev) => (prev === activeLine.id ? null : activeLine.id));
    } else if (e.key.toLowerCase() === 'a' && activeLine) {
      e.preventDefault();
      const pick = activeLine.selectedCandidate ?? activeLine.candidates[0];
      if (pick) {
        void handleSelectCandidate(activeLine, pick.foodId, pick.canonicalName);
      }
    } else if (e.key.toLowerCase() === 'm' && activeLine) {
      e.preventDefault();
      setMemoryDraft((prev) => ({ ...prev, [activeLine.id]: !prev[activeLine.id] }));
      showToast(
        !memoryDraft[activeLine.id]
          ? 'Will save mapping to Tier 1 Personal Memory'
          : 'Removed from Personal Memory save queue',
        'info'
      );
    } else if (e.key.toLowerCase() === 'x' && activeLine) {
      e.preventDefault();
      setExcludedDraft((prev) => ({ ...prev, [activeLine.id]: !prev[activeLine.id] }));
    } else if ((e.key === '[' || e.key === ']') && activeLine && activeLine.candidates.length > 0) {
      e.preventDefault();
      const curCandIdx = activeLine.candidates.findIndex(
        (c) => c.foodId === activeLine.selectedCandidate?.foodId
      );
      const dir = e.key === ']' ? 1 : -1;
      const nextIdx =
        (Math.max(0, curCandIdx) + dir + activeLine.candidates.length) %
        activeLine.candidates.length;
      const nextCand = activeLine.candidates[nextIdx];
      void handleSelectCandidate(activeLine, nextCand.foodId, nextCand.canonicalName);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-sm text-[#4B5563]">Loading receipt audit workbench…</div>
    );
  }

  if (!receipt) {
    return (
      <div className="p-6 space-y-3">
        <h1 className="text-xl font-semibold text-[#111827]">Receipt not found</h1>
        <Link
          to="/planner"
          className="inline-flex rounded-lg bg-[#0072B2] px-4 py-2 text-sm font-semibold text-white"
        >
          Back to Planner
        </Link>
      </div>
    );
  }

  const checksumOk = receipt.checksumPassed ?? receipt.checksumDriftCents === 0;
  const isCommitted = receipt.status === 'committed';

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Checksum Bar */}
      <header className="sticky top-0 z-20 border-b border-[#DCE2EA] bg-white px-4 py-3 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-[#111827]">
                Receipt Review: {receipt.storeChain}
              </h1>
              <span className="inline-flex items-center gap-1 rounded border border-[#D1D5DB] bg-[#F9FAFB] px-2 py-0.5 font-mono text-[11px] font-medium text-[#374151]">
                <Lock className="h-3 w-3" aria-hidden="true" />v{receipt.syncMeta.version}
              </span>
              {isCommitted && (
                <span className="inline-flex items-center gap-1 rounded border border-[#009E73]/40 bg-[#009E73]/10 px-2 py-0.5 text-xs font-semibold text-[#006B4E]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Committed
                </span>
              )}
              {receipt.isEstimatedCheckout && (
                <span className="inline-flex items-center gap-1 rounded border border-[#E69F00]/60 bg-[#E69F00]/12 px-2 py-0.5 text-xs font-semibold text-[#7A4F00]">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Estimated Checkout Total
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#4B5563]">
              Purchased {formatShortDate(receipt.purchasedAt)} · {receipt.lines.length} parsed lines ·{' '}
              {needsReviewCount} flagged for macro/entity review
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {receipts.length > 1 && (
              <select
                aria-label="Switch receipt"
                value={receipt.id}
                onChange={(e) => navigate(`/receipts/${e.target.value}/review`)}
                className="rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-2.5 py-1.5 text-xs font-medium text-[#111827]"
              >
                {receipts.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.storeChain} ({formatCurrencyCents(r.totalCents)})
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center gap-3 rounded-lg border border-[#DCE2EA] bg-[#F7F8FA] px-3 py-1.5 font-mono text-xs tabular-nums">
              <div>
                <div className="text-[10px] uppercase tracking-wide text-[#4B5563]">Printed</div>
                <div className="font-semibold text-[#111827]">
                  {formatCurrencyCents(receipt.totalCents)}
                </div>
              </div>
              <div className="h-6 w-px bg-[#D1D5DB]" />
              <div>
                <div className="text-[10px] uppercase tracking-wide text-[#4B5563]">Computed</div>
                <div className="font-semibold text-[#111827]">
                  {formatCurrencyCents(receipt.computedTotalCents ?? receipt.subtotalCents)}
                </div>
              </div>
              <div className="h-6 w-px bg-[#D1D5DB]" />
              <div>
                <div className="text-[10px] uppercase tracking-wide text-[#4B5563]">Delta</div>
                <div
                  className={`font-semibold ${
                    checksumOk ? 'text-[#006B4E]' : 'text-[#8A5A00]'
                  }`}
                >
                  {formatCurrencyCents(receipt.checksumDriftCents)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* First-Hour Freeze Prompt after committing raw meat/fish */}
      {freezeAlertIds.length > 0 && (
        <div
          role="status"
          className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#0072B2]/40 bg-[#0072B2]/8 px-4 py-2.5 text-sm text-[#005485] lg:mx-6"
        >
          <span className="flex items-center gap-2 font-medium">
            <Snowflake className="h-4 w-4 shrink-0" aria-hidden="true" />
            First-Hour Freeze reminder: {freezeAlertIds.length} raw meat/fish item(s) have a 1–2 day
            fridge window. Freeze portions you won&apos;t cook within 48 hours.
          </span>
          <Link
            to="/m/pantry"
            className="rounded-md bg-[#0072B2] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#005485]"
          >
            Open Pantry
          </Link>
        </div>
      )}

      {/* Split-Screen Workbench: Left 42% Receipt Image + Outline Boxes / Right 58% Audit Grid */}
      <div className="grid flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12 lg:p-6">
        {/* Left 42% (5 of 12 cols) */}
        <section
          aria-label="Receipt image with bounding boxes"
          className="lg:col-span-5 flex flex-col rounded-xl border border-[#DCE2EA] bg-white p-3"
        >
          <div className="mb-2 flex items-center justify-between text-xs text-[#4B5563]">
            <span className="font-semibold text-[#111827]">
              Source Image {receipt.isPanoramicStitch ? '(Panoramic Stitch)' : ''}
            </span>
            <span>Click an outline box to focus row</span>
          </div>
          <div className="relative mx-auto w-full max-w-[420px] overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#FAF8F3]">
            <img
              src={receipt.imageUrls[0] ?? '/mock-receipt-kroger.svg'}
              alt={`Receipt from ${receipt.storeChain}`}
              className="block w-full h-auto select-none"
            />
            {/* Outline-only bounding boxes (never opaque highlights) */}
            {receipt.lines.map((line) => {
              const box = line.boundingBox;
              if (!box) return null;
              const isFocused = line.id === focusedLineId;
              const isExcluded = line.classification !== 'edible_food' || excludedDraft[line.id];
              const borderColor = isFocused
                ? 'border-[#0072B2] border-2 ring-2 ring-[#0072B2]/30'
                : line.needsReview
                  ? 'border-[#E69F00] border-2'
                  : isExcluded
                    ? 'border-[#6B7280] border border-dashed'
                    : 'border-[#009E73] border-[1.5px]';

              return (
                <button
                  key={line.id}
                  type="button"
                  onClick={() => {
                    setFocusedLineId(line.id);
                    if (isExcluded) setShowExcluded(true);
                    rowRefs.current[line.id]?.focus();
                  }}
                  aria-label={`Highlight receipt line: ${line.rawText}`}
                  style={{
                    left: `${box.x * 100}%`,
                    top: `${box.y * 100}%`,
                    width: `${box.width * 100}%`,
                    height: `${box.height * 100}%`,
                  }}
                  className={`absolute rounded-[3px] bg-transparent transition-all hover:bg-[#0072B2]/5 ${borderColor}`}
                />
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-[#4B5563]">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border-2 border-[#E69F00]" />
              Needs review
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border-2 border-[#009E73]" />
              Auto-approved / Mapped
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-dashed border-[#6B7280]" />
              Excluded non-food/tax
            </span>
          </div>
        </section>

        {/* Right 58% (7 of 12 cols) */}
        <section className="lg:col-span-7 flex flex-col rounded-xl border border-[#DCE2EA] bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['exception_first', 'Exception-First'],
                  ['needs_review_only', `Needs Review (${needsReviewCount})`],
                  ['all', 'All Lines'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${
                    filterMode === mode
                      ? 'bg-[#0072B2] text-white'
                      : 'bg-[#F3F4F6] text-[#374151] hover:bg-[#E5E7EB]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#4B5563]">
              <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono">↑↓ · Enter Map · A Accept · M Memory · X Exclude · [/] Cycle</span>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table
              role="grid"
              aria-label="Receipt line item audit grid"
              onKeyDown={onGridKeyDown}
              className="w-full border-collapse text-left text-xs"
            >
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wide text-[#4B5563]">
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Raw Receipt Text</th>
                  <th className="px-3 py-2.5">Mapped Ingredient / SKU</th>
                  <th className="px-3 py-2.5">Qty &amp; Normalized Weight</th>
                  <th className="px-3 py-2.5 text-right">Net Price &amp; Discount</th>
                  <th className="px-3 py-2.5">Storage Zone &amp; Est. Shelf Life</th>
                  <th className="px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF3]">
                {mainRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-sm text-[#4B5563]">
                      No receipt lines match this filter.
                    </td>
                  </tr>
                ) : (
                  mainRows.map((line) => {
                    const isFocused = line.id === focusedLineId;
                    const zoneInfo = estimateZoneAndShelf(line);
                    const tooltip = macroVarianceTooltip(line);

                    return (
                      <React.Fragment key={line.id}>
                        <tr
                          ref={(el) => {
                            rowRefs.current[line.id] = el;
                          }}
                          role="row"
                          tabIndex={isFocused ? 0 : -1}
                          onFocus={() => setFocusedLineId(line.id)}
                          onClick={() => setFocusedLineId(line.id)}
                          className={`transition-colors cursor-pointer ${
                            isFocused
                              ? 'bg-[#0072B2]/7 outline-none ring-2 ring-inset ring-[#0072B2]'
                              : line.needsReview
                                ? 'bg-[#E69F00]/6 hover:bg-[#E69F00]/10'
                                : 'hover:bg-[#F9FAFB]'
                          }`}
                        >
                          {/* 1. Status */}
                          <td className="px-3 py-3 align-top whitespace-nowrap">
                            {line.needsReview ? (
                              <span
                                title={tooltip}
                                className="inline-flex items-center gap-1 rounded border border-[#E69F00]/60 bg-[#E69F00]/15 px-2 py-0.5 text-[11px] font-semibold text-[#7A4F00]"
                              >
                                <Diamond
                                  className="h-3 w-3 fill-[#E69F00] text-[#8A5A00]"
                                  aria-hidden="true"
                                />
                                Needs review
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded border border-[#009E73]/40 bg-[#009E73]/10 px-2 py-0.5 text-[11px] font-semibold text-[#006B4E]">
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                {line.userResolution === 'remapped' ? 'Mapped' : 'OK'}
                              </span>
                            )}
                          </td>

                          {/* 2. Raw Receipt Text */}
                          <td className="px-3 py-3 align-top">
                            <div className="font-mono font-medium text-[#111827]">
                              {line.rawText}
                            </div>
                            <div className="mt-0.5 flex flex-wrap gap-1.5 text-[10px] text-[#4B5563] font-mono">
                              {line.pluCode && <span>PLU {line.pluCode}</span>}
                              {line.upcCode && <span>UPC {line.upcCode}</span>}
                              {line.multiPackCount && <span>{line.multiPackCount}PK</span>}
                              <span>OCR {Math.round(line.ocrConfidence * 100)}%</span>
                            </div>
                            {line.needsReview && (
                              <p className="mt-1 text-[11px] font-medium text-[#7A4F00]">
                                {tooltip}
                              </p>
                            )}
                          </td>

                          {/* 3. Mapped Ingredient / SKU */}
                          <td className="px-3 py-3 align-top">
                            {line.selectedCandidate ? (
                              <div>
                                <div className="font-medium text-[#111827]">
                                  {line.selectedCandidate.canonicalName}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#4B5563]">
                                  {matchingTierLabel(line.selectedCandidate.tier)}
                                </div>
                              </div>
                            ) : (
                              <span className="font-medium text-[#7A4F00]">
                                Unmapped ({line.candidates.length} candidates)
                              </span>
                            )}
                            <label className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-[#4B5563]">
                              <input
                                type="checkbox"
                                checked={Boolean(memoryDraft[line.id])}
                                onChange={(e) =>
                                  setMemoryDraft((prev) => ({
                                    ...prev,
                                    [line.id]: e.target.checked,
                                  }))
                                }
                              />
                              <Bookmark className="h-3 w-3 text-[#0072B2]" aria-hidden="true" />
                              Save Tier 1 memory
                            </label>
                          </td>

                          {/* 4. Qty & Normalized Weight */}
                          <td className="px-3 py-3 align-top tabular-nums whitespace-nowrap">
                            <div className="font-medium text-[#111827]">
                              {line.quantity} {line.unit}
                            </div>
                            {line.measuredWeightValue && (
                              <div className="text-[11px] text-[#4B5563]">
                                {line.measuredWeightValue} {line.measuredWeightUnit ?? 'g'}
                              </div>
                            )}
                          </td>

                          {/* 5. Net Price & Discount */}
                          <td className="px-3 py-3 align-top text-right font-mono tabular-nums whitespace-nowrap">
                            <div className="font-semibold text-[#111827]">
                              {formatCurrencyCents(line.lineTotalCents)}
                            </div>
                            <div className="text-[11px] text-[#4B5563]">
                              Unit {formatCurrencyCents(line.unitPriceCents)}
                            </div>
                          </td>

                          {/* 6. Storage Zone & Est. Shelf Life */}
                          <td className="px-3 py-3 align-top whitespace-nowrap">
                            <div className="font-medium text-[#111827]">{zoneInfo.zone}</div>
                            <div className="text-[11px] text-[#4B5563]">{zoneInfo.shelf}</div>
                          </td>

                          {/* 7. Action */}
                          <td className="px-3 py-3 align-top text-right whitespace-nowrap">
                            <div className="flex justify-end gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMapperOpenId((prev) => (prev === line.id ? null : line.id));
                                }}
                                className="rounded border border-[#0072B2]/45 bg-[#0072B2]/8 px-2.5 py-1 text-[11px] font-semibold text-[#005485] hover:bg-[#0072B2]/15"
                              >
                                {line.selectedCandidate ? 'Change' : 'Map SKU'}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExcludedDraft((prev) => ({
                                    ...prev,
                                    [line.id]: !prev[line.id],
                                  }));
                                }}
                                className="rounded border border-[#D1D5DB] bg-white px-2 py-1 text-[11px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
                                title="Exclude line"
                              >
                                {excludedDraft[line.id] ? 'Restore' : 'Exclude'}
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* Inline 4-Tier SKU Mapper */}
                        {mapperOpenId === line.id && (
                          <tr className="bg-[#F0F7FC]">
                            <td colSpan={7} className="px-4 py-3">
                              <div className="text-xs font-semibold text-[#005485]">
                                4-Tier Store-Scoped SKU Mapper — choose canonical food match:
                              </div>
                              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                {line.candidates.map((cand) => (
                                  <button
                                    key={cand.foodId}
                                    type="button"
                                    onClick={() =>
                                      void handleSelectCandidate(
                                        line,
                                        cand.foodId,
                                        cand.canonicalName
                                      )
                                    }
                                    className="flex flex-col items-start rounded-lg border border-[#0072B2]/35 bg-white p-2.5 text-left hover:border-[#0072B2] hover:bg-[#0072B2]/5"
                                  >
                                    <span className="font-semibold text-[#111827]">
                                      {cand.canonicalName}
                                    </span>
                                    <span className="mt-0.5 text-[11px] text-[#4B5563]">
                                      {matchingTierLabel(cand.tier)} · Sim{' '}
                                      {Math.round(cand.similarityScore * 100)}%
                                    </span>
                                    <span className="mt-1 font-mono text-[11px] text-[#005485] tabular-nums">
                                      {cand.carbsPer100g}g carbs · {cand.proteinPer100g}g protein / 100g
                                    </span>
                                  </button>
                                ))}
                                {line.candidates.length === 0 && line.selectedCandidate && (
                                  <div className="text-xs text-[#4B5563]">
                                    Currently mapped to{' '}
                                    <strong>{line.selectedCandidate.canonicalName}</strong> (Tier 1
                                    exact match).
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Expandable Excluded Non-Food / Tax / Void Drawer */}
          <div className="border-t border-[#E5E7EB] bg-[#F9FAFB]">
            <button
              type="button"
              onClick={() => setShowExcluded((s) => !s)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
            >
              <span className="flex items-center gap-1.5">
                {showExcluded ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
                Excluded Non-Food / Tax / Voids ({excludedRows.length})
              </span>
              <span className="font-mono text-[#4B5563]">
                Tax: {formatCurrencyCents(receipt.taxCents)}
              </span>
            </button>
            {showExcluded && (
              <div className="divide-y divide-[#E5E7EB] border-t border-[#E5E7EB] bg-white px-4 py-1">
                {excludedRows.length === 0 ? (
                  <p className="py-2 text-xs text-[#6B7280]">No excluded lines.</p>
                ) : (
                  excludedRows.map((line) => (
                    <div
                      key={line.id}
                      className="flex items-center justify-between gap-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <XCircle className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" />
                        <span className="font-mono text-[#374151] truncate">{line.rawText}</span>
                        <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] text-[#4B5563]">
                          {line.classification.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono tabular-nums text-[#4B5563]">
                          {formatCurrencyCents(line.lineTotalCents)}
                        </span>
                        {line.classification === 'edible_food' && (
                          <button
                            type="button"
                            onClick={() =>
                              setExcludedDraft((prev) => ({ ...prev, [line.id]: false }))
                            }
                            className="rounded border border-[#D1D5DB] px-2 py-0.5 text-[11px] font-medium text-[#005485] hover:bg-[#F3F4F6]"
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Footer Commit Actions */}
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE2EA] bg-white px-4 py-3">
            <span className="text-xs text-[#4B5563]">
              Saves Tier 1 memory overrides, updates store prices, and emits signed{' '}
              <span className="font-mono">+qty</span> pantry deltas.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={committing}
                onClick={() => void handleCommit('fridge')}
                className="min-h-[44px] rounded-lg border border-[#0072B2]/50 bg-white px-3.5 py-2 text-xs font-semibold text-[#005485] hover:bg-[#0072B2]/8 disabled:opacity-50"
              >
                Apply to Fridge
              </button>
              <button
                type="button"
                disabled={committing}
                onClick={() => void handleCommit('shopping_list')}
                className="min-h-[44px] rounded-lg border border-[#009E73]/50 bg-white px-3.5 py-2 text-xs font-semibold text-[#006B4E] hover:bg-[#009E73]/8 disabled:opacity-50"
              >
                Check Off List
              </button>
              <button
                type="button"
                disabled={committing}
                onClick={() => void handleCommit('both')}
                className="min-h-[44px] rounded-lg bg-[#0072B2] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005485] disabled:opacity-50"
              >
                Confirm Both (⌘↵)
              </button>
            </div>
          </footer>
        </section>
      </div>
    </div>
  );
};
