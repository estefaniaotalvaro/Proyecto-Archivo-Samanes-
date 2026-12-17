import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { COLS, db, formatDbError, logMovement, logUserAdminHistory } from '../../baseDatos.js';
import {
  checkAuthRateLimit,
  clearAuthFailures,
  createToken,
  generateSecureToken,
  getClientIp,
  hashPassword,
  hashToken,
  isLegacyHash,
  parseUserPreferences,
  recordAuthFailure,
  requireArchivista,
  requireAuth,
  validatePasswordPolicy,
  verifyPassword
} from '../../autenticacion.js';
import {
  CARGOS_AUTOREGISTRO,
  CARGOS_INSTITUCIONALES,
  getAllRolePermissionsMatrix,
  getPermissionsForRole,
  normalizeCargo,
  resolveRoleFromCargo
} from '../../permisos.js';
import { isSmtpConfigured, sendPasswordRecoveryEmail } from '../../correo.js';

const router = Router();

let APP_VERSION = '1.0.0';
try {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
  if (pkg?.version) APP_VERSION = String(pkg.version);
} catch {
  // fallback a versión por defecto
}

const SELECT_USUARIO_PUBLICO = `
  id, id_funcionario AS staff_id, nombre_usuario AS username, nombre_completo AS full_name,
  identificacion AS identification, correo_electronico AS email, telefono AS phone,
  rol AS role, cargo AS position, activo AS active, estado_cuenta AS account_status,
  fecha_aprobacion AS approved_at, fecha_creacion AS created_at, preferencias AS preferences
`;

function formatSafeUser(row) {
  const role = row.rol ?? row.role;
  return {
    id: row.id,
    staff_id: row.id_funcionario ?? row.staff_id ?? null,
    username: row.nombre_usuario ?? row.username,
    full_name: row.nombre_completo ?? row.full_name,
    identification: (row.identificacion ?? row.identification) || '',
    email: (row.correo_electronico ?? row.email) || '',
    phone: (row.telefono ?? row.phone) || '',
    role,
    position: (row.cargo ?? row.position) || '',
    active: Boolean(row.activo ?? row.active),
    account_status: row.estado_cuenta ?? row.account_status ?? 'Activo',
    approved_at: (row.fecha_aprobacion ?? row.approved_at) || '',
    created_at: row.fecha_creacion ?? row.created_at,
    preferences: parseUserPreferences(row.preferencias ?? row.preferences),
    permissions: getPermissionsForRole(role)
  };
}

function toTokenUser(row) {
  return {
    id: row.id,
    username: row.nombre_usuario,
    full_name: row.nombre_completo,
    role: row.rol,
    position: row.cargo,
    token_version: row.version_token
  };
}

function isValidEmail(email) {
  return typeof email === 'string' && email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Opciones públicas para el formulario de registro (excluye Archivista)
router.get('/registration-options', (_req, res) => {
  res.json({
    positions: CARGOS_AUTOREGISTRO
  });
});

// Inicio de sesión seguro con validación de cuenta, rol y protección contra fuerza bruta
router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Debe ingresar usuario y contraseña.' });
  }

  const normalizedInput = String(username).trim().toLowerCase();
  const limitKey = `login:${getClientIp(req)}:${normalizedInput}`;
  const rate = checkAuthRateLimit(limitKey);
  if (!rate.allowed) {
    return res.status(429).json({ error: rate.message });
  }

  // Permite iniciar sesión con nombre_usuario o correo_electronico
  const user = db.prepare(
    'SELECT * FROM usuarios WHERE LOWER(nombre_usuario) = ? OR (correo_electronico != \'\' AND LOWER(correo_electronico) = ?)'
  ).get(normalizedInput, normalizedInput);

  if (!user || !verifyPassword(String(password), user.hash_contrasena)) {
    recordAuthFailure(limitKey);
    return res.status(401).json({ error: 'Credenciales incorrectas. Verifique su usuario y contraseña.' });
  }

  if (user.estado_cuenta === 'Pendiente' || user.rol === 'Pendiente') {
    return res.status(403).json({
      error: 'Su cuenta se encuentra pendiente de validación institucional por parte del Área de Archivo. Podrá ingresar una vez sea autorizada.'
    });
  }

  if (user.estado_cuenta === 'Rechazado') {
    return res.status(403).json({
      error: 'Su solicitud de acceso no fue autorizada. Comuníquese con el Área de Archivo del Colegio Los Samanes.'
    });
  }

  if (!user.activo || user.estado_cuenta !== 'Activo') {
    return res.status(403).json({
      error: 'Su cuenta se encuentra inactiva. Comuníquese con el Área de Archivo.'
    });
  }

  clearAuthFailures(limitKey);

  // Actualizar hash legado scrypt a bcrypt (costo 12) al iniciar sesión
  if (isLegacyHash(user.hash_contrasena)) {
    try {
      db.prepare('UPDATE usuarios SET hash_contrasena = ? WHERE id = ?').run(hashPassword(String(password)), user.id);
    } catch {
      // no bloquear el acceso por un bloqueo transitorio de escritura
    }
  }

  try {
    logMovement({
      movement_type: 'Inicio Sesión',
      entity_type: 'user',
      entity_id: user.id,
      entity_code: user.nombre_usuario,
      entity_title: user.nombre_completo,
      user_id: user.id,
      details: `Acceso exitoso al sistema (Rol: ${user.rol}, IP: ${getClientIp(req)}).`,
      user_name: user.nombre_completo
    });
  } catch (err) {
    console.warn('[Login] No se pudo registrar movimiento de inicio de sesión:', err?.message);
  }

  const token = createToken(toTokenUser(user));
  res.json({
    token,
    user: formatSafeUser(user)
  });
});

