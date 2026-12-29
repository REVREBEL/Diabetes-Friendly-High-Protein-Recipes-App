import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Diamond,
  Layers,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { mockApiClient } from '../services/mockApiClient';
import { uploadQueue } from '../services/uploadQueue';
import type { DocumentOrderStatus, ReceiptLineItem } from '../types/contracts';
import {
  DEFAULT_RECEIPT_ID,
  formatFileSize,
  formatShortDate,
  makeIdempotencyKey,
} from '../utils/format';

export const MobileReceiptUploadPage: React.FC = () => {
  const { receipts, queuedUploads, retryQueuedUploads, refreshAll, showToast } = useApp();
  const [docStatus, setDocStatus] = useState<DocumentOrderStatus>('final_settled');
  const [panoramicStitch, setPanoramicStitch] = useState(false);
  const [uploading, setUploading] = useState(false);

  const activeReceipt = receipts[0] ?? null;
  const flaggedLines = activeReceipt?.lines.filter((l) => l.needsReview) ?? [];

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      uploadQueue.enqueue({ name: file.name, size: file.size }, docStatus);
      const formData = new FormData();
      formData.append('file', file);
      formData.append('documentOrderStatus', docStatus);
      formData.append('isPanoramicStitch', String(panoramicStitch));
      await mockApiClient.uploadReceipt(formData, makeIdempotencyKey('rcpt-upl'));
      await refreshAll();
      showToast(`Captured ${file.name} and queued for review`, 'success');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleQuickResolve = async (
    line: ReceiptLineItem,
    foodId: string,
    canonicalName: string
  ) => {
    if (!activeReceipt) return;
    await mockApiClient.resolveReceiptLineItem(activeReceipt.id, line.id, {
      selectedFoodId: foodId,
      displayName: canonicalName,
      saveToPersonalMemory: true,
    });
    await refreshAll();
    showToast(`Resolved "${line.rawText}" → ${canonicalName}`, 'success');
  };

  const handleRemoveQueueItem = async (id: string) => {
    uploadQueue.remove(id);
    await refreshAll();
  };

  return (
    <div className="mx-auto max-w-5xl p-4 lg:p-6 space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#111827]">
            Receipt Capture &amp; Upload
          </h1>
          <p className="text-xs text-[#4B5563]">
            Snap thermal receipts or upload PDFs with offline retry queue
          </p>
        </div>
        <Link
          to={`/receipts/${activeReceipt?.id ?? DEFAULT_RECEIPT_ID}/review`}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#0072B2]/45 bg-[#0072B2]/8 px-3.5 text-xs font-semibold text-[#005485] hover:bg-[#0072B2]/12"
        >
          Open Full Receipt Audit
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Guided Viewfinder & Upload Options */}
        <section className="lg:col-span-6 rounded-xl border border-[#DCE2EA] bg-white p-4 space-y-3">
          <div className="rounded-lg border-2 border-dashed border-[#0072B2]/45 bg-[#F0F7FC] p-5 text-center space-y-2">
            <Camera className="mx-auto h-8 w-8 text-[#0072B2]" aria-hidden="true" />
            <div className="text-sm font-semibold text-[#111827]">Guided Thermal Viewfinder</div>
            <p className="text-xs text-[#4B5563]">
              Hold flat · Avoid glare &amp; deep creases · Keep prices &amp; total inside frame
            </p>
            <label className="mt-2 inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#0072B2] px-5 text-sm font-semibold text-white hover:bg-[#005485]">
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>{uploading ? 'Processing…' : 'Take Photo / Upload File'}</span>
              <input
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                onChange={(e) => void handleFilePicked(e)}
                className="sr-only"
              />
            </label>
          </div>

          {/* Panoramic Stitch Toggle */}
          <label className="flex min-h-[48px] cursor-pointer items-center justify-between rounded-lg border border-[#DCE2EA] bg-[#F9FAFB] px-3 py-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
              <Layers className="h-4 w-4 text-[#0072B2]" aria-hidden="true" />
              Downward Panoramic Stitching (long rolls)
            </span>
            <input
              type="checkbox"
              checked={panoramicStitch}
              onChange={(e) => setPanoramicStitch(e.target.checked)}
              className="h-5 w-5"
            />
          </label>

          {/* documentOrderStatus Selector */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-[#374151]">Document Order Status</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setDocStatus('final_settled')}
                className={`min-h-[48px] rounded-lg border px-3 text-left text-xs font-semibold ${
                  docStatus === 'final_settled'
                    ? 'border-[#009E73] bg-[#009E73]/10 text-[#006B4E]'
                    : 'border-[#D1D5DB] bg-white text-[#374151]'
                }`}
              >
                Final Settled Receipt
              </button>
              <button
                type="button"
                onClick={() => setDocStatus('estimated_checkout_warning')}
                className={`min-h-[48px] rounded-lg border px-3 text-left text-xs font-semibold ${
                  docStatus === 'estimated_checkout_warning'
                    ? 'border-[#E69F00] bg-[#E69F00]/15 text-[#7A4F00]'
                    : 'border-[#D1D5DB] bg-white text-[#374151]'
                }`}
              >
                Estimated Checkout Warning
              </button>
            </div>
            {docStatus === 'estimated_checkout_warning' && (
              <p className="flex items-start gap-1.5 text-[11px] text-[#7A4F00]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                Pre-delivery totals may differ from final settled weight charges.
              </p>
            )}
          </fieldset>
        </section>

        {/* Right: Quick Ambiguity Fixes + Local Upload Queue */}
        <div className="lg:col-span-6 space-y-5">
          <section className="rounded-xl border border-[#DCE2EA] bg-white p-4 space-y-3">
            <h2 className="text-sm font-bold text-[#111827]">Quick Ambiguity Fixes</h2>

            {flaggedLines.length === 0 ? (
              <p className="flex items-center gap-1.5 text-xs text-[#006B4E] font-medium">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                All parsed lines are resolved — ready to review or commit in Receipt Audit.
              </p>
            ) : (
              flaggedLines.map((line) => (
                <div
                  key={line.id}
                  className="rounded-lg border border-[#E69F00]/55 bg-[#E69F00]/8 p-3 space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#7A4F00]">
                    <Diamond className="h-3.5 w-3.5 fill-[#E69F00] text-[#8A5A00]" aria-hidden="true" />
                    <span className="font-mono">{line.rawText}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {line.candidates.map((c) => (
                      <button
                        key={c.foodId}
                        type="button"
                        onClick={() => void handleQuickResolve(line, c.foodId, c.canonicalName)}
                        className="min-h-[48px] rounded-lg border border-[#D1D5DB] bg-white px-3 text-left text-xs font-semibold text-[#111827] hover:border-[#0072B2]"
                      >
                        <div>{c.canonicalName}</div>
                        <div className="font-mono text-[10px] font-normal text-[#4B5563]">
                          {c.carbsPer100g}g C · {c.proteinPer100g}g P / 100g
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="rounded-xl border border-[#DCE2EA] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#111827]">
                Local Upload Queue ({queuedUploads.length})
              </h2>
              {queuedUploads.length > 0 && (
                <button
                  type="button"
                  onClick={() => void retryQueuedUploads()}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-md border border-[#D1D5DB] px-2.5 text-xs font-semibold text-[#374151]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry Pending
                </button>
              )}
            </div>
            {queuedUploads.length === 0 ? (
              <p className="text-xs text-[#4B5563]">No queued uploads in browser outbox.</p>
            ) : (
              <ul className="divide-y divide-[#ECEFF3]">
                {queuedUploads.map((item) => (
                  <li
                    key={item.id}
                    className="flex min-h-[52px] items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#111827]">{item.fileName}</div>
                      <div className="text-[#4B5563]">
                        {formatFileSize(item.fileSizeBytes)} · {formatShortDate(item.createdAt)} ·{' '}
                        <span className="font-semibold uppercase">{item.status}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveQueueItem(item.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#4B5563] hover:bg-[#F3F4F6]"
                      aria-label={`Remove ${item.fileName}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
