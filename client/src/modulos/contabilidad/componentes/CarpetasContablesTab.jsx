import React, { useState } from 'react';
import { Edit2, Eye, Folder, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../../../api.js';
import Modal from '../../../componentes/Modal.jsx';
import StatusBadge from '../../../componentes/InsigniaEstado.jsx';
import LocationBadge from '../../../componentes/InsigniaUbicacion.jsx';
import EmptyState from '../../../componentes/EstadoVacio.jsx';
import Pagination from '../../../componentes/Paginacion.jsx';
import AccountingCategoryInput from './CampoCategoriaContable.jsx';
import AccountingUnitSelect from './SelectorUnidadContable.jsx';
import FolderDetailModal from '../../documental/componentes/DetalleCarpetaModal.jsx';

const EMPTY_FOLDER = {
  code: '',
  name: '',
  box_id: '',
  dependency_id: '',
  document_type_id: '',
  classification_sub: '',
  accounting_category: '',
  year: 2027,
  folios_count: 0,
  status: 'Disponible',
  notes: ''
};

export default function AccountingFoldersTab({
  catalogs,
  units = [],
  folders,
  boxes,
  filters,
  onFiltersChange,
  onSearch,
  onRefresh,
  notify
}) {
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FOLDER);
  const [formError, setFormError] = useState('');
  const [detailFolderId, setDetailFolderId] = useState(null);

  const defaultAccountingDep =
    catalogs.dependencies.find((d) => d.name.toLowerCase().includes('contab')) || catalogs.dependencies[0];

  const openCreate = () => {
    setEditing(null);
    setFormError('');
    setForm({
      ...EMPTY_FOLDER,
      box_id: boxes[0]?.id ? String(boxes[0].id) : '',
      dependency_id: defaultAccountingDep ? String(defaultAccountingDep.id) : '',
      document_type_id: catalogs.document_types[0]?.id ? String(catalogs.document_types[0].id) : ''
    });
    setModalOpen(true);
  };

  const openEdit = (f) => {
    setEditing(f);
    setFormError('');
    setForm({
      code: f.code,
      name: f.name,
      box_id: String(f.box_id),
      dependency_id: String(f.dependency_id),
      document_type_id: String(f.document_type_id),
      classification_sub: f.classification_sub || '',
      accounting_category: f.accounting_category_code || f.accounting_category || '',
      year: f.year || 2027,
      folios_count: f.folios_count || 0,
      status: f.status || 'Disponible',
      notes: f.notes || ''
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      const payload = {
        ...form,
        accounting_category: form.accounting_category.trim()
      };
      if (editing) {
        await api.put(`/api/accounting/folders/${editing.id}`, payload);
        notify('Carpeta contable actualizada.');
      } else {
        await api.post('/api/accounting/folders', payload);
        notify('Carpeta contable registrada correctamente.');
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const handleDelete = async (f) => {
    if (!window.confirm(`¿Eliminar carpeta contable ${f.code} (${f.name})?`)) return;
    try {
      await api.del(`/api/accounting/folders/${f.id}`);
      notify('Carpeta contable eliminada.');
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
    const cleared = { q: '', classification_sub: '', accounting_category: '', box_id: '' };
    onFiltersChange(cleared);
    setPage(1);
    onSearch(cleared);
  };

  return (
    <div>
      <div className="card card-filter">
        <div className="filter-bar compact">
          <div className="form-field" style={{ flex: '1 1 210px' }}>
            <label className="form-label">Buscar carpeta contable</label>
            <input
              className="input"
              placeholder="Código, nombre, caja o estante..."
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
          <div className="actions-row">
            <button type="button" className="btn btn-primary" onClick={applyFilter}>
              <Search size={14} /> Filtrar
            </button>
            <button type="button" className="btn btn-secondary" onClick={clearFilters}>
              Limpiar
            </button>
            <button type="button" className="btn btn-accent" onClick={openCreate} disabled={!boxes.length}>
              <Plus size={14} /> Nueva carpeta contable
            </button>
          </div>
        </div>
      </div>

      <div className="card card-flush">
        {folders.length === 0 ? (
          <EmptyState
            icon={Folder}
            title="No hay carpetas contables registradas"
            description={
              boxes.length
                ? 'Cree carpetas de Contabilidad asociadas a una caja física, seleccionando la unidad contable y escribiendo la categoría contable.'
                : 'Primero registre un estante y una caja en Gestión Documental › Inventario y Ubicación.'
            }
            action={
              <button type="button" className="btn btn-primary" onClick={openCreate} disabled={!boxes.length}>
                <Plus size={15} /> {boxes.length ? 'Registrar primera carpeta contable' : 'Requiere caja en Inventario'}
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
                    <th>Unidad / Cat. Contable</th>
                    <th>Ubicación Física</th>
                    <th>Tipo Documental</th>
                    <th>Exp. / Folios</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {folders.slice((page - 1) * 15, page * 15).map((f) => (
                    <tr key={f.id}>
                      <td>
                        <div className="mono text-strong text-brand">{f.code}</div>
                        <div className="text-strong">{f.name}</div>
                        <small className="text-muted">Vigencia {f.year}</small>
                      </td>
                      <td>
                        {f.classification_sub ? (
                          <span className="badge badge-brand">{f.classification_sub}</span>
                        ) : (
                          <span className="badge badge-neutral">Sin unidad</span>
                        )}
                        {f.accounting_category_code && (
                          <div className="mt-1">
                            <span className="badge badge-leaf mono">{f.accounting_category_code}</span>
                          </div>
                        )}
                      </td>
                      <td>
                        <LocationBadge shelf={f.shelf_code} box={f.box_code} level={f.level_label} />
                      </td>
                      <td>
                        <div>{f.document_type_name}</div>
                        <small className="text-muted">{f.dependency_name}</small>
                      </td>
                      <td>
                        <div>{f.expediente_count} exp.</div>
                        <small className="text-muted">{f.folios_count} folios</small>
                      </td>
                      <td><StatusBadge status={f.status} /></td>
                      <td>
                        <div className="actions-row">
                          <button type="button" className="btn btn-ghost btn-sm" title="Ver detalle" onClick={() => setDetailFolderId(f.id)}>
                            <Eye size={15} />
                          </button>
                          <button type="button" className="btn btn-ghost btn-sm" title="Editar" onClick={() => openEdit(f)}>
                            <Edit2 size={15} />
                          </button>
                          <button type="button" className="btn btn-ghost-danger btn-sm" title="Eliminar" onClick={() => handleDelete(f)}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination totalItems={folders.length} pageSize={15} currentPage={page} onPageChange={setPage} />
          </>
        )}
      </div>

      {/* Create / Edit Folder Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        wide
        title={editing ? `Editar Carpeta Contable ${editing.code}` : 'Registrar Carpeta Contable'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancelar</button>
            <button type="submit" form="acc-folder-form" className="btn btn-primary">Guardar carpeta</button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="acc-folder-form" onSubmit={handleSave} className="form-grid-3">
          <div className="form-field">
            <label className="form-label">Código Carpeta <span className="req">*</span></label>
            <input className="input mono" placeholder="Ej. CON-2027-001" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Nombre / Título de Carpeta <span className="req">*</span></label>
            <input className="input" placeholder="Ej. Recibos de Caja RC1 – Samanes Enero" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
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
            <label className="form-label">Estado</label>
            <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="Disponible">Disponible</option>
              <option value="En préstamo">En préstamo</option>
              <option value="En revisión">En revisión</option>
              <option value="Archivada">Archivada</option>
            </select>
          </div>

          <div className="form-field span-2">
            <label className="form-label">Ubicación Física (Estante / Caja) <span className="req">*</span></label>
            <select className="select" value={form.box_id} onChange={(e) => setForm({ ...form, box_id: e.target.value })} required>
              <option value="">Seleccione caja...</option>
              {boxes.map((b) => (
                <option key={b.id} value={b.id}>
                  Est. {b.shelf_code} › Caja {b.code} ({b.level_label}) — {b.folder_count}/{b.max_folders} carpetas
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Año / Folios</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input type="number" className="input" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} title="Año" />
              <input type="number" min="0" className="input" value={form.folios_count} onChange={(e) => setForm({ ...form, folios_count: e.target.value })} title="Folios" />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label">Dependencia <span className="req">*</span></label>
            <select className="select" value={form.dependency_id} onChange={(e) => setForm({ ...form, dependency_id: e.target.value })} required>
              <option value="">Seleccione...</option>
              {catalogs.dependencies.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="form-field span-2">
            <label className="form-label">Tipo Documental <span className="req">*</span></label>
            <select className="select" value={form.document_type_id} onChange={(e) => setForm({ ...form, document_type_id: e.target.value })} required>
              <option value="">Seleccione...</option>
              {catalogs.document_types.map((dt) => <option key={dt.id} value={dt.id}>{dt.name}</option>)}
            </select>
          </div>

          <div className="form-field span-3">
            <label className="form-label">Observaciones</label>
            <textarea className="textarea" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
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
