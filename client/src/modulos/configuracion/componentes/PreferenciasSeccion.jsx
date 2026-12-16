import React, { useState } from 'react';
import { AlignJustify, LayoutGrid, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { api } from '../../../api.js';

export default function PreferencesSection({ preferences, onPreferencesChange, notify }) {
  const [saving, setSaving] = useState(false);

  const updatePref = async (patch) => {
    const next = { ...preferences, ...patch };
    onPreferencesChange(next);
    setSaving(true);
    try {
      const res = await api.put('/api/auth/preferences', next);
      onPreferencesChange(res.preferences);
      notify('Preferencias personales guardadas.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="stack-md">
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><SlidersHorizontal size={17} /> Preferencias de Visualización</h2>
          {saving && <span className="badge badge-brand">Guardando...</span>}
        </div>
        <p className="text-sm text-muted" style={{ marginTop: 0, marginBottom: '18px' }}>
          Estas preferencias son personales de su cuenta y se recordarán automáticamente cada vez que inicie sesión.
        </p>

        <div className="stack-lg">
          <div>
            <div className="section-overline">Apariencia del sistema</div>
            <div className="preference-grid">
              <button
                type="button"
                className={`preference-card ${preferences.theme === 'light' ? 'active' : ''}`}
                onClick={() => updatePref({ theme: 'light' })}
                disabled={saving}
              >
                <div className="preference-icon">
                  <Sun size={19} />
                </div>
                <div>
                  <div className="text-strong">Tema Claro Institucional</div>
                  <div className="text-xs text-muted mt-1">
                    Superficies blancas limpias con acentos en verde institucional del Colegio Los Samanes.
                  </div>
                </div>
              </button>

              <button
                type="button"
                className={`preference-card ${preferences.theme === 'dark' ? 'active' : ''}`}
                onClick={() => updatePref({ theme: 'dark' })}
                disabled={saving}
              >
                <div className="preference-icon">
                  <Moon size={19} />
                </div>
                <div>
                  <div className="text-strong">Tema Oscuro Institucional</div>
                  <div className="text-xs text-muted mt-1">
                    Tonos verde bosque profundos que reducen el brillo en jornadas extensas de consulta.
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div>
            <div className="section-overline">Densidad de tablas y listados</div>
            <div className="preference-grid">
              <button
                type="button"
                className={`preference-card ${preferences.density === 'comfortable' ? 'active' : ''}`}
                onClick={() => updatePref({ density: 'comfortable' })}
                disabled={saving}
              >
                <div className="preference-icon">
                  <LayoutGrid size={19} />
                </div>
                <div>
                  <div className="text-strong">Vista Cómoda</div>
                  <div className="text-xs text-muted mt-1">
                    Espaciado estándar equilibrado para lectura cómoda en escritorio y tableta.
                  </div>
                </div>
              </button>

              <button
                type="button"
                className={`preference-card ${preferences.density === 'compact' ? 'active' : ''}`}
                onClick={() => updatePref({ density: 'compact' })}
                disabled={saving}
              >
                <div className="preference-icon">
                  <AlignJustify size={19} />
                </div>
                <div>
                  <div className="text-strong">Vista Compacta</div>
                  <div className="text-xs text-muted mt-1">
                    Filas más ajustadas para visualizar mayor cantidad de documentos y movimientos en pantalla.
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
