import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { api, getToken, setToken } from './api.js';
import Layout from './componentes/EstructuraPrincipal.jsx';
import LoadingState from './componentes/EstadoCarga.jsx';
import EmptyState from './componentes/EstadoVacio.jsx';
import LoginPage from './modulos/autenticacion/InicioSesionPagina.jsx';
import DashboardPage from './modulos/inicio/PanelGeneralPagina.jsx';
import DocumentsPage from './modulos/documental/DocumentosPagina.jsx';
import InventoryPage from './modulos/documental/InventarioPagina.jsx';
import LoansPage from './modulos/documental/PrestamosPagina.jsx';
import StaffLoanRequestPage from './modulos/documental/SolicitudPrestamoFuncionarioPagina.jsx';
import StudentsPage from './modulos/documental/EstudiantesPagina.jsx';
import DocumentSearchPage from './modulos/documental/BusquedaDocumentalPagina.jsx';
import AccountingPage from './modulos/contabilidad/ContabilidadPagina.jsx';
import HistoricalModulePage from './modulos/historicos/HistoricosPagina.jsx';
import ReportsPage from './modulos/reportes/ReportesPagina.jsx';
import AccessRequestsPage from './modulos/autenticacion/SolicitudesAccesoPagina.jsx';
import UsersManagementPage from './modulos/autenticacion/GestionUsuariosPagina.jsx';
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

const PAGE_REQUIRED_PERMISSION = {
  dashboard: 'panel:ver',
  documents: 'documental:gestionar',
  inventory: 'documental:gestionar',
  loans: 'prestamos:gestionar',
  'my-loans': 'prestamos:solicitar',
  students: 'estudiantes:consultar',
  'document-search': 'documental:gestionar',
  accounting: 'contabilidad:gestionar',
  historical: 'historicos:gestionar',
  'historical-movements': 'historicos:gestionar',
  reports: 'reportes:gestionar',
  'access-requests': 'sistema:admin',
  users: 'sistema:admin',
  settings: 'cuenta:propia',
  project: 'panel:ver'
};

function getEffectivePermissions(user) {
  if (!user) return [];
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions;
  }
  const role = String(user.role || '').trim().toLowerCase();
  if (role === 'archivista') {
    return [
      'sistema:admin',
      'panel:ver',
      'documental:gestionar',
      'contabilidad:gestionar',
      'historicos:gestionar',
      'reportes:gestionar',
      'estudiantes:consultar',
      'estudiantes:gestionar',
      'prestamos:solicitar',
      'prestamos:gestionar',
      'cuenta:propia'
    ];
  }
  if (['docente', 'coordinador', 'psicólogo', 'psicologo', 'rector', 'administrativo'].includes(role)) {
    return ['estudiantes:consultar', 'prestamos:solicitar', 'cuenta:propia'];
  }
  return [];
}

function hasPermission(user, perm) {
  if (!perm) return true;
  if (!user) return false;
  return getEffectivePermissions(user).includes(perm);
}

function getDefaultPageForUser(user) {
  return hasPermission(user, 'panel:ver') ? 'dashboard' : 'students';
}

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
        setActivePage(getDefaultPageForUser(res.user));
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
    setActivePage(getDefaultPageForUser(loggedUser));
    notify(`Bienvenido(a), ${loggedUser.full_name}.`);
  };

  const handleLogout = () => {
    setToken('');
    setUser(null);
    setActivePage('dashboard');
  };

  const handleNavigate = (page) => {
    const needed = PAGE_REQUIRED_PERMISSION[page];
    if (!hasPermission(user, needed)) {
      notify('Acceso denegado: su rol institucional no cuenta con permisos para este módulo.', 'error');
      return;
    }
    setActivePage(page);
  };

  const handleQuickSearch = (query) => {
    if (!hasPermission(user, 'documental:gestionar')) return;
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

  const pageAllowed = hasPermission(user, PAGE_REQUIRED_PERMISSION[activePage]);

  return (
    <>
      <Layout
        user={user}
        activePage={activePage}
        onNavigate={handleNavigate}
        onQuickSearch={handleQuickSearch}
        onLogout={handleLogout}
      >
        {!pageAllowed ? (
          <div className="card">
            <EmptyState
              icon={ShieldAlert}
              title="Acceso denegado"
              description="Su perfil institucional no cuenta con permisos para acceder a este módulo."
              action={
                <button type="button" className="btn btn-primary" onClick={() => setActivePage(getDefaultPageForUser(user))}>
                  Ir a mi módulo principal
                </button>
              }
            />
          </div>
        ) : (
          <>
            {activePage === 'dashboard' && <DashboardPage onNavigate={handleNavigate} />}

            {/* Módulo A: Gestión Documental */}
            {activePage === 'documents' && <DocumentsPage user={user} catalogs={catalogs} notify={notify} />}
            {activePage === 'inventory' && <InventoryPage catalogs={catalogs} notify={notify} />}
            {activePage === 'loans' && <LoansPage catalogs={catalogs} notify={notify} />}
            {activePage === 'my-loans' && <StaffLoanRequestPage user={user} notify={notify} />}
            {activePage === 'students' && <StudentsPage user={user} notify={notify} />}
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

            {/* Transversal: Reportes, Solicitudes, Usuarios, Configuración y Proyecto */}
            {activePage === 'reports' && <ReportsPage catalogs={catalogs} notify={notify} />}
            {activePage === 'access-requests' && <AccessRequestsPage catalogs={catalogs} notify={notify} />}
            {activePage === 'users' && <UsersManagementPage user={user} catalogs={catalogs} notify={notify} />}
            {activePage === 'settings' && (
              <SettingsPage
                user={user}
                catalogs={catalogs}
                onUserChange={setUser}
                preferences={preferences}
                onPreferencesChange={updatePreferences}
                notify={notify}
              />
            )}
            {activePage === 'project' && <ProjectInfoPage />}
          </>
        )}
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
