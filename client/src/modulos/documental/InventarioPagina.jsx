import React, { useEffect, useState } from 'react';
import {
  Box,
  Edit2,
  Eye,
  FileText,
  Folder,
  Layers,
  Plus,
  Search,
  Trash2
} from 'lucide-react';
import { api } from '../../api.js';
import { GRADES_RF07 } from '../../constantes.js';
import Modal from '../../componentes/Modal.jsx';
import StatusBadge from '../../componentes/InsigniaEstado.jsx';
import LocationBadge from '../../componentes/InsigniaUbicacion.jsx';
import EmptyState from '../../componentes/EstadoVacio.jsx';
import LoadingState from '../../componentes/EstadoCarga.jsx';
import Pagination from '../../componentes/Paginacion.jsx';
import HierarchyTreeTab from './componentes/ArbolUbicacionTab.jsx';
import ShelfBoxTab from './componentes/EstantesCajasTab.jsx';
import FolderDetailModal from './componentes/DetalleCarpetaModal.jsx';

const DOCUMENTAL_GROUPS = ['General', 'Grados'];
const DEFAULT_DOCUMENTAL_CATEGORIES = [
  'Académico',
  'Contabilidad',
  'Administrativo',
  'Talento humano',
  'Matrículas',
  'Históricos',
  'General'
];

