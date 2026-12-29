import React from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { useApp } from './context/AppContext';
import { ReceiptReviewPage } from './pages/ReceiptReviewPage';
import { PlannerPage } from './pages/PlannerPage';
import { MobileShopPage } from './pages/MobileShopPage';
import { MobilePantryPage } from './pages/MobilePantryPage';
import { MobileReceiptUploadPage } from './pages/MobileReceiptUploadPage';
import { MobileCookPage } from './pages/MobileCookPage';

const LegacyCookRedirect: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={id ? `/recipes/${id}/cook` : '/planner'} replace />;
};

const AppRoutes: React.FC = () => {
  const { loading } = useApp();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA] p-6">
        <div className="text-sm font-medium text-[#4B5563]">
          Loading SteadyPlate…
        </div>
      </div>
    );
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Navigate to="/planner" replace />} />
        <Route path="/planner" element={<PlannerPage />} />
        <Route path="/receipts/:id/review" element={<ReceiptReviewPage />} />
        <Route path="/receipts/upload" element={<MobileReceiptUploadPage />} />
        <Route path="/shop" element={<MobileShopPage />} />
        <Route path="/pantry" element={<MobilePantryPage />} />
        <Route path="/recipes/:id/cook" element={<MobileCookPage />} />

        {/* Backwards-compatible redirects from legacy /m/* paths */}
        <Route path="/m/shop" element={<Navigate to="/shop" replace />} />
        <Route path="/m/pantry" element={<Navigate to="/pantry" replace />} />
        <Route path="/m/receipt-upload" element={<Navigate to="/receipts/upload" replace />} />
        <Route path="/m/recipes/:id/cook" element={<LegacyCookRedirect />} />

        <Route path="*" element={<Navigate to="/planner" replace />} />
      </Routes>
    </AppShell>
  );
};

export default AppRoutes;
