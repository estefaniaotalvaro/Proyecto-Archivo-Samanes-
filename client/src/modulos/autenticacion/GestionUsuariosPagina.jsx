import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Edit2,
  History,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users
} from 'lucide-react';
import { api } from '../../api.js';
import Modal from '../../componentes/Modal.jsx';
import StatusBadge from '../../componentes/InsigniaEstado.jsx';
import LoadingState from '../../componentes/EstadoCarga.jsx';
import EmptyState from '../../componentes/EstadoVacio.jsx';

const ALL_POSITIONS = ['Archivista', 'Docente', 'Coordinador', 'Psicólogo', 'Rector', 'Administrativo'];
const STAFF_POSITIONS = ['Docente', 'Coordinador', 'Psicólogo', 'Rector', 'Administrativo'];

const EMPTY_STAFF = {
  full_name: '',
  identification: '',
  institutional_email: '',
  phone: '',
  position: 'Docente',
  dependency_id: ''
};

export default function GestionUsuariosPagina({ user, catalogs, notify }) {
  const [tab, setTab] = useState('users');
  const [loading, setLoading] = useState(true);

  // Usuarios aprobados
  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState({ total_approved: 0, active: 0, inactive: 0, pending: 0 });
  const [filters, setFilters] = useState({ q: '', position: '', status: '' });

  // Directorio institucional
  const [staff, setStaff] = useState([]);
  const [staffModal, setStaffModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [staffForm, setStaffForm] = useState(EMPTY_STAFF);

  // Historial administrativo
  const [history, setHistory] = useState([]);
  const [historyActionFilter, setHistoryActionFilter] = useState('');

  // Modales de confirmación para Inactivar / Activar
  const [inactivateTarget, setInactivateTarget] = useState(null);
  const [inactivateReason, setInactivateReason] = useState('');
  const [activateTarget, setActivateTarget] = useState(null);
  const [activateReason, setActivateReason] = useState('');
  const [modalError, setModalError] = useState('');
  const [processing, setProcessing] = useState(false);

  const loadAll = async (activeFilters = filters, activeHistAction = historyActionFilter) => {
    setLoading(true);
    try {
      const uSp = new URLSearchParams({ approved_only: '1' });
      if (activeFilters.q.trim()) uSp.set('q', activeFilters.q.trim());
      if (activeFilters.position) uSp.set('position', activeFilters.position);
      if (activeFilters.status) uSp.set('status', activeFilters.status);

      const hSp = new URLSearchParams();
      if (activeHistAction) hSp.set('action', activeHistAction);

      const [uRes, sRes, hRes] = await Promise.all([
        api.get(`/api/auth/users?${uSp.toString()}`),
        api.get('/api/auth/staff'),
        api.get(`/api/auth/users/history?${hSp.toString()}`)
      ]);
      setUsers(uRes.users || []);
      setSummary(uRes.summary || { total_approved: 0, active: 0, inactive: 0, pending: 0 });
      setStaff(sRes.staff || []);
      setHistory(hRes.history || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleConfirmInactivate = async (e) => {
    e.preventDefault();
    if (!inactivateTarget) return;
    setModalError('');
    if (inactivateReason.trim().length < 5) {
      setModalError('Debe indicar el motivo de la inactivación (mínimo 5 caracteres).');
      return;
    }
    setProcessing(true);
    try {
      const res = await api.post(`/api/auth/users/${inactivateTarget.id}/inactivate`, {
        reason: inactivateReason.trim()
      });
      notify(res.message || 'Usuario inactivado correctamente.');
      setInactivateTarget(null);
      setInactivateReason('');
      loadAll();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmActivate = async (e) => {
    e.preventDefault();
    if (!activateTarget) return;
    setModalError('');
    setProcessing(true);
    try {
      const res = await api.post(`/api/auth/users/${activateTarget.id}/activate`, {
        reason: activateReason.trim()
      });
      notify(res.message || 'Usuario activado correctamente.');
      setActivateTarget(null);
      setActivateReason('');
      loadAll();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const openCreateStaff = () => {
    setEditingStaff(null);
    setModalError('');
    setStaffForm(EMPTY_STAFF);
    setStaffModal(true);
  };

  const openEditStaff = (item) => {
    setEditingStaff(item);
    setModalError('');
    setStaffForm({
      full_name: item.full_name,
      identification: item.identification,
      institutional_email: item.institutional_email,
      phone: item.phone || '',
      position: item.position,
      dependency_id: item.dependency_id ? String(item.dependency_id) : ''
    });
    setStaffModal(true);
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    setModalError('');
    setProcessing(true);
    try {
      if (editingStaff) {
        await api.put(`/api/auth/staff/${editingStaff.id}`, staffForm);
        notify('Registro institucional actualizado.');
      } else {
        await api.post('/api/auth/staff', staffForm);
        notify('Funcionario registrado en el Directorio Institucional.');
      }
      setStaffModal(false);
      loadAll();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteStaff = async (item) => {
    if (!window.confirm(`¿Eliminar del Directorio Institucional a ${item.full_name}?`)) return;
    try {
      await api.del(`/api/auth/staff/${item.id}`);
      notify('Registro institucional eliminado.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge badge-brand" style={{ marginBottom: '6px' }}>Exclusivo Archivista</span>
          <h1 className="page-title">Gestión de usuarios</h1>
          <p className="page-subtitle">
            Administre las cuentas aprobadas de los funcionarios del Colegio Los Samanes, active o inactive accesos conservando su historial y consulte la bitácora administrativa.
          </p>
        </div>
      </div>

      {/* Indicadores KPI */}
      <div className="grid-kpi" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
        <div className="kpi-card">
          <div className="kpi-content">
            <div className="kpi-label">Usuarios Aprobados</div>
            <div className="kpi-value">{summary.total_approved}</div>
            <div className="kpi-meta">Cuentas registradas en el sistema</div>
          </div>
          <div className="kpi-icon slate">
            <Users size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-content">
            <div className="kpi-label">Cuentas Activas</div>
            <div className="kpi-value">{summary.active}</div>
            <div className="kpi-meta">Con acceso habilitado según rol</div>
          </div>
          <div className="kpi-icon">
            <UserCheck size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-content">
            <div className="kpi-label">Cuentas Inactivas</div>
            <div className="kpi-value">{summary.inactive}</div>
            <div className="kpi-meta">Acceso bloqueado (historial conservado)</div>
          </div>
          <div className="kpi-icon danger">
            <UserX size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-content">
            <div className="kpi-label">Directorio Institucional</div>
            <div className="kpi-value">{staff.length}</div>
            <div className="kpi-meta">Funcionarios oficiales registrados</div>
          </div>
          <div className="kpi-icon info">
            <Briefcase size={20} />
          </div>
        </div>
      </div>

      {/* Pestañas del módulo */}
      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>
          <Users size={15} /> Cuentas de Usuarios ({users.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'staff' ? 'active' : ''}`} onClick={() => setTab('staff')}>
          <Briefcase size={15} /> Directorio Institucional ({staff.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
          <History size={15} /> Historial Administrativo ({history.length})
        </button>
      </div>

      {/* TAB 1: USUARIOS APROBADOS */}
      {tab === 'users' && (
        <>
          <div className="card card-filter">
            <div className="filter-bar compact">
              <div className="form-field" style={{ flex: '1 1 240px' }}>
                <label className="form-label">Buscar usuario</label>
                <input
                  className="input"
                  placeholder="Nombre completo, identificación, correo o usuario..."
                  value={filters.q}
                  onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                />
              </div>
              <div className="form-field" style={{ minWidth: '165px' }}>
                <label className="form-label">Cargo</label>
                <select
                  className="select"
                  value={filters.position}
                  onChange={(e) => setFilters({ ...filters, position: e.target.value })}
                >
                  <option value="">Todos los cargos</option>
                  {ALL_POSITIONS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div className="form-field" style={{ minWidth: '150px' }}>
                <label className="form-label">Estado de la cuenta</label>
                <select
                  className="select"
                  value={filters.status}
                  onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                >
                  <option value="">Todos</option>
                  <option value="Activo">Activo</option>
                  <option value="Inactivo">Inactivo</option>
                </select>
              </div>
              <div className="actions-row">
                <button type="button" className="btn btn-primary" onClick={() => loadAll(filters, historyActionFilter)}>
                  <Search size={14} /> Filtrar
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    const cleared = { q: '', position: '', status: '' };
                    setFilters(cleared);
                    loadAll(cleared, historyActionFilter);
                  }}
                >
                  Limpiar
                </button>
              </div>
            </div>
          </div>

          <div className="card card-flush">
            {loading ? (
              <LoadingState message="Cargando cuentas de usuarios..." />
            ) : users.length === 0 ? (
              <EmptyState
                compact
                icon={Users}
                title="No se encontraron usuarios"
                description="No hay cuentas aprobadas que coincidan con los filtros seleccionados."
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Nombre Completo</th>
                      <th>Identificación</th>
                      <th>Correo Electrónico</th>
                      <th>Usuario</th>
                      <th>Cargo</th>
                      <th>Rol Asignado</th>
                      <th>Fecha Registro</th>
                      <th>Fecha Aprobación</th>
                      <th>Estado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => {
                      const isArchivistaAccount = u.id === user?.id || u.role === 'Archivista';
                      const isActive = u.account_status === 'Activo' && u.active;
                      return (
                        <tr key={u.id}>
                          <td className="text-strong">{u.full_name}</td>
                          <td className="mono text-sm">{u.identification || '—'}</td>
                          <td className="text-sm">{u.email || '—'}</td>
                          <td className="mono text-strong">@{u.username}</td>
                          <td className="text-sm">{u.position || '—'}</td>
                          <td><StatusBadge status={u.role} /></td>
                          <td className="mono text-xs">{u.created_at || '—'}</td>
                          <td className="mono text-xs">{u.approved_at || '—'}</td>
                          <td><StatusBadge status={isActive ? 'Activo' : 'Inactivo'} /></td>
                          <td>
                            {isArchivistaAccount ? (
                              <span className="badge badge-brand">
                                <ShieldCheck size={12} /> Cuenta protegida
                              </span>
                            ) : isActive ? (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => {
                                  setModalError('');
                                  setInactivateReason('');
                                  setInactivateTarget(u);
                                }}
                              >
                                <UserX size={13} /> Inactivar usuario
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => {
                                  setModalError('');
                                  setActivateReason('');
                                  setActivateTarget(u);
                                }}
                              >
                                <UserCheck size={13} /> Activar usuario
                              </button>
                            )}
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

      {/* TAB 2: DIRECTORIO INSTITUCIONAL */}
      {tab === 'staff' && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <span className="card-title-icon"><Briefcase size={15} /></span>
              <span>Directorio Institucional de Funcionarios</span>
            </h2>
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreateStaff}>
              <Plus size={14} /> Registrar funcionario
            </button>
          </div>
          {loading ? (
            <LoadingState message="Cargando directorio institucional..." />
          ) : staff.length === 0 ? (
            <EmptyState
              compact
              icon={Briefcase}
              title="Sin funcionarios en el directorio"
              description="Agregue el personal institucional del colegio para respaldar la validación de cargos y permisos."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Nombre Completo</th>
                    <th>Identificación</th>
                    <th>Correo Institucional</th>
                    <th>Cargo Oficial</th>
                    <th>Cuenta Vinculada</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div className="text-strong">{s.full_name}</div>
                        <small className="text-muted">{s.dependency_name || 'Sin dependencia'}</small>
                      </td>
                      <td className="mono">{s.identification}</td>
                      <td className="text-sm">{s.institutional_email}</td>
                      <td><StatusBadge status={s.position} /></td>
                      <td>
                        {s.linked_username ? (
                          <span className="badge badge-success">
                            <CheckCircle2 size={12} /> @{s.linked_username} ({s.linked_account_status})
                          </span>
                        ) : (
                          <span className="badge badge-neutral">Sin cuenta creada</span>
                        )}
                      </td>
                      <td>
                        <div className="actions-row-nowrap">
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEditStaff(s)} title="Editar">
                            <Edit2 size={14} />
                          </button>
                          {s.position !== 'Archivista' && !s.linked_username && (
                            <button type="button" className="btn btn-ghost-danger btn-sm" onClick={() => handleDeleteStaff(s)} title="Eliminar">
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: HISTORIAL ADMINISTRATIVO (SOLO LECTURA) */}
      {tab === 'history' && (
        <>
          <div className="card card-filter">
            <div className="filter-bar compact">
              <div className="form-field" style={{ minWidth: '210px' }}>
                <label className="form-label">Filtrar por acción administrativa</label>
                <select
                  className="select"
                  value={historyActionFilter}
                  onChange={(e) => {
                    setHistoryActionFilter(e.target.value);
                    loadAll(filters, e.target.value);
                  }}
                >
                  <option value="">Todas las acciones</option>
                  <option value="Aprobación">Aprobación</option>
                  <option value="Activación">Activación</option>
                  <option value="Inactivación">Inactivación</option>
                </select>
              </div>
              <div className="info-panel" style={{ flex: 1, margin: 0 }}>
                Bitácora de auditoría en solo lectura: registra todas las aprobaciones, activaciones e inactivaciones realizadas por Archivista.
              </div>
            </div>
          </div>

          <div className="card card-flush">
            {loading ? (
              <LoadingState message="Cargando historial administrativo..." />
            ) : history.length === 0 ? (
              <EmptyState
                compact
                icon={History}
                title="Aún no hay eventos registrados"
                description="Cada aprobación, activación o inactivación de cuentas quedará documentada automáticamente aquí."
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Fecha y Hora</th>
                      <th>Usuario Afectado</th>
                      <th>Acción</th>
                      <th>Cambio de Estado</th>
                      <th>Motivo / Detalle</th>
                      <th>Archivista Responsable</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="mono text-xs">{h.timestamp}</td>
                        <td>
                          <div className="text-strong">{h.affected_user_name}</div>
                          <small className="mono text-muted">@{h.affected_username} • {h.affected_identification}</small>
                        </td>
                        <td><StatusBadge status={h.action} /></td>
                        <td className="text-sm">
                          <span className="text-muted">{h.previous_status || '—'}</span>
                          {' → '}
                          <StatusBadge status={h.new_status} />
                        </td>
                        <td className="text-sm">{h.reason || '—'}</td>
                        <td className="text-sm text-strong">{h.archivista_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* MODAL: INACTIVAR USUARIO (CONFIRMACIÓN + MOTIVO OBLIGATORIO) */}
      {inactivateTarget && (
        <Modal
          open={true}
          title="Confirmar Inactivación de Usuario"
          onClose={() => setInactivateTarget(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setInactivateTarget(null)}>
                Cancelar
              </button>
              <button type="submit" form="inactivate-user-form" className="btn btn-danger" disabled={processing}>
                <UserX size={14} /> {processing ? 'Inactivando...' : 'Confirmar inactivación'}
              </button>
            </>
          }
        >
          {modalError && <div className="form-error">{modalError}</div>}

          <div className="info-panel mb-3">
            <div><strong>Funcionario:</strong> {inactivateTarget.full_name}</div>
            <div><strong>Usuario:</strong> <span className="mono">@{inactivateTarget.username}</span></div>
            <div><strong>Identificación:</strong> <span className="mono">{inactivateTarget.identification || '—'}</span></div>
            <div><strong>Cargo / Rol:</strong> {inactivateTarget.position} (<StatusBadge status={inactivateTarget.role} />)</div>
          </div>

          <div className="info-panel-brand mb-3 text-sm">
            Al inactivar esta cuenta se cerrará inmediatamente cualquier sesión activa y se bloqueará el acceso al sistema. <strong>No se eliminarán</strong> los datos personales ni su historial de préstamos o movimientos.
          </div>

          <form id="inactivate-user-form" onSubmit={handleConfirmInactivate} className="stack-md">
            <div className="form-field">
              <label className="form-label" htmlFor="inactivate-reason">
                Motivo de la inactivación <span className="req">*</span>
              </label>
              <textarea
                id="inactivate-reason"
                className="textarea"
                placeholder="Ej. Finalización de contrato laboral, licencia prolongada o cambio de dependencia..."
                value={inactivateReason}
                onChange={(e) => setInactivateReason(e.target.value)}
                required
              />
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: REACTIVAR USUARIO (CONFIRMACIÓN + VERIFICACIÓN INSTITUCIONAL) */}
      {activateTarget && (
        <Modal
          open={true}
          title="Confirmar Activación de Usuario"
          onClose={() => setActivateTarget(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setActivateTarget(null)}>
                Cancelar
              </button>
              <button type="submit" form="activate-user-form" className="btn btn-primary" disabled={processing}>
                <UserCheck size={14} /> {processing ? 'Activando...' : 'Confirmar activación'}
              </button>
            </>
          }
        >
          {modalError && <div className="form-error">{modalError}</div>}

          <div className="info-panel mb-3">
            <div><strong>Funcionario:</strong> {activateTarget.full_name}</div>
            <div><strong>Usuario:</strong> <span className="mono">@{activateTarget.username}</span></div>
            <div><strong>Identificación:</strong> <span className="mono">{activateTarget.identification || '—'}</span></div>
            <div><strong>Cargo registrado:</strong> {activateTarget.position}</div>
          </div>

          <div className="info-panel-brand mb-3 text-sm">
            El sistema verificará nuevamente que el funcionario continúe activo en el Directorio Institucional, habilitará el inicio de sesión y restaurará los permisos correspondientes a su rol verificado.
          </div>

          <form id="activate-user-form" onSubmit={handleConfirmActivate} className="stack-md">
            <div className="form-field">
              <label className="form-label" htmlFor="activate-reason">
                Observación o motivo de reactivación <span className="text-muted">(opcional)</span>
              </label>
              <input
                id="activate-reason"
                className="input"
                placeholder="Ej. Reintegro laboral autorizado para el año lectivo 2027"
                value={activateReason}
                onChange={(e) => setActivateReason(e.target.value)}
              />
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: CREAR / EDITAR FUNCIONARIO EN DIRECTORIO INSTITUCIONAL */}
      {staffModal && (
        <Modal
          open={true}
          title={editingStaff ? 'Editar Funcionario Institucional' : 'Registrar Funcionario Institucional'}
          onClose={() => setStaffModal(false)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setStaffModal(false)}>Cancelar</button>
              <button type="submit" form="staff-dir-modal-form" className="btn btn-primary" disabled={processing}>
                {processing ? 'Guardando...' : 'Guardar'}
              </button>
            </>
          }
        >
          {modalError && <div className="form-error">{modalError}</div>}
          <form id="staff-dir-modal-form" onSubmit={handleSaveStaff} className="form-grid">
            <div className="form-field span-2">
              <label className="form-label">Nombres y apellidos <span className="req">*</span></label>
              <input
                className="input"
                value={staffForm.full_name}
                onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">Número de identificación <span className="req">*</span></label>
              <input
                className="input"
                value={staffForm.identification}
                onChange={(e) => setStaffForm({ ...staffForm, identification: e.target.value })}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">Teléfono</label>
              <input
                className="input"
                value={staffForm.phone}
                onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
              />
            </div>
            <div className="form-field span-2">
              <label className="form-label">Correo electrónico institucional <span className="req">*</span></label>
              <input
                type="email"
                className="input"
                value={staffForm.institutional_email}
                onChange={(e) => setStaffForm({ ...staffForm, institutional_email: e.target.value })}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">Cargo oficial <span className="req">*</span></label>
              <select
                className="select"
                value={staffForm.position}
                onChange={(e) => setStaffForm({ ...staffForm, position: e.target.value })}
                disabled={editingStaff?.position === 'Archivista'}
                required
              >
                {editingStaff?.position === 'Archivista' && <option value="Archivista">Archivista</option>}
                {STAFF_POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label">Dependencia</label>
              <select
                className="select"
                value={staffForm.dependency_id}
                onChange={(e) => setStaffForm({ ...staffForm, dependency_id: e.target.value })}
              >
                <option value="">Sin asignar</option>
                {(catalogs?.dependencies || []).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
