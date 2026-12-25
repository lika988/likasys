import { lazy, Suspense } from 'react';
import { Navigate, Routes, Route } from 'react-router-dom';
const InvoicesPage = lazy(() => import('./pages/invoices/InvoicesPage.jsx'));
const InvoiceWorkspacePage = lazy(() => import('./pages/invoices/InvoiceWorkspacePage.jsx'));
const InvoiceProfilePage = lazy(() => import('./pages/invoices/InvoiceProfilePage.jsx'));
import { useAuth } from './auth.jsx';
import AppLayout from './components/AppLayout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
const ModulesPage = lazy(() => import('./pages/ModulesPage.jsx'));
const ModulePage = lazy(() => import('./pages/ModulePage.jsx'));
const NetworkPage = lazy(() => import('./pages/NetworkPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));
const ClientsPage = lazy(() => import('./pages/clients/ClientsPage.jsx'));
const ClientFormPage = lazy(() => import('./pages/clients/ClientFormPage.jsx'));
const ClientProfilePage = lazy(() => import('./pages/clients/ClientProfilePage.jsx'));
const InventoryPage = lazy(() => import('./pages/inventory/InventoryPage.jsx'));
const OffersPage = lazy(() => import('./pages/offers/OffersPage.jsx'));
const OfferFormPage = lazy(() => import('./pages/offers/OfferFormPage.jsx'));
const OfferProfilePage = lazy(() => import('./pages/offers/OfferProfilePage.jsx'));
const ProductsPage = lazy(() => import('./pages/inventory/ProductsPage.jsx'));
const ProductFormPage = lazy(() => import('./pages/inventory/ProductFormPage.jsx'));
const ProductProfilePage = lazy(() => import('./pages/inventory/ProductProfilePage.jsx'));
const CategoriesPage = lazy(() => import('./pages/inventory/CategoriesPage.jsx'));
const ServicePage = lazy(() => import('./pages/service/ServicePage.jsx'));
const ServiceProfilePage = lazy(() => import('./pages/service/ServiceProfilePage.jsx'));
const ReturnsPage = lazy(() => import('./pages/returns/ReturnsPage.jsx'));
const StaffPage = lazy(() => import('./pages/staff/StaffPage.jsx'));
const StaffProfilePage = lazy(() => import('./pages/staff/StaffProfilePage.jsx'));
const ExpensesPage = lazy(() => import('./pages/expenses/ExpensesPage.jsx'));
const CalendarPage = lazy(() => import('./pages/calendar/CalendarPage.jsx'));
const PublicInvoicePage = lazy(() => import('./pages/PublicInvoicePage.jsx'));
const PublicClientPage = lazy(() => import('./pages/PublicClientPage.jsx'));
const PublicOfferPage = lazy(() => import('./pages/PublicOfferPage.jsx'));
const ReportsPage = lazy(() => import('./pages/reports/ReportsPage.jsx'));
const SuppliersPage = lazy(() => import('./pages/suppliers/SuppliersPage.jsx'));
const SupplierProfilePage = lazy(() => import('./pages/suppliers/SupplierProfilePage.jsx'));

function PageLoader() {
  return (
    <div className="grid place-items-center py-24">
      <div className="h-7 w-7 rounded-full border-2 border-slate-200 border-t-indigo-600 animate-spin" />
    </div>
  );
}

function Splash() {
  return (
    <div className="min-h-screen grid place-items-center bg-slate-950">
      <div className="flex flex-col items-center gap-4 animate-pulse">
        <img src="/logo.png" alt="LIKAsys" className="w-16 h-16 rounded-2xl" />
        <span className="text-slate-400 text-sm">Duke hapur LIKAsys…</span>
      </div>
    </div>
  );
}

export default function App() {
  const { user, loading } = useAuth();

  if (loading) return <Splash />;

  return (
    <Suspense fallback={<PageLoader />}>
    <Routes>
      <Route
        path="/login"
        element={user ? <Navigate to="/" replace /> : <LoginPage />}
      />
      {/* Portali publik i faturës (QR) — jashtë layout-ut të hyrjes */}
      <Route path="/p/invoice/:token" element={<PublicInvoicePage />} />
      {/* Portali publik i klientit (QR) — faturat, borxhet, kthimet */}
      <Route path="/p/client/:token" element={<PublicClientPage />} />
      <Route path="/p/offer/:token" element={<PublicOfferPage />} />
      <Route element={user ? <AppLayout /> : <Navigate to="/login" replace />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/modules" element={<ModulesPage />} />
        <Route path="/modules/:slug" element={<ModulePage />} />
        <Route path="/network" element={<NetworkPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/clients" element={<ClientsPage />} />
        <Route path="/clients/new" element={<ClientFormPage />} />
        <Route path="/clients/:id" element={<ClientProfilePage />} />
        <Route path="/clients/:id/edit" element={<ClientFormPage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route path="/inventory/products" element={<ProductsPage />} />
        <Route path="/inventory/products/new" element={<ProductFormPage />} />
        <Route path="/inventory/products/:id" element={<ProductProfilePage />} />
        <Route path="/inventory/products/:id/edit" element={<ProductFormPage />} />
        <Route path="/inventory/categories" element={<CategoriesPage />} />
        <Route path="/suppliers" element={<SuppliersPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/suppliers/:id" element={<SupplierProfilePage />} />
        <Route path="/offers" element={<OffersPage />} />
        <Route path="/offers/new" element={<OfferFormPage />} />
        <Route path="/offers/:id" element={<OfferProfilePage />} />
        <Route path="/offers/:id/edit" element={<OfferFormPage />} />
        <Route path="/invoices" element={<InvoicesPage />} />
        <Route path="/invoices/new" element={<InvoiceWorkspacePage />} />
        <Route path="/invoices/:id" element={<InvoiceProfilePage />} />
        <Route path="/service" element={<ServicePage />} />
        <Route path="/service/:id" element={<ServiceProfilePage />} />
        <Route path="/returns" element={<ReturnsPage />} />
        <Route path="/staff" element={<StaffPage />} />
        <Route path="/staff/:id" element={<StaffProfilePage />} />
        <Route path="/expenses" element={<ExpensesPage />} />
        <Route path="/calendar" element={<CalendarPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}
