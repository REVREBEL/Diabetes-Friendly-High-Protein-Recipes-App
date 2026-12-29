import React, { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Camera,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  FileSearch,
  LayoutGrid,
  Refrigerator,
  Search,
  ShieldAlert,
  ShoppingCart,
  UploadCloud,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_RECEIPT_ID,
  DEFAULT_RECIPE_ID,
  formatProfilePill,
} from '../utils/format';
import { CommandPalette } from './CommandPalette';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    profiles,
    activeProfile,
    switchProfile,
    receipts,
    recipes,
    pantryItems,
    queuedUploads,
    setCommandPaletteOpen,
    toast,
  } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();

  const activeReceiptId = receipts[0]?.id ?? DEFAULT_RECEIPT_ID;
  const activeRecipeId =
    recipes.find((r) => !r.clinicalBadges.stage1Exclusion.blocked)?.id ?? DEFAULT_RECIPE_ID;
  const reviewCount = receipts.reduce(
    (sum, r) => sum + r.lines.filter((l) => l.needsReview).length,
    0
  );
  const urgentCount = pantryItems.filter((p) => p.urgency === 'urgent_72h').length;
  const pendingUploadCount = queuedUploads.filter(
    (u) => u.status === 'pending' || u.status === 'failed'
  ).length;

  const isReviewRoute = location.pathname.includes('/receipts/') && location.pathname.includes('/review');
  const isCookRoute = location.pathname.includes('/recipes/') && location.pathname.includes('/cook');

  const navLinkClass = (isActive: boolean) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors min-h-[44px] ${
      isActive
        ? 'bg-[#0072B2]/10 text-[#005485] font-semibold border border-[#0072B2]/25'
        : 'text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827] border border-transparent'
    }`;

  const mobileNavClass = (isActive: boolean) =>
    `flex flex-1 flex-col items-center justify-center gap-1 min-h-[56px] px-1 text-[11px] font-medium transition-colors ${
      isActive
        ? 'text-[#005485] bg-[#0072B2]/8 font-semibold'
        : 'text-[#4B5563] hover:text-[#111827]'
    }`;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F7F8FA] text-[#111827]">
      {/* Desktop Zone A: Collapsible Left Rail */}
      <aside
        className={`no-print hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen shrink-0 border-r border-[#DCE2EA] bg-white transition-all ${
          collapsed ? 'lg:w-[72px]' : 'lg:w-[272px]'
        }`}
        aria-label="Primary navigation"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] px-3 py-3">
          {!collapsed && (
            <Link to="/planner" className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-[#111827] leading-tight">
                SteadyPlate
              </div>
              <div className="text-[11px] text-[#4B5563] leading-tight">
                Diabetes · High-Protein · Pantry
              </div>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-md p-2 text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Persistent Active Clinical Profile Pill */}
        {!collapsed && activeProfile && (
          <div className="border-b border-[#E5E7EB] p-3">
            <label
              htmlFor="desktop-profile-switch"
              className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#4B5563]"
            >
              <UserCheck className="h-3.5 w-3.5 text-[#0072B2]" aria-hidden="true" />
              Active Clinical Profile
            </label>
            <select
              id="desktop-profile-switch"
              value={activeProfile.id}
              onChange={(e) => void switchProfile(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-2.5 py-2 text-xs font-semibold text-[#111827]"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName}
                </option>
              ))}
            </select>
            <p className="mt-2 rounded-md border border-[#0072B2]/25 bg-[#0072B2]/6 px-2.5 py-1.5 text-[11px] font-medium leading-snug text-[#005485]">
              {formatProfilePill(activeProfile)}
            </p>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-3 py-2 text-xs text-[#4B5563] hover:bg-[#F3F4F6]"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                Jump / Command…
              </span>
              <span className="font-mono text-[10px] rounded border border-[#D1D5DB] bg-white px-1.5 py-0.5">
                ⌘K
              </span>
            </button>
          )}

          <div>
            {!collapsed && (
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Desktop Workbench
              </p>
            )}
            <nav className="space-y-1">
              <NavLink
                to="/planner"
                className={({ isActive }) => navLinkClass(isActive)}
                title="Meal Planner & Diff Workbench"
              >
                <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">Meal Planner</span>}
              </NavLink>
              <NavLink
                to={`/receipts/${activeReceiptId}/review`}
                className={() => navLinkClass(isReviewRoute)}
                title="Receipt Review Audit Grid"
              >
                <FileSearch className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!collapsed && (
                  <span className="flex flex-1 items-center justify-between gap-2 truncate">
                    <span>Receipt Review</span>
                    {reviewCount > 0 && (
                      <span className="rounded bg-[#E69F00]/20 px-1.5 py-0.5 text-[11px] font-semibold text-[#7A4F00] tabular-nums">
                        {reviewCount}
                      </span>
                    )}
                  </span>
                )}
              </NavLink>
            </nav>
          </div>

          <div>
            {!collapsed && (
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Mobile Companion
              </p>
            )}
            <nav className="space-y-1">
              <NavLink to="/m/shop" className={({ isActive }) => navLinkClass(isActive)} title="Shop">
                <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">Shop List</span>}
              </NavLink>
              <NavLink
                to="/m/pantry"
                className={({ isActive }) => navLinkClass(isActive)}
                title="Pantry"
              >
                <Refrigerator className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!collapsed && (
                  <span className="flex flex-1 items-center justify-between gap-2 truncate">
                    <span>Pantry &amp; Expiry</span>
                    {urgentCount > 0 && (
                      <span className="rounded bg-[#E69F00]/20 px-1.5 py-0.5 text-[11px] font-semibold text-[#7A4F00] tabular-nums">
                        {urgentCount} urgent
                      </span>
                    )}
                  </span>
                )}
              </NavLink>
              <NavLink
                to="/m/receipt-upload"
                className={({ isActive }) => navLinkClass(isActive)}
                title="Capture Receipt"
              >
                <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">Receipt Capture</span>}
              </NavLink>
              <NavLink
                to={`/m/recipes/${activeRecipeId}/cook`}
                className={() => navLinkClass(isCookRoute)}
                title="Cook Mode"
              >
                <ChefHat className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">Cook Mode</span>}
              </NavLink>
            </nav>
          </div>
        </div>

        {/* Footer: General Wellness boundary + Pending uploads indicator */}
        <div className="border-t border-[#E5E7EB] p-3 space-y-2">
          {pendingUploadCount > 0 && !collapsed && (
            <Link
              to="/m/receipt-upload"
              className="flex items-center gap-2 rounded-md border border-[#E69F00]/50 bg-[#E69F00]/12 px-2.5 py-1.5 text-xs font-medium text-[#7A4F00]"
            >
              <UploadCloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{pendingUploadCount} pending upload(s)</span>
            </Link>
          )}
          {!collapsed && (
            <p className="flex items-start gap-1.5 text-[11px] leading-snug text-[#4B5563]">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#0072B2]" aria-hidden="true" />
              <span>
                General Wellness only: meal planning &amp; nutrition education. No insulin or
                medication dosing math.
              </span>
            </p>
          )}
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="no-print sticky top-0 z-30 flex lg:hidden items-center justify-between gap-2 border-b border-[#DCE2EA] bg-white px-3 py-2">
        <div className="min-w-0">
          <div className="text-sm font-bold text-[#111827] leading-tight">SteadyPlate</div>
          {activeProfile && (
            <p className="truncate text-[11px] font-medium text-[#005485]">
              {activeProfile.displayName} · {activeProfile.targets.proteinMinGPerMeal}g+ P
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-2.5 text-xs font-medium text-[#374151]"
          aria-label="Open command palette"
        >
          <Search className="h-4 w-4" />
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-20 lg:pb-0">{children}</main>

      {/* Mobile Symmetrical 5-Slot Bottom Nav Bar (Shop, Pantry, Capture, Cook, Plan) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print fixed bottom-0 inset-x-0 z-30 flex lg:hidden border-t border-[#DCE2EA] bg-white/95 backdrop-blur-sm"
      >
        <NavLink to="/m/shop" className={({ isActive }) => mobileNavClass(isActive)}>
          <ShoppingCart className="h-5 w-5" aria-hidden="true" />
          <span>Shop</span>
        </NavLink>
        <NavLink to="/m/pantry" className={({ isActive }) => mobileNavClass(isActive)}>
          <div className="relative">
            <Refrigerator className="h-5 w-5" aria-hidden="true" />
            {urgentCount > 0 && (
              <span className="absolute -right-2 -top-1 rounded-full bg-[#E69F00] px-1 text-[9px] font-bold text-[#111827] leading-tight">
                {urgentCount}
              </span>
            )}
          </div>
          <span>Pantry</span>
        </NavLink>
        <NavLink to="/m/receipt-upload" className={({ isActive }) => mobileNavClass(isActive)}>
          <Camera className="h-5 w-5" aria-hidden="true" />
          <span>Capture</span>
        </NavLink>
        <NavLink
          to={`/m/recipes/${activeRecipeId}/cook`}
          className={() => mobileNavClass(isCookRoute)}
        >
          <ChefHat className="h-5 w-5" aria-hidden="true" />
          <span>Cook</span>
        </NavLink>
        <NavLink to="/planner" className={({ isActive }) => mobileNavClass(isActive)}>
          <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          <span>Plan</span>
        </NavLink>
      </nav>

      {/* Global Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print fixed bottom-20 right-4 lg:bottom-5 z-50 rounded-lg border px-4 py-2.5 text-sm font-medium shadow-lg ${
            toast.tone === 'success'
              ? 'border-[#009E73]/40 bg-[#ECFDF5] text-[#006B4E]'
              : toast.tone === 'warning'
                ? 'border-[#E69F00]/50 bg-[#FFFBEB] text-[#7A4F00]'
                : 'border-[#0072B2]/35 bg-white text-[#005485]'
          }`}
        >
          {toast.message}
        </div>
      )}

      <CommandPalette />
    </div>
  );
};
