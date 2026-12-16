import React, { useEffect, useState } from 'react';
import { History, Search } from 'lucide-react';
import { api } from '../../../api.js';
import EmptyState from '../../../componentes/EstadoVacio.jsx';
import LoadingState from '../../../componentes/EstadoCarga.jsx';
import Pagination from '../../../componentes/Paginacion.jsx';

const ENTITY_LABELS = {
  received_document: 'Documento',
  folder: 'Carpeta',
  expediente: 'Expediente',
  loan: 'Préstamo',
  historical: 'Histórico',
  student: 'Estudiante',
  box: 'Caja',
  shelf: 'Estante'
};

export default function MovementsHistoryTab({ catalogs, notify, onCountChange }) {
  const [filters, setFilters] = useState({
    q: '',
    movement_type: '',
    entity_type: '',
    dependency_id: '',
    from_date: '',
    to_date: ''
  });
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  const loadMovements = async (params = filters) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => v && sp.set(k, v));
      const res = await api.get(`/api/historical/movements?${sp.toString()}`);
      setMovements(res.movements);
      setPage(1);
      onCountChange?.(res.movements.length);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMovements();
  }, []);

  return (
    <div>
      <div className="info-panel mb-3">
        <strong>Historial de Movimientos y Trazabilidad (RF19, RF23, RF26):</strong> bitácora de auditoría en solo lectura que registra automáticamente todas las recepciones, ubicaciones, novedades, préstamos, devoluciones, cargas de PDF y modificaciones realizadas en el sistema.
      </div>

      <div className="card card-filter">
        <div className="filter-bar compact">
          <div className="form-field" style={{ flex: '1 1 200px' }}>
            <label className="form-label">Buscar en bitácora</label>
            <input
              className="input"
              placeholder="Código, responsable, detalle o usuario..."
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
          <div className="form-field" style={{ minWidth: '155px' }}>
            <label className="form-label">Tipo de Movimiento</label>
            <select
              className="select"
              value={filters.movement_type}
              onChange={(e) => setFilters({ ...filters, movement_type: e.target.value })}
            >
              <option value="">Todos</option>
              <option value="Recepción">Recepción</option>
              <option value="Ubicación">Ubicación</option>
              <option value="Solicitud Préstamo">Solicitud Préstamo</option>
              <option value="Entrega Préstamo">Entrega Préstamo</option>
              <option value="Devolución">Devolución</option>
              <option value="Cancelación Préstamo">Cancelación Préstamo</option>
              <option value="Novedad">Novedad</option>
              <option value="Registro Histórico">Registro Histórico</option>
              <option value="Registro Estudiante">Registro Estudiante</option>
              <option value="Actualización Estudiante">Actualización Estudiante</option>
              <option value="Carga PDF">Carga PDF</option>
              <option value="Migración CSV">Migración CSV</option>
            </select>
          </div>
          <div className="form-field" style={{ minWidth: '135px' }}>
            <label className="form-label">Elemento</label>
            <select
              className="select"
              value={filters.entity_type}
              onChange={(e) => setFilters({ ...filters, entity_type: e.target.value })}
            >
              <option value="">Todos</option>
              {Object.entries(ENTITY_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>{lbl}</option>
              ))}
            </select>
          </div>
          <div className="form-field" style={{ minWidth: '155px' }}>
            <label className="form-label">Dependencia</label>
            <select
              className="select"
              value={filters.dependency_id}
              onChange={(e) => setFilters({ ...filters, dependency_id: e.target.value })}
            >
              <option value="">Todas</option>
              {catalogs.dependencies.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="form-field" style={{ width: '135px' }}>
            <label className="form-label">Desde</label>
            <input type="date" className="input" value={filters.from_date} onChange={(e) => setFilters({ ...filters, from_date: e.target.value })} />
          </div>
          <div className="form-field" style={{ width: '135px' }}>
            <label className="form-label">Hasta</label>
            <input type="date" className="input" value={filters.to_date} onChange={(e) => setFilters({ ...filters, to_date: e.target.value })} />
          </div>
          <div className="actions-row">
            <button type="button" className="btn btn-primary" onClick={() => loadMovements(filters)}>
              <Search size={14} /> Consultar
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                const cleared = { q: '', movement_type: '', entity_type: '', dependency_id: '', from_date: '', to_date: '' };
                setFilters(cleared);
                loadMovements(cleared);
              }}
            >
              Limpiar
            </button>
          </div>
        </div>
      </div>

      <div className="card card-flush">
        {loading ? (
          <LoadingState message="Cargando historial de movimientos..." />
        ) : movements.length === 0 ? (
          <EmptyState
            icon={History}
            title="No hay movimientos en el periodo consultado"
            description="El sistema registra automáticamente cada movimiento documental para garantizar la trazabilidad completa."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Movimiento / Tipo</th>
                    <th>Elemento / Código</th>
                    <th>Dependencia / Responsable</th>
                    <th>Detalle</th>
                    <th>Registrado por</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.slice((page - 1) * 20, page * 20).map((m) => (
                    <tr key={m.id}>
                      <td className="mono" style={{ whiteSpace: 'nowrap' }}>{m.movement_date}</td>
                      <td>
                        <span className="badge badge-brand">{m.movement_type}</span>
                        {m.note_type && (
                          <div className="mt-1">
                            <span className="badge badge-warning">{m.note_type}</span>
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          {ENTITY_LABELS[m.entity_type] && (
                            <span className="badge badge-neutral">{ENTITY_LABELS[m.entity_type]}</span>
                          )}
                          {m.entity_code && <span className="mono text-strong text-brand">{m.entity_code}</span>}
                        </div>
                        <div className="mt-1">{m.entity_title}</div>
                      </td>
                      <td>
                        <div>{m.dependency_name || '—'}</div>
                        {m.responsible_name && <small className="text-muted">{m.responsible_name}</small>}
                      </td>
                      <td className="text-sm">{m.details}</td>
                      <td className="text-xs text-muted">{m.user_name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination totalItems={movements.length} pageSize={20} currentPage={page} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
