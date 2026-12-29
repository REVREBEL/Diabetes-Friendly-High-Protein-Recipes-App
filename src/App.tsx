import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { useApp } from './context/AppContext';
import { ReceiptReviewPage } from './pages/ReceiptReviewPage';
import { PlannerPage } from './pages/PlannerPage';
import { MobileShopPage } from './pages/MobileShopPage';
import { MobilePantryPage } from './pages/MobilePantryPage';
import { MobileReceiptUploadPage } from './pages/MobileReceiptUploadPage';
import { MobileCookPage } from './pages/MobileCookPage';

const AppRoutes: React.FC = () => {
  const { loading } = useApp();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA] p-6">
        <div className="text-sm font-medium text-[#4B5563]">
          Loading Diabetes-Friendly High-Protein Recipe Workbench…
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
        <Route path="/m/shop" element={<MobileShopPage />} />
        <Route path="/m/pantry" element={<MobilePantryPage />} />
        <Route path="/m/receipt-upload" element={<MobileReceiptUploadPage />} />
        <Route path="/m/recipes/:id/cook" element={<MobileCookPage />} />
        <Route path="*" element={<Navigate to="/planner" replace />} />
      </Routes>
    </AppShell>
  );
};

export default AppRoutes;
