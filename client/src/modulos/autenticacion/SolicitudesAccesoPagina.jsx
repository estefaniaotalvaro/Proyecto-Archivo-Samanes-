import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Inbox,
  Search,
  ShieldCheck,
  UserCheck,
  XCircle
} from 'lucide-react';
import { api } from '../../api.js';
import Modal from '../../componentes/Modal.jsx';
import StatusBadge from '../../componentes/InsigniaEstado.jsx';
import EmptyState from '../../componentes/EstadoVacio.jsx';
import LoadingState from '../../componentes/EstadoCarga.jsx';

export default function SolicitudesAccesoPagina({ catalogs, notify }) {
  const [summary, setSummary] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ q: '', status: '' });

  // Modales
  const [detailReq, setDetailReq] = useState(null);
  const [approveTarget, setApproveTarget] = useState(null);
  const [registerInDirectory, setRegisterInDirectory] = useState(false);
  const [dependencyId, setDependencyId] = useState('');
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [processing, setProcessing] = useState(false);

  const loadRequests = async (active = filters) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (active.q.trim()) sp.set('q', active.q.trim());
      if (active.status) sp.set('status', active.status);
      const res = await api.get(`/api/access-requests?${sp.toString()}`);
      setSummary(res.summary || { total: 0, pending: 0, approved: 0, rejected: 0 });
      setRequests(res.requests || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const openApprove = (item) => {
    setActionError('');
    setRegisterInDirectory(false);
    setDependencyId('');
    setApproveTarget(item);
  };

  const openReject = (item) => {
    setActionError('');
    setRejectReason('');
    setRejectTarget(item);
  };

  const handleConfirmApprove = async (e) => {
    e.preventDefault();
    if (!approveTarget) return;
    setActionError('');
    setProcessing(true);
    try {
      const res = await api.post(`/api/access-requests/${approveTarget.id}/approve`, {
        register_in_directory: registerInDirectory,
        dependency_id: dependencyId || null
      });
      notify(res.message || 'Solicitud aprobada y usuario creado correctamente.');
      setApproveTarget(null);
      loadRequests();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setActionError('');
    if (rejectReason.trim().length < 5) {
      setActionError('Ingrese un motivo claro para rechazar la solicitud (mínimo 5 caracteres).');
      return;
    }
    setProcessing(true);
    try {
      const res = await api.post(`/api/access-requests/${rejectTarget.id}/reject`, {
        reason: rejectReason.trim()
      });
      notify(res.message || 'Solicitud rechazada correctamente.');
      setRejectTarget(null);
      loadRequests();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge badge-brand" style={{ marginBottom: '6px' }}>Exclusivo Archivista</span>
          <h1 className="page-title">Solicitudes de acceso</h1>
          <p className="page-subtitle">
            Revise, valide contra el directorio institucional y apruebe o rechace las solicitudes de cuenta enviadas por los funcionarios del Colegio Los Samanes.
          </p>
        </div>
      </div>

      {/* Indicadores de solicitudes */}
      <div
        className="grid-kpi"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}
      >
        <div className="kpi-card">
          <div className="kpi-content">
            <div className="kpi-label">Solicitudes Pendientes</div>
            <div className="kpi-value">{summary.pending}</div>
            <div className="kpi-meta">Esperando revisión de Archivista</div>
          </div>
          <div className="kpi-icon warning">
            <Clock size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-content">
            <div className="kpi-label">Solicitudes Aprobadas</div>
            <div className="kpi-value">{summary.approved}</div>
            <div className="kpi-meta">Cuentas creadas y habilitadas</div>
          </div>
          <div className="kpi-icon">
            <CheckCircle2 size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-content">
            <div className="kpi-label">Solicitudes Rechazadas</div>
            <div className="kpi-value">{summary.rejected}</div>
            <div className="kpi-meta">Solicitudes no autorizadas</div>
          </div>
          <div className="kpi-icon danger">
            <XCircle size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-content">
            <div className="kpi-label">Total Recibidas</div>
            <div className="kpi-value">{summary.total}</div>
            <div className="kpi-meta">Histórico de solicitudes</div>
          </div>
          <div className="kpi-icon slate">
            <Inbox size={20} />
          </div>
        </div>
      </div>

      {/* Filtros y buscador */}
      <div className="card card-filter">
        <div className="filter-bar compact">
          <div className="form-field" style={{ flex: '1 1 260px' }}>
            <label className="form-label">Buscar solicitante</label>
            <input
              className="input"
              placeholder="Nombre completo, identificación, correo o usuario..."
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
          <div className="form-field" style={{ minWidth: '170px' }}>
            <label className="form-label">Estado de la solicitud</label>
            <select
              className="select"
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            >
              <option value="">Todos los estados</option>
              <option value="Pendiente">Pendiente</option>
              <option value="Aprobada">Aprobada</option>
              <option value="Rechazada">Rechazada</option>
            </select>
          </div>
          <div className="actions-row">
            <button type="button" className="btn btn-primary" onClick={() => loadRequests(filters)}>
              <Search size={14} /> Filtrar
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                const cleared = { q: '', status: '' };
                setFilters(cleared);
                loadRequests(cleared);
              }}
            >
              Limpiar
            </button>
          </div>
        </div>
      </div>

      {/* Tabla principal de solicitudes */}
      <div className="card card-flush">
        {loading ? (
          <LoadingState message="Cargando solicitudes de acceso..." />
        ) : requests.length === 0 ? (
          <EmptyState
            compact
            icon={UserCheck}
            title="No hay solicitudes de acceso"
            description="Cuando los funcionarios del colegio envíen una solicitud de registro, aparecerá aquí para su verificación y aprobación."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Nombre Completo</th>
                  <th>Identificación</th>
                  <th>Correo Electrónico</th>
                  <th>Usuario Solicitado</th>
                  <th>Cargo Solicitado</th>
                  <th>Fecha de Solicitud</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => {
                  const check = r.institutional_check;
                  const verifiedMatch = check?.found && check?.active && check?.id_matches && check?.email_matches && check?.cargo_matches;
                  return (
                    <tr key={r.id}>
                      <td>
                        <div className="text-strong">{r.full_name}</div>
                        {r.phone && <small className="text-muted">Tel: {r.phone}</small>}
                      </td>
                      <td className="mono">{r.identification}</td>
                      <td className="text-sm">{r.email}</td>
                      <td className="mono text-strong">@{r.username}</td>
                      <td>
                        <StatusBadge status={r.requested_position} />
                        <div className="mt-1">
                          {verifiedMatch ? (
                            <span className="text-xs text-success" style={{ fontWeight: 600 }}>
                              Verificado en directorio
                            </span>
                          ) : check?.found ? (
                            <span className="text-xs text-danger" style={{ fontWeight: 600 }}>
                              Inconsistencia institucional
                            </span>
                          ) : (
                            <span className="text-xs text-muted">
                              Revisión manual
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="mono text-xs">{r.requested_at}</td>
                      <td>
                        <StatusBadge status={r.status} />
                      </td>
                      <td>
                        <div className="actions-row-nowrap">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            title="Ver detalles"
                            onClick={() => setDetailReq(r)}
                          >
                            <Eye size={13} /> Detalles
                          </button>
                          {r.status === 'Pendiente' && (
                            <>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                title="Aprobar solicitud"
                                onClick={() => openApprove(r)}
                              >
                                <CheckCircle2 size={13} /> Aprobar
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                title="Rechazar solicitud"
                                onClick={() => openReject(r)}
                              >
                                <XCircle size={13} /> Rechazar
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Ver detalles */}
      {detailReq && (
        <Modal
          open={true}
          title={`Detalle de Solicitud #${detailReq.id}`}
          onClose={() => setDetailReq(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setDetailReq(null)}>
                Cerrar
              </button>
              {detailReq.status === 'Pendiente' && (
                <>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => {
                      const target = detailReq;
                      setDetailReq(null);
                      openReject(target);
                    }}
                  >
                    <XCircle size={14} /> Rechazar
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      const target = detailReq;
                      setDetailReq(null);
                      openApprove(target);
                    }}
                  >
                    <CheckCircle2 size={14} /> Aprobar solicitud
                  </button>
                </>
              )}
            </>
          }
        >
          <div className="stack-md">
            <div className="account-grid">
              <div className="account-field">
                <span className="account-field-label">Nombre Completo</span>
                <span className="account-field-value">{detailReq.full_name}</span>
              </div>
              <div className="account-field">
                <span className="account-field-label">Número de Identificación</span>
                <span className="account-field-value mono">{detailReq.identification}</span>
              </div>
              <div className="account-field">
                <span className="account-field-label">Correo Institucional</span>
                <span className="account-field-value">{detailReq.email}</span>
              </div>
              <div className="account-field">
                <span className="account-field-label">Teléfono</span>
                <span className="account-field-value">{detailReq.phone || 'No registrado'}</span>
              </div>
              <div className="account-field">
                <span className="account-field-label">Usuario Solicitado</span>
                <span className="account-field-value mono">@{detailReq.username}</span>
              </div>
              <div className="account-field">
                <span className="account-field-label">Cargo Solicitado</span>
                <div className="mt-1"><StatusBadge status={detailReq.requested_position} /></div>
              </div>
              <div className="account-field">
                <span className="account-field-label">Fecha de Solicitud</span>
                <span className="account-field-value mono">{detailReq.requested_at}</span>
              </div>
              <div className="account-field">
                <span className="account-field-label">Estado Actual</span>
                <div className="mt-1"><StatusBadge status={detailReq.status} /></div>
              </div>
            </div>

            <div className="info-panel-brand">
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 700, marginBottom: '4px' }}>
                <ShieldCheck size={16} /> Validación contra el Directorio Institucional
              </div>
              <div className="text-sm">{detailReq.institutional_check?.message}</div>
              {detailReq.institutional_check?.official_cargo && (
                <div className="text-xs text-muted mt-1">
                  Cargo oficial registrado: <strong>{detailReq.institutional_check.official_cargo}</strong>
                  {detailReq.institutional_check.dependency_name ? ` • Dependencia: ${detailReq.institutional_check.dependency_name}` : ''}
                </div>
              )}
            </div>

            {detailReq.reviewed_at && (
              <div className="info-panel">
                <div><strong>Revisado por:</strong> {detailReq.reviewed_by || '—'}</div>
                <div><strong>Fecha de revisión:</strong> <span className="mono">{detailReq.reviewed_at}</span></div>
                {detailReq.rejection_reason && (
                  <div className="mt-1 text-danger">
                    <strong>Motivo del rechazo:</strong> {detailReq.rejection_reason}
                  </div>
                )}
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Modal: Aprobar solicitud */}
      {approveTarget && (
        <Modal
          open={true}
          title="Aprobar Solicitud de Acceso"
          onClose={() => setApproveTarget(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setApproveTarget(null)}>
                Cancelar
              </button>
              <button
                type="submit"
                form="approve-request-form"
                className="btn btn-primary"
                disabled={
                  processing ||
                  (approveTarget.institutional_check?.found &&
                    (!approveTarget.institutional_check?.active ||
                      !approveTarget.institutional_check?.id_matches ||
                      !approveTarget.institutional_check?.email_matches ||
                      !approveTarget.institutional_check?.cargo_matches)) ||
                  (!approveTarget.institutional_check?.found && !registerInDirectory)
                }
              >
                <CheckCircle2 size={14} /> {processing ? 'Creando usuario...' : 'Confirmar y crear usuario'}
              </button>
            </>
          }
        >
          {actionError && <div className="form-error">{actionError}</div>}

          <form id="approve-request-form" onSubmit={handleConfirmApprove} className="stack-md">
            <div className="info-panel">
              <div><strong>Solicitante:</strong> {approveTarget.full_name}</div>
              <div><strong>Identificación:</strong> <span className="mono">{approveTarget.identification}</span></div>
              <div><strong>Correo:</strong> {approveTarget.email}</div>
              <div><strong>Usuario a crear:</strong> <span className="mono">@{approveTarget.username}</span></div>
              <div><strong>Cargo y rol a asignar:</strong> <StatusBadge status={approveTarget.requested_position} /></div>
            </div>

            {approveTarget.institutional_check?.found ? (
              approveTarget.institutional_check.active &&
              approveTarget.institutional_check.id_matches &&
              approveTarget.institutional_check.email_matches &&
              approveTarget.institutional_check.cargo_matches ? (
                <div className="form-success" style={{ marginBottom: 0 }}>
                  <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                  <span>
                    Identificación, correo y cargo ({approveTarget.institutional_check.official_cargo}) verificados correctamente contra el directorio institucional. Al confirmar se creará el usuario definitivo con permisos de consulta de niños y solicitud de préstamos.
                  </span>
                </div>
              ) : (
                <div className="form-error" style={{ marginBottom: 0, display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    No es posible aprobar esta solicitud: {approveTarget.institutional_check.message}
                  </span>
                </div>
              )
            ) : (
              <div className="stack-sm">
                <div className="info-panel" style={{ borderLeft: '3px solid var(--warning-text)' }}>
                  <strong>Revisión manual requerida:</strong> esta persona aún no figura en el Directorio Institucional. Si ya verificó manualmente su vinculación con el Colegio Los Samanes, confirme su incorporación para poder aprobar y crear el usuario.
                </div>

                <label className="checkbox-option selected" style={{ padding: '10px 12px' }}>
                  <input
                    type="checkbox"
                    checked={registerInDirectory}
                    onChange={(e) => setRegisterInDirectory(e.target.checked)}
                  />
                  <span>
                    Confirmo que verifiqué la identidad y el cargo (<strong>{approveTarget.requested_position}</strong>) del funcionario y autorizo registrarlo en el Directorio Institucional.
                  </span>
                </label>

                {registerInDirectory && (
                  <div className="form-field">
                    <label className="form-label">Dependencia institucional (opcional)</label>
                    <select
                      className="select"
                      value={dependencyId}
                      onChange={(e) => setDependencyId(e.target.value)}
                    >
                      <option value="">Sin asignar</option>
                      {(catalogs?.dependencies || []).map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </form>
        </Modal>
      )}

      {/* Modal: Rechazar solicitud */}
      {rejectTarget && (
        <Modal
          open={true}
          title="Rechazar Solicitud de Acceso"
          onClose={() => setRejectTarget(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setRejectTarget(null)}>
                Cancelar
              </button>
              <button type="submit" form="reject-request-form" className="btn btn-danger" disabled={processing}>
                <XCircle size={14} /> {processing ? 'Rechazando...' : 'Confirmar rechazo'}
              </button>
            </>
          }
        >
          {actionError && <div className="form-error">{actionError}</div>}

          <form id="reject-request-form" onSubmit={handleConfirmReject} className="stack-md">
            <div className="info-panel">
              <div><strong>Solicitante:</strong> {rejectTarget.full_name} (<span className="mono">@{rejectTarget.username}</span>)</div>
              <div><strong>Cargo solicitado:</strong> {rejectTarget.requested_position}</div>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="reject-reason-input">
                Motivo del rechazo <span className="req">*</span>
              </label>
              <textarea
                id="reject-reason-input"
                className="textarea"
                placeholder="Ej. El cargo solicitado no corresponde al cargo institucional vigente o el solicitante no pertenece a la planta docente..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                required
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
