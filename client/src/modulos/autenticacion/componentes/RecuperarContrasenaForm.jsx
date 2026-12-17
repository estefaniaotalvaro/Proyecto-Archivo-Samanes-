import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Send
} from 'lucide-react';
import { api } from '../../../api.js';

function evaluatePolicy(pwd) {
  return [
    { label: 'Mínimo 12 caracteres', ok: pwd.length >= 12 },
    { label: 'Una mayúscula', ok: /[A-ZÁÉÍÓÚÑ]/.test(pwd) },
    { label: 'Una minúscula', ok: /[a-záéíóúñ]/.test(pwd) },
    { label: 'Un número', ok: /[0-9]/.test(pwd) },
    { label: 'Un carácter especial', ok: /[^A-Za-z0-9ÁÉÍÓÚáéíóúÑñ\s]/.test(pwd) }
  ];
}

export default function RecuperarContrasenaForm({ resetToken, onSelectToken, onBackToLogin }) {
  // Modo 1: solicitar enlace por correo | Modo 2: establecer nueva contraseña con token
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sentInfo, setSentInfo] = useState(null);

  // Estado para modo restablecimiento con token
  const [verifying, setVerifying] = useState(Boolean(resetToken));
  const [tokenInfo, setTokenInfo] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [resetSuccess, setResetSuccess] = useState('');

  const policy = useMemo(() => evaluatePolicy(newPassword), [newPassword]);
  const allPolicyMet = policy.every((p) => p.ok);

  useEffect(() => {
    if (!resetToken) {
      setVerifying(false);
      setTokenInfo(null);
      return;
    }
    let cancelled = false;
    setVerifying(true);
    setError('');
    api
      .get(`/api/auth/reset-password/verify?token=${encodeURIComponent(resetToken)}`)
      .then((res) => {
        if (!cancelled) setTokenInfo(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setTokenInfo(null);
          setError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) setVerifying(false);
      });
    return () => {
      cancelled = true;
    };
  }, [resetToken]);

  const handleRequestLink = async (e) => {
    e.preventDefault();
    setError('');
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Ingrese un correo electrónico válido.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/api/auth/forgot-password', { email: trimmed });
      setSentInfo(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    if (!allPolicyMet) {
      setError('La nueva contraseña debe cumplir todos los requisitos de seguridad.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('La nueva contraseña y su confirmación no coinciden.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/api/auth/reset-password', {
        token: resetToken,
        new_password: newPassword,
        confirm_password: confirmPassword
      });
      setResetSuccess(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // MODO RESTABLECER CON TOKEN
  if (resetToken) {
    return (
      <section className="login-card" aria-labelledby="reset-heading">
        <div className="login-card-head">
          <div className="login-card-icon" aria-hidden="true">
            <KeyRound size={20} />
          </div>
          <div>
            <h2 id="reset-heading" className="login-card-title">
              Restablecer Contraseña
            </h2>
            <p className="login-card-desc">
              {tokenInfo?.full_name
                ? `Establezca una nueva contraseña segura para ${tokenInfo.full_name}.`
                : 'Verificando enlace temporal de recuperación.'}
            </p>
          </div>
        </div>

        {verifying ? (
          <div className="text-muted text-sm" style={{ padding: '18px 0', textAlign: 'center' }}>
            Validando enlace seguro de recuperación...
          </div>
        ) : resetSuccess ? (
          <div style={{ textAlign: 'center', padding: '6px 0' }}>
            <div className="form-success" style={{ justifyContent: 'center' }}>
              <CheckCircle2 size={16} /> {resetSuccess}
            </div>
            <button
              type="button"
              className="login-submit-btn"
              onClick={() => onBackToLogin(tokenInfo?.username || '')}
            >
              <ArrowLeft size={15} /> Iniciar sesión ahora
            </button>
          </div>
        ) : !tokenInfo ? (
          <div>
            <div className="form-error" role="alert" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error || 'El enlace de recuperación no es válido o ya expiró.'}</span>
            </div>
            <button type="button" className="login-submit-btn" onClick={() => onSelectToken('')}>
              Solicitar nuevo enlace
            </button>
          </div>
        ) : (
          <form onSubmit={handleResetPassword} className="login-form" noValidate>
            {error && (
              <div className="form-error" role="alert" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: 0 }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            <div className="form-field">
              <label className="form-label" htmlFor="reset-new-pwd">
                Nueva contraseña <span className="req">*</span>
              </label>
              <div className="login-input-wrap">
                <span className="login-input-icon" aria-hidden="true"><Lock size={16} /></span>
                <input
                  id="reset-new-pwd"
                  type={showNew ? 'text' : 'password'}
                  className="login-input has-toggle"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 12 caracteres"
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  className="login-toggle-btn"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="reset-confirm-pwd">
                Confirmar nueva contraseña <span className="req">*</span>
              </label>
              <div className="login-input-wrap">
                <span className="login-input-icon" aria-hidden="true"><Lock size={16} /></span>
                <input
                  id="reset-confirm-pwd"
                  type={showConfirm ? 'text' : 'password'}
                  className="login-input has-toggle"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita la nueva contraseña"
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  className="login-toggle-btn"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? 'Ocultar confirmación' : 'Mostrar confirmación'}
                >
                  {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="login-policy-strip">
              {policy.map((item) => (
                <span key={item.label} className={`login-policy-pill ${item.ok ? 'met' : ''}`}>
                  <CheckCircle2 size={12} /> {item.label}
                </span>
              ))}
            </div>

            <button type="submit" className="login-submit-btn" disabled={loading}>
              <KeyRound size={15} />
              <span>{loading ? 'Actualizando contraseña...' : 'Guardar nueva contraseña'}</span>
            </button>
          </form>
        )}

        <div className="login-switch-row">
          <button type="button" className="login-text-link" onClick={() => onBackToLogin('')}>
            Volver al inicio de sesión
          </button>
        </div>
      </section>
    );
  }

  // MODO SOLICITAR ENLACE POR CORREO
  return (
    <section className="login-card" aria-labelledby="forgot-heading">
      <div className="login-card-head">
        <div className="login-card-icon" aria-hidden="true">
          <Mail size={20} />
        </div>
        <div>
          <h2 id="forgot-heading" className="login-card-title">
            Recuperar Contraseña
          </h2>
          <p className="login-card-desc">
            Ingrese el correo electrónico registrado en su cuenta para recibir un enlace temporal de recuperación.
          </p>
        </div>
      </div>

      {error && (
        <div className="form-error" role="alert" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {sentInfo ? (
        <div className="stack-sm">
          <div className="form-success" style={{ marginBottom: 0 }}>
            <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
            <span>{sentInfo.message}</span>
          </div>

          {sentInfo.local_reset_url && (
            <div className="info-panel-brand text-xs">
              <strong>Entorno local sin servidor SMTP:</strong> el correo fue generado en la bandeja local de salida. Puede abrir el enlace temporal directamente desde aquí:
              <div className="mt-2">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    const url = new URL(sentInfo.local_reset_url, window.location.origin);
                    const tok = url.searchParams.get('reset_token') || '';
                    if (tok) onSelectToken(tok);
                  }}
                >
                  <KeyRound size={13} /> Abrir enlace de recuperación
                </button>
              </div>
            </div>
          )}

          <button type="button" className="login-submit-btn" onClick={() => onBackToLogin('')}>
            <ArrowLeft size={15} /> Volver al inicio de sesión
          </button>
        </div>
      ) : (
        <form onSubmit={handleRequestLink} className="login-form" noValidate>
          <div className="form-field">
            <label className="form-label" htmlFor="forgot-email">
              Correo electrónico registrado <span className="req">*</span>
            </label>
            <div className="login-input-wrap">
              <span className="login-input-icon" aria-hidden="true"><Mail size={16} /></span>
              <input
                id="forgot-email"
                type="email"
                className="login-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="usuario@colegiolossamanes.edu.co"
                autoComplete="email"
                required
              />
            </div>
          </div>

          <button type="submit" className="login-submit-btn" disabled={loading}>
            <Send size={15} />
            <span>{loading ? 'Enviando enlace seguro...' : 'Enviar enlace de recuperación'}</span>
          </button>
        </form>
      )}

      <div className="login-switch-row">
        <button type="button" className="login-text-link" onClick={() => onBackToLogin('')}>
          Volver al inicio de sesión
        </button>
      </div>
    </section>
  );
}