// Solicitud de registro de funcionarios (siempre requiere aprobación de Archivista — nunca autoaprueba)
router.post('/register', (req, res) => {
  const limitKey = `register:${getClientIp(req)}`;
  const rate = checkAuthRateLimit(limitKey);
  if (!rate.allowed) {
    return res.status(429).json({ error: rate.message });
  }

  const {
    full_name = '',
    identification = '',
    email = '',
    phone = '',
    username = '',
    password = '',
    confirm_password = '',
    position = ''
  } = req.body || {};

  const cleanName = String(full_name).trim();
  const cleanId = String(identification).trim();
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanPhone = String(phone || '').trim();
  const cleanUser = String(username).trim().toLowerCase();
  const normalizedCargo = normalizeCargo(String(position));

  if (!cleanName || cleanName.length < 3) {
    return res.status(400).json({ error: 'Ingrese sus nombres y apellidos completos.' });
  }
  if (!cleanId || cleanId.length < 4 || !/^[A-Za-z0-9.\-]+$/.test(cleanId)) {
    return res.status(400).json({ error: 'Ingrese un número de identificación válido.' });
  }
  if (!isValidEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Ingrese un correo electrónico institucional válido.' });
  }
  if (!cleanUser || !/^[a-z0-9._-]{4,32}$/.test(cleanUser)) {
    return res.status(400).json({
      error: 'El nombre de usuario debe tener entre 4 y 32 caracteres (solo letras minúsculas, números, punto, guion o guion bajo).'
    });
  }

  // Bloqueo estricto: el rol Archivista nunca se puede solicitar públicamente
  if (!normalizedCargo || normalizedCargo === 'Archivista' || !CARGOS_AUTOREGISTRO.includes(normalizedCargo)) {
    recordAuthFailure(limitKey);
    return res.status(400).json({
      error: 'Seleccione un cargo institucional válido para funcionarios (Docente, Coordinador, Psicólogo, Rector o Administrativo).'
    });
  }

  const policy = validatePasswordPolicy(String(password));
  if (!policy.valid) {
    return res.status(400).json({
      error: `La contraseña no cumple la política de seguridad: ${policy.errors.join(' ')}`
    });
  }
  if (String(password) !== String(confirm_password)) {
    return res.status(400).json({ error: 'La contraseña y su confirmación no coinciden.' });
  }

  // Verificar duplicados en usuarios ya creados
  if (db.prepare('SELECT id FROM usuarios WHERE LOWER(nombre_usuario) = ?').get(cleanUser)) {
    return res.status(400).json({ error: 'Ese nombre de usuario ya está registrado en el sistema. Elija otro.' });
  }
  if (db.prepare("SELECT id FROM usuarios WHERE correo_electronico != '' AND LOWER(correo_electronico) = ?").get(cleanEmail)) {
    return res.status(400).json({ error: 'Ya existe una cuenta registrada con ese correo electrónico.' });
  }
  if (db.prepare("SELECT id FROM usuarios WHERE identificacion != '' AND LOWER(identificacion) = LOWER(?)").get(cleanId)) {
    return res.status(400).json({ error: 'Ya existe una cuenta registrada con ese número de identificación.' });
  }

  // Verificar que no exista una solicitud pendiente duplicada
  const pendingDup = db.prepare(`
    SELECT id FROM solicitudes_acceso
    WHERE estado = 'Pendiente'
      AND (LOWER(nombre_usuario) = ? OR LOWER(correo_electronico) = ? OR LOWER(identificacion) = LOWER(?))
    LIMIT 1
  `).get(cleanUser, cleanEmail, cleanId);
  if (pendingDup) {
    return res.status(400).json({
      error: 'Ya existe una solicitud de acceso pendiente con ese usuario, correo o número de identificación. Espere la revisión del Área de Archivo.'
    });
  }

  // VALIDACIÓN OBLIGATORIA CONTRA LA INFORMACIÓN INSTITUCIONAL EN LA BASE DE DATOS
  const staffById = db.prepare(
    'SELECT * FROM funcionarios_institucionales WHERE LOWER(identificacion) = LOWER(?)'
  ).get(cleanId);
  const staffByEmail = db.prepare(
    'SELECT * FROM funcionarios_institucionales WHERE LOWER(correo_institucional) = LOWER(?)'
  ).get(cleanEmail);

  if (staffById && staffByEmail && staffById.id !== staffByEmail.id) {
    recordAuthFailure(limitKey);
    logMovement({
      movement_type: 'Seguridad',
      entity_type: 'user',
      entity_code: cleanUser,
      entity_title: cleanName,
      details: `Solicitud rechazada antes de envío: identificación (${cleanId}) y correo (${cleanEmail}) pertenecen a registros institucionales distintos.`,
      user_name: cleanName
    });
    return res.status(403).json({
      error: 'La información ingresada no pudo ser validada contra los registros institucionales. Comuníquese con el Área de Archivo o Administración.'
    });
  }

  const matchedStaff = staffById || staffByEmail;
  let staffId = null;
  let validationStatus = 'Pendiente verificación';

  if (matchedStaff) {
    const idMatches = matchedStaff.identificacion.toLowerCase() === cleanId.toLowerCase();
    const emailMatches = matchedStaff.correo_institucional.toLowerCase() === cleanEmail.toLowerCase();
    const cargoMatches = matchedStaff.cargo === normalizedCargo;

    if (!matchedStaff.activo || !idMatches || !emailMatches || !cargoMatches) {
      recordAuthFailure(limitKey);
      logMovement({
        movement_type: 'Seguridad',
        entity_type: 'user',
        entity_code: cleanUser,
        entity_title: cleanName,
        details: `Solicitud rechazada en validación institucional: datos no coinciden con el registro oficial #${matchedStaff.id} (cargo seleccionado: "${normalizedCargo}", cargo oficial: "${matchedStaff.cargo}").`,
        user_name: cleanName
      });
      return res.status(403).json({
        error: 'La información institucional ingresada (identificación, correo o cargo) no coincide con los registros del Colegio Los Samanes. Comuníquese con el área correspondiente.'
      });
    }

    const alreadyLinked = db.prepare('SELECT id FROM usuarios WHERE id_funcionario = ?').get(matchedStaff.id);
    if (alreadyLinked) {
      return res.status(400).json({
        error: 'Este funcionario ya dispone de una cuenta de acceso en el sistema. Si olvidó su clave, utilice la opción de recuperación de contraseña.'
      });
    }

    staffId = matchedStaff.id;
    validationStatus = 'Verificada en directorio';
  }

  // SIEMPRE se guarda como solicitud PENDIENTE de aprobación por Archivista (nunca se aprueba automáticamente)
  try {
    const r = db.prepare(`
      INSERT INTO solicitudes_acceso (
        id_funcionario, nombre_completo, identificacion, correo_electronico, telefono,
        nombre_usuario, hash_contrasena, cargo_solicitado, validacion_institucional, estado
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pendiente')
    `).run(
      staffId,
      matchedStaff?.nombre_completo || cleanName,
      cleanId,
      cleanEmail,
      cleanPhone || matchedStaff?.telefono || '',
      cleanUser,
      hashPassword(String(password)),
      normalizedCargo,
      validationStatus
    );

    const requestId = Number(r.lastInsertRowid);
    logMovement({
      movement_type: 'Solicitud Acceso',
      entity_type: 'user',
      entity_id: requestId,
      entity_code: cleanUser,
      entity_title: matchedStaff?.nombre_completo || cleanName,
      dependency_id: matchedStaff?.id_dependencia ?? null,
      details: `Nueva solicitud de registro #${requestId} enviada (Cargo: ${normalizedCargo}, Validación: ${validationStatus}). Pendiente de aprobación por Archivista.`,
      user_name: matchedStaff?.nombre_completo || cleanName
    });

    return res.status(201).json({
      ok: true,
      request_id: requestId,
      request_status: 'Pendiente',
      institutional_validation: validationStatus,
      message:
        validationStatus === 'Verificada en directorio'
          ? 'Sus datos institucionales fueron verificados y su solicitud de acceso quedó registrada en estado Pendiente. Podrá ingresar una vez el Área de Archivo (Archivista) apruebe su solicitud.'
          : 'Su solicitud de acceso fue registrada y quedó en estado Pendiente de revisión manual por el Área de Archivo (Archivista) para verificar su información institucional.'
    });
  } catch (err) {
    return res.status(400).json({ error: formatDbError(err) });
  }
});

