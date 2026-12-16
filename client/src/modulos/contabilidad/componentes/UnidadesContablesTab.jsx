import React, { useState } from 'react';
import { Building2, Edit2, Plus, Trash2 } from 'lucide-react';
import { api } from '../../../api.js';
import Modal from '../../../componentes/Modal.jsx';
import EmptyState from '../../../componentes/EstadoVacio.jsx';

export default function AccountingUnitsTab({ units, onReloadAll, notify }) {
  const [modal, setModal] = useState({ open: false, editing: null });
  const [form, setForm] = useState({ name: '', description: '' });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const openModal = (editing = null) => {
    setFormError('');
    setModal({ open: true, editing });
    setForm(
      editing
        ? { name: editing.name, description: editing.description || '' }
        : { name: '', description: '' }
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim()) {
      setFormError('El nombre de la unidad contable es obligatorio.');
      return;
    }
    setSaving(true);
    try {
      if (modal.editing) {
        await api.put(`/api/accounting/units/${modal.editing.id}`, form);
        notify('Unidad contable actualizada correctamente.');
      } else {
        await api.post('/api/accounting/units', form);
        notify('Nueva unidad contable agregada correctamente.');
      }
      setModal({ open: false, editing: null });
      onReloadAll();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u) => {
    if (!window.confirm(`¿Eliminar la unidad contable "${u.name}"?`)) return;
    try {
      await api.del(`/api/accounting/units/${u.id}`);
      notify('Unidad contable eliminada.');
      onReloadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="stack-md">
      <div className="info-panel-brand">
        <strong>Unidades Contables configurables:</strong> actualmente el sistema incluye <strong>Samanes</strong>, <strong>Inversiones</strong> y <strong>Jardines</strong>, pero puede agregar nuevas unidades en cualquier momento y quedarán disponibles de inmediato en todos los formularios y filtros de Contabilidad.
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><Building2 size={16} /> Unidades Contables ({units.length})</h2>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openModal()}>
            <Plus size={14} /> Agregar unidad contable
          </button>
        </div>

        {units.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="Sin unidades contables registradas"
            description="Agregue las unidades contables que maneja la institución."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => openModal()}>
                <Plus size={14} /> Agregar primera unidad
              </button>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Nombre de la Unidad</th>
                  <th>Descripción</th>
                  <th>Documentos</th>
                  <th>Carpetas</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => (
                  <tr key={u.id}>
                    <td className="text-strong text-brand">{u.name}</td>
                    <td className="text-muted">{u.description || '—'}</td>
                    <td>{u.documents_count ?? 0}</td>
                    <td>{u.folders_count ?? 0}</td>
                    <td>
                      <div className="actions-row">
                        <button type="button" className="btn btn-ghost btn-sm" title="Editar unidad" onClick={() => openModal(u)}>
                          <Edit2 size={14} />
                        </button>
                        <button type="button" className="btn btn-ghost-danger btn-sm" title="Eliminar unidad" onClick={() => handleDelete(u)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modal.open}
        onClose={() => setModal({ open: false, editing: null })}
        title={modal.editing ? `Editar Unidad Contable – ${modal.editing.name}` : 'Agregar Nueva Unidad Contable'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModal({ open: false, editing: null })}>Cancelar</button>
            <button type="submit" form="acc-unit-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : modal.editing ? 'Guardar cambios' : 'Agregar unidad'}
            </button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="acc-unit-form" onSubmit={handleSave} className="form-grid">
          <div className="form-field span-2">
            <label className="form-label">Nombre de la Unidad Contable <span className="req">*</span></label>
            <input
              className="input"
              placeholder="Ej. Samanes, Inversiones, Jardines, Fundación..."
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Descripción (opcional)</label>
            <textarea
              className="textarea"
              placeholder="Detalle breve sobre el alcance de esta unidad contable..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
