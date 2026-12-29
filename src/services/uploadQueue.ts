import type { DocumentOrderStatus, QueuedUpload } from '../types/contracts';

const QUEUE_KEY = 'diabetes_app_receipt_upload_queue_v1';

function readQueue(): QueuedUpload[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedUpload[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedUpload[]): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  }
}

export const uploadQueue = {
  list(): QueuedUpload[] {
    return readQueue();
  },

  enqueue(file: { name: string; size: number }, documentOrderStatus: DocumentOrderStatus): QueuedUpload {
    const entry: QueuedUpload = {
      id: `upl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fileName: file.name,
      fileSizeBytes: file.size,
      documentOrderStatus,
      createdAt: new Date().toISOString(),
      status: typeof navigator !== 'undefined' && !navigator.onLine ? 'pending' : 'synced',
    };
    const next = [entry, ...readQueue()];
    writeQueue(next);
    return entry;
  },

  async retryPending(): Promise<QueuedUpload[]> {
    const items = readQueue();
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return items;
    }
    const updated = items.map((item) =>
      item.status === 'pending' || item.status === 'failed'
        ? { ...item, status: 'synced' as const, errorMessage: undefined }
        : item
    );
    writeQueue(updated);
    return updated;
  },

  remove(id: string): QueuedUpload[] {
    const updated = readQueue().filter((item) => item.id !== id);
    writeQueue(updated);
    return updated;
  },

  clear(): void {
    writeQueue([]);
  },
};
