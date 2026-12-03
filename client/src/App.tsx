import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';
import { ReportProvider } from './hooks/useReport';
import { Layout } from './components/Layout';
import { Loading } from './components/ui';
import { Login } from './pages/Login';
import { MfaSetup } from './pages/MfaSetup';
import { Assistants, Channels, Overview, RoutesInfoPage, TopRoutes, Variation, WeekSection } from './pages/Sections';
import { ImportPage } from './pages/ImportPage';
import { ConfigPage, HistoryPage, RecordsPage, UsersPage } from './pages/Admin';
import { AdminPanel } from './pages/AdminPanel';
import { EmailPage } from './pages/EmailPage';

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Login />;
  if (user.mfaSetupRequired) return <MfaSetup />;
  const has = (p: string) => user.permissions.includes(p as never);
  return (
    <ReportProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Overview />} />
          <Route path="semana-actual" element={<WeekSection which="current" />} />
          <Route path="semana-passada" element={<WeekSection which="last" />} />
          <Route path="semana-homologa" element={<WeekSection which="homologous" />} />
          <Route path="variacao" element={<Variation />} />
          <Route path="percursos" element={<RoutesInfoPage />} />
          <Route path="canais" element={<Channels />} />
          <Route path="assistentes" element={<Assistants />} />
          <Route path="top-rotas" element={<TopRoutes />} />
          <Route path="email" element={<EmailPage />} />
          {has('history.read') && <Route path="historico" element={<HistoryPage />} />}
          <Route path="registos" element={<RecordsPage />} />
          {has('import') && <Route path="importar" element={<ImportPage />} />}
          {has('settings.manage') && <Route path="configuracao" element={<ConfigPage />} />}
          {has('users.manage') && <Route path="utilizadores" element={<UsersPage />} />}
          {has('settings.manage') && <Route path="administracao" element={<AdminPanel />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </ReportProvider>
  );
}
