import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { db, formatDbError, logMovement } from '../../baseDatos.js';
import {
  checkAuthRateLimit,
  clearAuthFailures,
  createToken,
  getClientIp,
  hashPassword,
  isLegacyHash,
  parseUserPreferences,
  recordAuthFailure,
  requireAdmin,
  requireAuth,
  validatePasswordPolicy,
  verifyPassword
} from '../../autenticacion.js';

const router = Router();

let APP_VERSION = '1.0.0';
try {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
  if (pkg?.version) APP_VERSION = String(pkg.version);
} catch {
  // fallback to default version
}

function formatSafeUser(row) {
  return {
    id: row.id,
    username: row.username,
    full_name: row.full_name,
    email: row.email || '',
    role: row.role,
    position: row.position || '',
    active: Boolean(row.active),
    created_at: row.created_at,
    preferences: parseUserPreferences(row.preferences)
  };
}

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Debe ingresar usuario y contraseña.' });
  }

  const normalizedUser = String(username).trim().toLowerCase();
  const limitKey = `login:${getClientIp(req)}:${normalizedUser}`;
  const rate = checkAuthRateLimit(limitKey);
  if (!rate.allowed) {
    return res.status(429).json({ error: rate.message });
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(normalizedUser);
  if (!user || !user.active || !verifyPassword(String(password), user.password_hash)) {
    recordAuthFailure(limitKey);
    return res.status(401).json({ error: 'Credenciales incorrectas o usuario inactivo.' });
  }

  clearAuthFailures(limitKey);

  // Transparently upgrade legacy scrypt hash to bcrypt (cost 12) on successful login
  if (isLegacyHash(user.password_hash)) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(String(password)), user.id);
  }

  const token = createToken(user);
  res.json({
    token,
    user: formatSafeUser(user)
  });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare(
    'SELECT id, username, full_name, email, role, position, active, created_at, preferences FROM users WHERE id = ?'
  ).get(req.user.id);
  if (!user || !user.active) {
    return res.status(401).json({ error: 'Usuario no encontrado o inactivo.' });
  }
  res.json({ user: formatSafeUser(user) });
});

