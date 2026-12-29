import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  ChefHat,
  FileSearch,
  LayoutGrid,
  Refrigerator,
  RotateCcw,
  Search,
  ShoppingCart,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_RECEIPT_ID, DEFAULT_RECIPE_ID, formatProfilePill } from '../utils/format';

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  action: () => void;
}

export const CommandPalette: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    profiles,
    activeProfile,
    switchProfile,
    recipes,
    receipts,
    resetDemoData,
  } = useApp();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [commandPaletteOpen]);

  const items = useMemo<CommandItem[]>(() => {
    const firstReceiptId = receipts[0]?.id ?? DEFAULT_RECEIPT_ID;
    const firstRecipeId = recipes[0]?.id ?? DEFAULT_RECIPE_ID;

    const list: CommandItem[] = [
      {
        id: 'nav-planner',
        group: 'Navigate',
        label: 'Meal Planner & Diff Workbench',
        hint: '/planner',
        icon: <LayoutGrid className="h-4 w-4 text-[#0072B2]" />,
        action: () => navigate('/planner'),
      },
      {
        id: 'nav-receipt-review',
        group: 'Navigate',
        label: 'Receipt Review Audit Grid',
        hint: `/receipts/${firstReceiptId.slice(0, 8)}…/review`,
        icon: <FileSearch className="h-4 w-4 text-[#E69F00]" />,
        action: () => navigate(`/receipts/${firstReceiptId}/review`),
      },
      {
        id: 'nav-shop',
        group: 'Mobile Companion',
        label: 'Smart Shopping List',
        hint: '/m/shop',
        icon: <ShoppingCart className="h-4 w-4 text-[#009E73]" />,
        action: () => navigate('/m/shop'),
      },
      {
        id: 'nav-pantry',
        group: 'Mobile Companion',
        label: 'Expiry-First Pantry',
        hint: '/m/pantry',
        icon: <Refrigerator className="h-4 w-4 text-[#0072B2]" />,
        action: () => navigate('/m/pantry'),
      },
      {
        id: 'nav-capture',
        group: 'Mobile Companion',
        label: 'Receipt Capture & Upload',
        hint: '/m/receipt-upload',
        icon: <Camera className="h-4 w-4 text-[#E69F00]" />,
        action: () => navigate('/m/receipt-upload'),
      },
      {
        id: 'nav-cook',
        group: 'Mobile Companion',
        label: 'Hands-Free Cook Mode',
        hint: '/m/recipes/:id/cook',
        icon: <ChefHat className="h-4 w-4 text-[#009E73]" />,
        action: () => navigate(`/m/recipes/${firstRecipeId}/cook`),
      },
    ];

    for (const p of profiles) {
      list.push({
        id: `profile-${p.id}`,
        group: 'Switch Clinical Profile',
        label: `${p.displayName}${p.id === activeProfile?.id ? ' (Active)' : ''}`,
        hint: formatProfilePill(p),
        icon: <UserCheck className="h-4 w-4 text-[#0072B2]" />,
        action: () => {
          void switchProfile(p.id);
        },
      });
    }

    for (const r of recipes) {
      if (!r.clinicalBadges.stage1Exclusion.blocked) {
        list.push({
          id: `cook-${r.id}`,
          group: 'Cook Recipe',
          label: r.title,
          hint: `${r.nutritionPerServing.proteinG}g P · GL ${r.nutritionPerServing.glycemicLoad}`,
          icon: <ChefHat className="h-4 w-4 text-[#009E73]" />,
          action: () => navigate(`/m/recipes/${r.id}/cook`),
        });
      }
    }

    list.push({
      id: 'util-reset',
      group: 'Demo Utilities',
      label: 'Reset Demo Data to Seed State',
      hint: 'Restores seed.json & clears queue',
      icon: <RotateCcw className="h-4 w-4 text-[#4B5563]" />,
      action: () => {
        void resetDemoData();
      },
    });

    return list;
  }, [activeProfile, navigate, profiles, receipts, recipes, resetDemoData, switchProfile]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q) ||
        (i.hint && i.hint.toLowerCase().includes(q))
    );
  }, [items, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!commandPaletteOpen) return null;

  const close = () => setCommandPaletteOpen(false);

  const runSelected = (item: CommandItem | undefined) => {
    if (!item) return;
    item.action();
    close();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center bg-[#111827]/45 p-4 pt-16 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Global command palette"
      onClick={close}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-[#D1D5DB] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[#E5E7EB] px-4 py-3">
          <Search className="h-4 w-4 text-[#6B7280]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                close();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((prev) => Math.min(prev + 1, Math.max(0, filtered.length - 1)));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((prev) => Math.max(prev - 1, 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                runSelected(filtered[selectedIndex]);
              }
            }}
            placeholder="Jump to route, switch profile, or cook a recipe…"
            className="w-full bg-transparent text-sm text-[#111827] placeholder:text-[#6B7280] focus:outline-none"
          />
          <button
            type="button"
            onClick={close}
            className="rounded p-1 text-[#4B5563] hover:bg-[#F3F4F6]"
            aria-label="Close command palette"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="max-h-80 overflow-y-auto p-2" role="listbox">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-[#6B7280]">No matching commands</li>
          ) : (
            filtered.map((item, idx) => (
              <li key={item.id} role="option" aria-selected={idx === selectedIndex}>
                <button
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => runSelected(item)}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${
                    idx === selectedIndex
                      ? 'bg-[#0072B2]/10 text-[#005485]'
                      : 'text-[#1F2937] hover:bg-[#F3F4F6]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {item.icon}
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  <span className="shrink-0 text-xs text-[#6B7280] truncate max-w-[180px]">
                    {item.hint ?? item.group}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>

        <div className="flex items-center justify-between border-t border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2 text-[11px] text-[#6B7280]">
          <span>Use ↑↓ to move · Enter to open · Esc to close</span>
          <span className="font-mono">Cmd/Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};
