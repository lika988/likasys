import { Navigate, Routes, Route } from 'react-router-dom';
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
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
