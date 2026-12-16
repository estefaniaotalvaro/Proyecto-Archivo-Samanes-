import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { api, setToken } from '../../../api.js';

function evaluatePolicy(currentPassword, newPassword, confirmPassword) {
  return [
    { id: 'len', label: 'Mínimo 12 caracteres', met: newPassword.length >= 12 },
    { id: 'upper', label: 'Al menos una letra mayúscula (A–Z)', met: /[A-ZÁÉÍÓÚÑ]/.test(newPassword) },
    { id: 'lower', label: 'Al menos una letra minúscula (a–z)', met: /[a-záéíóúñ]/.test(newPassword) },
    { id: 'num', label: 'Al menos un número (0–9)', met: /[0-9]/.test(newPassword) },
    {
      id: 'special',
      label: 'Al menos un carácter especial (!@#$%&*...)',
      met: /[^A-Za-z0-9ÁÉÍÓÚáéíóúÑñ\s]/.test(newPassword)
    },
    {
      id: 'diff',
      label: 'Diferente a la contraseña actual',
      met: Boolean(newPassword) && newPassword !== currentPassword
    },
    {
      id: 'match',
      label: 'Coincide con la confirmación',
      met: Boolean(newPassword) && newPassword === confirmPassword
    }
  ];
}

export default function SecurityPasswordSection({ notify }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const checks = useMemo(
    () => evaluatePolicy(currentPassword, newPassword, confirmPassword),
    [currentPassword, newPassword, confirmPassword]
  );
  const allMet = checks.every((c) => c.met);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!currentPassword) {
      setError('Debe ingresar su contraseña actual para verificar su identidad.');
      return;
    }
    if (!allMet) {
      setError('La nueva contraseña aún no cumple con todos los requisitos de seguridad indicados.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.post('/api/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword
      });

      if (res.token) {
        setToken(res.token);
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);

      const msg = res.message || 'Contraseña actualizada correctamente.';
      setSuccessMsg(msg);
      notify('Contraseña actualizada de forma segura.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="stack-md">
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><KeyRound size={17} /> Cambiar Contraseña de Acceso</h2>
          <span className="badge badge-brand">Protección activa</span>
        </div>

        <p className="text-sm text-muted" style={{ marginTop: 0, marginBottom: '16px' }}>
          Por su seguridad, al actualizar su contraseña se invalidarán automáticamente las sesiones anteriores en otros equipos y se renovará su sesión actual.
        </p>

        {error && <div className="form-error" role="alert">{error}</div>}
        {successMsg && (
          <div className="form-success" role="status">
            <CheckCircle2 size={17} style={{ flexShrink: 0 }} />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="stack-md" style={{ maxWidth: '640px' }}>
          <div className="form-field">
            <label className="form-label" htmlFor="sec-current-password">
              Contraseña actual <span className="req">*</span>
            </label>
            <div className="password-input-wrap">
              <input
                id="sec-current-password"
                type={showCurrent ? 'text' : 'password'}
                className="input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="Ingrese su contraseña actual"
                required
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowCurrent((v) => !v)}
                aria-label={showCurrent ? 'Ocultar contraseña actual' : 'Mostrar contraseña actual'}
              >
                {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label" htmlFor="sec-new-password">
                Nueva contraseña <span className="req">*</span>
              </label>
              <div className="password-input-wrap">
                <input
                  id="sec-new-password"
                  type={showNew ? 'text' : 'password'}
                  className="input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Mínimo 12 caracteres"
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'}
                >
                  {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="sec-confirm-password">
                Confirmar nueva contraseña <span className="req">*</span>
              </label>
              <div className="password-input-wrap">
                <input
                  id="sec-confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  className="input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Repita la nueva contraseña"
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? 'Ocultar confirmación' : 'Mostrar confirmación'}
                >
                  {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          </div>

          <div className="policy-box">
            <div className="section-overline" style={{ marginBottom: 0 }}>
              Requisitos de seguridad de la nueva contraseña
            </div>
            <ul className="policy-list">
              {checks.map((item) => (
                <li key={item.id} className={`policy-item ${item.met ? 'met' : ''}`}>
                  {item.met ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="actions-row">
            <button type="submit" className="btn btn-primary" disabled={saving || !currentPassword || !allMet}>
              <ShieldCheck size={15} /> {saving ? 'Actualizando contraseña...' : 'Actualizar contraseña'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
