import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  BookOpenCheck,
  Box,
  Calculator,
  FileCheck2,
  Folder,
  GraduationCap,
  History
} from 'lucide-react';
import { api } from '../../api.js';
import StatusBadge from '../../componentes/InsigniaEstado.jsx';
import EmptyState from '../../componentes/EstadoVacio.jsx';
import LoadingState from '../../componentes/EstadoCarga.jsx';

export default function DashboardPage({ onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/reports/dashboard');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading || !data) {
    return (
      <div className="card">
        <LoadingState message="Cargando indicadores de gestión documental..." />
      </div>
    );
  }

  const { totals, boxCapacity, pendingLoans, recentMovements, byClassification, byAccountingCategory } = data;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Panel General – Área de Archivo</h1>
          <p className="page-subtitle">
            Seguimiento consolidado de entregas, inventario físico, préstamos pendientes y vida estudiantil.
          </p>
        </div>
        <div className="actions-row">
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('documents')}>
            <FileCheck2 size={15} /> Gestión Documental
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onNavigate('accounting')}>
            <Calculator size={15} /> Contabilidad
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onNavigate('historical')}>
            <BookOpenCheck size={15} /> Históricos
          </button>
        </div>
      </div>

      <div className="grid-kpi">
        <div className="kpi-card">
          <div className="kpi-content">
            <div className="kpi-label">Documentos Recibidos</div>
            <div className="kpi-value">{totals.received_documents}</div>
            <div className="kpi-meta">Entregas por dependencia</div>
          </div>
          <div className="kpi-icon">
            <FileCheck2 size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-content">
            <div className="kpi-label">Inventario Físico</div>
            <div className="kpi-value">{totals.folders}</div>
            <div className="kpi-meta">
              {totals.shelves} estantes • {totals.boxes} cajas • {totals.expedientes} exp.
            </div>
          </div>
          <div className="kpi-icon info">
            <Folder size={20} />
          </div>
        </div>

        <div className={`kpi-card ${totals.overdue_loans > 0 ? 'kpi-alert' : ''}`}>
          <div className="kpi-content">
            <div className="kpi-label">Préstamos Pendientes</div>
            <div className={`kpi-value ${totals.overdue_loans > 0 ? 'danger' : ''}`}>
              {totals.active_loans}
            </div>
            <div className="kpi-meta">
              {totals.overdue_loans > 0 ? `${totals.overdue_loans} vencido(s)` : `${totals.returned_loans} devueltos`}
            </div>
          </div>
          <div className={`kpi-icon ${totals.overdue_loans > 0 ? 'danger' : 'warning'}`}>
            {totals.overdue_loans > 0 ? <AlertTriangle size={20} /> : <ArrowLeftRight size={20} />}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-content">
            <div className="kpi-label">Niños / Vida Estudiantil</div>
            <div className="kpi-value">{totals.students}</div>
            <div className="kpi-meta">{totals.students_with_pdf} con PDF cargado</div>
          </div>
          <div className="kpi-icon leaf">
            <GraduationCap size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-content">
            <div className="kpi-label">Registros Históricos</div>
            <div className="kpi-value">{totals.historical_records}</div>
            <div className="kpi-meta">Archivo histórico institucional</div>
          </div>
          <div className="kpi-icon slate">
            <BookOpenCheck size={20} />
          </div>
        </div>
      </div>

      <div className="grid-2 mb-4">
        {/* RF18: Seguimiento de préstamos pendientes */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <span className="card-title-icon" aria-hidden="true">
                <ArrowLeftRight size={16} />
              </span>
              <span>Préstamos Pendientes y Alertas</span>
            </h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('loans')}>
              Gestionar préstamos
            </button>
          </div>
          {pendingLoans.length === 0 ? (
            <EmptyState
              compact
              icon={ArrowLeftRight}
              title="No hay préstamos pendientes"
              description="No hay carpetas ni expedientes pendientes de devolución en este momento."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Consecutivo</th>
                    <th>Responsable</th>
                    <th>Vence</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingLoans.map((l) => (
                    <tr key={l.id}>
                      <td className="mono text-strong">{l.consecutive}</td>
                      <td>
                        <div>{l.borrower_name}</div>
                        <small className="text-muted">{l.items_count} elemento(s)</small>
                      </td>
                      <td className="mono">{l.due_date}</td>
                      <td>
                        <StatusBadge status={l.status} overdue={l.is_overdue} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* RF11: Control de cantidades de carpetas por caja */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <span className="card-title-icon" aria-hidden="true">
                <Box size={16} />
              </span>
              <span>Ocupación de Cajas (Carpetas por Caja)</span>
            </h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('inventory')}>
              Ver estantes y cajas
            </button>
          </div>
          {boxCapacity.length === 0 ? (
            <EmptyState
              compact
              icon={Archive}
              title="No hay información de ocupación registrada"
              description="Registre los estantes y cajas del Área de Archivo para controlar la capacidad de carpetas."
              action={
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('inventory')}>
                  Ir a Inventario y Ubicación
                </button>
              }
            />
          ) : (
            <div className="stack-sm">
              {boxCapacity.map((b) => {
                const pct = Math.min(100, Math.round((b.folder_count / Math.max(1, b.max_folders)) * 100));
                const cls = pct >= 100 ? 'full' : pct >= 80 ? 'warn' : '';
                return (
                  <div key={b.id} className="capacity-row">
                    <div className="capacity-row-head">
                      <span className="mono text-strong">
                        Est. {b.shelf_code} › Caja {b.code}
                      </span>
                      <span className="text-muted">
                        <strong>{b.folder_count}</strong> / {b.max_folders} carpetas ({pct}%)
                      </span>
                    </div>
                    <div className="progress-track">
                      <div className={`progress-fill ${cls}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="grid-2">
        {/* RF07 & RF29 Breakdown */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <span className="card-title-icon" aria-hidden="true">
                <Folder size={16} />
              </span>
              <span>Clasificación y Contabilidad (RF07 / RF29)</span>
            </h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('accounting')}>
              Ir a Contabilidad
            </button>
          </div>
          <div className="grid-2" style={{ gap: '14px' }}>
            <div>
              <div className="section-overline">Carpetas por Clasificación</div>
              {byClassification.length === 0 ? (
                <div className="info-panel text-muted">No hay carpetas clasificadas registradas.</div>
              ) : (
                <div className="stack-xs">
                  {byClassification.map((c) => (
                    <div key={c.classification_group} className="list-row-item">
                      <span>{c.classification_group}</span>
                      <strong>{c.count}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="section-overline">Contabilidad por Categoría</div>
              {byAccountingCategory.length === 0 ? (
                <div className="info-panel text-muted">No hay categorías contables registradas.</div>
              ) : (
                <div className="stack-xs">
                  {byAccountingCategory.map((ac) => (
                    <div key={ac.code} className="list-row-item">
                      <span className="mono text-strong text-brand">{ac.code}</span>
                      <span className="text-xs text-muted">
                        {ac.folders_count} carp. • {ac.docs_count} ent.
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* RF19: Últimos movimientos documentales */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <span className="card-title-icon" aria-hidden="true">
                <History size={16} />
              </span>
              <span>Últimos Movimientos Documentales</span>
            </h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('historical-movements')}>
              Ver en Históricos
            </button>
          </div>
          {recentMovements.length === 0 ? (
            <EmptyState
              compact
              icon={History}
              title="No hay movimientos registrados"
              description="Cada entrega, ubicación, préstamo, devolución o carga de PDF quedará trazada aquí automáticamente."
            />
          ) : (
            <div className="stack-xs">
              {recentMovements.slice(0, 7).map((m) => (
                <div key={m.id} className="movement-feed-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '3px' }}>
                    <span className="badge badge-brand">{m.movement_type}</span>
                    <span className="mono text-xs text-muted">{m.movement_date}</span>
                  </div>
                  <div className="text-strong">
                    {m.entity_code ? <span className="mono">{m.entity_code} · </span> : null}
                    {m.entity_title}
                  </div>
                  <div className="text-xs text-muted">{m.details}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
