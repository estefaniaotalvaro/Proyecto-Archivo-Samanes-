import React, { useEffect, useState } from 'react';
import { Edit2, FileCheck2, MessageSquarePlus, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../../api.js';
import { GRADES_RF07, todayIso } from '../../constantes.js';
import Modal from '../../componentes/Modal.jsx';
import StatusBadge from '../../componentes/InsigniaEstado.jsx';
import LocationBadge from '../../componentes/InsigniaUbicacion.jsx';
import EmptyState from '../../componentes/EstadoVacio.jsx';
import LoadingState from '../../componentes/EstadoCarga.jsx';
import Pagination from '../../componentes/Paginacion.jsx';

const DOCUMENTAL_GROUPS = ['General', 'Grados'];

const EMPTY_FORM = {
  consecutive: '',
  received_date: todayIso(),
  delivery_date: todayIso(),
  dependency_id: '',
  document_type_id: '',
  classification_group: 'General',
  classification_sub: '',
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

export default function DocumentsPage({ user, catalogs, notify }) {
  const [documents, setDocuments] = useState([]);
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    q: '',
    dependency_id: '',
    classification_group: '',
    status: '',
    from_date: '',
    to_date: ''
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [notesModalDoc, setNotesModalDoc] = useState(null);
  const [notesList, setNotesList] = useState([]);
  const [newNote, setNewNote] = useState({ note_type: 'Novedad', description: '', mark_with_novelty: true });

  const loadDocuments = async (activeFilters = filters) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ exclude_classification: 'Contabilidad' });
      Object.entries(activeFilters).forEach(([k, v]) => {
        if (v) sp.set(k, v);
      });
      const [docsRes, foldersRes] = await Promise.all([
        api.get(`/api/documents?${sp.toString()}`),
        api.get('/api/inventory/folders?exclude_classification=Contabilidad')
      ]);
      setDocuments(docsRes.documents);
      setPage(1);
      setFolders(foldersRes.folders);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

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
      dependency_id: catalogs.dependencies[0]?.id ? String(catalogs.dependencies[0].id) : '',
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
      classification_group: DOCUMENTAL_GROUPS.includes(doc.classification_group) ? doc.classification_group : 'General',
      classification_sub: doc.classification_sub || '',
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
        classification_sub: form.classification_group === 'Grados' ? form.classification_sub : ''
      };
      if (editing) {
        await api.put(`/api/documents/${editing.id}`, payload);
        notify('Documento recibido actualizado correctamente.');
      } else {
        await api.post('/api/documents', payload);
        notify('Entrega / documento recibido registrado correctamente.');
      }
      setModalOpen(false);
      loadDocuments();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (doc) => {
    if (!window.confirm(`¿Eliminar el registro ${doc.consecutive} (${doc.title})?`)) return;
    try {
      await api.del(`/api/documents/${doc.id}`);
      notify('Registro eliminado.');
      loadDocuments();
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
      notify('Observación / novedad registrada.');
      loadDocuments();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge badge-brand" style={{ marginBottom: '6px' }}>Gestión Documental</span>
          <h1 className="page-title">Recepción y Entregas de Documentos</h1>
          <p className="page-subtitle">
            Control de recepción documental por dependencia, consecutivos, fechas de entrega, clasificación por grados (1A–11B) y novedades (RF01–RF03, RF06–RF07). Los documentos contables se gestionan en el módulo de Contabilidad.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> Registrar documento recibido
        </button>
      </div>

      <div className="card card-filter">
        <div className="filter-bar compact">
          <div className="form-field" style={{ flex: '1 1 220px' }}>
            <label className="form-label">Buscar</label>
            <input
              className="input"
              placeholder="Consecutivo, título, responsable, identificación..."
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
          <div className="form-field" style={{ minWidth: '175px' }}>
            <label className="form-label">Dependencia</label>
            <select
              className="select"
              value={filters.dependency_id}
              onChange={(e) => setFilters({ ...filters, dependency_id: e.target.value })}
            >
              <option value="">Todas</option>
              {catalogs.dependencies.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div className="form-field" style={{ minWidth: '150px' }}>
            <label className="form-label">Clasificación</label>
            <select
              className="select"
              value={filters.classification_group}
              onChange={(e) => setFilters({ ...filters, classification_group: e.target.value })}
            >
              <option value="">Todas</option>
              {DOCUMENTAL_GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
          <div className="form-field" style={{ width: '140px' }}>
            <label className="form-label">Desde</label>
            <input
              type="date"
              className="input"
              value={filters.from_date}
              onChange={(e) => setFilters({ ...filters, from_date: e.target.value })}
            />
          </div>
          <div className="form-field" style={{ width: '140px' }}>
            <label className="form-label">Hasta</label>
            <input
              type="date"
              className="input"
              value={filters.to_date}
              onChange={(e) => setFilters({ ...filters, to_date: e.target.value })}
            />
          </div>
          <div className="actions-row">
            <button type="button" className="btn btn-primary" onClick={() => loadDocuments(filters)}>
              <Search size={14} /> Filtrar
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                const cleared = { q: '', dependency_id: '', classification_group: '', status: '', from_date: '', to_date: '' };
                setFilters(cleared);
                loadDocuments(cleared);
              }}
            >
              Limpiar
            </button>
          </div>
        </div>
      </div>

      <div className="card card-flush">
        {loading ? (
          <LoadingState message="Cargando documentos recibidos..." />
        ) : documents.length === 0 ? (
          <EmptyState
            icon={FileCheck2}
            title="No hay entregas o documentos recibidos"
            description="Registre los documentos recibidos por cada dependencia para llevar el control de consecutivos, fechas, clasificación y novedades."
            action={
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                <Plus size={15} /> Registrar primera entrega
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
                    <th>Documento y Dependencia</th>
                    <th>Clasificación</th>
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
                        {doc.delivery_date && doc.delivery_date !== doc.received_date && (
                          <div><small className="text-muted">Ent: {doc.delivery_date}</small></div>
                        )}
                      </td>
                      <td>
                        <div className="text-strong">{doc.title}</div>
                        <div className="text-xs text-muted">
                          {doc.dependency_name} • {doc.document_type_name} ({doc.quantity} und.)
                        </div>
                        {doc.person_name && (
                          <div className="text-xs text-muted">
                            Titular: {doc.person_name} {doc.person_identification ? `(${doc.person_identification})` : ''}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="badge badge-brand">{doc.classification_group}</span>
                        {doc.classification_sub && (
                          <div className="mt-1">
                            <span className="badge badge-neutral">{doc.classification_sub}</span>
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
                          <div className="mt-1 text-xs text-muted">
                            {doc.notes_count} nota(s)
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="actions-row">
                          <button type="button" className="btn btn-ghost btn-sm" title="Observaciones y novedades (RF06)" onClick={() => openNotes(doc)}>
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

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        wide
        title={editing ? `Editar Entrega ${editing.consecutive}` : 'Registrar Documento Recibido / Entrega'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="doc-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Registrar entrega'}
            </button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="doc-form" onSubmit={handleSave} className="form-grid-3">
          <div className="form-field">
            <label className="form-label">Consecutivo de Entrega (RF03) <span className="req">*</span></label>
            <input
              className="input mono"
              value={form.consecutive}
              onChange={(e) => setForm({ ...form, consecutive: e.target.value })}
              required
            />
          </div>
          <div className="form-field">
            <label className="form-label">Fecha de Recepción <span className="req">*</span></label>
            <input
              type="date"
              className="input"
              value={form.received_date}
              onChange={(e) => setForm({ ...form, received_date: e.target.value })}
              required
            />
          </div>
          <div className="form-field">
            <label className="form-label">Fecha de Entrega</label>
            <input
              type="date"
              className="input"
              value={form.delivery_date}
              onChange={(e) => setForm({ ...form, delivery_date: e.target.value })}
            />
          </div>

          <div className="form-field span-2">
            <label className="form-label">Asunto / Descripción del Documento <span className="req">*</span></label>
            <input
              className="input"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Ej. Actas de comisión académica primer periodo"
              required
            />
          </div>
          <div className="form-field">
            <label className="form-label">Cantidad (unidades/folios)</label>
            <input
              type="number"
              min="1"
              className="input"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            />
          </div>

          <div className="form-field">
            <label className="form-label">Dependencia Remitente <span className="req">*</span></label>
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
            <label className="form-label">Estado</label>
            <select
              className="select"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="Recibido">Recibido</option>
              <option value="Clasificado">Clasificado</option>
              <option value="Archivado">Archivado</option>
              <option value="Con novedad">Con novedad</option>
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Clasificación Documental</label>
            <select
              className="select"
              value={form.classification_group}
              onChange={(e) => setForm({ ...form, classification_group: e.target.value, classification_sub: '' })}
            >
              {DOCUMENTAL_GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          {form.classification_group === 'Grados' ? (
            <div className="form-field">
              <label className="form-label">Grado Escolar (1A a 11B)</label>
              <select
                className="select"
                value={form.classification_sub}
                onChange={(e) => setForm({ ...form, classification_sub: e.target.value })}
              >
                <option value="">Seleccione grado...</option>
                {GRADES_RF07.map((g) => (
                  <option key={g} value={g}>Grado {g}</option>
                ))}
              </select>
            </div>
          ) : null}

          <div className={`form-field ${form.classification_group === 'Grados' ? '' : 'span-2'}`}>
            <label className="form-label">Carpeta Física Destino (opcional)</label>
            <select
              className="select"
              value={form.folder_id}
              onChange={(e) => setForm({ ...form, folder_id: e.target.value })}
            >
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
            <input
              className="input"
              value={form.delivered_by}
              onChange={(e) => setForm({ ...form, delivered_by: e.target.value })}
              placeholder="Nombre de quien entrega"
              required
            />
          </div>
          <div className="form-field">
            <label className="form-label">Recibido por</label>
            <input
              className="input"
              value={form.received_by}
              onChange={(e) => setForm({ ...form, received_by: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Identificación Titular (opcional)</label>
            <input
              className="input"
              value={form.person_identification}
              onChange={(e) => setForm({ ...form, person_identification: e.target.value })}
              placeholder="Cédula, TI o NIT"
            />
          </div>

          <div className="form-field span-3">
            <label className="form-label">Nombre Titular / Referencia (opcional)</label>
            <input
              className="input"
              value={form.person_name}
              onChange={(e) => setForm({ ...form, person_name: e.target.value })}
              placeholder="Persona o estudiante relacionado con el documento"
            />
          </div>

          <div className="form-field span-3">
            <label className="form-label">Observaciones o Novedades (RF06)</label>
            <textarea
              className="textarea"
              value={form.observations}
              onChange={(e) => setForm({ ...form, observations: e.target.value })}
              placeholder="Estado físico de entrega, folios faltantes, soportes anexos..."
            />
          </div>
        </form>
      </Modal>

      {/* Notes / Novedades Modal (RF06) */}
      <Modal
        open={Boolean(notesModalDoc)}
        onClose={() => setNotesModalDoc(null)}
        title={`Observaciones y Novedades – ${notesModalDoc?.consecutive || ''}`}
      >
        <form onSubmit={handleAddNote} className="stack-sm mb-3">
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Tipo de anotación</label>
              <select
                className="select"
                value={newNote.note_type}
                onChange={(e) => setNewNote({ ...newNote, note_type: e.target.value })}
              >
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
                Marcar entrega como "Con novedad"
              </label>
            </div>
          </div>
          <div className="form-field">
            <label className="form-label">Descripción <span className="req">*</span></label>
            <textarea
              className="textarea"
              value={newNote.description}
              onChange={(e) => setNewNote({ ...newNote, description: e.target.value })}
              placeholder="Describa la novedad o seguimiento del documento..."
              required
            />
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
                <div
                  key={n.id}
                  className={`note-item ${n.note_type === 'Novedad' || n.note_type === 'Incidente' ? 'is-warning' : ''}`}
                >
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
