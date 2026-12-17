import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpenCheck,
  Calculator,
  FileCheck2,
  FolderKanban,
  GraduationCap,
  History,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { INSTITUTION } from '../constantes.js';

const LOGO_URL = '/logo-colegio-los-samanes.jpeg';

const ARCHIVISTA_NAV_GROUPS = [
  {
    label: 'Inicio',
    items: [
      { id: 'dashboard', label: 'Panel General', icon: LayoutDashboard, perm: 'panel:ver' }
    ]
  },
  {
    label: 'Gestión Documental',
    items: [
      { id: 'documents', label: 'Recepción y Entregas', icon: FileCheck2, perm: 'documental:gestionar' },
      { id: 'inventory', label: 'Inventario y Ubicación', icon: FolderKanban, perm: 'documental:gestionar' },
      { id: 'loans', label: 'Préstamos y Devoluciones', icon: ArrowLeftRight, perm: 'prestamos:gestionar' },
      { id: 'students', label: 'Vida Estudiantil (PDF)', icon: GraduationCap, perm: 'estudiantes:consultar' },
      { id: 'document-search', label: 'Búsqueda Documental', icon: Search, perm: 'documental:gestionar' }
    ]
  },
  {
    label: 'Contabilidad',
    items: [
      { id: 'accounting', label: 'Gestión Contable', icon: Calculator, perm: 'contabilidad:gestionar' }
    ]
  },
  {
    label: 'Históricos',
    items: [
      { id: 'historical', label: 'Registros Históricos', icon: BookOpenCheck, perm: 'historicos:gestionar' },
      { id: 'historical-movements', label: 'Historial de Movimientos', icon: History, perm: 'historicos:gestionar' }
    ]
  },
  {
    label: 'Reportes y Configuración',
    items: [
      { id: 'reports', label: 'Reportes y Estadísticas', icon: BarChart3, perm: 'reportes:gestionar' },
      { id: 'access-requests', label: 'Solicitudes de acceso', icon: UserCheck, perm: 'sistema:admin' },
      { id: 'users', label: 'Gestión de usuarios', icon: Users, perm: 'sistema:admin' },
      { id: 'settings', label: 'Configuración y Seguridad', icon: Settings, perm: 'cuenta:propia' },
      { id: 'project', label: 'Proyecto 2027', icon: Info, perm: 'panel:ver' }
    ]
  }
];

const STAFF_NAV_GROUPS = [
  {
    label: 'Módulos Autorizados',
    items: [
      { id: 'students', label: 'Consulta de Niños (PDF)', icon: GraduationCap, perm: 'estudiantes:consultar' },
      { id: 'my-loans', label: 'Préstamo de Carpetas', icon: ArrowLeftRight, perm: 'prestamos:solicitar' }
    ]
  },
  {
    label: 'Mi Cuenta',
    items: [
      { id: 'settings', label: 'Mi Cuenta y Seguridad', icon: Settings, perm: 'cuenta:propia' }
    ]
  }
];

export default function Layout({
  user,
  activePage,
  onNavigate,
  onQuickSearch,
  onLogout,
  children
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');

  const userPerms = useMemo(() => {
    if (Array.isArray(user?.permissions) && user.permissions.length > 0) {
      return new Set(user.permissions);
    }
    const role = String(user?.role || '').trim().toLowerCase();
    if (role === 'archivista') {
      return new Set([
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
      ]);
    }
    if (['docente', 'coordinador', 'psicólogo', 'psicologo', 'rector', 'administrativo'].includes(role)) {
      return new Set(['estudiantes:consultar', 'prestamos:solicitar', 'cuenta:propia']);
    }
    return new Set();
  }, [user]);
  const isArchivista = userPerms.has('sistema:admin');
  const canGlobalSearch = userPerms.has('documental:gestionar');

  const navGroups = useMemo(() => {
    const source = isArchivista ? ARCHIVISTA_NAV_GROUPS : STAFF_NAV_GROUPS;
    return source
      .map((group) => ({
        ...group,
        items: group.items.filter((it) => !it.perm || userPerms.has(it.perm))
      }))
      .filter((group) => group.items.length > 0);
  }, [isArchivista, userPerms]);

  const initials = (user?.full_name || 'US')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (canGlobalSearch && quickQuery.trim()) {
      onQuickSearch(quickQuery.trim());
    }
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="sidebar-brand-top">
            <div className="brand-logo-card">
              <img
                src={LOGO_URL}
                alt={`Logotipo ${INSTITUTION.name}`}
                className="brand-logo-img"
              />
            </div>
            <button
              type="button"
              className="sidebar-close-btn"
              onClick={() => setSidebarOpen(false)}
              aria-label="Cerrar menú"
            >
              <X size={18} />
            </button>
          </div>
          <div className="brand-area-bar">
            <span className="brand-subtitle">{INSTITUTION.area}</span>
            <span className="brand-year-pill">Vigencia 2027</span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Navegación principal">
          {navGroups.map((group) => (
            <div key={group.label} className="nav-group">
              <div className="nav-section-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`nav-item ${active ? 'active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      onNavigate(item.id);
                      setSidebarOpen(false);
                    }}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-pill">
            <div className="user-avatar">{initials}</div>
            <div style={{ minWidth: 0 }}>
              <div className="user-name">{user?.full_name}</div>
              <div className="user-role">{user?.role}</div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-sidebar-logout"
            onClick={onLogout}
          >
            <LogOut size={14} /> Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-toggle"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menú"
            >
              <Menu size={19} />
            </button>
            {canGlobalSearch ? (
              <form className="topbar-search" onSubmit={handleSearchSubmit}>
                <Search size={15} color="var(--text-400)" />
                <input
                  type="search"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="Buscar documento, persona, identificación o carpeta..."
                  aria-label="Búsqueda rápida documental"
                />
              </form>
            ) : (
              <div className="text-sm text-muted" style={{ fontWeight: 600 }}>
                {INSTITUTION.name} — Portal de Funcionarios
              </div>
            )}
          </div>
          <div className="topbar-right">
            <span className="topbar-chip topbar-chip-area hide-mobile">{INSTITUTION.area}</span>
            <span className="topbar-chip topbar-chip-role">
              <span className="topbar-chip-dot" aria-hidden="true" />
              {user?.role}
            </span>
          </div>
        </header>

        <main className="content-wrap">{children}</main>
      </div>
    </div>
  );
}
