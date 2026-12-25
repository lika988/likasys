import { Navigate, Routes, Route } from 'react-router-dom';
import InvoicesPage from './pages/invoices/InvoicesPage.jsx';
import InvoiceWorkspacePage from './pages/invoices/InvoiceWorkspacePage.jsx';
import InvoiceProfilePage from './pages/invoices/InvoiceProfilePage.jsx';
import { useAuth } from './auth.jsx';
import AppLayout from './components/AppLayout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ModulesPage from './pages/ModulesPage.jsx';
import ModulePage from './pages/ModulePage.jsx';
import NetworkPage from './pages/NetworkPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import ClientsPage from './pages/clients/ClientsPage.jsx';
import ClientFormPage from './pages/clients/ClientFormPage.jsx';
import ClientProfilePage from './pages/clients/ClientProfilePage.jsx';
import InventoryPage from './pages/inventory/InventoryPage.jsx';
import OffersPage from './pages/offers/OffersPage.jsx';
import OfferFormPage from './pages/offers/OfferFormPage.jsx';
import OfferProfilePage from './pages/offers/OfferProfilePage.jsx';
import ProductsPage from './pages/inventory/ProductsPage.jsx';
import ProductFormPage from './pages/inventory/ProductFormPage.jsx';
import ProductProfilePage from './pages/inventory/ProductProfilePage.jsx';
import CategoriesPage from './pages/inventory/CategoriesPage.jsx';
import ServicePage from './pages/service/ServicePage.jsx';
import ServiceProfilePage from './pages/service/ServiceProfilePage.jsx';
import ReturnsPage from './pages/returns/ReturnsPage.jsx';
import StaffPage from './pages/staff/StaffPage.jsx';
import StaffProfilePage from './pages/staff/StaffProfilePage.jsx';
import ExpensesPage from './pages/expenses/ExpensesPage.jsx';
import CalendarPage from './pages/calendar/CalendarPage.jsx';
import PublicInvoicePage from './pages/PublicInvoicePage.jsx';
import PublicClientPage from './pages/PublicClientPage.jsx';
import PublicOfferPage from './pages/PublicOfferPage.jsx';
import ReportsPage from './pages/reports/ReportsPage.jsx';
import SuppliersPage from './pages/suppliers/SuppliersPage.jsx';
import SupplierProfilePage from './pages/suppliers/SupplierProfilePage.jsx';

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
  );
}
