import React, { useEffect, useState } from 'react';
import { BookOpenCheck, Edit2, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../../../api.js';
import Modal from '../../../componentes/Modal.jsx';
import StatusBadge from '../../../componentes/InsigniaEstado.jsx';
import LocationBadge from '../../../componentes/InsigniaUbicacion.jsx';
import EmptyState from '../../../componentes/EstadoVacio.jsx';
import LoadingState from '../../../componentes/EstadoCarga.jsx';
import Pagination from '../../../componentes/Paginacion.jsx';

const EMPTY_HIST = {
  code: '',
  title: '',
  period_year: '',
  record_date: '',
  dependency_id: '',
  document_type_id: '',
  person_name: '',
  person_identification: '',
  folder_id: '',
  shelf_id: '',
  box_id: '',
  conservation_status: 'Bueno',
  description: '',
  observations: ''
};

export default function HistoricalRecordsTab({ catalogs, notify, onCountChange }) {
  const [records, setRecords] = useState([]);
  const [folders, setFolders] = useState([]);
  const [shelves, setShelves] = useState([]);
  const [boxes, setBoxes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ q: '', dependency_id: '', period_year: '', conservation_status: '' });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_HIST);
  const [formError, setFormError] = useState('');

  const loadData = async (active = filters) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      Object.entries(active).forEach(([k, v]) => v && sp.set(k, v));
      const [hRes, fRes, sRes, bRes] = await Promise.all([
        api.get(`/api/historical?${sp.toString()}`),
        api.get('/api/inventory/folders'),
        api.get('/api/locations/shelves'),
        api.get('/api/locations/boxes')
      ]);
      setRecords(hRes.records);
      setPage(1);
      onCountChange?.(hRes.records.length);
      setFolders(fRes.folders);
      setShelves(sRes.shelves);
      setBoxes(bRes.boxes);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setFormError('');
    const histDep = catalogs.dependencies.find((d) => d.name.toLowerCase().includes('hist')) || catalogs.dependencies[0];
    const histDt = catalogs.document_types.find((d) => d.name.toLowerCase().includes('hist')) || catalogs.document_types[0];
    setForm({
      ...EMPTY_HIST,
      dependency_id: histDep ? String(histDep.id) : '',
      document_type_id: histDt ? String(histDt.id) : ''
    });
    setModalOpen(true);
  };

  const openEdit = (rec) => {
    setEditing(rec);
    setFormError('');
    setForm({
      code: rec.code,
      title: rec.title,
      period_year: rec.period_year || '',
      record_date: rec.record_date || '',
      dependency_id: String(rec.dependency_id),
      document_type_id: String(rec.document_type_id),
      person_name: rec.person_name || '',
      person_identification: rec.person_identification || '',
      folder_id: rec.folder_id ? String(rec.folder_id) : '',
      shelf_id: rec.shelf_id ? String(rec.shelf_id) : '',
      box_id: rec.box_id ? String(rec.box_id) : '',
      conservation_status: rec.conservation_status || 'Bueno',
      description: rec.description || '',
      observations: rec.observations || ''
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      if (editing) {
        await api.put(`/api/historical/${editing.id}`, form);
        notify('Registro histórico actualizado.');
      } else {
        await api.post('/api/historical', form);
        notify('Registro histórico guardado correctamente (RF22).');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const handleDelete = async (rec) => {
    if (!window.confirm(`¿Eliminar registro histórico ${rec.code}?`)) return;
    try {
      await api.del(`/api/historical/${rec.id}`);
      notify('Registro histórico eliminado.');
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div>
      <div className="info-panel mb-3">
        <strong>Fondo Histórico Institucional (RF21–RF22):</strong> consulta, conservación y registro de documentos históricos de periodos anteriores y valor permanente del colegio, independiente del archivo activo y de Contabilidad.
      </div>

      <div className="card card-filter">
        <div className="filter-bar compact">
          <div className="form-field" style={{ flex: '1 1 220px' }}>
            <label className="form-label">Consultar registros históricos</label>
            <input
              className="input"
              placeholder="Código, título, persona, identificación o descripción..."
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
          <div className="form-field" style={{ minWidth: '165px' }}>
            <label className="form-label">Dependencia</label>
            <select className="select" value={filters.dependency_id} onChange={(e) => setFilters({ ...filters, dependency_id: e.target.value })}>
              <option value="">Todas</option>
              {catalogs.dependencies.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="form-field" style={{ width: '125px' }}>
            <label className="form-label">Año / Periodo</label>
            <input className="input" placeholder="Ej. 2015" value={filters.period_year} onChange={(e) => setFilters({ ...filters, period_year: e.target.value })} />
          </div>
          <div className="form-field" style={{ minWidth: '135px' }}>
            <label className="form-label">Conservación</label>
            <select className="select" value={filters.conservation_status} onChange={(e) => setFilters({ ...filters, conservation_status: e.target.value })}>
              <option value="">Todos</option>
              <option value="Bueno">Bueno</option>
              <option value="Regular">Regular</option>
              <option value="Delicado">Delicado</option>
              <option value="Restauración">Restauración</option>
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
                const cleared = { q: '', dependency_id: '', period_year: '', conservation_status: '' };
                setFilters(cleared);
                loadData(cleared);
              }}
            >
              Limpiar
            </button>
            <button type="button" className="btn btn-accent" onClick={openCreate}>
              <Plus size={14} /> Nuevo histórico
            </button>
          </div>
        </div>
      </div>

      <div className="card card-flush">
        {loading ? (
          <LoadingState message="Cargando registros históricos..." />
        ) : records.length === 0 ? (
          <EmptyState
            icon={BookOpenCheck}
            title="No hay registros históricos"
            description="Incorpore documentos históricos del Colegio Los Samanes con su año, estado de conservación y ubicación física."
            action={
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                <Plus size={15} /> Registrar primer histórico
              </button>
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Código / Periodo</th>
                    <th>Documento Histórico</th>
                    <th>Dependencia / Tipo</th>
                    <th>Ubicación Física</th>
                    <th>Conservación</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {records.slice((page - 1) * 15, page * 15).map((rec) => (
                    <tr key={rec.id}>
                      <td>
                        <div className="mono text-strong text-brand">{rec.code}</div>
                        <span className="badge badge-neutral mt-1">{rec.period_year || 'Sin año'}</span>
                      </td>
                      <td>
                        <div className="text-strong">{rec.title}</div>
                        {rec.person_name && (
                          <small className="text-muted">
                            Titular: {rec.person_name} {rec.person_identification ? `(${rec.person_identification})` : ''}
                          </small>
                        )}
                        {rec.description && (
                          <div className="text-xs text-muted mt-1">{rec.description}</div>
                        )}
                      </td>
                      <td>
                        <div>{rec.dependency_name}</div>
                        <small className="text-muted">{rec.document_type_name}</small>
                      </td>
                      <td>
                        <LocationBadge shelf={rec.shelf_code} box={rec.box_code} folder={rec.folder_code} />
                      </td>
                      <td><StatusBadge status={rec.conservation_status} /></td>
                      <td>
                        <div className="actions-row">
                          <button type="button" className="btn btn-ghost btn-sm" title="Editar" onClick={() => openEdit(rec)}>
                            <Edit2 size={15} />
                          </button>
                          <button type="button" className="btn btn-ghost-danger btn-sm" title="Eliminar" onClick={() => handleDelete(rec)}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination totalItems={records.length} pageSize={15} currentPage={page} onPageChange={setPage} />
          </>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        wide
        title={editing ? `Editar Registro Histórico ${editing.code}` : 'Registrar Documento Histórico (RF22)'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancelar</button>
            <button type="submit" form="hist-form" className="btn btn-primary">Guardar registro histórico</button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="hist-form" onSubmit={handleSave} className="form-grid-3">
          <div className="form-field">
            <label className="form-label">Código Histórico <span className="req">*</span></label>
            <input className="input mono" placeholder="Ej. HIS-2010-001" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Título / Asunto <span className="req">*</span></label>
            <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </div>

          <div className="form-field">
            <label className="form-label">Año / Periodo Histórico</label>
            <input className="input" placeholder="Ej. 2005–2010" value={form.period_year} onChange={(e) => setForm({ ...form, period_year: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Fecha Original Documento</label>
            <input type="date" className="input" value={form.record_date} onChange={(e) => setForm({ ...form, record_date: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Estado de Conservación</label>
            <select className="select" value={form.conservation_status} onChange={(e) => setForm({ ...form, conservation_status: e.target.value })}>
              <option value="Bueno">Bueno</option>
              <option value="Regular">Regular</option>
              <option value="Delicado">Delicado</option>
              <option value="Restauración">Restauración</option>
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Dependencia de Origen <span className="req">*</span></label>
            <select className="select" value={form.dependency_id} onChange={(e) => setForm({ ...form, dependency_id: e.target.value })} required>
              <option value="">Seleccione...</option>
              {catalogs.dependencies.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Tipo Documental <span className="req">*</span></label>
            <select className="select" value={form.document_type_id} onChange={(e) => setForm({ ...form, document_type_id: e.target.value })} required>
              <option value="">Seleccione...</option>
              {catalogs.document_types.map((dt) => <option key={dt.id} value={dt.id}>{dt.name}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Carpeta Física (opcional)</label>
            <select
              className="select"
              value={form.folder_id}
              onChange={(e) => {
                const nextFolder = e.target.value;
                setForm({
                  ...form,
                  folder_id: nextFolder,
                  box_id: nextFolder ? '' : form.box_id,
                  shelf_id: nextFolder ? '' : form.shelf_id
                });
              }}
            >
              <option value="">Sin carpeta</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.code} – {f.name} (Est. {f.shelf_code} / Caja {f.box_code})</option>)}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Caja (si no usa carpeta)</label>
            <select
              className="select"
              value={form.box_id}
              disabled={Boolean(form.folder_id)}
              onChange={(e) => {
                const nextBox = e.target.value;
                setForm({
                  ...form,
                  box_id: nextBox,
                  shelf_id: nextBox ? '' : form.shelf_id
                });
              }}
            >
              <option value="">{form.folder_id ? 'Definida por la carpeta' : 'Ninguna'}</option>
              {boxes.map((b) => <option key={b.id} value={b.id}>{b.code} (Est. {b.shelf_code})</option>)}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Estante (si no usa carpeta ni caja)</label>
            <select
              className="select"
              value={form.shelf_id}
              disabled={Boolean(form.folder_id || form.box_id)}
              onChange={(e) => setForm({ ...form, shelf_id: e.target.value })}
            >
              <option value="">{form.folder_id ? 'Definido por la carpeta' : form.box_id ? 'Definido por la caja' : 'Ninguno'}</option>
              {shelves.map((s) => <option key={s.id} value={s.id}>{s.code} – {s.name}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Identificación Relacionada</label>
            <input className="input mono" value={form.person_identification} onChange={(e) => setForm({ ...form, person_identification: e.target.value })} />
          </div>

          <div className="form-field span-3">
            <label className="form-label">Nombre / Persona Relacionada</label>
            <input className="input" value={form.person_name} onChange={(e) => setForm({ ...form, person_name: e.target.value })} />
          </div>
          <div className="form-field span-3">
            <label className="form-label">Descripción del Contenido</label>
            <textarea className="textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="form-field span-3">
            <label className="form-label">Observaciones</label>
            <textarea className="textarea" value={form.observations} onChange={(e) => setForm({ ...form, observations: e.target.value })} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
