import React, { useState } from 'react';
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
  X
} from 'lucide-react';
import { INSTITUTION } from '../constantes.js';

const LOGO_URL = '/logo-colegio-los-samanes.jpeg';

const NAV_GROUPS = [
  {
    label: 'Inicio',
    items: [
      { id: 'dashboard', label: 'Panel General', icon: LayoutDashboard }
    ]
  },
  {
    label: 'Gestión Documental',
    items: [
      { id: 'documents', label: 'Recepción y Entregas', icon: FileCheck2 },
      { id: 'inventory', label: 'Inventario y Ubicación', icon: FolderKanban },
      { id: 'loans', label: 'Préstamos y Devoluciones', icon: ArrowLeftRight },
      { id: 'students', label: 'Vida Estudiantil (PDF)', icon: GraduationCap },
      { id: 'document-search', label: 'Búsqueda Documental', icon: Search }
    ]
  },
  {
    label: 'Contabilidad',
    items: [
      { id: 'accounting', label: 'Gestión Contable', icon: Calculator }
    ]
  },
  {
    label: 'Históricos',
    items: [
      { id: 'historical', label: 'Registros Históricos', icon: BookOpenCheck },
      { id: 'historical-movements', label: 'Historial de Movimientos', icon: History }
    ]
  },
  {
    label: 'Reportes y Configuración',
    items: [
      { id: 'reports', label: 'Reportes y Estadísticas', icon: BarChart3 },
      { id: 'settings', label: 'Configuración y Seguridad', icon: Settings },
      { id: 'project', label: 'Proyecto 2027', icon: Info }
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

  const initials = (user?.full_name || 'US')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (quickQuery.trim()) {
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
          {NAV_GROUPS.map((group) => (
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
