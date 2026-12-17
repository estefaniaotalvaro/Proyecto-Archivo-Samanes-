import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  User,
  UserPlus
} from 'lucide-react';
import { api } from '../../../api.js';

const POSITIONS = ['Docente', 'Coordinador', 'Psicólogo', 'Rector', 'Administrativo'];

function evaluatePolicy(pwd) {
  return [
    { label: 'Mínimo 12 caracteres', ok: pwd.length >= 12 },
    { label: 'Una mayúscula', ok: /[A-ZÁÉÍÓÚÑ]/.test(pwd) },
    { label: 'Una minúscula', ok: /[a-záéíóúñ]/.test(pwd) },
    { label: 'Un número', ok: /[0-9]/.test(pwd) },
    { label: 'Un carácter especial', ok: /[^A-Za-z0-9ÁÉÍÓÚáéíóúÑñ\s]/.test(pwd) }
  ];
}

export default function RegistroFuncionarioForm({ onBackToLogin }) {
  const [form, setForm] = useState({
    full_name: '',
    identification: '',
    email: '',
    phone: '',
    position: '',
    username: '',
    password: '',
    confirm_password: ''
  });
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const policy = useMemo(() => evaluatePolicy(form.password), [form.password]);
  const allPolicyMet = policy.every((p) => p.ok);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.full_name.trim() || !form.identification.trim() || !form.email.trim() || !form.username.trim() || !form.position) {
      setError('Complete todos los campos obligatorios y seleccione su cargo institucional.');
      return;
    }
    if (!allPolicyMet) {
      setError('La contraseña debe cumplir todos los requisitos de seguridad indicados.');
      return;
    }
    if (form.password !== form.confirm_password) {
      setError('La contraseña y su confirmación no coinciden.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/api/auth/register', form);
      setResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    const isVerified = result.institutional_validation === 'Verificada en directorio';
    return (
      <section className="login-card login-card-wide" aria-labelledby="register-result-heading">
        <div style={{ textAlign: 'center', padding: '8px 4px' }}>
          <div
            className="login-card-icon"
            style={{
              width: '54px',
              height: '54px',
              margin: '0 auto 14px',
              background: isVerified ? 'var(--brand-100)' : 'var(--warning-bg)',
              color: isVerified ? 'var(--brand-800)' : 'var(--warning-text)'
            }}
          >
            {isVerified ? <BadgeCheck size={28} /> : <Clock size={28} />}
          </div>
          <h2 id="register-result-heading" className="login-card-title" style={{ fontSize: '19px', marginBottom: '8px' }}>
            Solicitud de acceso enviada
          </h2>
          <div className="mb-3">
            <span className="badge badge-warning">Estado: Pendiente de aprobación por Archivista</span>
          </div>
          <p className="login-card-desc" style={{ maxWidth: '450px', margin: '0 auto 20px', fontSize: '13.5px' }}>
            {result.message}
          </p>
          <button
            type="button"
            className="login-submit-btn"
            onClick={() => onBackToLogin('')}
            style={{ maxWidth: '280px', margin: '0 auto' }}
          >
            <ArrowLeft size={15} /> Volver al inicio de sesión
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="login-card login-card-wide" aria-labelledby="register-heading">
      <div className="login-card-head">
        <div className="login-card-icon" aria-hidden="true">
          <UserPlus size={20} />
        </div>
        <div>
          <h2 id="register-heading" className="login-card-title">
            Solicitud de Acceso para Funcionarios
          </h2>
          <p className="login-card-desc">
            Diligencie sus datos institucionales. Su solicitud será validada y quedará pendiente de aprobación por parte del Área de Archivo (Archivista).
          </p>
        </div>
      </div>

      {error && (
        <div className="form-error" role="alert" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="login-form" noValidate>
        <div className="login-form-grid">
          <div className="form-field span-2">
            <label className="form-label" htmlFor="reg-fullname">
              Nombres y apellidos <span className="req">*</span>
            </label>
            <div className="login-input-wrap">
              <span className="login-input-icon" aria-hidden="true"><User size={16} /></span>
              <input
                id="reg-fullname"
                className="login-input"
                value={form.full_name}
                onChange={(e) => setField('full_name', e.target.value)}
                placeholder="Ej. María Fernanda López"
                autoComplete="name"
                required
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="reg-id">
              Número de identificación <span className="req">*</span>
            </label>
            <div className="login-input-wrap">
              <span className="login-input-icon" aria-hidden="true"><CreditCard size={16} /></span>
              <input
                id="reg-id"
                className="login-input"
                value={form.identification}
                onChange={(e) => setField('identification', e.target.value)}
                placeholder="Ej. 1088123456"
                required
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="reg-phone">
              Teléfono <span className="text-muted">(opcional)</span>
            </label>
            <div className="login-input-wrap">
              <span className="login-input-icon" aria-hidden="true"><Phone size={16} /></span>
              <input
                id="reg-phone"
                className="login-input"
                value={form.phone}
                onChange={(e) => setField('phone', e.target.value)}
                placeholder="Ej. 3001234567"
                autoComplete="tel"
              />
            </div>
          </div>

          <div className="form-field span-2">
            <label className="form-label" htmlFor="reg-email">
              Correo electrónico institucional <span className="req">*</span>
            </label>
            <div className="login-input-wrap">
              <span className="login-input-icon" aria-hidden="true"><Mail size={16} /></span>
              <input
                id="reg-email"
                type="email"
                className="login-input"
                value={form.email}
                onChange={(e) => setField('email', e.target.value)}
                placeholder="nombre.apellido@colegiolossamanes.edu.co"
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="reg-position">
              Cargo en el colegio <span className="req">*</span>
            </label>
            <div className="login-input-wrap">
              <span className="login-input-icon" aria-hidden="true"><Briefcase size={16} /></span>
              <select
                id="reg-position"
                className="login-input login-select"
                value={form.position}
                onChange={(e) => setField('position', e.target.value)}
                required
              >
                <option value="">Seleccione su cargo...</option>
                {POSITIONS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="reg-username">
              Nombre de usuario <span className="req">*</span>
            </label>
            <div className="login-input-wrap">
              <span className="login-input-icon" aria-hidden="true"><User size={16} /></span>
              <input
                id="reg-username"
                className="login-input"
                value={form.username}
                onChange={(e) => setField('username', e.target.value.toLowerCase())}
                placeholder="Ej. maria.lopez"
                autoComplete="username"
                required
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="reg-password">
              Contraseña <span className="req">*</span>
            </label>
            <div className="login-input-wrap">
              <span className="login-input-icon" aria-hidden="true"><Lock size={16} /></span>
              <input
                id="reg-password"
                type={showPwd ? 'text' : 'password'}
                className="login-input has-toggle"
                value={form.password}
                onChange={(e) => setField('password', e.target.value)}
                placeholder="Mínimo 12 caracteres"
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                className="login-toggle-btn"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="reg-confirm">
              Confirmar contraseña <span className="req">*</span>
            </label>
            <div className="login-input-wrap">
              <span className="login-input-icon" aria-hidden="true"><Lock size={16} /></span>
              <input
                id="reg-confirm"
                type={showConfirm ? 'text' : 'password'}
                className="login-input has-toggle"
                value={form.confirm_password}
                onChange={(e) => setField('confirm_password', e.target.value)}
                placeholder="Repita su contraseña"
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
        </div>

        <div className="login-policy-strip">
          {policy.map((item) => (
            <span key={item.label} className={`login-policy-pill ${item.ok ? 'met' : ''}`}>
              <CheckCircle2 size={12} /> {item.label}
            </span>
          ))}
        </div>

        <button type="submit" className="login-submit-btn" disabled={loading}>
          <UserPlus size={15} />
          <span>{loading ? 'Validando datos institucionales...' : 'Enviar solicitud de registro'}</span>
        </button>
      </form>

      <div className="login-switch-row">
        <span>¿Ya tienes una cuenta autorizada?</span>
        <button type="button" className="login-text-link" onClick={() => onBackToLogin('')}>
          Iniciar sesión
        </button>
      </div>
    </section>
  );
}
