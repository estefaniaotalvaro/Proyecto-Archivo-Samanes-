import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Edit2,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  XCircle
} from 'lucide-react';
import { api } from '../../../api.js';
import Modal from '../../../componentes/Modal.jsx';
import StatusBadge from '../../../componentes/InsigniaEstado.jsx';
import LoadingState from '../../../componentes/EstadoCarga.jsx';
import EmptyState from '../../../componentes/EstadoVacio.jsx';

const STAFF_POSITIONS = ['Docente', 'Coordinador', 'Psicólogo', 'Rector', 'Administrativo'];

const EMPTY_STAFF = {
  full_name: '',
  identification: '',
  institutional_email: '',
  phone: '',
  position: 'Docente',
  dependency_id: ''
};

export default function GestionUsuariosSeccion({ user, catalogs, notify }) {
  const [subTab, setSubTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal funcionario institucional
  const [staffModal, setStaffModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [staffForm, setStaffForm] = useState(EMPTY_STAFF);
  const [formError, setFormError] = useState('');

  // Modal autorizar cuenta pendiente
  const [authTarget, setAuthTarget] = useState(null);
  const [authPosition, setAuthPosition] = useState('Docente');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [uRes, sRes] = await Promise.all([
        api.get('/api/auth/users'),
        api.get('/api/auth/staff')
      ]);
      setUsers(uRes.users || []);
      setStaff(sRes.staff || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openCreateStaff = () => {
    setEditingStaff(null);
    setFormError('');
    setStaffForm(EMPTY_STAFF);
    setStaffModal(true);
  };

  const openEditStaff = (item) => {
    setEditingStaff(item);
    setFormError('');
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

  const saveStaff = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      if (editingStaff) {
        await api.put(`/api/auth/staff/${editingStaff.id}`, staffForm);
        notify('Registro institucional actualizado.');
      } else {
        await api.post('/api/auth/staff', staffForm);
        notify('Funcionario registrado en el directorio institucional.');
      }
      setStaffModal(false);
      loadAll();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const deleteStaff = async (item) => {
    if (!window.confirm(`¿Eliminar del directorio institucional a ${item.full_name}?`)) return;
    try {
      await api.del(`/api/auth/staff/${item.id}`);
      notify('Registro institucional eliminado.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleAuthorize = async (e) => {
    e.preventDefault();
    if (!authTarget) return;
    try {
      const res = await api.post(`/api/auth/users/${authTarget.id}/authorize`, { position: authPosition });
      notify(res.message || 'Cuenta autorizada correctamente.');
      setAuthTarget(null);
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleReject = async (u) => {
    if (!window.confirm(`¿Rechazar la solicitud de acceso de ${u.full_name} (@${u.username})?`)) return;
    try {
      await api.post(`/api/auth/users/${u.id}/reject`, {});
      notify('Solicitud rechazada.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const toggleUserActive = async (u) => {
    try {
      await api.put(`/api/auth/users/${u.id}`, { active: !u.active });
      notify(u.active ? 'Cuenta desactivada.' : 'Cuenta reactivada.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const pendingCount = users.filter((u) => u.account_status === 'Pendiente').length;

  return (
    <div className="stack-md">
      <div className="info-panel-brand" style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
        <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong>Control institucional de accesos (exclusivo Archivista):</strong> registre aquí el directorio oficial de funcionarios del Colegio Los Samanes (con su identificación, correo y cargo real). Al registrarse, el sistema validará automáticamente su cargo; quienes aún no figuren en el directorio quedarán en estado <strong>Pendiente</strong> hasta su autorización manual.
        </div>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${subTab === 'users' ? 'active' : ''}`}
          onClick={() => setSubTab('users')}
        >
          <Users size={15} /> Cuentas de Acceso ({users.length})
          {pendingCount > 0 && <span className="badge badge-warning">{pendingCount} pendiente(s)</span>}
        </button>
        <button
          type="button"
          className={`tab-btn ${subTab === 'staff' ? 'active' : ''}`}
          onClick={() => setSubTab('staff')}
        >
          <Briefcase size={15} /> Directorio Institucional de Funcionarios ({staff.length})
        </button>
      </div>

      {loading ? (
        <div className="card"><LoadingState message="Cargando usuarios y directorio institucional..." /></div>
      ) : subTab === 'users' ? (
        <div className="card card-flush">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Usuario y Funcionario</th>
                  <th>Identificación y Correo</th>
                  <th>Cargo / Rol Asignado</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = u.id === user?.id;
                  const isPending = u.account_status === 'Pendiente';
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="text-strong">{u.full_name}</div>
                        <div className="mono text-xs text-muted">@{u.username}</div>
                      </td>
                      <td className="text-sm">
                        <div className="mono">{u.identification || '—'}</div>
                        <div className="text-xs text-muted">{u.email || 'Sin correo'}</div>
                      </td>
                      <td>
                        <div className="text-sm">{u.position || '—'}</div>
                        <div className="mt-1"><StatusBadge status={u.role} /></div>
                      </td>
                      <td>
                        <StatusBadge status={u.account_status} />
                      </td>
                      <td>
                        {isSelf ? (
                          <span className="text-xs text-muted">Cuenta titular (Archivista)</span>
                        ) : isPending ? (
                          <div className="actions-row">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => {
                                setAuthTarget(u);
                                setAuthPosition(STAFF_POSITIONS.includes(u.position) ? u.position : 'Docente');
                              }}
                            >
                              <UserCheck size={14} /> Autorizar
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleReject(u)}
                            >
                              <XCircle size={14} /> Rechazar
                            </button>
                          </div>
                        ) : (
                          <div className="actions-row">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => toggleUserActive(u)}
                            >
                              {u.active ? 'Desactivar' : 'Reactivar'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><Briefcase size={16} /> Funcionarios Institucionales Autorizados</h2>
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreateStaff}>
              <Plus size={14} /> Registrar funcionario
            </button>
          </div>
          {staff.length === 0 ? (
            <EmptyState
              compact
              icon={Briefcase}
              title="Sin funcionarios en el directorio"
              description="Agregue los datos oficiales de docentes, coordinadores y demás personal para validar automáticamente su cargo al registrarse."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Funcionario</th>
                    <th>Identificación y Correo Institucional</th>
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
                      <td className="text-sm">
                        <div className="mono">{s.identification}</div>
                        <div className="text-xs text-muted">{s.institutional_email}</div>
                      </td>
                      <td>
                        <StatusBadge status={s.position} />
                      </td>
                      <td>
                        {s.linked_username ? (
                          <span className="badge badge-success">
                            <CheckCircle2 size={12} /> @{s.linked_username}
                          </span>
                        ) : (
                          <span className="badge badge-neutral">Pendiente de registro</span>
                        )}
                      </td>
                      <td>
                        <div className="actions-row-nowrap">
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEditStaff(s)} title="Editar">
                            <Edit2 size={14} />
                          </button>
                          {s.position !== 'Archivista' && !s.linked_username && (
                            <button type="button" className="btn btn-ghost-danger btn-sm" onClick={() => deleteStaff(s)} title="Eliminar">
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

      {staffModal && (
        <Modal
          open={true}
          title={editingStaff ? 'Editar Funcionario Institucional' : 'Registrar Funcionario Institucional'}
          onClose={() => setStaffModal(false)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setStaffModal(false)}>Cancelar</button>
              <button type="submit" form="staff-dir-form" className="btn btn-primary">Guardar</button>
            </>
          }
        >
          {formError && <div className="form-error">{formError}</div>}
          <form id="staff-dir-form" onSubmit={saveStaff} className="form-grid">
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

      {authTarget && (
        <Modal
          open={true}
          title="Autorizar Cuenta de Funcionario"
          onClose={() => setAuthTarget(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setAuthTarget(null)}>Cancelar</button>
              <button type="submit" form="authorize-user-form" className="btn btn-primary">
                <UserCheck size={14} /> Autorizar y activar
              </button>
            </>
          }
        >
          <div className="info-panel mb-3">
            <div><strong>Nombre:</strong> {authTarget.full_name}</div>
            <div><strong>Usuario:</strong> <span className="mono">@{authTarget.username}</span></div>
            <div><strong>Identificación:</strong> <span className="mono">{authTarget.identification || 'No registrada'}</span></div>
            <div><strong>Correo:</strong> {authTarget.email}</div>
            <div><strong>Cargo solicitado:</strong> {authTarget.position || 'No especificado'}</div>
          </div>
          <form id="authorize-user-form" onSubmit={handleAuthorize} className="stack-md">
            <div className="form-field">
              <label className="form-label">Confirmar cargo institucional verificado <span className="req">*</span></label>
              <select
                className="select"
                value={authPosition}
                onChange={(e) => setAuthPosition(e.target.value)}
                required
              >
                {STAFF_POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              <span className="form-hint">
                El sistema asignará automáticamente el rol y los permisos de consulta de niños y solicitud de préstamo de carpetas correspondientes a este cargo.
              </span>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