// Solicitar enlace de recuperación de contraseña (token seguro, único y temporal)
router.post('/forgot-password', async (req, res) => {
  const cleanEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!isValidEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Ingrese un correo electrónico válido.' });
  }

  const limitKey = `forgot:${getClientIp(req)}:${cleanEmail}`;
  const rate = checkAuthRateLimit(limitKey);
  if (!rate.allowed) {
    return res.status(429).json({ error: rate.message });
  }

  const genericMessage =
    'Si el correo corresponde a una cuenta institucional activa, recibirá un enlace seguro y temporal para restablecer su contraseña.';

  const user = db.prepare(
    "SELECT * FROM usuarios WHERE correo_electronico != '' AND LOWER(correo_electronico) = ?"
  ).get(cleanEmail);

  // Solo genera token si la cuenta existe y está activa/autorizada
  if (!user || !user.activo || user.estado_cuenta !== 'Activo' || user.rol === 'Pendiente') {
    recordAuthFailure(limitKey);
    return res.json({ ok: true, message: genericMessage });
  }

  // Invalidar tokens anteriores no usados del mismo usuario
  db.prepare('UPDATE tokens_recuperacion SET usado = 1 WHERE id_usuario = ? AND usado = 0').run(user.id);

  const rawToken = generateSecureToken();
  const tokenHash = hashToken(rawToken);
  const expiresMinutes = 30;
  const expiresAtIso = new Date(Date.now() + expiresMinutes * 60 * 1000).toISOString();

  db.prepare(`
    INSERT INTO tokens_recuperacion (id_usuario, hash_token, fecha_expiracion, ip_solicitud)
    VALUES (?, ?, ?, ?)
  `).run(user.id, tokenHash, expiresAtIso, getClientIp(req));

  const origin = req.headers.origin || `${req.protocol}://${req.get('host')}`;
  const resetUrl = `${origin}/?reset_token=${encodeURIComponent(rawToken)}`;

  let mailResult;
  try {
    mailResult = await sendPasswordRecoveryEmail({
      to: user.correo_electronico,
      fullName: user.nombre_completo,
      resetUrl,
      expiresMinutes
    });
  } catch (err) {
    console.error('[Recuperación] Error al enviar correo SMTP:', err.message);
    return res.status(502).json({
      error: 'No se pudo enviar el correo de recuperación mediante el servidor SMTP configurado. Verifique las credenciales SMTP en el archivo .env.'
    });
  }

  try {
    logMovement({
      movement_type: 'Seguridad',
      entity_type: 'user',
      entity_id: user.id,
      entity_code: user.nombre_usuario,
      entity_title: user.nombre_completo,
      user_id: user.id,
      details: `Solicitud de recuperación de contraseña generada (transporte: ${mailResult?.transport || 'local'}, vigencia: ${expiresMinutes} min, IP: ${getClientIp(req)}).`,
      user_name: user.nombre_completo
    });
  } catch {
    // no interrumpir recuperación si falla bitácora
  }

  const response = {
    ok: true,
    transport: mailResult?.transport || 'local_outbox',
    message:
      mailResult?.transport === 'smtp'
        ? 'Se envió un enlace seguro y temporal al correo electrónico registrado. Revise su bandeja de entrada o carpeta de correo no deseado.'
        : genericMessage
  };
  // En entorno local sin SMTP configurado, facilitar el enlace local para pruebas sin exponerlo en producción
  if (process.env.NODE_ENV !== 'production' && !isSmtpConfigured()) {
    response.local_reset_url = resetUrl;
  }
  return res.json(response);
});

