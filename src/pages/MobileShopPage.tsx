import React, { useMemo, useState } from 'react';
import {
  Barcode,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ShoppingBag,
  Square,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { mockApiClient } from '../services/mockApiClient';
import { ConfirmModal } from '../components/ConfirmModal';
import { VoiceControlButton } from '../components/VoiceControlButton';
import type { ConsolidatedShoppingItem } from '../types/contracts';
import { formatCurrencyCents, makeIdempotencyKey } from '../utils/format';

export const MobileShopPage: React.FC = () => {
  const { householdId, shoppingItems, refreshAll, showToast } = useApp();
  const [groupBy, setGroupBy] = useState<'aisle' | 'recipe'>('aisle');
  const [staplesOpen, setStaplesOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [localAdditions, setLocalAdditions] = useState<ConsolidatedShoppingItem[]>([]);
  const [amazonOpen, setAmazonOpen] = useState(false);
  const [amazonChannel, setAmazonChannel] = useState<
    'amazon_shopping_list' | 'amazon_fresh' | 'whole_foods'
  >('amazon_shopping_list');

  const allItems = useMemo(
    () => [...localAdditions, ...shoppingItems],
    [localAdditions, shoppingItems]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, ConsolidatedShoppingItem[]>();
    for (const item of allItems) {
      const key =
        groupBy === 'aisle'
          ? item.aisle || 'Other'
          : item.recipeNames[0] || 'Added Items';
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [allItems, groupBy]);

  const handleToggle = async (item: ConsolidatedShoppingItem) => {
    const isLocal = localAdditions.some((l) => l.id === item.id);
    if (isLocal) {
      setLocalAdditions((prev) =>
        prev.map((l) => (l.id === item.id ? { ...l, checked: !l.checked } : l))
      );
      return;
    }
    await mockApiClient.toggleShoppingItem(
      item.id,
      !item.checked,
      makeIdempotencyKey('shopchk')
    );
    await refreshAll();
  };

  const addQuickItem = (displayName: string, source: 'barcode_scan' | 'voice_add') => {
    const entry: ConsolidatedShoppingItem = {
      id: makeIdempotencyKey(source),
      householdId,
      foodId: displayName.toLowerCase().replace(/\s+/g, '_'),
      displayName,
      aisle: source === 'barcode_scan' ? 'Scanned' : 'Voice Added',
      recipeNames: ['Quick In-Store Add'],
      requiredRawQty: 1,
      requiredUnit: 'item',
      retailPackLabel: '1 item (manual check)',
      wasteToleranceScaleDownAvailable: false,
      checked: false,
      source,
      syncMeta: {
        version: 1,
        updatedAt: new Date().toISOString(),
        idempotencyKey: makeIdempotencyKey('idem'),
      },
    };
    setLocalAdditions((prev) => [entry, ...prev]);
    showToast(`Added "${displayName}" to list`, 'success');
  };

  const handleAmazonConfirm = async () => {
    const uncheckedIds = shoppingItems.filter((i) => !i.checked).map((i) => i.id);
    const result = await mockApiClient.syncToAmazonList({
      householdId,
      itemIds: uncheckedIds,
      targetChannel: amazonChannel,
      userConfirmedAt: new Date().toISOString(),
      idempotencyKey: makeIdempotencyKey('amz'),
    });
    setAmazonOpen(false);
    showToast(`Synced ${result.syncedCount} item(s) to Amazon`, 'success');
  };

  const uncheckedCount = allItems.filter((i) => !i.checked).length;

  return (
    <div className="mx-auto max-w-5xl p-4 lg:p-6 space-y-5">
      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#111827]">Shopping List</h1>
            <p className="text-xs text-[#4B5563]">
              {uncheckedCount} remaining · Pack-aware &amp; offline-ready
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAmazonOpen(true)}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-lg border border-[#009E73]/50 bg-[#009E73]/10 px-3.5 text-xs font-semibold text-[#006B4E]"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            Amazon Sync
          </button>
        </div>

        {/* Controls Bar: Grouping Toggle + Quick Capture */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5 grid grid-cols-2 gap-1 rounded-lg border border-[#DCE2EA] bg-white p-1">
            <button
              type="button"
              onClick={() => setGroupBy('aisle')}
              className={`min-h-[44px] rounded-md text-xs font-semibold ${
                groupBy === 'aisle' ? 'bg-[#0072B2] text-white' : 'text-[#374151]'
              }`}
            >
              Store Aisle Order
            </button>
            <button
              type="button"
              onClick={() => setGroupBy('recipe')}
              className={`min-h-[44px] rounded-md text-xs font-semibold ${
                groupBy === 'recipe' ? 'bg-[#0072B2] text-white' : 'text-[#374151]'
              }`}
            >
              Recipe Grouping
            </button>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setBarcodeOpen(true)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-[#D1D5DB] bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6]"
            >
              <Barcode className="h-4 w-4 text-[#0072B2]" aria-hidden="true" />
              Barcode / Label OCR
            </button>
            <VoiceControlButton
              label="Hold to Add by Voice"
              suggestedCommands={['Add baby spinach', 'Add Greek yogurt 32oz', 'Add lemon']}
              onConfirmTranscript={(text) => {
                const cleaned = text.replace(/^add\s+/i, '').trim();
                if (cleaned) addQuickItem(cleaned, 'voice_add');
              }}
            />
          </div>
        </div>
      </header>

      {/* Responsive Check-off List Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {grouped.map(([group, items]) => (
          <section
            key={group}
            className="overflow-hidden rounded-xl border border-[#DCE2EA] bg-white"
          >
            <h2 className="border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2 text-xs font-bold uppercase tracking-wide text-[#4B5563]">
              {group}
            </h2>
            <ul className="divide-y divide-[#ECEFF3]">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void handleToggle(item)}
                    className={`flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                      item.checked ? 'bg-[#F9FAFB] text-[#6B7280]' : 'hover:bg-[#F7F8FA]'
                    }`}
                  >
                    {item.checked ? (
                      <CheckSquare className="h-6 w-6 shrink-0 text-[#009E73]" aria-hidden="true" />
                    ) : (
                      <Square className="h-6 w-6 shrink-0 text-[#4B5563]" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-sm font-semibold ${
                          item.checked ? 'line-through text-[#6B7280]' : 'text-[#111827]'
                        }`}
                      >
                        {item.displayName}
                      </div>
                      <div className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
                        {item.retailPackLabel}
                        {item.wasteToleranceScaleDownAvailable && (
                          <span className="ml-2 text-[#7A4F00] font-medium">
                            10% scale-down available
                          </span>
                        )}
                      </div>
                    </div>
                    {item.estimatedPriceCents !== undefined && (
                      <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#374151]">
                        {formatCurrencyCents(item.estimatedPriceCents)}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {/* Collapsible Verify Pantry Staples */}
      <section className="overflow-hidden rounded-xl border border-[#DCE2EA] bg-white">
        <button
          type="button"
          onClick={() => setStaplesOpen((s) => !s)}
          className="flex min-h-[48px] w-full items-center justify-between px-4 text-sm font-semibold text-[#374151]"
        >
          <span className="flex items-center gap-1.5">
            {staplesOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            Verify Pantry Staples (Check before buying)
          </span>
          <span className="text-xs text-[#4B5563]">1 item</span>
        </button>
        {staplesOpen && (
          <div className="border-t border-[#E5E7EB] px-4 py-3 text-sm text-[#4B5563]">
            • Extra Virgin Olive Oil (typically stocked — verify before adding to cart)
          </div>
        )}
      </section>

      {/* Barcode / Label OCR Manual Fallback Modal */}
      {barcodeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Barcode and Nutrition Facts OCR scanner"
        >
          <div className="w-full max-w-md rounded-xl border border-[#D1D5DB] bg-white p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#111827]">
                Barcode + Nutrition Facts OCR
              </h2>
              <button
                type="button"
                onClick={() => setBarcodeOpen(false)}
                className="rounded p-1.5 text-[#4B5563] hover:bg-[#F3F4F6]"
                aria-label="Close barcode dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-[#4B5563]">
              Camera scanning uses Native Vision / ZXing-WASM on Android Chrome. Enter a UPC/PLU or
              item name manually below if lighting is low:
            </p>
            <input
              type="text"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="e.g. 001111050602 or Plain Greek Yogurt"
              className="min-h-[48px] w-full rounded-lg border border-[#D1D5DB] px-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBarcodeOpen(false)}
                className="min-h-[48px] rounded-lg border border-[#D1D5DB] px-4 text-sm font-medium text-[#374151]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!barcodeInput.trim()}
                onClick={() => {
                  addQuickItem(barcodeInput.trim(), 'barcode_scan');
                  setBarcodeInput('');
                  setBarcodeOpen(false);
                }}
                className="min-h-[48px] rounded-lg bg-[#0072B2] px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                Add Item
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={amazonOpen}
        title="Confirm Amazon List Sync"
        description="Send unchecked consolidated items to your selected Amazon channel. Explicit confirmation is required before external sync."
        confirmLabel="Sync Now"
        onConfirm={() => void handleAmazonConfirm()}
        onCancel={() => setAmazonOpen(false)}
      >
        <select
          aria-label="Amazon target channel"
          value={amazonChannel}
          onChange={(e) =>
            setAmazonChannel(
              e.target.value as 'amazon_shopping_list' | 'amazon_fresh' | 'whole_foods'
            )
          }
          className="min-h-[44px] w-full rounded-lg border border-[#D1D5DB] px-3 text-sm"
        >
          <option value="amazon_shopping_list">Amazon Shopping List</option>
          <option value="amazon_fresh">Amazon Fresh</option>
          <option value="whole_foods">Whole Foods Market</option>
        </select>
      </ConfirmModal>
    </div>
  );
};
