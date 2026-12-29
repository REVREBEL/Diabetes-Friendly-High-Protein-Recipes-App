import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Check,
  ChefHat,
  Clock,
  RefreshCw,
  Snowflake,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { mockApiClient } from '../services/mockApiClient';
import type { FridgeScanProposal, PantryItem } from '../types/contracts';
import { formatShortDate, makeIdempotencyKey } from '../utils/format';

function urgencyBadge(item: PantryItem) {
  switch (item.urgency) {
    case 'urgent_72h':
      return {
        label: '72h Urgent',
        cls: 'border-[#E69F00]/60 bg-[#E69F00]/15 text-[#7A4F00]',
      };
    case 'leftover_countdown':
      return {
        label: 'Leftover Countdown',
        cls: 'border-[#0072B2]/45 bg-[#0072B2]/10 text-[#005485]',
      };
    case 'soon':
      return {
        label: 'Use Soon',
        cls: 'border-[#E69F00]/40 bg-[#E69F00]/8 text-[#7A4F00]',
      };
    default:
      return {
        label: 'Fresh',
        cls: 'border-[#009E73]/40 bg-[#009E73]/10 text-[#006B4E]',
      };
  }
}

export const MobilePantryPage: React.FC = () => {
  const { pantryItems, queuedUploads, retryQueuedUploads, refreshAll, showToast } = useApp();
  const [scanProposal, setScanProposal] = useState<FridgeScanProposal | null>(null);
  const [scanning, setScanning] = useState(false);

  const pendingUploadsCount = queuedUploads.filter(
    (u) => u.status === 'pending' || u.status === 'failed'
  ).length;

  const handleFreeze = async (item: PantryItem) => {
    if (mockApiClient.freezePantryItem) {
      await mockApiClient.freezePantryItem(item.id, makeIdempotencyKey('freeze'));
    } else {
      await mockApiClient.applyPantryDelta({
        pantryItemId: item.id,
        idempotencyKey: makeIdempotencyKey('freeze'),
        eventType: 'FROZE_IT',
        deltaQty: 0,
        unit: item.unit,
        newStorageLocation: 'freezer',
        deviceId: 'web-client',
      });
    }
    await refreshAll();
    showToast(`Moved ${item.displayName} to freezer (+90d FoodKeeper)`, 'success');
  };

  const handleUsed = async (item: PantryItem) => {
    if (mockApiClient.markPantryItemUsed) {
      await mockApiClient.markPantryItemUsed(item.id, makeIdempotencyKey('used'));
    } else {
      await mockApiClient.applyPantryDelta({
        pantryItemId: item.id,
        idempotencyKey: makeIdempotencyKey('used'),
        eventType: 'MANUAL_AUDIT',
        deltaQty: -item.quantity,
        unit: item.unit,
        deviceId: 'web-client',
      });
    }
    await refreshAll();
    showToast(`Logged ${item.displayName} as used (-${item.quantity} ${item.unit})`, 'info');
  };

  const handleFridgeScan = async () => {
    setScanning(true);
    try {
      const proposal = await mockApiClient.scanFridgePhoto(new FormData());
      setScanProposal(proposal);
    } finally {
      setScanning(false);
    }
  };

  const toggleProposalChip = (proposalId: string) => {
    setScanProposal((prev) =>
      prev
        ? {
            ...prev,
            proposedItems: prev.proposedItems.map((p) =>
              p.proposalId === proposalId ? { ...p, confirmed: !p.confirmed } : p
            ),
          }
        : null
    );
  };

  const confirmScanDeck = () => {
    if (!scanProposal) return;
    const confirmedCount = scanProposal.proposedItems.filter((p) => p.confirmed).length;
    setScanProposal(null);
    showToast(
      `Confirmed ${confirmedCount} fridge scan draft item(s) — logged to delta queue`,
      'success'
    );
  };

  return (
    <div className="mx-auto max-w-5xl p-4 lg:p-6 space-y-5">
      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#111827]">
              Expiry-First Pantry
            </h1>
            <p className="text-xs text-[#4B5563]">
              Sorted by USDA FoodKeeper expiry window · Signed delta ledger
            </p>
          </div>
          <button
            type="button"
            disabled={scanning}
            onClick={() => void handleFridgeScan()}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-lg bg-[#0072B2] px-4 text-xs font-semibold text-white hover:bg-[#005485] disabled:opacity-50"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            {scanning ? 'Scanning…' : 'Fridge Photo Scan'}
          </button>
        </div>

        {/* Top Pending Uploads Retry Chip */}
        {pendingUploadsCount > 0 && (
          <button
            type="button"
            onClick={() => void retryQueuedUploads()}
            className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-lg border border-[#E69F00]/60 bg-[#E69F00]/15 px-3.5 text-xs font-semibold text-[#7A4F00]"
          >
            <span className="flex items-center gap-2">
              <UploadCloud className="h-4 w-4 shrink-0" aria-hidden="true" />
              Pending uploads: {pendingUploadsCount} item(s) waiting to sync
            </span>
            <span className="inline-flex items-center gap-1 underline">
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </span>
          </button>
        )}
      </header>

      {/* Fridge Photo Draft Scan Chip Deck */}
      {scanProposal && (
        <section className="rounded-xl border border-[#0072B2]/45 bg-[#F0F7FC] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#005485]">
              Fridge Scan Draft — Tap to Confirm
            </h2>
            <button
              type="button"
              onClick={() => setScanProposal(null)}
              className="text-xs font-medium text-[#4B5563] underline"
            >
              Dismiss
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {scanProposal.proposedItems.map((prop) => (
              <button
                key={prop.proposalId}
                type="button"
                onClick={() => toggleProposalChip(prop.proposalId)}
                className={`inline-flex min-h-[48px] items-center gap-2 rounded-lg border px-3 text-xs font-semibold ${
                  prop.confirmed
                    ? 'border-[#009E73] bg-[#009E73] text-white'
                    : 'border-[#0072B2]/40 bg-white text-[#111827]'
                }`}
              >
                {prop.confirmed && <Check className="h-4 w-4" />}
                <span>
                  {prop.displayName} (~{prop.estimatedQty} {prop.unit})
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={confirmScanDeck}
            className="min-h-[48px] w-full sm:w-auto sm:px-6 rounded-lg bg-[#0072B2] text-sm font-semibold text-white hover:bg-[#005485]"
          >
            Confirm Selected Items
          </button>
        </section>
      )}

      {/* Responsive Inventory Cards Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {pantryItems.length === 0 ? (
          <div className="md:col-span-2 rounded-xl border border-[#DCE2EA] bg-white p-6 text-center text-sm text-[#4B5563]">
            Pantry is empty. Commit a receipt or scan your fridge to populate items.
          </div>
        ) : (
          pantryItems.map((item) => {
            const badge = urgencyBadge(item);
            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-[#DCE2EA] bg-white p-4 space-y-3"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#111827] leading-snug">
                        {item.displayName}
                      </h2>
                      <p className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
                        {item.quantity} {item.unit} · {item.storageLocation.toUpperCase()} · Exp{' '}
                        {formatShortDate(item.foodKeeperExpiresAt)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                    >
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {badge.label}
                    </span>
                  </div>

                  {item.firstHourFreezeRecommended && item.storageLocation === 'fridge' && (
                    <div className="flex items-center gap-2 rounded-lg border border-[#0072B2]/35 bg-[#0072B2]/8 px-3 py-2 text-xs font-medium text-[#005485]">
                      <Snowflake className="h-4 w-4 shrink-0" aria-hidden="true" />
                      First-Hour Freeze recommended: raw meat/fish has a 1–2 day fridge clock.
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <Link
                    to="/planner"
                    className="inline-flex min-h-[48px] items-center justify-center gap-1 rounded-lg bg-[#009E73] px-2 text-xs font-semibold text-white hover:bg-[#006B4E]"
                  >
                    <ChefHat className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Cook
                  </Link>
                  <button
                    type="button"
                    disabled={item.storageLocation === 'freezer'}
                    onClick={() => void handleFreeze(item)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-1 rounded-lg border border-[#0072B2]/45 bg-[#0072B2]/8 px-2 text-xs font-semibold text-[#005485] disabled:opacity-45"
                  >
                    <Snowflake className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Froze It
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUsed(item)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-2 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                  >
                    <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Used It
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
