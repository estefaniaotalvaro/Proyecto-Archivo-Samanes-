import React, { useEffect, useState } from 'react';
import { AlertCircle, ChevronDown, Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import { api, setToken } from '../../api.js';
import { INSTITUTION } from '../../constantes.js';
import RegistroFuncionarioForm from './componentes/RegistroFuncionarioForm.jsx';
import RecuperarContrasenaForm from './componentes/RecuperarContrasenaForm.jsx';

const LOGO_URL = '/logo-colegio-los-samanes.jpeg';

function readUrlResetToken() {
  try {
    const sp = new URLSearchParams(window.location.search);
    return (sp.get('reset_token') || '').trim();
  } catch {
    return '';
  }
}

export default function LoginPage({ onSuccess }) {
  const initialToken = readUrlResetToken();
  const [view, setView] = useState(initialToken ? 'forgot' : 'login');
  const [resetToken, setResetToken] = useState(initialToken);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!resetToken && window.location.search.includes('reset_token')) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [resetToken]);

  const handleBackToLogin = (prefillUsername = '') => {
    setResetToken('');
    setError('');
    if (prefillUsername) setUsername(prefillUsername);
    setPassword('');
    setView('login');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Ingrese su usuario y contraseña para continuar.');
      return;
    }
    setLoading(true);
    try {
      const data = await api.post('/api/auth/login', { username: username.trim(), password });
      setToken(data.token);
      onSuccess(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-top-accent" aria-hidden="true" />

      <main className={`login-container ${view === 'register' ? 'login-container-wide' : ''}`}>
        <header className="login-header">
          <div className="login-logo-box">
            <img
              src={LOGO_URL}
              alt={`Logotipo ${INSTITUTION.name}`}
              className="login-logo-img"
            />
          </div>

          <span className="login-badge">
            {INSTITUTION.area} • {INSTITUTION.name}
          </span>

          <h1 className="login-title">
            Sistema Centralizado de Gestión Documental
          </h1>
          <p className="login-subtitle">
            Plataforma institucional para la organización, administración y seguimiento de la documentación del Colegio Los Samanes.
          </p>
        </header>

        {view === 'register' && (
          <RegistroFuncionarioForm onBackToLogin={handleBackToLogin} />
        )}

        {view === 'forgot' && (
          <RecuperarContrasenaForm
            resetToken={resetToken}
            onSelectToken={(tok) => setResetToken(tok)}
            onBackToLogin={handleBackToLogin}
          />
        )}

        {view === 'login' && (
          <>
            <section className="login-card" aria-labelledby="login-card-heading">
              <div className="login-card-head">
                <div className="login-card-icon" aria-hidden="true">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h2 id="login-card-heading" className="login-card-title">
                    Acceso al Sistema
                  </h2>
                  <p className="login-card-desc">
                    Ingrese con sus credenciales institucionales autorizadas del Colegio Los Samanes.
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
                <div className="form-field">
                  <label className="form-label" htmlFor="login-username">
                    Usuario o correo electrónico <span className="req">*</span>
                  </label>
                  <div className="login-input-wrap">
                    <span className="login-input-icon" aria-hidden="true">
                      <User size={16} />
                    </span>
                    <input
                      id="login-username"
                      className="login-input"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Ingrese su usuario institucional"
                      autoComplete="username"
                      required
                    />
                  </div>
                </div>

                <div className="form-field">
                  <div className="login-label-row">
                    <label className="form-label" htmlFor="login-password">
                      Contraseña <span className="req">*</span>
                    </label>
                    <button
                      type="button"
                      className="login-text-link login-forgot-link"
                      onClick={() => {
                        setError('');
                        setResetToken('');
                        setView('forgot');
                      }}
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                  <div className="login-input-wrap">
                    <span className="login-input-icon" aria-hidden="true">
                      <Lock size={16} />
                    </span>
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      className="login-input has-toggle"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Ingrese su contraseña"
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      className="login-toggle-btn"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <button type="submit" className="login-submit-btn" disabled={loading}>
                  <Lock size={15} />
                  <span>{loading ? 'Validando acceso...' : 'Iniciar sesión'}</span>
                </button>
              </form>

              <div className="login-switch-row">
                <span>¿No tienes una cuenta?</span>
                <button
                  type="button"
                  className="login-text-link"
                  onClick={() => {
                    setError('');
                    setView('register');
                  }}
                >
                  Regístrate aquí
                </button>
              </div>

              <div className="login-security-note">
                <ShieldCheck size={14} aria-hidden="true" />
                <span>Sesión protegida • Acceso exclusivo para personal institucional autorizado</span>
              </div>
            </section>

            <details className="login-demo-details">
              <summary className="login-demo-summary">
                <span className="login-demo-summary-left">
                  <User size={14} />
                  Cuenta institucional inicial (entorno local)
                </span>
                <ChevronDown size={15} className="login-demo-chevron" aria-hidden="true" />
              </summary>
              <div className="login-demo-body">
                <div className="login-demo-row">
                  <span>
                    <strong>Archivista:</strong> <span className="mono">archivista</span> / <span className="mono">Archivo2027*</span>
                  </span>
                  <button
                    type="button"
                    className="login-demo-btn"
                    onClick={() => {
                      setUsername('archivista');
                      setPassword('Archivo2027*');
                    }}
                  >
                    Usar
                  </button>
                </div>
              </div>
            </details>
          </>
        )}
      </main>

      <footer className="login-footer">
        <div className="login-footer-inner">
          <div className="login-footer-credits">
            <div className="login-footer-item">
              <span className="login-footer-label">Encargada del Área</span>
              <span className="login-footer-name">{INSTITUTION.presentedBy}</span>
            </div>
            <div className="login-footer-item">
              <span className="login-footer-label">Jefatura – Administración</span>
              <span className="login-footer-name">{INSTITUTION.directedTo}</span>
            </div>
            <div className="login-footer-item">
              <span className="login-footer-label">Desarrollo Tecnológico</span>
              <span className="login-footer-name">{INSTITUTION.techProposalBy}</span>
            </div>
          </div>
          <div className="login-footer-copy">
            {INSTITUTION.name} • {INSTITUTION.area} • {INSTITUTION.projectSubtitle} ({INSTITUTION.period})
          </div>
        </div>
      </footer>
    </div>
  );
}
