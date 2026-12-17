import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { db, logMovement } from './baseDatos.js';
import { PERMISOS, getPermissionsForRole, userHasAnyPermission, userHasPermission } from './permisos.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const SECRET_PATH = path.join(DATA_DIR, '.session_secret');
let SECRET_KEY;
if (process.env.SESSION_SECRET) {
  SECRET_KEY = process.env.SESSION_SECRET;
} else if (fs.existsSync(SECRET_PATH)) {
  SECRET_KEY = fs.readFileSync(SECRET_PATH, 'utf8').trim();
} else {
  SECRET_KEY = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, SECRET_KEY, 'utf8');
}

const BCRYPT_ROUNDS = 12;

export function hashPassword(password) {
  return bcrypt.hashSync(String(password), BCRYPT_ROUNDS);
}

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function generateSecureToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function isLegacyHash(storedHash) {
  return Boolean(storedHash && !storedHash.startsWith('$2'));
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const plain = String(password);

  if (storedHash.startsWith('$2')) {
    try {
      return bcrypt.compareSync(plain, storedHash);
    } catch {
      return false;
    }
  }

  // Compatibilidad con hashes scrypt legados
  if (!storedHash.includes(':')) return false;
  try {
    const [salt, hashHex] = storedHash.split(':');
    const derived = crypto.scryptSync(plain, salt, 64);
    const storedBuf = Buffer.from(hashHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

export function validatePasswordPolicy(password) {
  const pwd = typeof password === 'string' ? password : '';
  const errors = [];
  if (pwd.length < 12) errors.push('Debe tener al menos 12 caracteres.');
  if (pwd.length > 128) errors.push('No debe superar los 128 caracteres.');
  if (!/[A-ZÁÉÍÓÚÑ]/.test(pwd)) errors.push('Debe incluir al menos una letra mayúscula.');
  if (!/[a-záéíóúñ]/.test(pwd)) errors.push('Debe incluir al menos una letra minúscula.');
  if (!/[0-9]/.test(pwd)) errors.push('Debe incluir al menos un número.');
  if (!/[^A-Za-z0-9ÁÉÍÓÚáéíóúÑñ\s]/.test(pwd)) {
    errors.push('Debe incluir al menos un carácter especial (ej. !@#$%&*).');
  }
  return { valid: errors.length === 0, errors };
}

export const DEFAULT_PREFERENCES = {
  theme: 'light',
  density: 'comfortable'
};

export function parseUserPreferences(raw) {
  if (!raw) return { ...DEFAULT_PREFERENCES };
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return {
      theme: parsed?.theme === 'dark' ? 'dark' : 'light',
      density: parsed?.density === 'compact' ? 'compact' : 'comfortable'
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

// Protección contra fuerza bruta (5 intentos fallidos / ventana de 15 minutos)
const MAX_AUTH_ATTEMPTS = 5;
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const attemptStore = new Map();

export function getClientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
}

export function checkAuthRateLimit(key) {
  const now = Date.now();
  const entry = attemptStore.get(key);
  if (!entry) return { allowed: true };
  if (entry.lockUntil && now < entry.lockUntil) {
    const waitMin = Math.max(1, Math.ceil((entry.lockUntil - now) / 60000));
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((entry.lockUntil - now) / 1000),
      message: `Demasiados intentos fallidos. Intente nuevamente en ${waitMin} minuto(s).`
    };
  }
  if (now - entry.firstAttemptAt > AUTH_WINDOW_MS) {
    attemptStore.delete(key);
  }
  return { allowed: true };
}

export function recordAuthFailure(key) {
  const now = Date.now();
  const entry = attemptStore.get(key);
  if (!entry || now - entry.firstAttemptAt > AUTH_WINDOW_MS) {
    attemptStore.set(key, { count: 1, firstAttemptAt: now, lockUntil: 0 });
    return;
  }
  entry.count += 1;
  if (entry.count >= MAX_AUTH_ATTEMPTS) {
    entry.lockUntil = now + AUTH_WINDOW_MS;
  }
  attemptStore.set(key, entry);
}

export function clearAuthFailures(key) {
  attemptStore.delete(key);
}

export function createToken(user) {
  const payload = {
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    role: user.role,
    position: user.position,
    tv: Number(user.token_version) || 1,
    exp: Date.now() + 1000 * 60 * 60 * 12 // 12 horas
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET_KEY).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SECRET_KEY).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  if (req.query && typeof req.query.token === 'string') {
    return req.query.token.trim();
  }
  return null;
}

export function requireAuth(req, res, next) {
  const token = extractToken(req);
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Sesión no válida o expirada. Inicie sesión nuevamente.' });
  }

  // Validar estado vigente de la cuenta y versión del token en base de datos
  const dbUser = db.prepare(`
    SELECT id, id_funcionario, nombre_usuario, nombre_completo, identificacion, correo_electronico,
      telefono, rol, cargo, activo, estado_cuenta, version_token
    FROM usuarios WHERE id = ?
  `).get(payload.id);

  if (
    !dbUser ||
    !dbUser.activo ||
    dbUser.estado_cuenta !== 'Activo' ||
    dbUser.rol === 'Pendiente' ||
    (Number(dbUser.version_token) || 1) !== (Number(payload.tv) || 1)
  ) {
    return res.status(401).json({ error: 'Su sesión fue cerrada, su cuenta no está autorizada o expiró. Inicie sesión nuevamente.' });
  }

  const permissions = getPermissionsForRole(dbUser.rol);
  req.user = {
    id: dbUser.id,
    staff_id: dbUser.id_funcionario,
    username: dbUser.nombre_usuario,
    full_name: dbUser.nombre_completo,
    identification: dbUser.identificacion,
    email: dbUser.correo_electronico,
    phone: dbUser.telefono,
    role: dbUser.rol,
    position: dbUser.cargo,
    account_status: dbUser.estado_cuenta,
    token_version: dbUser.version_token,
    permissions
  };
  next();
}

export function requirePermission(...allowedPermissions) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Debe iniciar sesión para acceder a este recurso.' });
    }
    if (!userHasAnyPermission(req.user, allowedPermissions)) {
      try {
        logMovement({
          movement_type: 'Acceso Denegado',
          entity_type: 'user',
          entity_id: req.user.id,
          entity_code: req.user.username,
          entity_title: `${req.method} ${req.originalUrl}`,
          user_id: req.user.id,
          details: `Intento de acceso no autorizado por rol ${req.user.role}. Permisos requeridos: ${allowedPermissions.join(', ')}.`,
          user_name: req.user.full_name
        });
      } catch {
        // evitar que un fallo de bitácora impida responder 403
      }
      return res.status(403).json({
        error: 'Acceso denegado. Su rol institucional no cuenta con permisos para acceder a este módulo o realizar esta acción.'
      });
    }
    next();
  };
}

export function requireArchivista(req, res, next) {
  if (!req.user || !userHasPermission(req.user, PERMISOS.SISTEMA_ADMIN)) {
    return res.status(403).json({
      error: 'Acceso denegado. Esta operación está reservada exclusivamente al rol de Archivista.'
    });
  }
  next();
}
