import React, { useState } from 'react';
import { Info, ShieldCheck, SlidersHorizontal, User } from 'lucide-react';
import AccountSection from './componentes/MiCuentaSeccion.jsx';
import SecurityPasswordSection from './componentes/SeguridadContrasenaSeccion.jsx';
import PreferencesSection from './componentes/PreferenciasSeccion.jsx';
import SystemInfoSection from './componentes/InformacionSistemaSeccion.jsx';

export default function SettingsPage({ user, onUserChange, preferences, onPreferencesChange, notify }) {
  const [tab, setTab] = useState('account');

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge badge-brand" style={{ marginBottom: '6px' }}>Configuración y Seguridad</span>
          <h1 className="page-title">Configuración del Sistema</h1>
          <p className="page-subtitle">
            Consulte la información de su cuenta, actualice su contraseña de acceso de forma segura, personalice la apariencia y revise la información general de la aplicación.
          </p>
        </div>
      </div>

      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === 'account' ? 'active' : ''}`} onClick={() => setTab('account')}>
          <User size={15} /> Mi cuenta
        </button>
        <button type="button" className={`tab-btn ${tab === 'security' ? 'active' : ''}`} onClick={() => setTab('security')}>
          <ShieldCheck size={15} /> Seguridad y Contraseña
        </button>
        <button type="button" className={`tab-btn ${tab === 'preferences' ? 'active' : ''}`} onClick={() => setTab('preferences')}>
          <SlidersHorizontal size={15} /> Preferencias
        </button>
        <button type="button" className={`tab-btn ${tab === 'system' ? 'active' : ''}`} onClick={() => setTab('system')}>
          <Info size={15} /> Información del Sistema
        </button>
      </div>

      {tab === 'account' && <AccountSection user={user} onUserChange={onUserChange} notify={notify} />}
      {tab === 'security' && <SecurityPasswordSection notify={notify} />}
      {tab === 'preferences' && (
        <PreferencesSection
          preferences={preferences}
          onPreferencesChange={onPreferencesChange}
          notify={notify}
        />
      )}
      {tab === 'system' && <SystemInfoSection notify={notify} />}
    </div>
  );
}