// Cambio seguro de contraseña del usuario autenticado
router.post('/change-password', requireAuth, (req, res) => {
  const limitKey = `pwd:${getClientIp(req)}:${req.user.id}`;
  const rate = checkAuthRateLimit(limitKey);
  if (!rate.allowed) {
    return res.status(429).json({ error: rate.message });
  }

  const { current_password, new_password, confirm_password } = req.body || {};
  if (typeof current_password !== 'string' || !current_password) {
    return res.status(400).json({ error: 'Debe ingresar su contraseña actual.' });
  }
  if (typeof new_password !== 'string' || typeof confirm_password !== 'string') {
    return res.status(400).json({ error: 'Debe ingresar y confirmar la nueva contraseña.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !user.active) {
    return res.status(401).json({ error: 'Usuario no encontrado o inactivo.' });
  }

  if (!verifyPassword(current_password, user.password_hash)) {
    recordAuthFailure(limitKey);
    return res.status(400).json({ error: 'La contraseña actual ingresada es incorrecta.' });
  }

  const policy = validatePasswordPolicy(new_password);
  if (!policy.valid) {
    return res.status(400).json({
      error: `La nueva contraseña no cumple la política de seguridad: ${policy.errors.join(' ')}`
    });
  }

  if (new_password !== confirm_password) {
    return res.status(400).json({ error: 'La nueva contraseña y su confirmación no coinciden.' });
  }

  if (new_password === current_password || verifyPassword(new_password, user.password_hash)) {
    return res.status(400).json({ error: 'La nueva contraseña debe ser diferente a la contraseña actual.' });
  }

  clearAuthFailures(limitKey);

  const nextHash = hashPassword(new_password);
  const nextTokenVersion = (Number(user.token_version) || 1) + 1;

  db.prepare('UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?').run(
    nextHash,
    nextTokenVersion,
    user.id
  );

  logMovement({
    movement_type: 'Seguridad',
    entity_type: 'user',
    entity_id: user.id,
    entity_code: user.username,
    entity_title: user.full_name,
    user_id: user.id,
    details: 'Contraseña de acceso actualizada por el usuario. Sesiones anteriores invalidadas.',
    user_name: user.full_name
  });

  const renewedToken = createToken({ ...user, token_version: nextTokenVersion });
  res.json({
    ok: true,
    token: renewedToken,
    message: 'Su contraseña ha sido actualizada correctamente y su sesión actual fue renovada de forma segura.'
  });
});

// Actualizar correo electrónico personal del usuario autenticado
router.put('/email', requireAuth, (req, res) => {
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!rawEmail) {
    return res.status(400).json({ error: 'Ingrese un correo electrónico válido.' });
  }
  if (rawEmail.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    return res.status(400).json({ error: 'El formato del correo electrónico no es válido.' });
  }

  db.prepare('UPDATE users SET email = ? WHERE id = ?').run(rawEmail, req.user.id);
  const updated = db.prepare(
    'SELECT id, username, full_name, email, role, position, active, created_at, preferences FROM users WHERE id = ?'
  ).get(req.user.id);

  logMovement({
    movement_type: 'Actualización Cuenta',
    entity_type: 'user',
    entity_id: req.user.id,
    entity_code: req.user.username,
    entity_title: req.user.full_name,
    user_id: req.user.id,
    details: 'Correo electrónico de la cuenta actualizado por el usuario.',
    user_name: req.user.full_name
  });

  res.json({
    ok: true,
    user: formatSafeUser(updated),
    message: 'Correo electrónico guardado correctamente.'
  });
});

// Preferencias personales de visualización del usuario autenticado
router.put('/preferences', requireAuth, (req, res) => {
  const { theme, density } = req.body || {};
  const existing = db.prepare('SELECT preferences FROM users WHERE id = ?').get(req.user.id);
  if (!existing) return res.status(404).json({ error: 'Usuario no encontrado.' });

  const current = parseUserPreferences(existing.preferences);
  const next = {
    theme: theme === 'dark' || theme === 'light' ? theme : current.theme,
    density: density === 'compact' || density === 'comfortable' ? density : current.density
  };

  db.prepare('UPDATE users SET preferences = ? WHERE id = ?').run(JSON.stringify(next), req.user.id);
  res.json({ preferences: next });
});

// Información general no sensible del sistema
router.get('/system-info', requireAuth, (_req, res) => {
  res.json({
    system: {
      name: 'Sistema de Gestión de Archivo – Colegio Los Samanes',
      version: APP_VERSION,
      institution: 'Colegio Los Samanes',
      area: 'Área de Archivo',
      purpose:
        'Plataforma institucional diseñada para centralizar el registro, organización física, control de préstamos, documentación contable, archivo histórico, vida estudiantil en PDF y trazabilidad de los procesos documentales del colegio.',
      guidelines: [
        'Cada área opera en su módulo dedicado: Gestión Documental, Contabilidad e Históricos.',
        'Todos los movimientos clave quedan registrados automáticamente para auditoría y seguimiento.',
        'Las copias de seguridad y reportes consolidados se generan desde el módulo de Reportes y Estadísticas.',
        'El acceso está controlado por credenciales individuales y niveles de permiso institucionales.'
      ]
    }
  });
});

// Administración de usuarios (restringido a Administrador)
router.get('/users', requireAuth, requireAdmin, (_req, res) => {
  const users = db
    .prepare('SELECT id, username, full_name, email, role, position, active, created_at FROM users ORDER BY id ASC')
    .all();
  res.json({ users });
});

router.post('/users', requireAuth, requireAdmin, (req, res) => {
  const { username, full_name, email = '', role, position, password } = req.body || {};
  if (!username?.trim() || !full_name?.trim() || !password) {
    return res.status(400).json({ error: 'Complete usuario, nombre completo y contraseña.' });
  }
  const policy = validatePasswordPolicy(String(password));
  if (!policy.valid) {
    return res.status(400).json({ error: `Contraseña insegura: ${policy.errors.join(' ')}` });
  }
  if (!['Administrador', 'Archivista'].includes(role)) {
    return res.status(400).json({ error: 'El rol debe ser Administrador o Archivista.' });
  }
  try {
    const result = db.prepare(
      'INSERT INTO users (username, full_name, email, role, position, password_hash) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      username.trim().toLowerCase(),
      full_name.trim(),
      String(email).trim(),
      role,
      (position || '').trim(),
      hashPassword(String(password))
    );
    const created = db
      .prepare('SELECT id, username, full_name, email, role, position, active, created_at FROM users WHERE id = ?')
      .get(result.lastInsertRowid);
    res.status(201).json({ user: created });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/users/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Usuario no encontrado.' });

  const { full_name, email, role, position, active, password } = req.body || {};
  const nextRole = role && ['Administrador', 'Archivista'].includes(role) ? role : existing.role;
  const nextActive = typeof active === 'boolean' ? (active ? 1 : 0) : existing.active;
  if (id === req.user.id && nextActive === 0) {
    return res.status(400).json({ error: 'No puede desactivar su propio usuario activo.' });
  }

  let nextHash = existing.password_hash;
  let nextTokenVersion = Number(existing.token_version) || 1;
  if (password) {
    const policy = validatePasswordPolicy(String(password));
    if (!policy.valid) {
      return res.status(400).json({ error: `Contraseña insegura: ${policy.errors.join(' ')}` });
    }
    nextHash = hashPassword(String(password));
    nextTokenVersion += 1;
  } else if (nextActive === 0 && existing.active === 1) {
    nextTokenVersion += 1;
  }

  try {
    db.prepare(
      'UPDATE users SET full_name = ?, email = ?, role = ?, position = ?, active = ?, password_hash = ?, token_version = ? WHERE id = ?'
    ).run(
      (full_name || existing.full_name).trim(),
      email !== undefined ? String(email).trim() : (existing.email || ''),
      nextRole,
      position !== undefined ? String(position).trim() : existing.position,
      nextActive,
      nextHash,
      nextTokenVersion,
      id
    );
    const updated = db
      .prepare('SELECT id, username, full_name, email, role, position, active, created_at FROM users WHERE id = ?')
      .get(id);
    res.json({ user: updated });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

export default router;
