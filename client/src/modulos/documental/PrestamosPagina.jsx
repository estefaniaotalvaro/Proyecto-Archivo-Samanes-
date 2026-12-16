import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Edit2,
  Eye,
  Plus,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users
} from 'lucide-react';
import { api } from '../../api.js';
import { todayIso } from '../../constantes.js';
import Modal from '../../componentes/Modal.jsx';
import StatusBadge from '../../componentes/InsigniaEstado.jsx';
import EmptyState from '../../componentes/EstadoVacio.jsx';
import LoadingState from '../../componentes/EstadoCarga.jsx';
import Pagination from '../../componentes/Paginacion.jsx';

export default function LoansPage({ catalogs, notify }) {
  const [tab, setTab] = useState('pending');
  const [loans, setLoans] = useState([]);
  const [borrowers, setBorrowers] = useState([]);
  const [folders, setFolders] = useState([]);
  const [expedientes, setExpedientes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loanPage, setLoanPage] = useState(1);
  const [borrowerPage, setBorrowerPage] = useState(1);

  const [loanFilter, setLoanFilter] = useState({ q: '', status: '' });
  const [borrowerFilter, setBorrowerFilter] = useState('');

  // Loan creation modal
  const [loanModal, setLoanModal] = useState(false);
  const [loanForm, setLoanForm] = useState({
    consecutive: '',
    borrower_id: '',
    request_date: todayIso(),
    delivery_date: todayIso(),
    due_date: '',
    status: 'En préstamo',
    purpose: '',
    observations: ''
  });
  const [selectedFolderIds, setSelectedFolderIds] = useState([]);
  const [selectedExpIds, setSelectedExpIds] = useState([]);

  // Return modal (RF17)
  const [returnLoan, setReturnLoan] = useState(null);
  const [returnForm, setReturnForm] = useState({ return_date: todayIso(), return_observations: '' });

  // Borrower modal (RF04, RF05)
  const [borrowerModal, setBorrowerModal] = useState({ open: false, editing: null });
  const [borrowerForm, setBorrowerForm] = useState({
    full_name: '',
    identification: '',
    role_position: '',
    dependency_id: '',
    phone: '',
    email: '',
    notes: ''
  });
  const [borrowerDetail, setBorrowerDetail] = useState(null);
  const [formError, setFormError] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const lSp = new URLSearchParams();
      if (loanFilter.q) lSp.set('q', loanFilter.q);
      if (loanFilter.status) lSp.set('status', loanFilter.status);

      const bSp = new URLSearchParams();
      if (borrowerFilter) bSp.set('q', borrowerFilter);

      const [lRes, bRes, fRes, eRes] = await Promise.all([
        api.get(`/api/loans?${lSp.toString()}`),
        api.get(`/api/borrowers?${bSp.toString()}`),
        api.get('/api/inventory/folders'),
        api.get('/api/inventory/expedientes')
      ]);
      setLoans(lRes.loans);
      setBorrowers(bRes.borrowers);
      setLoanPage(1);
      setBorrowerPage(1);
      setFolders(fRes.folders);
      setExpedientes(eRes.expedientes);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openNewLoan = async () => {
    setFormError('');
    let nextCons = '';
    try {
      const r = await api.get('/api/loans/next-consecutive');
      nextCons = r.consecutive;
    } catch {
      nextCons = '';
    }
    const today = todayIso();
    const due = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    setLoanForm({
      consecutive: nextCons,
      borrower_id: borrowers[0]?.id ? String(borrowers[0].id) : '',
      request_date: today,
      delivery_date: today,
      due_date: due,
      status: 'En préstamo',
      purpose: '',
      observations: ''
    });
    setSelectedFolderIds([]);
    setSelectedExpIds([]);
    setLoanModal(true);
  };

  const toggleSelection = (list, setter, id) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleCreateLoan = async (e) => {
    e.preventDefault();
    setFormError('');
    const items = [
      ...selectedFolderIds.map((id) => ({ item_type: 'folder', folder_id: id })),
      ...selectedExpIds.map((id) => ({ item_type: 'expediente', expediente_id: id }))
    ];
    if (!items.length) {
      setFormError('Seleccione al menos una carpeta o expediente solicitado (RF16).');
      return;
    }
    try {
      await api.post('/api/loans', { ...loanForm, items });
      notify('Solicitud de préstamo registrada correctamente.');
      setLoanModal(false);
      loadAll();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const handleDeliver = async (loan) => {
    try {
      await api.post(`/api/loans/${loan.id}/deliver`, { delivery_date: todayIso() });
      notify(`Préstamo ${loan.consecutive} entregado.`);
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      await api.post(`/api/loans/${returnLoan.id}/return`, returnForm);
      notify(`Devolución de ${returnLoan.consecutive} registrada.`);
      setReturnLoan(null);
      loadAll();
    } catch (err) {
      setFormError(err.message);
    }
  };

  // Borrower CRUD
  const openBorrowerModal = (editing = null) => {
    setFormError('');
    setBorrowerModal({ open: true, editing });
    setBorrowerForm(
      editing
        ? {
            full_name: editing.full_name,
            identification: editing.identification,
            role_position: editing.role_position || '',
            dependency_id: editing.dependency_id ? String(editing.dependency_id) : '',
            phone: editing.phone || '',
            email: editing.email || '',
            notes: editing.notes || ''
          }
        : {
            full_name: '',
            identification: '',
            role_position: '',
            dependency_id: catalogs.dependencies[0]?.id ? String(catalogs.dependencies[0].id) : '',
            phone: '',
            email: '',
            notes: ''
          }
    );
  };

  const saveBorrower = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      if (borrowerModal.editing) {
        await api.put(`/api/borrowers/${borrowerModal.editing.id}`, borrowerForm);
        notify('Responsable actualizado.');
      } else {
        await api.post('/api/borrowers', borrowerForm);
        notify('Responsable de préstamo registrado.');
      }
      setBorrowerModal({ open: false, editing: null });
      loadAll();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const deleteBorrower = async (b) => {
    if (!window.confirm(`¿Eliminar al responsable ${b.full_name}?`)) return;
    try {
      await api.del(`/api/borrowers/${b.id}`);
      notify('Responsable eliminado.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const openBorrowerDetail = async (id) => {
    try {
      const res = await api.get(`/api/borrowers/${id}`);
      setBorrowerDetail(res);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const pendingLoans = loans.filter((l) => l.status === 'Solicitado' || l.status === 'En préstamo');
  const displayedLoans = tab === 'pending' ? pendingLoans : loans;

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge badge-brand" style={{ marginBottom: '6px' }}>Gestión Documental</span>
          <h1 className="page-title">Préstamos, Devoluciones y Responsables</h1>
          <p className="page-subtitle">
            Control de responsables de préstamo, solicitudes, carpetas y expedientes prestados, fechas de entrega/devolución y seguimiento de pendientes (RF04–RF05, RF14–RF18).
          </p>
        </div>
        <div className="actions-row">
          <button type="button" className="btn btn-secondary" onClick={() => openBorrowerModal()}>
            <UserPlus size={15} /> Registrar responsable
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={openNewLoan}
            disabled={!borrowers.length || (!folders.length && !expedientes.length)}
          >
            <Plus size={15} /> Nueva solicitud de préstamo
          </button>
        </div>
      </div>

      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === 'pending' ? 'active' : ''}`} onClick={() => setTab('pending')}>
          <Clock size={15} /> Préstamos Pendientes ({pendingLoans.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'all' ? 'active' : ''}`} onClick={() => setTab('all')}>
          <ArrowLeftRight size={15} /> Todas las Solicitudes ({loans.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'borrowers' ? 'active' : ''}`} onClick={() => setTab('borrowers')}>
          <Users size={15} /> Responsables de Préstamo ({borrowers.length})
        </button>
      </div>

      {(tab === 'pending' || tab === 'all') && (
        <div>
          <div className="card card-filter">
            <div className="filter-bar compact">
              <div className="form-field" style={{ flex: '1 1 240px' }}>
                <label className="form-label">Buscar préstamo</label>
                <input
                  className="input"
                  placeholder="Consecutivo, responsable, identificación o carpeta..."
                  value={loanFilter.q}
                  onChange={(e) => setLoanFilter({ ...loanFilter, q: e.target.value })}
                />
              </div>
              {tab === 'all' && (
                <div className="form-field" style={{ minWidth: '160px' }}>
                  <label className="form-label">Estado</label>
                  <select className="select" value={loanFilter.status} onChange={(e) => setLoanFilter({ ...loanFilter, status: e.target.value })}>
                    <option value="">Todos</option>
                    <option value="Solicitado">Solicitado</option>
                    <option value="En préstamo">En préstamo</option>
                    <option value="Devuelto">Devuelto</option>
                    <option value="Cancelado">Cancelado</option>
                  </select>
                </div>
              )}
              <button type="button" className="btn btn-primary" onClick={loadAll}>
                <Search size={14} /> Filtrar
              </button>
            </div>
          </div>

          <div className="card card-flush">
            {loading ? (
              <LoadingState message="Cargando préstamos..." />
            ) : displayedLoans.length === 0 ? (
              <EmptyState
                icon={ArrowLeftRight}
                title={tab === 'pending' ? 'Sin préstamos pendientes' : 'No hay solicitudes de préstamo'}
                description={
                  !borrowers.length
                    ? 'Registre primero un responsable de préstamo y carpetas/expedientes en el inventario.'
                    : 'Registre una solicitud de préstamo para controlar entregas y fechas de devolución.'
                }
                action={
                  borrowers.length && (folders.length || expedientes.length) ? (
                    <button type="button" className="btn btn-primary" onClick={openNewLoan}>
                      <Plus size={15} /> Registrar solicitud de préstamo
                    </button>
                  ) : (
                    <button type="button" className="btn btn-secondary" onClick={() => openBorrowerModal()}>
                      <UserPlus size={15} /> Registrar responsable
                    </button>
                  )
                }
              />
            ) : (
              <>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Consecutivo</th>
                        <th>Responsable</th>
                        <th>Carpetas / Expedientes (RF16)</th>
                        <th>Fechas (RF17)</th>
                        <th>Estado</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedLoans.slice((loanPage - 1) * 15, loanPage * 15).map((loan) => (
                        <tr key={loan.id}>
                          <td>
                            <div className="mono text-strong text-brand">{loan.consecutive}</div>
                            {loan.purpose && <small className="text-muted">{loan.purpose}</small>}
                          </td>
                          <td>
                            <div className="text-strong">{loan.borrower_name}</div>
                            <small className="mono text-muted">ID: {loan.borrower_identification}</small>
                            {loan.borrower_dependency_name && (
                              <div><small className="text-muted">{loan.borrower_dependency_name}</small></div>
                            )}
                          </td>
                          <td>
                            <div className="stack-xs">
                              {loan.items.map((it) => (
                                <div key={it.id} className="text-sm">
                                  <span className={`badge ${it.item_type === 'folder' ? 'badge-brand' : 'badge-info'}`} style={{ marginRight: '5px' }}>
                                    {it.item_type === 'folder' ? 'Carpeta' : 'Expediente'}
                                  </span>
                                  {it.item_label}
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="text-xs">
                            <div><strong>Sol:</strong> {loan.request_date}</div>
                            {loan.delivery_date && <div><strong>Ent:</strong> {loan.delivery_date}</div>}
                            <div><strong>Límite:</strong> {loan.due_date}</div>
                            {loan.return_date && <div className="text-success"><strong>Dev:</strong> {loan.return_date}</div>}
                          </td>
                          <td>
                            <StatusBadge status={loan.status} overdue={loan.is_overdue} />
                            {loan.is_overdue && (
                              <div className="mt-1 text-xs text-danger" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <AlertTriangle size={12} /> {loan.days_overdue} día(s) de retraso
                              </div>
                            )}
                          </td>
                          <td>
                            <div className="actions-row">
                              {loan.status === 'Solicitado' && (
                                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleDeliver(loan)}>
                                  <Send size={13} /> Entregar
                                </button>
                              )}
                              {(loan.status === 'Solicitado' || loan.status === 'En préstamo') && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => {
                                    setFormError('');
                                    setReturnLoan(loan);
                                    setReturnForm({ return_date: todayIso(), return_observations: '' });
                                  }}
                                >
                                  <CheckCircle2 size={13} /> Devolver
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination totalItems={displayedLoans.length} pageSize={15} currentPage={loanPage} onPageChange={setLoanPage} />
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Borrowers (RF04, RF05) */}
      {tab === 'borrowers' && (
        <div>
          <div className="card card-filter">
            <div className="filter-bar compact">
              <div className="form-field" style={{ flex: '1 1 240px' }}>
                <label className="form-label">Consultar responsables (RF05)</label>
                <input
                  className="input"
                  placeholder="Nombre, identificación, cargo o correo..."
                  value={borrowerFilter}
                  onChange={(e) => setBorrowerFilter(e.target.value)}
                />
              </div>
              <button type="button" className="btn btn-primary" onClick={loadAll}>
                <Search size={14} /> Buscar
              </button>
            </div>
          </div>

          <div className="card card-flush">
            {borrowers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No hay responsables de préstamo registrados"
                description="Registre a las personas autorizadas para solicitar préstamos de carpetas y expedientes (RF04)."
                action={
                  <button type="button" className="btn btn-primary" onClick={() => openBorrowerModal()}>
                    <UserPlus size={15} /> Registrar primer responsable
                  </button>
                }
              />
            ) : (
              <>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Nombre e Identificación</th>
                        <th>Cargo / Dependencia</th>
                        <th>Contacto</th>
                        <th>Préstamos</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {borrowers.slice((borrowerPage - 1) * 15, borrowerPage * 15).map((b) => (
                        <tr key={b.id}>
                          <td>
                            <div className="text-strong">{b.full_name}</div>
                            <small className="mono text-muted">ID: {b.identification}</small>
                          </td>
                          <td>
                            <div>{b.role_position || '—'}</div>
                            <small className="text-muted">{b.dependency_name || 'Sin dependencia'}</small>
                          </td>
                          <td>
                            <div>{b.phone || '—'}</div>
                            <small className="text-muted">{b.email || ''}</small>
                          </td>
                          <td>
                            <span className={`badge ${b.active_loans > 0 ? 'badge-warning' : 'badge-neutral'}`}>
                              {b.active_loans} activo(s) / {b.total_loans} total
                            </span>
                          </td>
                          <td>
                            <div className="actions-row">
                              <button type="button" className="btn btn-ghost btn-sm" title="Consultar historial" onClick={() => openBorrowerDetail(b.id)}>
                                <Eye size={15} />
                              </button>
                              <button type="button" className="btn btn-ghost btn-sm" title="Editar" onClick={() => openBorrowerModal(b)}>
                                <Edit2 size={15} />
                              </button>
                              <button type="button" className="btn btn-ghost-danger btn-sm" title="Eliminar" onClick={() => deleteBorrower(b)}>
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination totalItems={borrowers.length} pageSize={15} currentPage={borrowerPage} onPageChange={setBorrowerPage} />
              </>
            )}
          </div>
        </div>
      )}

      {/* New Loan Modal (RF14, RF16, RF17) */}
      <Modal
        open={loanModal}
        onClose={() => setLoanModal(false)}
        wide
        title="Registrar Solicitud de Préstamo"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setLoanModal(false)}>Cancelar</button>
            <button type="submit" form="loan-form" className="btn btn-primary">Registrar préstamo</button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="loan-form" onSubmit={handleCreateLoan} className="form-grid-3">
          <div className="form-field">
            <label className="form-label">Consecutivo <span className="req">*</span></label>
            <input className="input mono" value={loanForm.consecutive} onChange={(e) => setLoanForm({ ...loanForm, consecutive: e.target.value })} required />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Responsable del Préstamo (RF04) <span className="req">*</span></label>
            <select className="select" value={loanForm.borrower_id} onChange={(e) => setLoanForm({ ...loanForm, borrower_id: e.target.value })} required>
              <option value="">Seleccione responsable...</option>
              {borrowers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.full_name} ({b.identification}) {b.dependency_name ? `– ${b.dependency_name}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Fecha Solicitud <span className="req">*</span></label>
            <input type="date" className="input" value={loanForm.request_date} onChange={(e) => setLoanForm({ ...loanForm, request_date: e.target.value })} required />
          </div>
          <div className="form-field">
            <label className="form-label">Fecha Entrega (RF17)</label>
            <input type="date" className="input" value={loanForm.delivery_date} onChange={(e) => setLoanForm({ ...loanForm, delivery_date: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Fecha Estimada Devolución <span className="req">*</span></label>
            <input type="date" className="input" value={loanForm.due_date} onChange={(e) => setLoanForm({ ...loanForm, due_date: e.target.value })} required />
          </div>

          <div className="form-field">
            <label className="form-label">Estado Inicial</label>
            <select className="select" value={loanForm.status} onChange={(e) => setLoanForm({ ...loanForm, status: e.target.value })}>
              <option value="En préstamo">Entregar inmediatamente (En préstamo)</option>
              <option value="Solicitado">Registrar como Solicitado</option>
            </select>
          </div>
          <div className="form-field span-2">
            <label className="form-label">Motivo / Finalidad del Préstamo</label>
            <input className="input" placeholder="Ej. Revisión contable, auditoría, consulta académica..." value={loanForm.purpose} onChange={(e) => setLoanForm({ ...loanForm, purpose: e.target.value })} />
          </div>

          {/* RF16: Selección de carpetas y expedientes solicitados */}
          <div className="form-field span-3">
            <label className="form-label">Carpetas solicitadas (RF16) — seleccionadas: {selectedFolderIds.length}</label>
            <div className="checkbox-grid">
              {folders.filter((f) => f.status !== 'En préstamo').length === 0 ? (
                <small className="text-muted">No hay carpetas disponibles actualmente.</small>
              ) : (
                folders
                  .filter((f) => f.status !== 'En préstamo')
                  .map((f) => (
                    <label key={f.id} className={`checkbox-option ${selectedFolderIds.includes(f.id) ? 'selected' : ''}`}>
                      <input
                        type="checkbox"
                        checked={selectedFolderIds.includes(f.id)}
                        onChange={() => toggleSelection(selectedFolderIds, setSelectedFolderIds, f.id)}
                      />
                      <span><strong className="mono">{f.code}</strong> – {f.name}</span>
                    </label>
                  ))
              )}
            </div>
          </div>

          <div className="form-field span-3">
            <label className="form-label">Expedientes solicitados (RF16) — seleccionados: {selectedExpIds.length}</label>
            <div className="checkbox-grid">
              {expedientes.filter((e) => e.status !== 'En préstamo').length === 0 ? (
                <small className="text-muted">No hay expedientes disponibles.</small>
              ) : (
                expedientes
                  .filter((e) => e.status !== 'En préstamo')
                  .map((ex) => (
                    <label key={ex.id} className={`checkbox-option ${selectedExpIds.includes(ex.id) ? 'selected' : ''}`}>
                      <input
                        type="checkbox"
                        checked={selectedExpIds.includes(ex.id)}
                        onChange={() => toggleSelection(selectedExpIds, setSelectedExpIds, ex.id)}
                      />
                      <span><strong className="mono">{ex.code}</strong> – {ex.name}</span>
                    </label>
                  ))
              )}
            </div>
          </div>

          <div className="form-field span-3">
            <label className="form-label">Observaciones de Entrega</label>
            <textarea className="textarea" value={loanForm.observations} onChange={(e) => setLoanForm({ ...loanForm, observations: e.target.value })} />
          </div>
        </form>
      </Modal>

      {/* Return Modal (RF17) */}
      <Modal
        open={Boolean(returnLoan)}
        onClose={() => setReturnLoan(null)}
        title={`Registrar Devolución – ${returnLoan?.consecutive || ''}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setReturnLoan(null)}>Cancelar</button>
            <button type="submit" form="return-form" className="btn btn-primary">Confirmar devolución</button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="return-form" onSubmit={handleReturnSubmit} className="form-grid">
          <div className="form-field span-2">
            <label className="form-label">Fecha Real de Devolución (RF17) <span className="req">*</span></label>
            <input type="date" className="input" value={returnForm.return_date} onChange={(e) => setReturnForm({ ...returnForm, return_date: e.target.value })} required />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Observaciones o novedades de devolución (RF06)</label>
            <textarea
              className="textarea"
              placeholder="Estado en que se devuelven las carpetas y expedientes..."
              value={returnForm.return_observations}
              onChange={(e) => setReturnForm({ ...returnForm, return_observations: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* Borrower Create/Edit Modal (RF04) */}
      <Modal
        open={borrowerModal.open}
        onClose={() => setBorrowerModal({ open: false, editing: null })}
        title={borrowerModal.editing ? 'Editar Responsable de Préstamo' : 'Registrar Responsable de Préstamo'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setBorrowerModal({ open: false, editing: null })}>Cancelar</button>
            <button type="submit" form="borrower-form" className="btn btn-primary">Guardar responsable</button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="borrower-form" onSubmit={saveBorrower} className="form-grid">
          <div className="form-field">
            <label className="form-label">Nombre Completo <span className="req">*</span></label>
            <input className="input" value={borrowerForm.full_name} onChange={(e) => setBorrowerForm({ ...borrowerForm, full_name: e.target.value })} required />
          </div>
          <div className="form-field">
            <label className="form-label">Número de Identificación <span className="req">*</span></label>
            <input className="input mono" value={borrowerForm.identification} onChange={(e) => setBorrowerForm({ ...borrowerForm, identification: e.target.value })} required />
          </div>
          <div className="form-field">
            <label className="form-label">Cargo / Rol</label>
            <input className="input" placeholder="Ej. Docente, Auxiliar Contable..." value={borrowerForm.role_position} onChange={(e) => setBorrowerForm({ ...borrowerForm, role_position: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Dependencia</label>
            <select className="select" value={borrowerForm.dependency_id} onChange={(e) => setBorrowerForm({ ...borrowerForm, dependency_id: e.target.value })}>
              <option value="">Seleccione...</option>
              {catalogs.dependencies.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Teléfono</label>
            <input className="input" value={borrowerForm.phone} onChange={(e) => setBorrowerForm({ ...borrowerForm, phone: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Correo Electrónico</label>
            <input type="email" className="input" value={borrowerForm.email} onChange={(e) => setBorrowerForm({ ...borrowerForm, email: e.target.value })} />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Observaciones</label>
            <textarea className="textarea" value={borrowerForm.notes} onChange={(e) => setBorrowerForm({ ...borrowerForm, notes: e.target.value })} />
          </div>
        </form>
      </Modal>

      {/* Borrower Detail Modal (RF05) */}
      <Modal
        open={Boolean(borrowerDetail)}
        onClose={() => setBorrowerDetail(null)}
        title={`Información del Responsable – ${borrowerDetail?.borrower?.full_name || ''}`}
      >
        {borrowerDetail && (
          <div className="stack-md">
            <div className="info-panel">
              <div><strong>Identificación:</strong> <span className="mono">{borrowerDetail.borrower.identification}</span></div>
              <div><strong>Cargo:</strong> {borrowerDetail.borrower.role_position || '—'}</div>
              <div><strong>Dependencia:</strong> {borrowerDetail.borrower.dependency_name || '—'}</div>
              <div><strong>Teléfono / Correo:</strong> {borrowerDetail.borrower.phone || '—'} / {borrowerDetail.borrower.email || '—'}</div>
            </div>
            <div>
              <strong>Historial de préstamos ({borrowerDetail.loans.length})</strong>
              {borrowerDetail.loans.length === 0 ? (
                <p style={{ color: 'var(--text-500)', fontSize: '13px' }}>Sin préstamos registrados para este responsable.</p>
              ) : (
                <div className="table-wrap" style={{ marginTop: '8px' }}>
                  <table className="table">
                    <thead><tr><th>Consecutivo</th><th>Solicitud</th><th>Límite</th><th>Devolución</th><th>Estado</th></tr></thead>
                    <tbody>
                      {borrowerDetail.loans.map((l) => (
                        <tr key={l.id}>
                          <td className="mono">{l.consecutive}</td>
                          <td>{l.request_date}</td>
                          <td>{l.due_date}</td>
                          <td>{l.return_date || '—'}</td>
                          <td><StatusBadge status={l.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