// Verificar validez de un token temporal de recuperación
router.get('/reset-password/verify', (req, res) => {
  const rawToken = typeof req.query?.token === 'string' ? req.query.token.trim() : '';
  if (!rawToken || rawToken.length < 32) {
    return res.status(400).json({ valid: false, error: 'El enlace de recuperación no es válido.' });
  }

  const record = db.prepare(`
    SELECT tr.*, u.nombre_usuario, u.nombre_completo, u.activo, u.estado_cuenta
    FROM tokens_recuperacion tr
    JOIN usuarios u ON u.id = tr.id_usuario
    WHERE tr.hash_token = ?
  `).get(hashToken(rawToken));

  if (!record || record.usado || !record.activo || record.estado_cuenta !== 'Activo') {
    return res.status(400).json({ valid: false, error: 'Este enlace de recuperación ya fue utilizado o no es válido.' });
  }
  if (Date.now() > new Date(record.fecha_expiracion).getTime()) {
    return res.status(400).json({ valid: false, error: 'Este enlace de recuperación ha expirado. Solicite uno nuevo.' });
  }

  res.json({
    valid: true,
    username: record.nombre_usuario,
    full_name: record.nombre_completo
  });
});

// Restablecer contraseña usando un token válido de un solo uso
router.post('/reset-password', (req, res) => {
  const { token = '', new_password = '', confirm_password = '' } = req.body || {};
  const rawToken = String(token).trim();
  if (!rawToken || rawToken.length < 32) {
    return res.status(400).json({ error: 'Token de recuperación inválido.' });
  }

  const record = db.prepare(`
    SELECT tr.*, u.id AS uid, u.nombre_usuario, u.nombre_completo, u.hash_contrasena, u.version_token, u.activo, u.estado_cuenta
    FROM tokens_recuperacion tr
    JOIN usuarios u ON u.id = tr.id_usuario
    WHERE tr.hash_token = ?
  `).get(hashToken(rawToken));

  if (!record || record.usado || !record.activo || record.estado_cuenta !== 'Activo') {
    return res.status(400).json({ error: 'El enlace de recuperación ya fue utilizado o no es válido.' });
  }
  if (Date.now() > new Date(record.fecha_expiracion).getTime()) {
    return res.status(400).json({ error: 'El enlace de recuperación ha expirado. Solicite uno nuevo.' });
  }

  const policy = validatePasswordPolicy(String(new_password));
  if (!policy.valid) {
    return res.status(400).json({
      error: `La nueva contraseña no cumple la política de seguridad: ${policy.errors.join(' ')}`
    });
  }
  if (String(new_password) !== String(confirm_password)) {
    return res.status(400).json({ error: 'La nueva contraseña y su confirmación no coinciden.' });
  }
  if (verifyPassword(String(new_password), record.hash_contrasena)) {
    return res.status(400).json({ error: 'La nueva contraseña debe ser diferente a la contraseña anterior.' });
  }

  const nextHash = hashPassword(String(new_password));
  const nextVersion = (Number(record.version_token) || 1) + 1;

  db.prepare(`
    UPDATE usuarios
    SET hash_contrasena = ?, version_token = ?, fecha_actualizacion = datetime('now', 'localtime')
    WHERE id = ?
  `).run(nextHash, nextVersion, record.uid);

  // Marcar todos los tokens del usuario como usados (uso único garantizado)
  db.prepare(`
    UPDATE tokens_recuperacion
    SET usado = 1, fecha_uso = datetime('now', 'localtime')
    WHERE id_usuario = ? AND usado = 0
  `).run(record.uid);

  logMovement({
    movement_type: 'Seguridad',
    entity_type: 'user',
    entity_id: record.uid,
    entity_code: record.nombre_usuario,
    entity_title: record.nombre_completo,
    user_id: record.uid,
    details: 'Contraseña restablecida mediante enlace temporal seguro. Sesiones previas invalidadas.',
    user_name: record.nombre_completo
  });

  res.json({
    ok: true,
    message: 'Su contraseña ha sido restablecida correctamente. Ahora puede iniciar sesión con su nueva clave.'
  });
});

// Sesión actual
router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare(`SELECT ${SELECT_USUARIO_PUBLICO} FROM usuarios WHERE id = ?`).get(req.user.id);
  if (!user || !user.active || user.account_status !== 'Activo') {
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

  const user = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(req.user.id);
  if (!user || !user.activo) {
    return res.status(401).json({ error: 'Usuario no encontrado o inactivo.' });
  }

  if (!verifyPassword(current_password, user.hash_contrasena)) {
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

  if (new_password === current_password || verifyPassword(new_password, user.hash_contrasena)) {
    return res.status(400).json({ error: 'La nueva contraseña debe ser diferente a la contraseña actual.' });
  }

  clearAuthFailures(limitKey);

  const nextHash = hashPassword(new_password);
  const nextTokenVersion = (Number(user.version_token) || 1) + 1;

  db.prepare(`
    UPDATE usuarios SET hash_contrasena = ?, version_token = ?, fecha_actualizacion = datetime('now', 'localtime') WHERE id = ?
  `).run(nextHash, nextTokenVersion, user.id);

  logMovement({
    movement_type: 'Seguridad',
    entity_type: 'user',
    entity_id: user.id,
    entity_code: user.nombre_usuario,
    entity_title: user.nombre_completo,
    user_id: user.id,
    details: 'Contraseña de acceso actualizada por el usuario. Sesiones anteriores invalidadas.',
    user_name: user.nombre_completo
  });

  const renewedToken = createToken({ ...toTokenUser(user), token_version: nextTokenVersion });
  res.json({
    ok: true,
    token: renewedToken,
    message: 'Su contraseña ha sido actualizada correctamente y su sesión actual fue renovada de forma segura.'
  });
});

