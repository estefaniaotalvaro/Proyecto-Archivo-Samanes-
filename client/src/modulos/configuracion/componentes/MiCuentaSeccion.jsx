import React, { useState } from 'react';
import { Check, Edit2, Mail, Plus, ShieldAlert, UserCheck, X } from 'lucide-react';
import { api } from '../../../api.js';
import StatusBadge from '../../../componentes/InsigniaEstado.jsx';

export default function AccountSection({ user, onUserChange, notify }) {
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailInput, setEmailInput] = useState(user?.email || '');
  const [saving, setSaving] = useState(false);
  const [emailError, setEmailError] = useState('');

  const openEmailEditor = () => {
    setEmailError('');
    setEmailInput(user?.email || '');
    setEditingEmail(true);
  };

  const handleSaveEmail = async (e) => {
    e.preventDefault();
    setEmailError('');
    const trimmed = emailInput.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError('Ingrese un correo electrónico con formato válido (ej. usuario@colegiolossamanes.edu.co).');
      return;
    }
    setSaving(true);
    try {
      const res = await api.put('/api/auth/email', { email: trimmed });
      onUserChange?.(res.user);
      setEditingEmail(false);
      notify?.(res.message || 'Correo electrónico actualizado correctamente.');
    } catch (err) {
      setEmailError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="stack-md">
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><UserCheck size={17} /> Información de Mi Cuenta</h2>
          <span className={`badge ${user?.active !== false ? 'badge-success' : 'badge-neutral'}`}>
            {user?.active !== false ? 'Cuenta activa' : 'Cuenta inactiva'}
          </span>
        </div>

        <div className="account-grid">
          <div className="account-field">
            <span className="account-field-label">Nombre Completo</span>
            <span className="account-field-value">{user?.full_name || '—'}</span>
          </div>

          <div className="account-field">
            <span className="account-field-label">Nombre de Usuario</span>
            <span className="account-field-value mono">@{user?.username || '—'}</span>
          </div>

          <div className="account-field">
            <span className="account-field-label">Número de Identificación</span>
            <span className="account-field-value mono">{user?.identification || 'No registrado'}</span>
          </div>

          <div className="account-field">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span className="account-field-label">Correo Electrónico</span>
              {!editingEmail && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={openEmailEditor}
                  style={{ padding: '2px 8px' }}
                >
                  {user?.email ? <><Edit2 size={13} /> Cambiar</> : <><Plus size={13} /> Agregar correo</>}
                </button>
              )}
            </div>

            {!editingEmail ? (
              <span className="account-field-value" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Mail size={14} color="var(--brand-700)" />
                {user?.email ? user.email : <span className="text-muted">No registrado</span>}
              </span>
            ) : (
              <form onSubmit={handleSaveEmail} className="stack-xs mt-1">
                {emailError && <div className="form-error" style={{ marginBottom: '4px', padding: '6px 10px', fontSize: '12px' }}>{emailError}</div>}
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <input
                    type="email"
                    className="input"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="correo@colegio.edu.co"
                    autoComplete="email"
                    autoFocus
                    required
                  />
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={saving}
                    title="Guardar correo"
                    style={{ padding: '8px 10px', flexShrink: 0 }}
                  >
                    <Check size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setEditingEmail(false);
                      setEmailError('');
                    }}
                    title="Cancelar"
                    style={{ padding: '8px 10px', flexShrink: 0 }}
                  >
                    <X size={14} />
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="account-field">
            <span className="account-field-label">Rol / Nivel de Acceso</span>
            <div className="mt-1">
              <StatusBadge status={user?.role} />
            </div>
          </div>

          <div className="account-field">
            <span className="account-field-label">Cargo Institucional</span>
            <span className="account-field-value">{user?.position || 'No especificado'}</span>
          </div>

          <div className="account-field">
            <span className="account-field-label">Estado de la Cuenta</span>
            <span className="account-field-value">
              {user?.active !== false ? 'Activa y autorizada' : 'Inactiva'}
              {user?.created_at ? (
                <div className="text-xs text-muted mt-1">Registrada el {user.created_at}</div>
              ) : null}
            </span>
          </div>
        </div>
      </div>

      <div className="info-panel" style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
        <ShieldAlert size={17} color="var(--brand-700)" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong>Datos institucionales protegidos:</strong> puede agregar o actualizar su correo electrónico personal de contacto. Su nombre, usuario, cargo y nivel de acceso son administrados exclusivamente por la administración institucional para garantizar la trazabilidad del archivo.
        </div>
      </div>
    </div>
  );
}
