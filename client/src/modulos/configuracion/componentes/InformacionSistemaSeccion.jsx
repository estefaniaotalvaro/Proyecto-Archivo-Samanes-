import React, { useEffect, useState } from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import { api } from '../../../api.js';
import LoadingState from '../../../componentes/EstadoCarga.jsx';

const LOGO_URL = '/logo-colegio-los-samanes.jpeg';

export default function SystemInfoSection({ notify }) {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.get('/api/auth/system-info');
        setInfo(res.system);
      } catch (err) {
        notify(err.message, 'error');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [notify]);

  if (loading || !info) {
    return (
      <div className="card">
        <LoadingState message="Cargando información del sistema..." />
      </div>
    );
  }

  return (
    <div className="stack-md">
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><Info size={17} /> Acerca de la Aplicación</h2>
          <span className="badge badge-leaf mono">Versión {info.version}</span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '18px', marginBottom: '18px' }}>
          <div className="settings-logo-box">
            <img src={LOGO_URL} alt={`Logotipo ${info.institution}`} className="settings-logo-img" />
          </div>
          <div style={{ minWidth: '240px', flex: 1 }}>
            <h3 style={{ margin: '0 0 4px', fontSize: '17px', fontWeight: 800 }}>{info.name}</h3>
            <div className="text-sm text-muted">
              {info.institution} • {info.area}
            </div>
          </div>
        </div>

        <div className="info-panel mb-3">
          <div className="section-overline">Propósito del sistema</div>
          <p style={{ margin: 0, lineHeight: 1.65 }}>{info.purpose}</p>
        </div>

        <div>
          <div className="section-overline">Funcionamiento general</div>
          <div className="stack-xs">
            {(info.guidelines || []).map((g, idx) => (
              <div key={idx} className="list-row-item" style={{ justifyContent: 'flex-start' }}>
                <CheckCircle2 size={15} color="var(--brand-700)" style={{ flexShrink: 0 }} />
                <span>{g}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
