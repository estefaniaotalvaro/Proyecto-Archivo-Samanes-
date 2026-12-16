import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { api } from '../../../api.js';

export default function AccountingUnitSelect({
  label = 'Unidad Contable (RF07)',
  units = [],
  value,
  onChange,
  onUnitCreated,
  notify
}) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);

  const unitNames = units.map((u) => (typeof u === 'string' ? u : u.name));
  // Preserve legacy/custom value if not yet in list
  const options = value && !unitNames.includes(value) ? [...unitNames, value] : unitNames;

  const handleQuickAdd = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      const res = await api.post('/api/accounting/units', { name: trimmed });
      onChange(res.unit.name);
      setNewName('');
      setAdding(false);
      notify?.(`Unidad contable "${res.unit.name}" agregada.`);
      onUnitCreated?.(res.unit);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="form-field">
      <label className="form-label">{label}</label>
      {!adding ? (
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <select
            className="select"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            style={{ flex: 1 }}
          >
            <option value="">Seleccione unidad...</option>
            {options.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            title="Agregar otra unidad contable"
            onClick={() => setAdding(true)}
            style={{ padding: '8px 9px', flexShrink: 0 }}
          >
            <Plus size={14} />
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <input
            type="text"
            className="input"
            placeholder="Nombre nueva unidad..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleQuickAdd();
              } else if (e.key === 'Escape') {
                setAdding(false);
                setNewName('');
              }
            }}
            autoFocus
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            title="Guardar nueva unidad"
            disabled={saving || !newName.trim()}
            onClick={handleQuickAdd}
            style={{ padding: '8px 9px', flexShrink: 0 }}
          >
            <Check size={14} />
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            title="Cancelar"
            onClick={() => {
              setAdding(false);
              setNewName('');
            }}
            style={{ padding: '8px 9px', flexShrink: 0 }}
          >
            <X size={14} />
          </button>
        </div>
      )}
      <span className="form-hint">
        {adding ? 'Escriba el nombre y pulse ✓ para agregarla.' : 'Use "+" para agregar otra unidad contable.'}
      </span>
    </div>
  );
}
