import React, { useState } from 'react';
import { Edit2, FileSpreadsheet, MessageSquarePlus, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../../../api.js';
import { todayIso } from '../../../constantes.js';
import Modal from '../../../componentes/Modal.jsx';
import StatusBadge from '../../../componentes/InsigniaEstado.jsx';
import LocationBadge from '../../../componentes/InsigniaUbicacion.jsx';
import EmptyState from '../../../componentes/EstadoVacio.jsx';
import Pagination from '../../../componentes/Paginacion.jsx';
import AccountingCategoryInput from './CampoCategoriaContable.jsx';
import AccountingUnitSelect from './SelectorUnidadContable.jsx';

const EMPTY_FORM = {
  consecutive: '',
  received_date: todayIso(),
  delivery_date: todayIso(),
  dependency_id: '',
  document_type_id: '',
  classification_sub: '',
  accounting_category: '',
  title: '',
  person_name: '',
  person_identification: '',
  delivered_by: '',
  received_by: '',
  quantity: 1,
  folder_id: '',
  status: 'Recibido',
  observations: ''
};

export default function AccountingDocumentsTab({
  user,
  catalogs,
  units = [],
  documents,
  folders,
  filters,
  onFiltersChange,
  onSearch,
  onRefresh,
  notify
}) {
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [notesModalDoc, setNotesModalDoc] = useState(null);
  const [notesList, setNotesList] = useState([]);
  const [newNote, setNewNote] = useState({ note_type: 'Novedad', description: '', mark_with_novelty: true });

  const defaultAccountingDep =
    catalogs.dependencies.find((d) => d.name.toLowerCase().includes('contab')) || catalogs.dependencies[0];

  const openCreate = async () => {
    setEditing(null);
    setFormError('');
    let nextCons = '';
    try {
      const res = await api.get('/api/documents/next-consecutive');
      nextCons = res.consecutive;
    } catch {
      nextCons = '';
    }
    setForm({
      ...EMPTY_FORM,
      consecutive: nextCons,
      received_date: todayIso(),
      delivery_date: todayIso(),
      dependency_id: defaultAccountingDep ? String(defaultAccountingDep.id) : '',
      document_type_id: catalogs.document_types[0]?.id ? String(catalogs.document_types[0].id) : '',
      received_by: user?.full_name || ''
    });
    setModalOpen(true);
  };

  const openEdit = (doc) => {
    setEditing(doc);
    setFormError('');
    setForm({
      consecutive: doc.consecutive,
      received_date: doc.received_date,
      delivery_date: doc.delivery_date || doc.received_date,
      dependency_id: String(doc.dependency_id),
      document_type_id: String(doc.document_type_id),
      classification_sub: doc.classification_sub || '',
      accounting_category: doc.accounting_category_code || doc.accounting_category || '',
      title: doc.title,
      person_name: doc.person_name || '',
      person_identification: doc.person_identification || '',
      delivered_by: doc.delivered_by,
      received_by: doc.received_by,
      quantity: doc.quantity || 1,
      folder_id: doc.folder_id ? String(doc.folder_id) : '',
      status: doc.status,
      observations: doc.observations || ''
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.title.trim() || !form.delivered_by.trim() || !form.dependency_id || !form.document_type_id) {
      setFormError('Complete los campos obligatorios marcados con *.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        accounting_category: form.accounting_category.trim()
      };
      if (editing) {
        await api.put(`/api/accounting/documents/${editing.id}`, payload);
        notify('Documento contable actualizado correctamente.');
      } else {
        await api.post('/api/accounting/documents', payload);
        notify('Documento contable registrado correctamente.');
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (doc) => {
    if (!window.confirm(`¿Eliminar el documento contable ${doc.consecutive} (${doc.title})?`)) return;
    try {
      await api.del(`/api/accounting/documents/${doc.id}`);
      notify('Documento contable eliminado.');
      onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const openNotes = async (doc) => {
    setNotesModalDoc(doc);
    setNewNote({ note_type: 'Novedad', description: '', mark_with_novelty: true });
    try {
      const res = await api.get(`/api/documents/${doc.id}/notes`);
      setNotesList(res.notes);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!newNote.description.trim()) return;
    try {
      await api.post(`/api/documents/${notesModalDoc.id}/notes`, newNote);
      const res = await api.get(`/api/documents/${notesModalDoc.id}/notes`);
      setNotesList(res.notes);
      setNewNote({ note_type: 'Observación', description: '', mark_with_novelty: false });
      notify('Observación / novedad contable registrada.');
      onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const applyFilter = () => {
    setPage(1);
    onSearch(filters);
  };

  const clearFilters = () => {
    const cleared = { q: '', classification_sub: '', accounting_category: '', status: '', from_date: '', to_date: '' };
    onFiltersChange(cleared);
    setPage(1);
    onSearch(cleared);
  };

  return (
    <div>
      <div className="card card-filter">
        <div className="filter-bar compact">
          <div className="form-field" style={{ flex: '1 1 210px' }}>
            <label className="form-label">Buscar documento contable</label>
            <input
              className="input"
              placeholder="Consecutivo, asunto, titular, responsable..."
              value={filters.q}
              onChange={(e) => onFiltersChange({ ...filters, q: e.target.value })}
            />
          </div>
          <div className="form-field" style={{ minWidth: '150px' }}>
            <label className="form-label">Unidad Contable</label>
            <select
              className="select"
              value={filters.classification_sub}
              onChange={(e) => onFiltersChange({ ...filters, classification_sub: e.target.value })}
            >
              <option value="">Todas</option>
              {units.map((u) => (
                <option key={u.id} value={u.name}>{u.name}</option>
              ))}
            </select>
          </div>
          <div className="form-field" style={{ minWidth: '175px' }}>
            <label className="form-label">Cat. Contable</label>
            <input
              type="text"
              className="input mono"
              placeholder="Ej. RC1, RC2, FC1..."
              value={filters.accounting_category}
              onChange={(e) => onFiltersChange({ ...filters, accounting_category: e.target.value })}
            />
          </div>
          <div className="form-field" style={{ width: '138px' }}>
            <label className="form-label">Desde</label>
            <input
              type="date"
              className="input"
              value={filters.from_date}
              onChange={(e) => onFiltersChange({ ...filters, from_date: e.target.value })}
            />
          </div>
          <div className="form-field" style={{ width: '138px' }}>
            <label className="form-label">Hasta</label>
            <input
              type="date"
              className="input"
              value={filters.to_date}
              onChange={(e) => onFiltersChange({ ...filters, to_date: e.target.value })}
            />
          </div>
          <div className="actions-row">
            <button type="button" className="btn btn-primary" onClick={applyFilter}>
              <Search size={14} /> Filtrar
            </button>
            <button type="button" className="btn btn-secondary" onClick={clearFilters}>
              Limpiar
            </button>
            <button type="button" className="btn btn-accent" onClick={openCreate}>
              <Plus size={14} /> Nuevo registro contable
            </button>
          </div>
        </div>
      </div>

      <div className="card card-flush">
        {documents.length === 0 ? (
          <EmptyState
            icon={FileSpreadsheet}
            title="No hay documentos contables registrados"
            description="Registre entregas y soportes contables indicando la unidad contable (Samanes, Inversiones, Jardines) y escribiendo libremente la categoría contable."
            action={
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                <Plus size={15} /> Registrar primer documento contable
              </button>
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Consecutivo / Fechas</th>
                    <th>Documento Contable</th>
                    <th>Unidad / Cat. Contable</th>
                    <th>Entrega / Recepción</th>
                    <th>Ubicación</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.slice((page - 1) * 15, page * 15).map((doc) => (
                    <tr key={doc.id}>
                      <td>
                        <div className="mono text-strong text-brand">{doc.consecutive}</div>
                        <small className="text-muted">Rec: {doc.received_date}</small>
                      </td>
                      <td>
                        <div className="text-strong">{doc.title}</div>
                        <div className="text-xs text-muted">
                          {doc.document_type_name} ({doc.quantity} und.) • {doc.dependency_name}
                        </div>
                        {doc.person_name && (
                          <div className="text-xs text-muted">
                            Tercero: {doc.person_name} {doc.person_identification ? `(${doc.person_identification})` : ''}
                          </div>
                        )}
                      </td>
                      <td>
                        {doc.classification_sub ? (
                          <span className="badge badge-brand">{doc.classification_sub}</span>
                        ) : (
                          <span className="badge badge-neutral">Sin unidad</span>
                        )}
                        {doc.accounting_category_code && (
                          <div className="mt-1">
                            <span className="badge badge-leaf mono">{doc.accounting_category_code}</span>
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="text-sm"><strong>Entrega:</strong> {doc.delivered_by}</div>
                        <div className="text-xs text-muted"><strong>Recibe:</strong> {doc.received_by}</div>
                      </td>
                      <td>
                        <LocationBadge shelf={doc.shelf_code} box={doc.box_code} folder={doc.folder_code} />
                      </td>
                      <td>
                        <StatusBadge status={doc.status} />
                        {doc.notes_count > 0 && (
                          <div className="mt-1 text-xs text-muted">{doc.notes_count} nota(s)</div>
                        )}
                      </td>
                      <td>
                        <div className="actions-row">
                          <button type="button" className="btn btn-ghost btn-sm" title="Observaciones y novedades" onClick={() => openNotes(doc)}>
                            <MessageSquarePlus size={15} />
                          </button>
                          <button type="button" className="btn btn-ghost btn-sm" title="Editar" onClick={() => openEdit(doc)}>
                            <Edit2 size={15} />
                          </button>
                          <button type="button" className="btn btn-ghost-danger btn-sm" title="Eliminar" onClick={() => handleDelete(doc)}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination totalItems={documents.length} pageSize={15} currentPage={page} onPageChange={setPage} />
          </>
        )}
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        wide
        title={editing ? `Editar Documento Contable ${editing.consecutive}` : 'Registrar Documento Contable'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancelar</button>
            <button type="submit" form="acc-doc-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Registrar documento'}
            </button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="acc-doc-form" onSubmit={handleSave} className="form-grid-3">
          <div className="form-field">
            <label className="form-label">Consecutivo <span className="req">*</span></label>
            <input className="input mono" value={form.consecutive} onChange={(e) => setForm({ ...form, consecutive: e.target.value })} required />
          </div>
          <div className="form-field">
            <label className="form-label">Fecha de Recepción <span className="req">*</span></label>
            <input type="date" className="input" value={form.received_date} onChange={(e) => setForm({ ...form, received_date: e.target.value })} required />
          </div>
          <div className="form-field">
            <label className="form-label">Fecha de Entrega</label>
            <input type="date" className="input" value={form.delivery_date} onChange={(e) => setForm({ ...form, delivery_date: e.target.value })} />
          </div>

          <div className="form-field span-2">
            <label className="form-label">Asunto / Descripción Contable <span className="req">*</span></label>
            <input
              className="input"
              placeholder="Ej. Comprobantes de recaudo marzo 2027"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
          </div>
          <div className="form-field">
            <label className="form-label">Cantidad (unidades/folios)</label>
            <input type="number" min="1" className="input" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
          </div>

          <AccountingUnitSelect
            label="Unidad Contable (RF07)"
            units={units}
            value={form.classification_sub}
            onChange={(val) => setForm({ ...form, classification_sub: val })}
            onUnitCreated={() => onRefresh()}
            notify={notify}
          />

          <AccountingCategoryInput
            label="Cat. Contable"
            value={form.accounting_category}
            onChange={(val) => setForm({ ...form, accounting_category: val })}
          />

          <div className="form-field">
            <label className="form-label">Tipo Documental <span className="req">*</span></label>
            <select
              className="select"
              value={form.document_type_id}
              onChange={(e) => setForm({ ...form, document_type_id: e.target.value })}
              required
            >
              <option value="">Seleccione...</option>
              {catalogs.document_types.map((dt) => (
                <option key={dt.id} value={dt.id}>{dt.name}</option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Dependencia <span className="req">*</span></label>
            <select
              className="select"
              value={form.dependency_id}
              onChange={(e) => setForm({ ...form, dependency_id: e.target.value })}
              required
            >
              <option value="">Seleccione...</option>
              {catalogs.dependencies.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Estado</label>
            <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="Recibido">Recibido</option>
              <option value="Clasificado">Clasificado</option>
              <option value="Archivado">Archivado</option>
              <option value="Con novedad">Con novedad</option>
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Carpeta Contable Destino (opcional)</label>
            <select className="select" value={form.folder_id} onChange={(e) => setForm({ ...form, folder_id: e.target.value })}>
              <option value="">Sin asignar aún</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} – {f.name} (Est. {f.shelf_code} / Caja {f.box_code})
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Entregado por <span className="req">*</span></label>
            <input className="input" value={form.delivered_by} onChange={(e) => setForm({ ...form, delivered_by: e.target.value })} required />
          </div>
          <div className="form-field">
            <label className="form-label">Recibido por</label>
            <input className="input" value={form.received_by} onChange={(e) => setForm({ ...form, received_by: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">NIT / Identificación Tercero</label>
            <input className="input mono" value={form.person_identification} onChange={(e) => setForm({ ...form, person_identification: e.target.value })} />
          </div>

          <div className="form-field span-3">
            <label className="form-label">Nombre Tercero / Proveedor (opcional)</label>
            <input className="input" value={form.person_name} onChange={(e) => setForm({ ...form, person_name: e.target.value })} />
          </div>

          <div className="form-field span-3">
            <label className="form-label">Observaciones o Novedades</label>
            <textarea className="textarea" value={form.observations} onChange={(e) => setForm({ ...form, observations: e.target.value })} />
          </div>
        </form>
      </Modal>

      {/* Notes Modal */}
      <Modal
        open={Boolean(notesModalDoc)}
        onClose={() => setNotesModalDoc(null)}
        title={`Observaciones y Novedades – ${notesModalDoc?.consecutive || ''}`}
      >
        <form onSubmit={handleAddNote} className="stack-sm mb-3">
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Tipo de anotación</label>
              <select className="select" value={newNote.note_type} onChange={(e) => setNewNote({ ...newNote, note_type: e.target.value })}>
                <option value="Novedad">Novedad</option>
                <option value="Observación">Observación</option>
                <option value="Incidente">Incidente</option>
                <option value="Actualización">Actualización</option>
              </select>
            </div>
            <div className="form-field" style={{ justifyContent: 'flex-end' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13px', cursor: 'pointer', paddingBottom: '8px' }}>
                <input
                  type="checkbox"
                  checked={newNote.mark_with_novelty}
                  onChange={(e) => setNewNote({ ...newNote, mark_with_novelty: e.target.checked })}
                />
                Marcar como "Con novedad"
              </label>
            </div>
          </div>
          <div className="form-field">
            <label className="form-label">Descripción <span className="req">*</span></label>
            <textarea className="textarea" value={newNote.description} onChange={(e) => setNewNote({ ...newNote, description: e.target.value })} required />
          </div>
          <div>
            <button type="submit" className="btn btn-primary btn-sm">
              <MessageSquarePlus size={14} /> Registrar novedad
            </button>
          </div>
        </form>

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: '14px' }}>
          <strong className="text-sm">Historial de anotaciones ({notesList.length})</strong>
          {notesList.length === 0 ? (
            <p className="text-muted text-sm">No se han registrado novedades adicionales.</p>
          ) : (
            <div className="stack-xs mt-2">
              {notesList.map((n) => (
                <div key={n.id} className={`note-item ${n.note_type === 'Novedad' || n.note_type === 'Incidente' ? 'is-warning' : ''}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', gap: '8px' }}>
                    <span className={`badge ${n.note_type === 'Novedad' || n.note_type === 'Incidente' ? 'badge-warning' : 'badge-info'}`}>
                      {n.note_type}
                    </span>
                    <small className="text-muted">{n.created_by} • {n.created_at}</small>
                  </div>
                  <div>{n.description}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