// Actualizar correo electrónico personal del usuario autenticado (no permite cambiar rol ni cargo)
router.put('/email', requireAuth, (req, res) => {
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!isValidEmail(rawEmail)) {
    return res.status(400).json({ error: 'Ingrese un correo electrónico con formato válido.' });
  }

  const dup = db.prepare(
    'SELECT id FROM usuarios WHERE LOWER(correo_electronico) = ? AND id != ?'
  ).get(rawEmail, req.user.id);
  if (dup) {
    return res.status(400).json({ error: 'Ese correo electrónico ya está asociado a otra cuenta.' });
  }

  db.prepare(
    "UPDATE usuarios SET correo_electronico = ?, fecha_actualizacion = datetime('now', 'localtime') WHERE id = ?"
  ).run(rawEmail, req.user.id);

  const updated = db.prepare(`SELECT ${SELECT_USUARIO_PUBLICO} FROM usuarios WHERE id = ?`).get(req.user.id);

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

// Preferencias personales de visualización
router.put('/preferences', requireAuth, (req, res) => {
  const { theme, density } = req.body || {};
  const existing = db.prepare('SELECT preferencias FROM usuarios WHERE id = ?').get(req.user.id);
  if (!existing) return res.status(404).json({ error: 'Usuario no encontrado.' });

  const current = parseUserPreferences(existing.preferencias);
  const next = {
    theme: theme === 'dark' || theme === 'light' ? theme : current.theme,
    density: density === 'compact' || density === 'comfortable' ? density : current.density
  };

  db.prepare('UPDATE usuarios SET preferencias = ? WHERE id = ?').run(JSON.stringify(next), req.user.id);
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
        'El rol de Archivista centraliza la administración y gestión documental completa del colegio.',
        'Los docentes, coordinadores, psicólogos, rector y administrativos acceden a consulta de niños y solicitud de préstamo de carpetas.',
        'Todos los accesos, cambios de permisos y movimientos quedan registrados automáticamente para auditoría.',
        'El acceso está controlado por credenciales individuales, validación institucional de cargo y sesiones protegidas.'
      ]
    }
  });
});

// ============================================================================
// ADMINISTRACIÓN DE DIRECTORIO INSTITUCIONAL Y USUARIOS (EXCLUSIVO ARCHIVISTA)
// ============================================================================

// Directorio institucional de funcionarios (respaldo oficial para validar el cargo)
router.get('/staff', requireAuth, requireArchivista, (_req, res) => {
  const staff = db.prepare(`
    SELECT ${COLS.funcionario('f.')},
      d.nombre AS dependency_name,
      u.id AS user_id, u.nombre_usuario AS linked_username, u.estado_cuenta AS linked_account_status
    FROM funcionarios_institucionales f
    LEFT JOIN dependencias d ON d.id = f.id_dependencia
    LEFT JOIN usuarios u ON u.id_funcionario = f.id
    ORDER BY f.id DESC
  `).all();
  res.json({ staff, positions: CARGOS_INSTITUCIONALES });
});