export default function InventoryPage({ catalogs, notify }) {
  const [tab, setTab] = useState('hierarchy');
  const [shelves, setShelves] = useState([]);
  const [boxes, setBoxes] = useState([]);
  const [folders, setFolders] = useState([]);
  const [allFolders, setAllFolders] = useState([]);
  const [expedientes, setExpedientes] = useState([]);
  const [tree, setTree] = useState([]);
  const [categories, setCategories] = useState([]);
  const [availableCategories, setAvailableCategories] = useState(DEFAULT_DOCUMENTAL_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [folderPage, setFolderPage] = useState(1);
  const [expPage, setExpPage] = useState(1);

  const [folderFilter, setFolderFilter] = useState({
    q: '',
    dependency_id: '',
    classification_group: '',
    box_id: ''
  });
  const [expFilter, setExpFilter] = useState({ q: '', folder_id: '', dependency_id: '' });

  // Modals
  const [shelfModal, setShelfModal] = useState({ open: false, editing: null });
  const [shelfForm, setShelfForm] = useState({
    code: '',
    name: '',
    category: 'General',
    location_area: 'Archivo Central',
    levels: 5,
    notes: ''
  });

  const [boxModal, setBoxModal] = useState({ open: false, editing: null });
  const [boxForm, setBoxForm] = useState({ code: '', shelf_id: '', level_label: 'Nivel 1', max_folders: 10, description: '' });

  const [folderModal, setFolderModal] = useState({ open: false, editing: null });
  const [folderForm, setFolderForm] = useState({
    code: '',
    name: '',
    box_id: '',
    dependency_id: '',
    document_type_id: '',
    classification_group: 'General',
    classification_sub: '',
    year: 2027,
    folios_count: 0,
    status: 'Disponible',
    notes: ''
  });

  const [expModal, setExpModal] = useState({ open: false, editing: null });
  const [expForm, setExpForm] = useState({
    code: '',
    name: '',
    folder_id: '',
    subject_name: '',
    subject_id_number: '',
    dependency_id: '',
    document_type_id: '',
    document_date: '',
    folios_count: 0,
    status: 'Disponible',
    notes: ''
  });

  const [detailFolderId, setDetailFolderId] = useState(null);
  const [formError, setFormError] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const fSp = new URLSearchParams({ exclude_classification: 'Contabilidad' });
      Object.entries(folderFilter).forEach(([k, v]) => v && fSp.set(k, v));
      const eSp = new URLSearchParams();
      Object.entries(expFilter).forEach(([k, v]) => v && eSp.set(k, v));

      const [shRes, bxRes, trRes, flRes, allFlRes, exRes] = await Promise.all([
        api.get('/api/locations/shelves'),
        api.get('/api/locations/boxes'),
        api.get('/api/locations/hierarchy'),
        api.get(`/api/inventory/folders?${fSp.toString()}`),
        api.get('/api/inventory/folders'),
        api.get(`/api/inventory/expedientes?${eSp.toString()}`)
      ]);
      setShelves(shRes.shelves);
      setBoxes(bxRes.boxes);
      setTree(trRes.tree || []);
      setCategories(trRes.categories || []);
      if (Array.isArray(trRes.available_categories) && trRes.available_categories.length > 0) {
        setAvailableCategories(trRes.available_categories);
      }
      setFolders(flRes.folders);
      setAllFolders(allFlRes.folders);
      setExpedientes(exRes.expedientes);
      setFolderPage(1);
      setExpPage(1);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Shelf handlers
  const openShelfForm = (editing = null, defaultCategory = '') => {
    setFormError('');
    setShelfModal({ open: true, editing });
    setShelfForm(
      editing
        ? {
            code: editing.code,
            name: editing.name,
            category: editing.category || 'General',
            location_area: editing.location_area,
            levels: editing.levels,
            notes: editing.notes || ''
          }
        : {
            code: '',
            name: '',
            category: defaultCategory || 'General',
            location_area: 'Archivo Central',
            levels: 5,
            notes: ''
          }
    );
  };

  const saveShelf = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      if (shelfModal.editing) {
        await api.put(`/api/locations/shelves/${shelfModal.editing.id}`, shelfForm);
        notify('Estante actualizado.');
      } else {
        await api.post('/api/locations/shelves', shelfForm);
        notify('Estante registrado.');
      }
      setShelfModal({ open: false, editing: null });
      loadAll();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const deleteShelf = async (s) => {
    if (!window.confirm(`¿Eliminar estante ${s.code}?`)) return;
    try {
      await api.del(`/api/locations/shelves/${s.id}`);
      notify('Estante eliminado.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  // Box handlers
  const openBoxForm = (editing = null, defaultShelfId = null) => {
    setFormError('');
    setBoxModal({ open: true, editing });
    setBoxForm(
      editing
        ? {
            code: editing.code,
            shelf_id: String(editing.shelf_id),
            level_label: editing.level_label,
            max_folders: editing.max_folders,
            description: editing.description || ''
          }
        : {
            code: '',
            shelf_id: defaultShelfId ? String(defaultShelfId) : (shelves[0]?.id ? String(shelves[0].id) : ''),
            level_label: 'Nivel 1',
            max_folders: 10,
            description: ''
          }
    );
  };

  const saveBox = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      if (boxModal.editing) {
        await api.put(`/api/locations/boxes/${boxModal.editing.id}`, boxForm);
        notify('Caja actualizada.');
      } else {
        await api.post('/api/locations/boxes', boxForm);
        notify('Caja registrada.');
      }
      setBoxModal({ open: false, editing: null });
      loadAll();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const deleteBox = async (b) => {
    if (!window.confirm(`¿Eliminar caja ${b.code}?`)) return;
    try {
      await api.del(`/api/locations/boxes/${b.id}`);
      notify('Caja eliminada.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  // Folder handlers (Documental: General / Grados)
  const openFolderForm = (editing = null, defaultBoxId = null) => {
    setFormError('');
    setFolderModal({ open: true, editing });
    setFolderForm(
      editing
        ? {
            code: editing.code,
            name: editing.name,
            box_id: String(editing.box_id),
            dependency_id: String(editing.dependency_id),
            document_type_id: String(editing.document_type_id),
            classification_group: DOCUMENTAL_GROUPS.includes(editing.classification_group) ? editing.classification_group : 'General',
            classification_sub: editing.classification_sub || '',
            year: editing.year || 2027,
            folios_count: editing.folios_count || 0,
            status: editing.status || 'Disponible',
            notes: editing.notes || ''
          }
        : {
            code: '',
            name: '',
            box_id: defaultBoxId ? String(defaultBoxId) : (boxes[0]?.id ? String(boxes[0].id) : ''),
            dependency_id: catalogs.dependencies[0]?.id ? String(catalogs.dependencies[0].id) : '',
            document_type_id: catalogs.document_types[0]?.id ? String(catalogs.document_types[0].id) : '',
            classification_group: 'General',
            classification_sub: '',
            year: 2027,
            folios_count: 0,
            status: 'Disponible',
            notes: ''
          }
    );
  };

  const saveFolder = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      const payload = {
        ...folderForm,
        classification_sub: folderForm.classification_group === 'Grados' ? folderForm.classification_sub : ''
      };
      if (folderModal.editing) {
        await api.put(`/api/inventory/folders/${folderModal.editing.id}`, payload);
        notify('Carpeta actualizada.');
      } else {
        await api.post('/api/inventory/folders', payload);
        notify('Carpeta registrada en el inventario.');
      }
      setFolderModal({ open: false, editing: null });
      loadAll();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const deleteFolder = async (f) => {
    if (!window.confirm(`¿Eliminar carpeta ${f.code} (${f.name})?`)) return;
    try {
      await api.del(`/api/inventory/folders/${f.id}`);
      notify('Carpeta eliminada.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  // Expediente handlers
  const openExpForm = (editing = null, defaultFolderId = null) => {
    setFormError('');
    setExpModal({ open: true, editing });
    setExpForm(
      editing
        ? {
            code: editing.code,
            name: editing.name,
            folder_id: String(editing.folder_id),
            subject_name: editing.subject_name || '',
            subject_id_number: editing.subject_id_number || '',
            dependency_id: String(editing.dependency_id),
            document_type_id: String(editing.document_type_id),
            document_date: editing.document_date || '',
            folios_count: editing.folios_count || 0,
            status: editing.status || 'Disponible',
            notes: editing.notes || ''
          }
        : {
            code: '',
            name: '',
            folder_id: defaultFolderId ? String(defaultFolderId) : (allFolders[0]?.id ? String(allFolders[0].id) : ''),
            subject_name: '',
            subject_id_number: '',
            dependency_id: catalogs.dependencies[0]?.id ? String(catalogs.dependencies[0].id) : '',
            document_type_id: catalogs.document_types[0]?.id ? String(catalogs.document_types[0].id) : '',
            document_date: '',
            folios_count: 0,
            status: 'Disponible',
            notes: ''
          }
    );
  };

  const saveExp = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      if (expModal.editing) {
        await api.put(`/api/inventory/expedientes/${expModal.editing.id}`, expForm);
        notify('Expediente actualizado.');
      } else {
        await api.post('/api/inventory/expedientes', expForm);
        notify('Expediente registrado.');
      }
      setExpModal({ open: false, editing: null });
      loadAll();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const deleteExp = async (ex) => {
    if (!window.confirm(`¿Eliminar expediente ${ex.code}?`)) return;
    try {
      await api.del(`/api/inventory/expedientes/${ex.id}`);
      notify('Expediente eliminado.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge badge-brand" style={{ marginBottom: '6px' }}>Gestión Documental</span>
          <h1 className="page-title">Inventario Documental y Ubicación Física</h1>
          <p className="page-subtitle">
            Ordenamiento por Estantes, Cajas y Carpetas, control de ocupación por caja (RF11) y expedientes (RF08–RF13, RF30). Las carpetas contables se administran en Contabilidad.
          </p>
        </div>
        <div className="actions-row">
          <button type="button" className="btn btn-secondary" onClick={() => openShelfForm()}>
            <Plus size={15} /> Estante
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => openBoxForm()} disabled={!shelves.length}>
            <Plus size={15} /> Caja
          </button>
          <button type="button" className="btn btn-primary" onClick={() => openFolderForm()} disabled={!boxes.length}>
            <Plus size={15} /> Carpeta
          </button>
          <button type="button" className="btn btn-accent" onClick={() => openExpForm()} disabled={!allFolders.length}>
            <Plus size={15} /> Expediente
          </button>
        </div>
      </div>

      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === 'hierarchy' ? 'active' : ''}`} onClick={() => setTab('hierarchy')}>
          <Layers size={15} /> Explorador por Categorías ({categories.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'folders' ? 'active' : ''}`} onClick={() => setTab('folders')}>
          <Folder size={15} /> Carpetas Documentales ({folders.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'expedientes' ? 'active' : ''}`} onClick={() => setTab('expedientes')}>
          <FileText size={15} /> Expedientes ({expedientes.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'locations' ? 'active' : ''}`} onClick={() => setTab('locations')}>
          <Box size={15} /> Estantes y Cajas ({boxes.length})
        </button>
      </div>

      {loading ? (
        <div className="card">
          <LoadingState message="Cargando inventario físico..." />
        </div>
      ) : null}

      {/* TAB 1: File-Explorer View grouped by Category */}
      {!loading && tab === 'hierarchy' && (
        <HierarchyTreeTab
          categories={categories}
          tree={tree}
          catalogs={catalogs}
          onOpenShelfForm={openShelfForm}
          onOpenBoxForm={openBoxForm}
          onOpenFolderForm={openFolderForm}
          onOpenExpForm={openExpForm}
          onOpenFolderDetail={(id) => setDetailFolderId(id)}
          onDataChanged={loadAll}
          notify={notify}
        />
      )}

      {/* TAB 2: Documental Folders */}
      {!loading && tab === 'folders' && (
        <div>
          <div className="card card-filter">
            <div className="filter-bar compact">
              <div className="form-field" style={{ flex: '1 1 200px' }}>
                <label className="form-label">Buscar carpeta</label>
                <input
                  className="input"
                  placeholder="Código, nombre, caja o estante..."
                  value={folderFilter.q}
                  onChange={(e) => setFolderFilter({ ...folderFilter, q: e.target.value })}
                />
              </div>
              <div className="form-field" style={{ minWidth: '165px' }}>
                <label className="form-label">Dependencia</label>
                <select
                  className="select"
                  value={folderFilter.dependency_id}
                  onChange={(e) => setFolderFilter({ ...folderFilter, dependency_id: e.target.value })}
                >
                  <option value="">Todas</option>
                  {catalogs.dependencies.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div className="form-field" style={{ minWidth: '145px' }}>
                <label className="form-label">Clasificación</label>
                <select
                  className="select"
                  value={folderFilter.classification_group}
                  onChange={(e) => setFolderFilter({ ...folderFilter, classification_group: e.target.value })}
                >
                  <option value="">Todas</option>
                  {DOCUMENTAL_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
              <button type="button" className="btn btn-primary" onClick={loadAll}>
                <Search size={14} /> Filtrar
              </button>
            </div>
          </div>

          <div className="card card-flush">
            {folders.length === 0 ? (
              <EmptyState
                icon={Folder}
                title="No hay carpetas documentales registradas"
                description="Registre carpetas asociadas a una caja física y clasifíquelas en General o por Grados (1A–11B)."
                action={
                  <button type="button" className="btn btn-primary" onClick={() => openFolderForm()} disabled={!boxes.length}>
                    <Plus size={15} /> {boxes.length ? 'Registrar carpeta' : 'Registre primero un estante y caja'}
                  </button>
                }
              />
            ) : (
              <>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Código / Carpeta</th>
                        <th>Ubicación Física</th>
                        <th>Dependencia / Tipo</th>
                        <th>Clasificación</th>
                        <th>Exp. / Folios</th>
                        <th>Estado</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {folders.slice((folderPage - 1) * 15, folderPage * 15).map((f) => (
                        <tr key={f.id}>
                          <td>
                            <div className="mono text-strong text-brand">{f.code}</div>
                            <div className="text-strong">{f.name}</div>
                            <small className="text-muted">Vigencia {f.year}</small>
                          </td>
                          <td>
                            <LocationBadge shelf={f.shelf_code} box={f.box_code} level={f.level_label} />
                          </td>
                          <td>
                            <div>{f.dependency_name}</div>
                            <small className="text-muted">{f.document_type_name}</small>
                          </td>
                          <td>
                            <span className="badge badge-brand">{f.classification_group}</span>
                            {f.classification_sub && <span className="badge badge-neutral" style={{ marginLeft: '4px' }}>{f.classification_sub}</span>}
                          </td>
                          <td>
                            <div>{f.expediente_count} exp.</div>
                            <small className="text-muted">{f.folios_count} folios</small>
                          </td>
                          <td><StatusBadge status={f.status} /></td>
                          <td>
                            <div className="actions-row">
                              <button type="button" className="btn btn-ghost btn-sm" title="Consultar carpeta (RF13)" onClick={() => setDetailFolderId(f.id)}>
                                <Eye size={15} />
                              </button>
                              <button type="button" className="btn btn-ghost btn-sm" title="Editar" onClick={() => openFolderForm(f)}>
                                <Edit2 size={15} />
                              </button>
                              <button type="button" className="btn btn-ghost-danger btn-sm" title="Eliminar" onClick={() => deleteFolder(f)}>
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination totalItems={folders.length} pageSize={15} currentPage={folderPage} onPageChange={setFolderPage} />
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Expedientes */}
      {!loading && tab === 'expedientes' && (
        <div>
          <div className="card card-filter">
            <div className="filter-bar compact">
              <div className="form-field" style={{ flex: '1 1 220px' }}>
                <label className="form-label">Buscar expediente</label>
                <input
                  className="input"
                  placeholder="Código, nombre, titular o identificación..."
                  value={expFilter.q}
                  onChange={(e) => setExpFilter({ ...expFilter, q: e.target.value })}
                />
              </div>
              <div className="form-field" style={{ minWidth: '180px' }}>
                <label className="form-label">Dependencia</label>
                <select
                  className="select"
                  value={expFilter.dependency_id}
                  onChange={(e) => setExpFilter({ ...expFilter, dependency_id: e.target.value })}
                >
                  <option value="">Todas</option>
                  {catalogs.dependencies.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <button type="button" className="btn btn-primary" onClick={loadAll}>
                <Search size={14} /> Filtrar
              </button>
            </div>
          </div>

          <div className="card card-flush">
            {expedientes.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No hay expedientes registrados"
                description="Registre expedientes dentro de las carpetas físicas para facilitar su búsqueda y préstamo."
                action={
                  <button type="button" className="btn btn-primary" onClick={() => openExpForm()} disabled={!allFolders.length}>
                    <Plus size={15} /> Registrar expediente
                  </button>
                }
              />
            ) : (
              <>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Código / Expediente</th>
                        <th>Titular / Identificación</th>
                        <th>Ubicación Física</th>
                        <th>Dependencia / Tipo</th>
                        <th>Estado</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expedientes.slice((expPage - 1) * 15, expPage * 15).map((ex) => (
                        <tr key={ex.id}>
                          <td>
                            <div className="mono text-strong text-brand">{ex.code}</div>
                            <div className="text-strong">{ex.name}</div>
                            {ex.document_date && <small className="text-muted">Fecha: {ex.document_date}</small>}
                          </td>
                          <td>
                            <div>{ex.subject_name || '—'}</div>
                            {ex.subject_id_number && <small className="mono text-muted">{ex.subject_id_number}</small>}
                          </td>
                          <td>
                            <LocationBadge shelf={ex.shelf_code} box={ex.box_code} folder={ex.folder_code} />
                          </td>
                          <td>
                            <div>{ex.dependency_name}</div>
                            <small className="text-muted">{ex.document_type_name}</small>
                          </td>
                          <td><StatusBadge status={ex.status} /></td>
                          <td>
                            <div className="actions-row">
                              <button type="button" className="btn btn-ghost btn-sm" title="Editar" onClick={() => openExpForm(ex)}>
                                <Edit2 size={15} />
                              </button>
                              <button type="button" className="btn btn-ghost-danger btn-sm" title="Eliminar" onClick={() => deleteExp(ex)}>
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination totalItems={expedientes.length} pageSize={15} currentPage={expPage} onPageChange={setExpPage} />
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Shelves & Boxes */}
      {!loading && tab === 'locations' && (
        <ShelfBoxTab
          shelves={shelves}
          boxes={boxes}
          onOpenShelfForm={openShelfForm}
          onDeleteShelf={deleteShelf}
          onOpenBoxForm={openBoxForm}
          onDeleteBox={deleteBox}
        />
      )}

      {/* Shelf Modal */}
      <Modal
        open={shelfModal.open}
        onClose={() => setShelfModal({ open: false, editing: null })}
        title={shelfModal.editing ? `Editar Estante ${shelfModal.editing.code}` : 'Registrar Estante'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setShelfModal({ open: false, editing: null })}>Cancelar</button>
            <button type="submit" form="shelf-form" className="btn btn-primary">Guardar estante</button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="shelf-form" onSubmit={saveShelf} className="form-grid">
          <div className="form-field">
            <label className="form-label">Código Estante <span className="req">*</span></label>
            <input className="input mono" placeholder="Ej. EST-01" value={shelfForm.code} onChange={(e) => setShelfForm({ ...shelfForm, code: e.target.value })} required />
          </div>
          <div className="form-field">
            <label className="form-label">Nombre / Identificación <span className="req">*</span></label>
            <input className="input" placeholder="Ej. Estante Académico 4C" value={shelfForm.name} onChange={(e) => setShelfForm({ ...shelfForm, name: e.target.value })} required />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Categoría Documental <span className="req">*</span></label>
            <input
              className="input"
              list="documental-categories-list"
              placeholder="Ej. Académico, Contabilidad, Administrativo..."
              value={shelfForm.category}
              onChange={(e) => setShelfForm({ ...shelfForm, category: e.target.value })}
              required
            />
            <datalist id="documental-categories-list">
              {availableCategories.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
            <span className="form-hint">
              Agrupa el estante dentro de su carpeta principal en el explorador (ej. Académico, Contabilidad, Administrativo, Talento humano, Matrículas). Puede escribir una categoría nueva si lo necesita.
            </span>
          </div>
          <div className="form-field">
            <label className="form-label">Sala / Ubicación</label>
            <input className="input" value={shelfForm.location_area} onChange={(e) => setShelfForm({ ...shelfForm, location_area: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Número de niveles</label>
            <input type="number" min="1" max="50" className="input" value={shelfForm.levels} onChange={(e) => setShelfForm({ ...shelfForm, levels: e.target.value })} />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Observaciones</label>
            <textarea className="textarea" value={shelfForm.notes} onChange={(e) => setShelfForm({ ...shelfForm, notes: e.target.value })} />
          </div>
        </form>
      </Modal>

      {/* Box Modal */}
      <Modal
        open={boxModal.open}
        onClose={() => setBoxModal({ open: false, editing: null })}
        title={boxModal.editing ? `Editar Caja ${boxModal.editing.code}` : 'Registrar Caja'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setBoxModal({ open: false, editing: null })}>Cancelar</button>
            <button type="submit" form="box-form" className="btn btn-primary">Guardar caja</button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="box-form" onSubmit={saveBox} className="form-grid">
          <div className="form-field">
            <label className="form-label">Código Caja <span className="req">*</span></label>
            <input className="input mono" placeholder="Ej. CAJ-001" value={boxForm.code} onChange={(e) => setBoxForm({ ...boxForm, code: e.target.value })} required />
          </div>
          <div className="form-field">
            <label className="form-label">Estante <span className="req">*</span></label>
            <select className="select" value={boxForm.shelf_id} onChange={(e) => setBoxForm({ ...boxForm, shelf_id: e.target.value })} required>
              <option value="">Seleccione estante...</option>
              {shelves.map((s) => <option key={s.id} value={s.id}>{s.code} – {s.name}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Nivel / Fila</label>
            <input className="input" placeholder="Ej. Nivel 1" value={boxForm.level_label} onChange={(e) => setBoxForm({ ...boxForm, level_label: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Capacidad Máxima de Carpetas (RF11) <span className="req">*</span></label>
            <input type="number" min="1" max="500" className="input" value={boxForm.max_folders} onChange={(e) => setBoxForm({ ...boxForm, max_folders: e.target.value })} required />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Descripción del contenido</label>
            <input className="input" placeholder="Ej. Carpetas académicas 2027" value={boxForm.description} onChange={(e) => setBoxForm({ ...boxForm, description: e.target.value })} />
          </div>
        </form>
      </Modal>

      {/* Documental Folder Modal */}
      <Modal
        open={folderModal.open}
        onClose={() => setFolderModal({ open: false, editing: null })}
        wide
        title={folderModal.editing ? `Editar Carpeta ${folderModal.editing.code}` : 'Registrar Carpeta Documental'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setFolderModal({ open: false, editing: null })}>Cancelar</button>
            <button type="submit" form="folder-form" className="btn btn-primary">Guardar carpeta</button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="folder-form" onSubmit={saveFolder} className="form-grid-3">
          <div className="form-field">
            <label className="form-label">Código Carpeta <span className="req">*</span></label>
            <input className="input mono" placeholder="Ej. CRP-2027-001" value={folderForm.code} onChange={(e) => setFolderForm({ ...folderForm, code: e.target.value })} required />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Nombre / Título de Carpeta <span className="req">*</span></label>
            <input className="input" placeholder="Ej. Actas Académicas – Grado 5A" value={folderForm.name} onChange={(e) => setFolderForm({ ...folderForm, name: e.target.value })} required />
          </div>

          <div className="form-field span-2">
            <label className="form-label">Ubicación Física (Estante / Caja) <span className="req">*</span></label>
            <select className="select" value={folderForm.box_id} onChange={(e) => setFolderForm({ ...folderForm, box_id: e.target.value })} required>
              <option value="">Seleccione caja...</option>
              {boxes.map((b) => (
                <option key={b.id} value={b.id}>
                  Est. {b.shelf_code} › Caja {b.code} ({b.level_label}) — {b.folder_count}/{b.max_folders} carpetas
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Estado</label>
            <select className="select" value={folderForm.status} onChange={(e) => setFolderForm({ ...folderForm, status: e.target.value })}>
              <option value="Disponible">Disponible</option>
              <option value="En préstamo">En préstamo</option>
              <option value="En revisión">En revisión</option>
              <option value="Archivada">Archivada</option>
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Dependencia <span className="req">*</span></label>
            <select className="select" value={folderForm.dependency_id} onChange={(e) => setFolderForm({ ...folderForm, dependency_id: e.target.value })} required>
              <option value="">Seleccione...</option>
              {catalogs.dependencies.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Tipo Documental <span className="req">*</span></label>
            <select className="select" value={folderForm.document_type_id} onChange={(e) => setFolderForm({ ...folderForm, document_type_id: e.target.value })} required>
              <option value="">Seleccione...</option>
              {catalogs.document_types.map((dt) => <option key={dt.id} value={dt.id}>{dt.name}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Año / Folios</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input type="number" className="input" value={folderForm.year} onChange={(e) => setFolderForm({ ...folderForm, year: e.target.value })} title="Año" />
              <input type="number" min="0" className="input" value={folderForm.folios_count} onChange={(e) => setFolderForm({ ...folderForm, folios_count: e.target.value })} placeholder="Folios" title="Folios" />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label">Clasificación Documental</label>
            <select
              className="select"
              value={folderForm.classification_group}
              onChange={(e) => setFolderForm({ ...folderForm, classification_group: e.target.value, classification_sub: '' })}
            >
              {DOCUMENTAL_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>

          {folderForm.classification_group === 'Grados' && (
            <div className="form-field span-2">
              <label className="form-label">Grado (1A a 11B)</label>
              <select className="select" value={folderForm.classification_sub} onChange={(e) => setFolderForm({ ...folderForm, classification_sub: e.target.value })}>
                <option value="">Seleccione grado...</option>
                {GRADES_RF07.map((g) => <option key={g} value={g}>Grado {g}</option>)}
              </select>
            </div>
          )}

          <div className="form-field span-3">
            <label className="form-label">Observaciones</label>
            <textarea className="textarea" value={folderForm.notes} onChange={(e) => setFolderForm({ ...folderForm, notes: e.target.value })} />
          </div>
        </form>
      </Modal>

      {/* Expediente Modal */}
      <Modal
        open={expModal.open}
        onClose={() => setExpModal({ open: false, editing: null })}
        wide
        title={expModal.editing ? `Editar Expediente ${expModal.editing.code}` : 'Registrar Expediente'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setExpModal({ open: false, editing: null })}>Cancelar</button>
            <button type="submit" form="exp-form" className="btn btn-primary">Guardar expediente</button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="exp-form" onSubmit={saveExp} className="form-grid-3">
          <div className="form-field">
            <label className="form-label">Código Expediente <span className="req">*</span></label>
            <input className="input mono" placeholder="Ej. EXP-2027-001" value={expForm.code} onChange={(e) => setExpForm({ ...expForm, code: e.target.value })} required />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Nombre / Asunto del Expediente <span className="req">*</span></label>
            <input className="input" value={expForm.name} onChange={(e) => setExpForm({ ...expForm, name: e.target.value })} required />
          </div>

          <div className="form-field span-2">
            <label className="form-label">Carpeta Física Asociada <span className="req">*</span></label>
            <select className="select" value={expForm.folder_id} onChange={(e) => setExpForm({ ...expForm, folder_id: e.target.value })} required>
              <option value="">Seleccione carpeta...</option>
              {allFolders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} – {f.name} (Est. {f.shelf_code} / Caja {f.box_code})
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Fecha Documento</label>
            <input type="date" className="input" value={expForm.document_date} onChange={(e) => setExpForm({ ...expForm, document_date: e.target.value })} />
          </div>

          <div className="form-field">
            <label className="form-label">Nombre Titular</label>
            <input className="input" value={expForm.subject_name} onChange={(e) => setExpForm({ ...expForm, subject_name: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Identificación Titular</label>
            <input className="input" value={expForm.subject_id_number} onChange={(e) => setExpForm({ ...expForm, subject_id_number: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Folios</label>
            <input type="number" min="0" className="input" value={expForm.folios_count} onChange={(e) => setExpForm({ ...expForm, folios_count: e.target.value })} />
          </div>

          <div className="form-field">
            <label className="form-label">Dependencia <span className="req">*</span></label>
            <select className="select" value={expForm.dependency_id} onChange={(e) => setExpForm({ ...expForm, dependency_id: e.target.value })} required>
              <option value="">Seleccione...</option>
              {catalogs.dependencies.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Tipo Documental <span className="req">*</span></label>
            <select className="select" value={expForm.document_type_id} onChange={(e) => setExpForm({ ...expForm, document_type_id: e.target.value })} required>
              <option value="">Seleccione...</option>
              {catalogs.document_types.map((dt) => <option key={dt.id} value={dt.id}>{dt.name}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Estado</label>
            <select className="select" value={expForm.status} onChange={(e) => setExpForm({ ...expForm, status: e.target.value })}>
              <option value="Disponible">Disponible</option>
              <option value="En préstamo">En préstamo</option>
              <option value="Archivado">Archivado</option>
            </select>
          </div>

          <div className="form-field span-3">
            <label className="form-label">Observaciones</label>
            <textarea className="textarea" value={expForm.notes} onChange={(e) => setExpForm({ ...expForm, notes: e.target.value })} />
          </div>
        </form>
      </Modal>

      <FolderDetailModal
        folderId={detailFolderId}
        onClose={() => setDetailFolderId(null)}
        notify={notify}
      />
    </div>
  );
}
