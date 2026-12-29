import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { mockApiClient } from '../services/mockApiClient';
import { uploadQueue } from '../services/uploadQueue';
import type {
  ClinicalProfile,
  ConsolidatedShoppingItem,
  CoreSubstitutionRule,
  PantryItem,
  PersonalMatchingMemoryEntry,
  QueuedUpload,
  ReceiptRecord,
  Recipe,
} from '../types/contracts';
import { DEFAULT_HOUSEHOLD_ID, makeIdempotencyKey } from '../utils/format';

interface AppContextValue {
  householdId: string;
  loading: boolean;
  profiles: ClinicalProfile[];
  activeProfile: ClinicalProfile | null;
  receipts: ReceiptRecord[];
  pantryItems: PantryItem[];
  recipes: Recipe[];
  shoppingItems: ConsolidatedShoppingItem[];
  substitutions: CoreSubstitutionRule[];
  matchingMemory: PersonalMatchingMemoryEntry[];
  queuedUploads: QueuedUpload[];
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  refreshAll: () => Promise<void>;
  switchProfile: (profileId: string) => Promise<void>;
  updateActiveProfile: (patch: Partial<ClinicalProfile>) => Promise<void>;
  retryQueuedUploads: () => Promise<void>;
  resetDemoData: () => Promise<void>;
  toast: { message: string; tone: 'info' | 'success' | 'warning' } | null;
  showToast: (message: string, tone?: 'info' | 'success' | 'warning') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [profiles, setProfiles] = useState<ClinicalProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<ClinicalProfile | null>(null);
  const [receipts, setReceipts] = useState<ReceiptRecord[]>([]);
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ConsolidatedShoppingItem[]>([]);
  const [substitutions, setSubstitutions] = useState<CoreSubstitutionRule[]>([]);
  const [matchingMemory, setMatchingMemory] = useState<PersonalMatchingMemoryEntry[]>([]);
  const [queuedUploads, setQueuedUploads] = useState<QueuedUpload[]>([]);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    tone: 'info' | 'success' | 'warning';
  } | null>(null);

  const showToast = useCallback(
    (message: string, tone: 'info' | 'success' | 'warning' = 'info') => {
      setToast({ message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const refreshAll = useCallback(async () => {
    const profileList = await mockApiClient.listClinicalProfiles(DEFAULT_HOUSEHOLD_ID);
    const chosen = activeProfile
      ? profileList.find((p) => p.id === activeProfile.id) ?? profileList[0] ?? null
      : profileList[0] ?? null;

    const [rcpts, pantry, rcps, shop, subs, mem] = await Promise.all([
      mockApiClient.listReceipts(DEFAULT_HOUSEHOLD_ID),
      mockApiClient.listPantryItems(DEFAULT_HOUSEHOLD_ID),
      mockApiClient.listRankedRecipes(DEFAULT_HOUSEHOLD_ID, chosen?.id ?? ''),
      mockApiClient.listShoppingItems(DEFAULT_HOUSEHOLD_ID),
      mockApiClient.listCoreSubstitutions(DEFAULT_HOUSEHOLD_ID),
      mockApiClient.listMatchingMemory(DEFAULT_HOUSEHOLD_ID),
    ]);

    setProfiles(profileList);
    setActiveProfile(chosen);
    setReceipts(rcpts);
    setPantryItems(pantry);
    setRecipes(rcps);
    setShoppingItems(shop);
    setSubstitutions(subs);
    setMatchingMemory(mem);
    setQueuedUploads(uploadQueue.list());
    setLoading(false);
  }, [activeProfile]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const profileList = await mockApiClient.listClinicalProfiles(DEFAULT_HOUSEHOLD_ID);
      const chosen = profileList[0] ?? null;
      const [rcpts, pantry, rcps, shop, subs, mem] = await Promise.all([
        mockApiClient.listReceipts(DEFAULT_HOUSEHOLD_ID),
        mockApiClient.listPantryItems(DEFAULT_HOUSEHOLD_ID),
        mockApiClient.listRankedRecipes(DEFAULT_HOUSEHOLD_ID, chosen?.id ?? ''),
        mockApiClient.listShoppingItems(DEFAULT_HOUSEHOLD_ID),
        mockApiClient.listCoreSubstitutions(DEFAULT_HOUSEHOLD_ID),
        mockApiClient.listMatchingMemory(DEFAULT_HOUSEHOLD_ID),
      ]);
      if (!mounted) return;
      setProfiles(profileList);
      setActiveProfile(chosen);
      setReceipts(rcpts);
      setPantryItems(pantry);
      setRecipes(rcps);
      setShoppingItems(shop);
      setSubstitutions(subs);
      setMatchingMemory(mem);
      setQueuedUploads(uploadQueue.list());
      setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Global Cmd/Ctrl+K shortcut for command palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const switchProfile = useCallback(
    async (profileId: string) => {
      const updated = await mockApiClient.setActiveClinicalProfile(profileId);
      setActiveProfile(updated);
      const rcps = await mockApiClient.listRankedRecipes(DEFAULT_HOUSEHOLD_ID, updated.id);
      setRecipes(rcps);
      showToast(`Switched profile to ${updated.displayName}`, 'info');
    },
    [showToast]
  );

  const updateActiveProfile = useCallback(
    async (patch: Partial<ClinicalProfile>) => {
      if (!activeProfile) return;
      const updated = await mockApiClient.updateClinicalProfile(activeProfile.id, patch);
      setActiveProfile(updated);
      setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      const rcps = await mockApiClient.listRankedRecipes(DEFAULT_HOUSEHOLD_ID, updated.id);
      setRecipes(rcps);
      showToast('Profile preferences updated', 'success');
    },
    [activeProfile, showToast]
  );

  const retryQueuedUploads = useCallback(async () => {
    const updated = await uploadQueue.retryPending();
    setQueuedUploads(updated);
    const pendingCount = updated.filter((i) => i.status === 'pending' || i.status === 'failed').length;
    showToast(
      pendingCount === 0
        ? 'All queued uploads synced'
        : `${pendingCount} upload(s) still waiting for connection`,
      pendingCount === 0 ? 'success' : 'warning'
    );
  }, [showToast]);

  const resetDemoData = useCallback(async () => {
    if (mockApiClient.resetDemoData) {
      await mockApiClient.resetDemoData();
    }
    uploadQueue.clear();
    const freshKey = makeIdempotencyKey('reset');
    void freshKey;
    const profileList = await mockApiClient.listClinicalProfiles(DEFAULT_HOUSEHOLD_ID);
    const chosen = profileList[0] ?? null;
    const [rcpts, pantry, rcps, shop, subs, mem] = await Promise.all([
      mockApiClient.listReceipts(DEFAULT_HOUSEHOLD_ID),
      mockApiClient.listPantryItems(DEFAULT_HOUSEHOLD_ID),
      mockApiClient.listRankedRecipes(DEFAULT_HOUSEHOLD_ID, chosen?.id ?? ''),
      mockApiClient.listShoppingItems(DEFAULT_HOUSEHOLD_ID),
      mockApiClient.listCoreSubstitutions(DEFAULT_HOUSEHOLD_ID),
      mockApiClient.listMatchingMemory(DEFAULT_HOUSEHOLD_ID),
    ]);
    setProfiles(profileList);
    setActiveProfile(chosen);
    setReceipts(rcpts);
    setPantryItems(pantry);
    setRecipes(rcps);
    setShoppingItems(shop);
    setSubstitutions(subs);
    setMatchingMemory(mem);
    setQueuedUploads([]);
    showToast('Demo data restored to seed state', 'info');
  }, [showToast]);

  return (
    <AppContext.Provider
      value={{
        householdId: DEFAULT_HOUSEHOLD_ID,
        loading,
        profiles,
        activeProfile,
        receipts,
        pantryItems,
        recipes,
        shoppingItems,
        substitutions,
        matchingMemory,
        queuedUploads,
        commandPaletteOpen,
        setCommandPaletteOpen,
        refreshAll,
        switchProfile,
        updateActiveProfile,
        retryQueuedUploads,
        resetDemoData,
        toast,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