router.post('/staff', requireAuth, requireArchivista, (req, res) => {
  const {
    full_name = '',
    identification = '',
    institutional_email = '',
    phone = '',
    position = '',
    dependency_id = null
  } = req.body || {};

  const cleanName = String(full_name).trim();
  const cleanId = String(identification).trim();
  const cleanEmail = String(institutional_email).trim().toLowerCase();
  const cleanPhone = String(phone || '').trim();
  const normalizedCargo = normalizeCargo(String(position));

  if (!cleanName || !cleanId || !isValidEmail(cleanEmail) || !normalizedCargo) {
    return res.status(400).json({
      error: 'Nombre completo, identificación, correo institucional válido y cargo institucional son obligatorios.'
    });
  }

  try {
    const r = db.prepare(`
      INSERT INTO funcionarios_institucionales (
        nombre_completo, identificacion, correo_institucional, telefono, cargo, id_dependencia, activo
      ) VALUES (?, ?, ?, ?, ?, ?, 1)
    `).run(cleanName, cleanId, cleanEmail, cleanPhone, normalizedCargo, dependency_id ? Number(dependency_id) : null);

    const created = db.prepare(`SELECT ${COLS.funcionario()} FROM funcionarios_institucionales WHERE id = ?`).get(r.lastInsertRowid);
    logMovement({
      movement_type: 'Gestión Funcionarios',
      entity_type: 'user',
      entity_id: created.id,
      entity_code: created.identification,
      entity_title: created.full_name,
      dependency_id: created.dependency_id,
      user_id: req.user.id,
      details: `Funcionario incorporado al directorio institucional con cargo "${created.position}".`,
      user_name: req.user.full_name
    });
    res.status(201).json({ staff: created });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/staff/:id', requireAuth, requireArchivista, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM funcionarios_institucionales WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Funcionario institucional no encontrado.' });

  const { full_name, identification, institutional_email, phone, position, dependency_id, active } = req.body || {};
  const cleanName = (full_name ?? existing.nombre_completo).trim();
  const cleanId = (identification ?? existing.identificacion).trim();
  const cleanEmail = (institutional_email ?? existing.correo_institucional).trim().toLowerCase();
  const normalizedCargo = position !== undefined ? normalizeCargo(String(position)) : existing.cargo;
  const nextActive = typeof active === 'boolean' ? (active ? 1 : 0) : existing.activo;

  if (!cleanName || !cleanId || !isValidEmail(cleanEmail) || !normalizedCargo) {
    return res.status(400).json({ error: 'Complete todos los datos obligatorios del funcionario.' });
  }

  try {
    db.prepare(`
      UPDATE funcionarios_institucionales
      SET nombre_completo = ?, identificacion = ?, correo_institucional = ?, telefono = ?,
          cargo = ?, id_dependencia = ?, activo = ?, fecha_actualizacion = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      cleanName,
      cleanId,
      cleanEmail,
      (phone ?? existing.telefono).trim(),
      normalizedCargo,
      dependency_id ? Number(dependency_id) : null,
      nextActive,
      id
    );

    // Sincronizar rol en cuenta vinculada si cambió el cargo (sin desactivar la propia cuenta Archivista)
    const linked = db.prepare('SELECT * FROM usuarios WHERE id_funcionario = ?').get(id);
    if (linked && linked.id !== req.user.id) {
      const nextRole = resolveRoleFromCargo(normalizedCargo) || linked.rol;
      const roleChanged = nextRole !== linked.rol || nextActive !== linked.activo;
      db.prepare(`
        UPDATE usuarios
        SET nombre_completo = ?, identificacion = ?, correo_electronico = ?, cargo = ?, rol = ?,
            activo = ?, estado_cuenta = CASE WHEN ? = 1 THEN 'Activo' ELSE 'Inactivo' END,
            version_token = version_token + ?, fecha_actualizacion = datetime('now', 'localtime')
        WHERE id = ?
      `).run(cleanName, cleanId, cleanEmail, normalizedCargo, nextRole, nextActive, nextActive, roleChanged ? 1 : 0, linked.id);
    }

    const updated = db.prepare(`SELECT ${COLS.funcionario()} FROM funcionarios_institucionales WHERE id = ?`).get(id);
    res.json({ staff: updated });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/staff/:id', requireAuth, requireArchivista, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM funcionarios_institucionales WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Funcionario no encontrado.' });
  if (existing.cargo === 'Archivista') {
    return res.status(400).json({ error: 'No se puede eliminar el registro institucional de Archivista.' });
  }
  const linked = db.prepare('SELECT id FROM usuarios WHERE id_funcionario = ?').get(id);
  if (linked) {
    return res.status(400).json({ error: 'No se puede eliminar este funcionario porque tiene una cuenta de acceso vinculada. Desactívelo en su lugar.' });
  }
  db.prepare('DELETE FROM funcionarios_institucionales WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Listado y administración de cuentas de acceso con filtros (exclusivo Archivista)
router.get('/users', requireAuth, requireArchivista, (req, res) => {
  const { q = '', position = '', status = '', approved_only = '' } = req.query;
  const where = [];
  const params = [];

  if (approved_only === '1' || approved_only === 'true') {
    where.push("estado_cuenta IN ('Activo', 'Inactivo')");
  }
  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push('(nombre_completo LIKE ? OR identificacion LIKE ? OR correo_electronico LIKE ? OR nombre_usuario LIKE ?)');
    params.push(like, like, like, like);
  }
  if (position.trim()) {
    where.push('LOWER(cargo) = LOWER(?)');
    params.push(position.trim());
  }
  if (status && ['Activo', 'Inactivo', 'Pendiente', 'Rechazado'].includes(status)) {
    where.push('estado_cuenta = ?');
    params.push(status);
  }

  const rows = db.prepare(`
    SELECT ${SELECT_USUARIO_PUBLICO}
    FROM usuarios
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY CASE estado_cuenta WHEN 'Activo' THEN 0 WHEN 'Inactivo' THEN 1 WHEN 'Pendiente' THEN 2 ELSE 3 END, id ASC
  `).all(...params);

  const summary = {
    total_approved: db.prepare("SELECT COUNT(*) AS c FROM usuarios WHERE estado_cuenta IN ('Activo', 'Inactivo')").get().c,
    active: db.prepare("SELECT COUNT(*) AS c FROM usuarios WHERE estado_cuenta = 'Activo' AND activo = 1").get().c,
    inactive: db.prepare("SELECT COUNT(*) AS c FROM usuarios WHERE estado_cuenta = 'Inactivo' OR activo = 0").get().c,
    pending: db.prepare("SELECT COUNT(*) AS c FROM usuarios WHERE estado_cuenta = 'Pendiente'").get().c
  };

  res.json({
    users: rows.map(formatSafeUser),
    summary,
    roles_permissions: getAllRolePermissionsMatrix(),
    positions: CARGOS_INSTITUCIONALES
  });
});

// Historial administrativo de cambios sobre cuentas de usuario (solo lectura, exclusivo Archivista)
router.get('/users/history', requireAuth, requireArchivista, (req, res) => {
  const { user_id = '', action = '', limit = '150' } = req.query;
  const where = [];
  const params = [];

  if (user_id) {
    where.push('h.id_usuario_afectado = ?');
    params.push(Number(user_id));
  }
  if (action && ['Aprobación', 'Activación', 'Inactivación', 'Actualización'].includes(action)) {
    where.push('h.accion = ?');
    params.push(action);
  }

  const maxLimit = Math.min(500, Math.max(10, Number(limit) || 150));
  const history = db.prepare(`
    SELECT h.id, h.id_usuario_afectado AS affected_user_id,
      u.nombre_completo AS affected_user_name, u.nombre_usuario AS affected_username,
      u.identificacion AS affected_identification, u.cargo AS affected_position, u.rol AS affected_role,
      h.accion AS action, h.estado_anterior AS previous_status, h.estado_nuevo AS new_status,
      h.motivo AS reason, h.id_usuario_archivista AS archivista_id,
      h.nombre_archivista AS archivista_name, h.fecha_hora AS timestamp
    FROM historial_administracion_usuarios h
    JOIN usuarios u ON u.id = h.id_usuario_afectado
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY h.id DESC
    LIMIT ${maxLimit}
  `).all(...params);

  res.json({ history });
});

// Inactivar cuenta de funcionario (conserva todos los datos e historial, invalida sesiones activas)
router.post('/users/:id/inactivate', requireAuth, requireArchivista, (req, res) => {
  const id = Number(req.params.id);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (reason.length < 5) {
    return res.status(400).json({ error: 'Debe ingresar un motivo claro para inactivar el usuario (mínimo 5 caracteres).' });
  }

  const target = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ error: 'Usuario no encontrado.' });

  if (id === req.user.id || target.rol === 'Archivista') {
    return res.status(400).json({ error: 'La cuenta titular de Archivista está protegida y no puede ser inactivada.' });
  }
  if (target.estado_cuenta === 'Inactivo' && target.activo === 0) {
    return res.status(400).json({ error: 'Esta cuenta ya se encuentra inactiva.' });
  }

  const previousStatus = target.estado_cuenta;

  db.prepare(`
    UPDATE usuarios
    SET activo = 0, estado_cuenta = 'Inactivo', version_token = version_token + 1,
        fecha_actualizacion = datetime('now', 'localtime')
    WHERE id = ?
  `).run(id);

  logUserAdminHistory({
    affected_user_id: id,
    action: 'Inactivación',
    previous_status: previousStatus,
    new_status: 'Inactivo',
    reason,
    archivista_id: req.user.id,
    archivista_name: req.user.full_name
  });

  logMovement({
    movement_type: 'Cambio Permisos',
    entity_type: 'user',
    entity_id: id,
    entity_code: target.nombre_usuario,
    entity_title: target.nombre_completo,
    user_id: req.user.id,
    details: `Cuenta inactivada por ${req.user.full_name} (sesiones activas invalidadas). Motivo: ${reason}`,
    user_name: req.user.full_name
  });

  const updated = db.prepare(`SELECT ${SELECT_USUARIO_PUBLICO} FROM usuarios WHERE id = ?`).get(id);
  res.json({
    ok: true,
    user: formatSafeUser(updated),
    message: `La cuenta "@${target.nombre_usuario}" fue inactivada y sus sesiones activas fueron cerradas.`
  });
});

// Reactivar cuenta de funcionario (vuelve a validar autorización institucional antes de activar)
router.post('/users/:id/activate', requireAuth, requireArchivista, (req, res) => {
  const id = Number(req.params.id);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  const target = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ error: 'Usuario no encontrado.' });

  if (target.estado_cuenta === 'Activo' && target.activo === 1) {
    return res.status(400).json({ error: 'Esta cuenta ya se encuentra activa.' });
  }
  if (target.rol === 'Pendiente' || target.estado_cuenta === 'Pendiente') {
    return res.status(400).json({ error: 'Esta cuenta aún está pendiente de aprobación inicial. Utilice el proceso de autorización.' });
  }

  // Revalidación institucional obligatoria antes de reactivar
  let staff = target.id_funcionario
    ? db.prepare('SELECT * FROM funcionarios_institucionales WHERE id = ?').get(target.id_funcionario)
    : null;
  if (!staff && target.identificacion) {
    staff = db.prepare('SELECT * FROM funcionarios_institucionales WHERE LOWER(identificacion) = LOWER(?)').get(target.identificacion);
  }
  if (!staff) {
    return res.status(400).json({
      error: 'No se puede reactivar: el funcionario no figura autorizado en el Directorio Institucional.'
    });
  }
  if (!staff.activo) {
    return res.status(400).json({
      error: 'No se puede reactivar: el registro de este funcionario en el Directorio Institucional se encuentra inactivo.'
    });
  }

  const verifiedRole = resolveRoleFromCargo(staff.cargo);
  if (!verifiedRole || verifiedRole === 'Archivista') {
    return res.status(400).json({ error: 'El cargo institucional del funcionario no corresponde a un rol reactivable válido.' });
  }

  const previousStatus = target.estado_cuenta;

  db.prepare(`
    UPDATE usuarios
    SET id_funcionario = ?, rol = ?, cargo = ?, activo = 1, estado_cuenta = 'Activo',
        fecha_aprobacion = CASE WHEN fecha_aprobacion = '' THEN datetime('now', 'localtime') ELSE fecha_aprobacion END,
        version_token = version_token + 1, fecha_actualizacion = datetime('now', 'localtime')
    WHERE id = ?
  `).run(staff.id, verifiedRole, staff.cargo, id);

  logUserAdminHistory({
    affected_user_id: id,
    action: 'Activación',
    previous_status: previousStatus,
    new_status: 'Activo',
    reason: reason || `Cuenta reactivada tras verificación institucional (Cargo: ${staff.cargo} -> Rol: ${verifiedRole}).`,
    archivista_id: req.user.id,
    archivista_name: req.user.full_name
  });

  logMovement({
    movement_type: 'Cambio Permisos',
    entity_type: 'user',
    entity_id: id,
    entity_code: target.nombre_usuario,
    entity_title: target.nombre_completo,
    user_id: req.user.id,
    details: `Cuenta reactivada por ${req.user.full_name} con rol verificado ${verifiedRole}.${reason ? ' Nota: ' + reason : ''}`,
    user_name: req.user.full_name
  });

  const updated = db.prepare(`SELECT ${SELECT_USUARIO_PUBLICO} FROM usuarios WHERE id = ?`).get(id);
  res.json({
    ok: true,
    user: formatSafeUser(updated),
    message: `La cuenta "@${target.nombre_usuario}" fue reactivada con el rol verificado ${verifiedRole}.`
  });
});

// Autorizar una cuenta pendiente (vincula o crea registro institucional y asigna rol desde el cargo validado)
router.post('/users/:id/authorize', requireAuth, requireArchivista, (req, res) => {
  const id = Number(req.params.id);
  const target = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ error: 'Cuenta de usuario no encontrada.' });

  const requestedCargo = normalizeCargo(String(req.body?.position || target.cargo));
  if (!requestedCargo || requestedCargo === 'Archivista') {
    return res.status(400).json({ error: 'Seleccione un cargo institucional válido para autorizar al funcionario.' });
  }
  const assignedRole = resolveRoleFromCargo(requestedCargo);

  try {
    let staffId = target.id_funcionario;
    if (!staffId) {
      const existingStaff = db.prepare(
        'SELECT id FROM funcionarios_institucionales WHERE LOWER(identificacion) = LOWER(?) OR LOWER(correo_institucional) = LOWER(?)'
      ).get(target.identificacion, target.correo_electronico);
      if (existingStaff) {
        staffId = existingStaff.id;
        db.prepare(`
          UPDATE funcionarios_institucionales
          SET cargo = ?, activo = 1, fecha_actualizacion = datetime('now', 'localtime')
          WHERE id = ?
        `).run(requestedCargo, staffId);
      } else {
        const ins = db.prepare(`
          INSERT INTO funcionarios_institucionales (
            nombre_completo, identificacion, correo_institucional, telefono, cargo, activo
          ) VALUES (?, ?, ?, ?, ?, 1)
        `).run(
          target.nombre_completo,
          target.identificacion || `INST-USR-${target.id}`,
          target.correo_electronico || `${target.nombre_usuario}@colegiolossamanes.edu.co`,
          target.telefono || '',
          requestedCargo
        );
        staffId = Number(ins.lastInsertRowid);
      }
    }

    db.prepare(`
      UPDATE usuarios
      SET id_funcionario = ?, rol = ?, cargo = ?, activo = 1, estado_cuenta = 'Activo',
          fecha_aprobacion = datetime('now', 'localtime'),
          version_token = version_token + 1, fecha_actualizacion = datetime('now', 'localtime')
      WHERE id = ?
    `).run(staffId, assignedRole, requestedCargo, id);

    logUserAdminHistory({
      affected_user_id: id,
      action: 'Aprobación',
      previous_status: target.estado_cuenta,
      new_status: 'Activo',
      reason: `Cuenta autorizada con cargo verificado ${requestedCargo} -> Rol ${assignedRole}.`,
      archivista_id: req.user.id,
      archivista_name: req.user.full_name
    });

    logMovement({
      movement_type: 'Cambio Permisos',
      entity_type: 'user',
      entity_id: id,
      entity_code: target.nombre_usuario,
      entity_title: target.nombre_completo,
      user_id: req.user.id,
      details: `Cuenta autorizada por Archivista. Cargo validado: ${requestedCargo} -> Rol asignado: ${assignedRole}.`,
      user_name: req.user.full_name
    });

    const updated = db.prepare(`SELECT ${SELECT_USUARIO_PUBLICO} FROM usuarios WHERE id = ?`).get(id);
    res.json({ ok: true, user: formatSafeUser(updated), message: 'Cuenta autorizada y habilitada correctamente.' });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Rechazar una solicitud pendiente
router.post('/users/:id/reject', requireAuth, requireArchivista, (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) {
    return res.status(400).json({ error: 'No puede rechazar su propia cuenta.' });
  }
  const target = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ error: 'Cuenta no encontrada.' });

  db.prepare(`
    UPDATE usuarios
    SET rol = 'Pendiente', activo = 0, estado_cuenta = 'Rechazado',
        version_token = version_token + 1, fecha_actualizacion = datetime('now', 'localtime')
    WHERE id = ?
  `).run(id);

  logMovement({
    movement_type: 'Cambio Permisos',
    entity_type: 'user',
    entity_id: id,
    entity_code: target.nombre_usuario,
    entity_title: target.nombre_completo,
    user_id: req.user.id,
    details: 'Solicitud de cuenta rechazada por Archivista.',
    user_name: req.user.full_name
  });

  const updated = db.prepare(`SELECT ${SELECT_USUARIO_PUBLICO} FROM usuarios WHERE id = ?`).get(id);
  res.json({ ok: true, user: formatSafeUser(updated), message: 'Solicitud rechazada.' });
});

// Actualizar cargo / estado de un usuario existente (solo Archivista)
router.put('/users/:id', requireAuth, requireArchivista, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Usuario no encontrado.' });

  const { full_name, email, phone, position, active, password } = req.body || {};
  const nextActive = typeof active === 'boolean' ? (active ? 1 : 0) : existing.activo;
  if (id === req.user.id && nextActive === 0) {
    return res.status(400).json({ error: 'No puede desactivar su propia cuenta de Archivista.' });
  }

  let nextCargo = existing.cargo;
  let nextRole = existing.rol;
  if (position !== undefined && id !== req.user.id) {
    const norm = normalizeCargo(String(position));
    if (!norm || norm === 'Archivista') {
      return res.status(400).json({ error: 'Cargo institucional no válido para este usuario.' });
    }
    nextCargo = norm;
    nextRole = resolveRoleFromCargo(norm) || existing.rol;
  }

  const nextStatus = nextActive === 1 ? 'Activo' : (existing.estado_cuenta === 'Pendiente' ? 'Pendiente' : 'Inactivo');

  let nextHash = existing.hash_contrasena;
  let nextTokenVersion = Number(existing.version_token) || 1;
  if (password) {
    const policy = validatePasswordPolicy(String(password));
    if (!policy.valid) {
      return res.status(400).json({ error: `Contraseña insegura: ${policy.errors.join(' ')}` });
    }
    nextHash = hashPassword(String(password));
    nextTokenVersion += 1;
  } else if (nextRole !== existing.rol || nextActive !== existing.activo) {
    nextTokenVersion += 1;
  }

  try {
    db.prepare(`
      UPDATE usuarios
      SET nombre_completo = ?, correo_electronico = ?, telefono = ?, cargo = ?, rol = ?,
          activo = ?, estado_cuenta = ?, hash_contrasena = ?, version_token = ?,
          fecha_actualizacion = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      (full_name || existing.nombre_completo).trim(),
      email !== undefined ? String(email).trim().toLowerCase() : existing.correo_electronico,
      phone !== undefined ? String(phone).trim() : existing.telefono,
      nextCargo,
      nextRole,
      nextActive,
      nextStatus,
      nextHash,
      nextTokenVersion,
      id
    );

    if (existing.id_funcionario && id !== req.user.id) {
      db.prepare(`
        UPDATE funcionarios_institucionales
        SET cargo = ?, activo = ?, fecha_actualizacion = datetime('now', 'localtime')
        WHERE id = ?
      `).run(nextCargo, nextActive, existing.id_funcionario);
    }

    if (nextRole !== existing.rol || nextActive !== existing.activo) {
      logMovement({
        movement_type: 'Cambio Permisos',
        entity_type: 'user',
        entity_id: id,
        entity_code: existing.nombre_usuario,
        entity_title: existing.nombre_completo,
        user_id: req.user.id,
        details: `Cuenta actualizada por Archivista (Rol: ${existing.rol} -> ${nextRole}, Estado: ${nextStatus}).`,
        user_name: req.user.full_name
      });
    }

    const updated = db.prepare(`SELECT ${SELECT_USUARIO_PUBLICO} FROM usuarios WHERE id = ?`).get(id);
    res.json({ user: formatSafeUser(updated) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

export default router;
