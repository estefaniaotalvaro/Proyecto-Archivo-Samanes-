import React, { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';
import Layout from './componentes/EstructuraPrincipal.jsx';
import LoadingState from './componentes/EstadoCarga.jsx';
import LoginPage from './modulos/autenticacion/InicioSesionPagina.jsx';
import DashboardPage from './modulos/inicio/PanelGeneralPagina.jsx';
import DocumentsPage from './modulos/documental/DocumentosPagina.jsx';
import InventoryPage from './modulos/documental/InventarioPagina.jsx';
import LoansPage from './modulos/documental/PrestamosPagina.jsx';
import StudentsPage from './modulos/documental/EstudiantesPagina.jsx';
import DocumentSearchPage from './modulos/documental/BusquedaDocumentalPagina.jsx';
import AccountingPage from './modulos/contabilidad/ContabilidadPagina.jsx';
import HistoricalModulePage from './modulos/historicos/HistoricosPagina.jsx';
import ReportsPage from './modulos/reportes/ReportesPagina.jsx';
import SettingsPage from './modulos/configuracion/ConfiguracionPagina.jsx';
import ProjectInfoPage from './modulos/institucional/ProyectoInfoPagina.jsx';

const EMPTY_CATALOGS = {
  dependencies: [],
  document_types: [],
  accounting_categories: [],
  classifications: { groups: [], accounting_subgroups: [], grades: [] }
};

const DEFAULT_PREFS = { theme: 'light', density: 'comfortable' };
const PREFS_STORAGE_KEY = 'samanes_archivo_prefs';

function loadCachedPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw);
    return {
      theme: p?.theme === 'dark' ? 'dark' : 'light',
      density: p?.density === 'compact' ? 'compact' : 'comfortable'
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function applyDocumentPreferences(prefs) {
  const root = document.documentElement;
  root.dataset.theme = prefs.theme === 'dark' ? 'dark' : 'light';
  root.dataset.density = prefs.density === 'compact' ? 'compact' : 'comfortable';
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [activePage, setActivePage] = useState('dashboard');
  const [catalogs, setCatalogs] = useState(EMPTY_CATALOGS);
  const [preferences, setPreferences] = useState(loadCachedPrefs);
  const [searchSeed, setSearchSeed] = useState('');
  const [toasts, setToasts] = useState([]);

  const updatePreferences = useCallback((nextPrefs) => {
    const normalized = {
      theme: nextPrefs?.theme === 'dark' ? 'dark' : 'light',
      density: nextPrefs?.density === 'compact' ? 'compact' : 'comfortable'
    };
    setPreferences(normalized);
    applyDocumentPreferences(normalized);
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  useEffect(() => {
    applyDocumentPreferences(preferences);
  }, [preferences]);

  const notify = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const loadCatalogs = useCallback(async () => {
    try {
      const data = await api.get('/api/catalogs/all');
      setCatalogs(data);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    const checkSession = async () => {
      if (!getToken()) {
        setAuthReady(true);
        return;
      }
      try {
        const res = await api.get('/api/auth/me');
        setUser(res.user);
        if (res.user?.preferences) {
          updatePreferences(res.user.preferences);
        }
        await loadCatalogs();
      } catch {
        setToken('');
        setUser(null);
      } finally {
        setAuthReady(true);
      }
    };
    checkSession();

    const onExpired = () => {
      setUser(null);
      notify('Su sesión ha expirado. Inicie sesión nuevamente.', 'error');
    };
    window.addEventListener('auth-expired', onExpired);
    return () => window.removeEventListener('auth-expired', onExpired);
  }, [loadCatalogs, notify, updatePreferences]);

  const handleLoginSuccess = async (loggedUser) => {
    setUser(loggedUser);
    if (loggedUser?.preferences) {
      updatePreferences(loggedUser.preferences);
    }
    await loadCatalogs();
    setActivePage('dashboard');
    notify(`Bienvenido(a), ${loggedUser.full_name}.`);
  };

  const handleLogout = () => {
    setToken('');
    setUser(null);
    setActivePage('dashboard');
  };

  const handleQuickSearch = (query) => {
    setSearchSeed(query);
    setActivePage('document-search');
  };

  if (!authReady) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <LoadingState message="Cargando Sistema de Información del Área de Archivo..." />
      </div>
    );
  }

  if (!user) {
    return <LoginPage onSuccess={handleLoginSuccess} />;
  }

  return (
    <>
      <Layout
        user={user}
        activePage={activePage}
        onNavigate={(page) => setActivePage(page)}
        onQuickSearch={handleQuickSearch}
        onLogout={handleLogout}
      >
        {activePage === 'dashboard' && <DashboardPage onNavigate={setActivePage} />}

        {/* Módulo A: Gestión Documental */}
        {activePage === 'documents' && <DocumentsPage user={user} catalogs={catalogs} notify={notify} />}
        {activePage === 'inventory' && <InventoryPage catalogs={catalogs} notify={notify} />}
        {activePage === 'loans' && <LoansPage catalogs={catalogs} notify={notify} />}
        {activePage === 'students' && <StudentsPage notify={notify} />}
        {activePage === 'document-search' && (
          <DocumentSearchPage catalogs={catalogs} initialQuery={searchSeed} notify={notify} />
        )}

        {/* Módulo B: Contabilidad */}
        {activePage === 'accounting' && (
          <AccountingPage
            user={user}
            catalogs={catalogs}
            onReloadCatalogs={loadCatalogs}
            notify={notify}
          />
        )}

        {/* Módulo C: Históricos y Trazabilidad */}
        {activePage === 'historical' && (
          <HistoricalModulePage key="hist-records" catalogs={catalogs} initialTab="records" notify={notify} />
        )}
        {activePage === 'historical-movements' && (
          <HistoricalModulePage key="hist-movements" catalogs={catalogs} initialTab="movements" notify={notify} />
        )}

        {/* Transversal: Reportes, Configuración y Proyecto */}
        {activePage === 'reports' && <ReportsPage catalogs={catalogs} notify={notify} />}
        {activePage === 'settings' && (
          <SettingsPage
            user={user}
            onUserChange={setUser}
            preferences={preferences}
            onPreferencesChange={updatePreferences}
            notify={notify}
          />
        )}
        {activePage === 'project' && <ProjectInfoPage />}
      </Layout>

      <div className="toast-container" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type === 'error' ? 'error' : ''}`}>
            {t.message}
          </div>
        ))}
      </div>
    </>
  );
}
