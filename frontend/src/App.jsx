import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { Loading } from "./components/common";
import { AuthProvider, useAuth } from "./context/AuthContext";
import AppLayout from "./layouts/AppLayout";
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from "./pages/AuthPages";
import DashboardPage from "./pages/DashboardPage";
import LandingPage from "./pages/LandingPage";
import HelpPage from "./pages/HelpPage";
import { BeneficiariesPage, WalletsPage } from "./pages/DestinationsPages";
import DestinationsOverviewPage from "./pages/DestinationsOverviewPage";
import WalletDetailPage from "./pages/WalletDetailPage";
import BeneficiaryDetailPage from "./pages/BeneficiaryDetailPage";
import KycPage from "./pages/KycPage";
import RulesPage from "./pages/RulesPage";
import SettingsPage from "./pages/SettingsPage";
import TransactionsPage from "./pages/TransactionsPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import ReferencePreviewRoute from "./pages/ReferencePreviews";
import { AboutPage, BlogPage, ContactPage } from "./pages/MarketingPages";
import { AdminGuard, AdminLayout, AdminLoginPage, AdminOverviewPage, AdminSettingsPage, AdminUsersPage, AdminUserDetailPage } from "./pages/AdminPages";
import { AdminAnalyticsPage, AdminDestinationsPage, AdminSplitRulesPage, AdminTransactionsPage } from "./pages/AdminExtraPages";

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading message="Restoring your session…" />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/reference/:screen?/:sub?" element={<ReferencePreviewRoute />} />
          <Route path="/" element={<LandingPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/blog" element={<BlogPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route element={<AdminGuard><AdminLayout /></AdminGuard>}>
            <Route path="/admin" element={<AdminOverviewPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/users/:userId" element={<AdminUserDetailPage />} />
            <Route path="/admin/transactions" element={<AdminTransactionsPage />} />
            <Route path="/admin/destinations" element={<AdminDestinationsPage />} />
            <Route path="/admin/wallets" element={<AdminDestinationsPage initialKind="wallet" />} />
            <Route path="/admin/split-rules" element={<AdminSplitRulesPage />} />
            <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
            <Route path="/admin/settings" element={<AdminSettingsPage />} />
          </Route>
          <Route path="/login" element={<LandingPage />} />
          <Route path="/register" element={<LandingPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/wallets" element={<WalletsPage />} />
            <Route path="/wallets/:walletId" element={<WalletDetailPage />} />
            <Route path="/destinations" element={<DestinationsOverviewPage />} />
            <Route path="/beneficiaries/:beneficiaryId" element={<BeneficiaryDetailPage />} />
            <Route path="/beneficiaries" element={<BeneficiariesPage />} />
            <Route path="/rules" element={<RulesPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/verify-identity" element={<KycPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/help" element={<HelpPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
