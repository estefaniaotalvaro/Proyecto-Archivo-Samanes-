import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  CheckSquare,
  Folder,
  Search,
  Send,
  Square
} from 'lucide-react';
import { api } from '../../api.js';
import { todayIso } from '../../constantes.js';
import Modal from '../../componentes/Modal.jsx';
import StatusBadge from '../../componentes/InsigniaEstado.jsx';
import LocationBadge from '../../componentes/InsigniaUbicacion.jsx';
import EmptyState from '../../componentes/EstadoVacio.jsx';
import LoadingState from '../../componentes/EstadoCarga.jsx';

export default function SolicitudPrestamoFuncionarioPagina({ user, notify }) {
  const [tab, setTab] = useState('folders');
  const [folders, setFolders] = useState([]);
  const [myLoans, setMyLoans] = useState([]);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({ q: '', status: '' });
  const [selectedFolderIds, setSelectedFolderIds] = useState([]);
  const [requestModal, setRequestModal] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reqForm, setReqForm] = useState({
    due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    purpose: '',
    observations: ''
  });

  const loadData = async (activeFilters = filters) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (activeFilters.q.trim()) sp.set('q', activeFilters.q.trim());
      if (activeFilters.status) sp.set('status', activeFilters.status);

      const [fRes, lRes] = await Promise.all([
        api.get(`/api/loans/available-folders?${sp.toString()}`),
        api.get('/api/loans/my-loans')
      ]);
      setFolders(fRes.folders || []);
      setMyLoans(lRes.loans || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleFolder = (folder) => {
    if (folder.status !== 'Disponible') return;
    setSelectedFolderIds((prev) =>
      prev.includes(folder.id) ? prev.filter((id) => id !== folder.id) : [...prev, folder.id]
    );
  };

  const openRequestModal = () => {
    setFormError('');
    setReqForm({
      due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      purpose: '',
      observations: ''
    });
    setRequestModal(true);
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!selectedFolderIds.length) {
      setFormError('Seleccione al menos una carpeta disponible.');
      return;
    }
    if (!reqForm.due_date || reqForm.due_date < todayIso()) {
      setFormError('Seleccione una fecha estimada de devolución igual o posterior a hoy.');
      return;
    }
    if (!reqForm.purpose.trim()) {
      setFormError('Indique el motivo de la solicitud de préstamo.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/api/loans/request', {
        folder_ids: selectedFolderIds,
        due_date: reqForm.due_date,
        purpose: reqForm.purpose.trim(),
        observations: reqForm.observations.trim()
      });
      notify(res.message || 'Solicitud de préstamo enviada correctamente.');
      setSelectedFolderIds([]);
      setRequestModal(false);
      setTab('my-loans');
      loadData();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const selectedFoldersList = folders.filter((f) => selectedFolderIds.includes(f.id));
  const pendingCount = myLoans.filter((l) => l.status === 'Solicitado' || l.status === 'En préstamo').length;

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge badge-brand" style={{ marginBottom: '6px' }}>
            Perfil Institucional • {user?.role}
          </span>
          <h1 className="page-title">Préstamo de Carpetas</h1>
          <p className="page-subtitle">
            Consulte la disponibilidad de carpetas del archivo institucional, solicite préstamos y haga seguimiento al estado de sus solicitudes.
          </p>
        </div>
        <div className="actions-row">
          <button
            type="button"
            className="btn btn-primary"
            disabled={selectedFolderIds.length === 0}
            onClick={openRequestModal}
          >
            <Send size={15} /> Solicitar préstamo ({selectedFolderIds.length})
          </button>
        </div>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${tab === 'folders' ? 'active' : ''}`}
          onClick={() => setTab('folders')}
        >
          <Folder size={15} /> Disponibilidad de Carpetas ({folders.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'my-loans' ? 'active' : ''}`}
          onClick={() => setTab('my-loans')}
        >
          <ArrowLeftRight size={15} /> Mis Solicitudes y Préstamos ({myLoans.length})
          {pendingCount > 0 && <span className="badge badge-warning" style={{ marginLeft: '4px' }}>{pendingCount} activo(s)</span>}
        </button>
      </div>

      {tab === 'folders' && (
        <>
          <div className="card card-filter">
            <div className="filter-bar compact">
              <div className="form-field" style={{ flex: '1 1 240px' }}>
                <label className="form-label">Buscar carpeta</label>
                <input
                  className="input"
                  placeholder="Código, nombre, dependencia o clasificación..."
                  value={filters.q}
                  onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                />
              </div>
              <div className="form-field" style={{ minWidth: '170px' }}>
                <label className="form-label">Disponibilidad</label>
                <select
                  className="select"
                  value={filters.status}
                  onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                >
                  <option value="">Todos los estados</option>
                  <option value="Disponible">Disponible</option>
                  <option value="En préstamo">En préstamo</option>
                  <option value="En revisión">En revisión</option>
                  <option value="Archivada">Archivada</option>
                </select>
              </div>
              <div className="actions-row">
                <button type="button" className="btn btn-primary" onClick={() => loadData(filters)}>
                  <Search size={14} /> Filtrar
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    const cleared = { q: '', status: '' };
                    setFilters(cleared);
                    loadData(cleared);
                  }}
                >
                  Limpiar
                </button>
              </div>
            </div>
          </div>

          <div className="card card-flush">
            {loading ? (
              <LoadingState message="Consultando disponibilidad de carpetas..." />
            ) : folders.length === 0 ? (
              <EmptyState
                compact
                icon={Folder}
                title="No se encontraron carpetas registradas"
                description="No hay carpetas que coincidan con los filtros seleccionados en este momento."
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th style={{ width: '48px' }}>Sel.</th>
                      <th>Código y Nombre</th>
                      <th>Dependencia / Clasificación</th>
                      <th>Ubicación Física</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {folders.map((f) => {
                      const available = f.status === 'Disponible';
                      const checked = selectedFolderIds.includes(f.id);
                      return (
                        <tr
                          key={f.id}
                          onClick={() => available && toggleFolder(f)}
                          style={{ cursor: available ? 'pointer' : 'default' }}
                        >
                          <td>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={!available}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFolder(f);
                              }}
                              aria-label={checked ? 'Quitar selección' : 'Seleccionar carpeta'}
                            >
                              {checked ? (
                                <CheckSquare size={17} color="var(--brand-800)" />
                              ) : (
                                <Square size={17} color={available ? 'var(--text-500)' : 'var(--border-strong)'} />
                              )}
                            </button>
                          </td>
                          <td>
                            <div className="mono text-strong">{f.code}</div>
                            <div>{f.name}</div>
                            <small className="text-muted">{f.document_type_name} • Año {f.year}</small>
                          </td>
                          <td>
                            <div>{f.dependency_name}</div>
                            <small className="text-muted">
                              {f.classification_group}{f.classification_sub ? ` · ${f.classification_sub}` : ''}
                            </small>
                          </td>
                          <td>
                            <LocationBadge shelf={f.shelf_code} box={f.box_code} />
                          </td>
                          <td>
                            <StatusBadge status={f.status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'my-loans' && (
        <div className="card card-flush">
          {loading ? (
            <LoadingState message="Cargando historial de sus solicitudes..." />
          ) : myLoans.length === 0 ? (
            <EmptyState
              compact
              icon={ArrowLeftRight}
              title="Aún no ha realizado solicitudes de préstamo"
              description="Seleccione una o más carpetas disponibles en la pestaña anterior para enviar una solicitud al Área de Archivo."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Consecutivo</th>
                    <th>Carpetas Solicitadas</th>
                    <th>Fechas</th>
                    <th>Motivo</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {myLoans.map((l) => (
                    <tr key={l.id}>
                      <td className="mono text-strong">{l.consecutive}</td>
                      <td>
                        <div className="stack-xs">
                          {(l.items || []).map((it) => (
                            <span key={it.id} className="badge badge-neutral">
                              {it.item_label}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="text-sm">
                        <div><strong>Solicitud:</strong> <span className="mono">{l.request_date}</span></div>
                        {l.delivery_date && <div><strong>Entrega:</strong> <span className="mono">{l.delivery_date}</span></div>}
                        <div><strong>Devolución est.:</strong> <span className="mono">{l.due_date}</span></div>
                        {l.return_date && <div><strong>Devuelto el:</strong> <span className="mono">{l.return_date}</span></div>}
                      </td>
                      <td className="text-sm">
                        <div>{l.purpose || '—'}</div>
                        {l.return_observations && (
                          <small className="text-muted">Obs. devolución: {l.return_observations}</small>
                        )}
                      </td>
                      <td>
                        <StatusBadge status={l.status} overdue={l.is_overdue} />
                        {l.is_overdue && (
                          <div className="text-xs text-danger mt-1">
                            {l.days_overdue} día(s) de retraso
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {requestModal && (
        <Modal
          open={true}
          title="Solicitar Préstamo de Carpetas"
          onClose={() => setRequestModal(false)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setRequestModal(false)}>
                Cancelar
              </button>
              <button type="submit" form="staff-loan-form" className="btn btn-primary" disabled={submitting}>
                <Send size={14} /> {submitting ? 'Enviando solicitud...' : 'Confirmar solicitud'}
              </button>
            </>
          }
        >
          {formError && <div className="form-error">{formError}</div>}

          <div className="info-panel-brand mb-3">
            <strong>Carpetas seleccionadas ({selectedFoldersList.length}):</strong>
            <div className="stack-xs mt-2">
              {selectedFoldersList.map((f) => (
                <div key={f.id} className="text-sm">
                  <span className="mono text-strong">{f.code}</span> — {f.name}
                </div>
              ))}
            </div>
          </div>

          <form id="staff-loan-form" onSubmit={handleSubmitRequest} className="stack-md">
            <div className="form-field">
              <label className="form-label" htmlFor="req-due-date">
                <Calendar size={13} style={{ verticalAlign: '-2px' }} /> Fecha estimada de devolución <span className="req">*</span>
              </label>
              <input
                id="req-due-date"
                type="date"
                className="input"
                min={todayIso()}
                value={reqForm.due_date}
                onChange={(e) => setReqForm({ ...reqForm, due_date: e.target.value })}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="req-purpose">
                Motivo de la solicitud <span className="req">*</span>
              </label>
              <input
                id="req-purpose"
                className="input"
                placeholder="Ej. Revisión académica de seguimiento estudiantil"
                value={reqForm.purpose}
                onChange={(e) => setReqForm({ ...reqForm, purpose: e.target.value })}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="req-obs">
                Observaciones adicionales
              </label>
              <textarea
                id="req-obs"
                className="textarea"
                placeholder="Información complementaria para el Área de Archivo (opcional)..."
                value={reqForm.observations}
                onChange={(e) => setReqForm({ ...reqForm, observations: e.target.value })}
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
