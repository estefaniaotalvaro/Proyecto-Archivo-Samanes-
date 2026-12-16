import React, { useState } from 'react';
import { Edit2, Plus, Tags, Trash2 } from 'lucide-react';
import { api } from '../../../api.js';
import Modal from '../../../componentes/Modal.jsx';

export default function AccountingCategoriesTab({ categories, onReloadAll, notify }) {
  const [modal, setModal] = useState({ open: false, editing: null });
  const [form, setForm] = useState({ code: '', name: '', description: '' });
  const [formError, setFormError] = useState('');

  const openModal = (editing = null) => {
    setFormError('');
    setModal({ open: true, editing });
    setForm(
      editing
        ? { code: editing.code, name: editing.name, description: editing.description || '' }
        : { code: '', name: '', description: '' }
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      if (modal.editing?.id) {
        await api.put(`/api/catalogs/accounting-categories/${modal.editing.id}`, form);
        notify('Categoría de referencia actualizada.');
      } else {
        await api.post('/api/catalogs/accounting-categories', form);
        notify('Categoría contable de referencia agregada.');
      }
      setModal({ open: false, editing: null });
      onReloadAll();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const handleDelete = async (cat) => {
    if (!cat.id) return;
    if (!window.confirm(`¿Eliminar la categoría de referencia "${cat.code}"?`)) return;
    try {
      await api.del(`/api/catalogs/accounting-categories/${cat.id}`);
      notify('Categoría de referencia eliminada.');
      onReloadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="stack-md">
      <div className="info-panel-brand">
        <strong>Categorías contables abiertas:</strong> en los formularios de documentos y carpetas contables puede escribir libremente cualquier categoría en el campo <strong>Cat. Contable</strong> (ejemplos: <span className="mono">RC1</span>, <span className="mono">RC2</span>, <span className="mono">FC1</span> o nuevas categorías sin necesidad de registrarlas previamente). A continuación se muestran todas las categorías registradas y en uso.
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><Tags size={16} /> Categorías Contables Registradas y en Uso ({categories.length})</h2>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openModal()}>
            <Plus size={14} /> Agregar referencia opcional
          </button>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Código / Cat. Contable</th>
                <th>Nombre / Referencia</th>
                <th>Origen</th>
                <th>Documentos</th>
                <th>Carpetas</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((cat) => (
                <tr key={`${cat.code}-${cat.id || 'custom'}`}>
                  <td className="mono text-strong text-brand">{cat.code}</td>
                  <td>
                    <div className="text-strong">{cat.name}</div>
                    {cat.description && <small className="text-muted">{cat.description}</small>}
                  </td>
                  <td>
                    <span className={`badge ${cat.is_reference ? 'badge-brand' : 'badge-leaf'}`}>
                      {cat.is_reference ? 'Referencia' : 'Texto libre'}
                    </span>
                  </td>
                  <td>{cat.docs_count}</td>
                  <td>{cat.folders_count}</td>
                  <td>
                    {cat.is_reference && cat.id ? (
                      <div className="actions-row">
                        <button type="button" className="btn btn-ghost btn-sm" title="Editar referencia" onClick={() => openModal(cat)}>
                          <Edit2 size={14} />
                        </button>
                        <button type="button" className="btn btn-ghost-danger btn-sm" title="Eliminar referencia" onClick={() => handleDelete(cat)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted">Detectada automáticamente</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modal.open}
        onClose={() => setModal({ open: false, editing: null })}
        title={modal.editing ? `Editar Referencia ${modal.editing.code}` : 'Agregar Categoría Contable de Referencia'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModal({ open: false, editing: null })}>Cancelar</button>
            <button type="submit" form="acc-cat-form" className="btn btn-primary">Guardar</button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="acc-cat-form" onSubmit={handleSave} className="form-grid">
          <div className="form-field">
            <label className="form-label">Código <span className="req">*</span></label>
            <input className="input mono" placeholder="Ej. RC1, RC2, FC1..." value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </div>
          <div className="form-field">
            <label className="form-label">Nombre descriptivo <span className="req">*</span></label>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Descripción</label>
            <textarea className="textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
