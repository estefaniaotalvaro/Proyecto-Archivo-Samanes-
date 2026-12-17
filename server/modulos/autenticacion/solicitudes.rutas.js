import { Router } from 'express';
import { COLS, db, formatDbError, logMovement, logUserAdminHistory, withTransaction } from '../../baseDatos.js';
import { requireArchivista, requireAuth } from '../../autenticacion.js';
import { CARGOS_AUTOREGISTRO, getPermissionsForRole, resolveRoleFromCargo } from '../../permisos.js';

const router = Router();
// Módulo exclusivo para Archivista (Kerly)
router.use(requireAuth, requireArchivista);

function evaluateInstitutionalMatch(reqRow) {
  const byId = db.prepare(`
    SELECT f.*, d.nombre AS dependency_name
    FROM funcionarios_institucionales f
    LEFT JOIN dependencias d ON d.id = f.id_dependencia
    WHERE LOWER(f.identificacion) = LOWER(?)
  `).get(reqRow.identificacion || reqRow.identification);

  const byEmail = db.prepare(`
    SELECT f.*, d.nombre AS dependency_name
    FROM funcionarios_institucionales f
    LEFT JOIN dependencias d ON d.id = f.id_dependencia
    WHERE LOWER(f.correo_institucional) = LOWER(?)
  `).get(reqRow.correo_electronico || reqRow.email);

  if (byId && byEmail && byId.id !== byEmail.id) {
    return {
      found: true,
      conflict: true,
      active: false,
      id_matches: false,
      email_matches: false,
      cargo_matches: false,
      official_cargo: '',
      staff_id: null,
      dependency_name: '',
      message: 'La identificación y el correo corresponden a dos registros institucionales distintos.'
    };
  }

  const staff = byId || byEmail;
  if (!staff) {
    return {
      found: false,
      conflict: false,
      active: false,
      id_matches: false,
      email_matches: false,
      cargo_matches: false,
      official_cargo: '',
      staff_id: null,
      dependency_name: '',
      message: 'Aún no existe un registro previo en el Directorio Institucional para esta persona.'
    };
  }

  const reqId = (reqRow.identificacion || reqRow.identification || '').toLowerCase();
  const reqEmail = (reqRow.correo_electronico || reqRow.email || '').toLowerCase();
  const reqCargo = reqRow.cargo_solicitado || reqRow.requested_position || '';

  const idMatches = staff.identificacion.toLowerCase() === reqId;
  const emailMatches = staff.correo_institucional.toLowerCase() === reqEmail;
  const cargoMatches = staff.cargo === reqCargo;
  const active = Boolean(staff.activo);

  let message = 'Datos institucionales verificados correctamente (identificación, correo y cargo coinciden).';
  if (!active) message = 'El registro institucional del funcionario se encuentra inactivo.';
  else if (!idMatches || !emailMatches) message = 'La identificación o el correo institucional no coinciden con el directorio oficial.';
  else if (!cargoMatches) message = `El cargo solicitado (${reqCargo}) no coincide con el cargo registrado institucionalmente (${staff.cargo}).`;

  return {
    found: true,
    conflict: false,
    active,
    id_matches: idMatches,
    email_matches: emailMatches,
    cargo_matches: cargoMatches,
    official_cargo: staff.cargo,
    staff_id: staff.id,
    dependency_name: staff.dependency_name || '',
    message
  };
}

// Listar solicitudes de acceso con contadores e información institucional
router.get('/', (req, res) => {
  const { q = '', status = '' } = req.query;
  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push('(sa.nombre_completo LIKE ? OR sa.identificacion LIKE ? OR sa.correo_electronico LIKE ? OR sa.nombre_usuario LIKE ?)');
    params.push(like, like, like, like);
  }
  if (status && ['Pendiente', 'Aprobada', 'Rechazada'].includes(status)) {
    where.push('sa.estado = ?');
    params.push(status);
  }

  const summary = {
    total: db.prepare('SELECT COUNT(*) AS c FROM solicitudes_acceso').get().c,
    pending: db.prepare("SELECT COUNT(*) AS c FROM solicitudes_acceso WHERE estado = 'Pendiente'").get().c,
    approved: db.prepare("SELECT COUNT(*) AS c FROM solicitudes_acceso WHERE estado = 'Aprobada'").get().c,
    rejected: db.prepare("SELECT COUNT(*) AS c FROM solicitudes_acceso WHERE estado = 'Rechazada'").get().c
  };

  const rows = db.prepare(`
    SELECT ${COLS.solicitudAcceso('sa.')}
    FROM solicitudes_acceso sa
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY CASE sa.estado WHEN 'Pendiente' THEN 0 WHEN 'Aprobada' THEN 1 ELSE 2 END, sa.id DESC
  `).all(...params);

  const requests = rows.map((row) => ({
    ...row,
    institutional_check: evaluateInstitutionalMatch(row)
  }));

  res.json({ summary, requests });
});

// Ver detalles completos de una solicitud
router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare(`SELECT ${COLS.solicitudAcceso()} FROM solicitudes_acceso WHERE id = ?`).get(id);
  if (!row) return res.status(404).json({ error: 'Solicitud de acceso no encontrada.' });

  res.json({
    request: {
      ...row,
      institutional_check: evaluateInstitutionalMatch(row)
    }
  });
});

// Aprobar solicitud y crear automáticamente el usuario definitivo con sus permisos de rol
router.post('/:id/approve', (req, res) => {
  const id = Number(req.params.id);
  const registerInDirectory = Boolean(req.body?.register_in_directory);
  const dependencyId = req.body?.dependency_id ? Number(req.body.dependency_id) : null;

  // 1. Recuperar los datos de la solicitud
  const requestRow = db.prepare('SELECT * FROM solicitudes_acceso WHERE id = ?').get(id);
  if (!requestRow) {
    return res.status(404).json({ error: 'Solicitud de acceso no encontrada.' });
  }
  if (requestRow.estado !== 'Pendiente') {
    return res.status(400).json({ error: `Esta solicitud ya fue procesada (estado actual: ${requestRow.estado}).` });
  }
  if (!CARGOS_AUTOREGISTRO.includes(requestRow.cargo_solicitado)) {
    return res.status(400).json({ error: 'El cargo solicitado no es válido para aprobación de funcionario.' });
  }

  // 2. Volver a validar la información institucional del funcionario en la base de datos
  const check = evaluateInstitutionalMatch(requestRow);
  if (check.conflict) {
    return res.status(400).json({ error: check.message });
  }

  if (check.found) {
    if (!check.active) {
      return res.status(400).json({ error: check.message });
    }
    if (!check.id_matches || !check.email_matches) {
      return res.status(400).json({ error: check.message });
    }
    // 4. Verificar que el cargo coincida exactamente con el registrado institucionalmente
    if (!check.cargo_matches) {
      return res.status(400).json({
        error: `No se puede aprobar: ${check.message} Actualice el Directorio Institucional o rechace la solicitud.`
      });
    }
  } else if (!registerInDirectory) {
    return res.status(400).json({
      code: 'STAFF_NOT_IN_DIRECTORY',
      error:
        'El solicitante aún no figura en el Directorio Institucional. Regístrelo en el directorio o confirme su incorporación institucional al aprobar.'
    });
  }

  // 3. Verificar que nombre de usuario, correo e identificación no estén registrados previamente en usuarios
  if (db.prepare('SELECT id FROM usuarios WHERE LOWER(nombre_usuario) = LOWER(?)').get(requestRow.nombre_usuario)) {
    return res.status(400).json({ error: `El nombre de usuario "${requestRow.nombre_usuario}" ya está registrado en el sistema.` });
  }
  if (db.prepare("SELECT id FROM usuarios WHERE correo_electronico != '' AND LOWER(correo_electronico) = LOWER(?)").get(requestRow.correo_electronico)) {
    return res.status(400).json({ error: `El correo electrónico "${requestRow.correo_electronico}" ya está asociado a otra cuenta.` });
  }
  if (db.prepare("SELECT id FROM usuarios WHERE identificacion != '' AND LOWER(identificacion) = LOWER(?)").get(requestRow.identificacion)) {
    return res.status(400).json({ error: `El número de identificación "${requestRow.identificacion}" ya está registrado en otra cuenta.` });
  }

  const assignedRole = resolveRoleFromCargo(requestRow.cargo_solicitado);
  if (!assignedRole || assignedRole === 'Archivista') {
    return res.status(400).json({ error: 'No se puede asignar este rol mediante aprobación de solicitud.' });
  }

  // 5. Crear automáticamente el usuario definitivo y actualizar la solicitud en una sola transacción
  try {
    const createdUserId = withTransaction(() => {
      let staffId = check.staff_id;

      if (!staffId) {
        const staffIns = db.prepare(`
          INSERT INTO funcionarios_institucionales (
            nombre_completo, identificacion, correo_institucional, telefono, cargo, id_dependencia, activo
          ) VALUES (?, ?, ?, ?, ?, ?, 1)
        `).run(
          requestRow.nombre_completo,
          requestRow.identificacion,
          requestRow.correo_electronico,
          requestRow.telefono || '',
          requestRow.cargo_solicitado,
          dependencyId
        );
        staffId = Number(staffIns.lastInsertRowid);
      }

      const staffRow = db.prepare('SELECT * FROM funcionarios_institucionales WHERE id = ?').get(staffId);
      if (!staffRow || staffRow.cargo !== requestRow.cargo_solicitado) {
        throw new Error('Inconsistencia al verificar el cargo en el Directorio Institucional.');
      }

      const userIns = db.prepare(`
        INSERT INTO usuarios (
          id_funcionario, nombre_usuario, nombre_completo, identificacion, correo_electronico,
          telefono, rol, cargo, hash_contrasena, activo, estado_cuenta, fecha_aprobacion
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'Activo', datetime('now', 'localtime'))
      `).run(
        staffId,
        requestRow.nombre_usuario,
        staffRow.nombre_completo || requestRow.nombre_completo,
        staffRow.identificacion,
        staffRow.correo_institucional,
        requestRow.telefono || staffRow.telefono || '',
        assignedRole,
        staffRow.cargo,
        requestRow.hash_contrasena
      );

      const newUserId = Number(userIns.lastInsertRowid);

      db.prepare(`
        UPDATE solicitudes_acceso
        SET estado = 'Aprobada',
            id_funcionario = ?,
            id_usuario_creado = ?,
            validacion_institucional = 'Verificada en directorio',
            revisado_por = ?,
            fecha_revision = datetime('now', 'localtime')
        WHERE id = ?
      `).run(staffId, newUserId, req.user.full_name, id);

      logUserAdminHistory({
        affected_user_id: newUserId,
        action: 'Aprobación',
        previous_status: 'Pendiente',
        new_status: 'Activo',
        reason: `Solicitud #${id} aprobada. Cargo verificado: ${staffRow.cargo} -> Rol asignado: ${assignedRole}.`,
        archivista_id: req.user.id,
        archivista_name: req.user.full_name
      });

      logMovement({
        movement_type: 'Aprobación Solicitud',
        entity_type: 'user',
        entity_id: newUserId,
        entity_code: requestRow.nombre_usuario,
        entity_title: staffRow.nombre_completo || requestRow.nombre_completo,
        dependency_id: staffRow.id_dependencia ?? null,
        user_id: req.user.id,
        details: `Solicitud de acceso #${id} aprobada por ${req.user.full_name}. Usuario "@${requestRow.nombre_usuario}" creado con cargo "${staffRow.cargo}" y rol "${assignedRole}".`,
        user_name: req.user.full_name
      });

      return newUserId;
    });

    const updatedReq = db.prepare(`SELECT ${COLS.solicitudAcceso()} FROM solicitudes_acceso WHERE id = ?`).get(id);
    res.json({
      ok: true,
      user_id: createdUserId,
      role: assignedRole,
      permissions: getPermissionsForRole(assignedRole),
      request: {
        ...updatedReq,
        institutional_check: evaluateInstitutionalMatch(updatedReq)
      },
      message: `Solicitud aprobada. Se creó la cuenta "@${requestRow.nombre_usuario}" con rol ${assignedRole} y permisos asignados automáticamente.`
    });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Rechazar solicitud guardando el motivo correspondiente
router.post('/:id/reject', (req, res) => {
  const id = Number(req.params.id);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (reason.length < 5) {
    return res.status(400).json({ error: 'Debe indicar un motivo claro para rechazar la solicitud (mínimo 5 caracteres).' });
  }

  const requestRow = db.prepare('SELECT * FROM solicitudes_acceso WHERE id = ?').get(id);
  if (!requestRow) {
    return res.status(404).json({ error: 'Solicitud de acceso no encontrada.' });
  }
  if (requestRow.estado !== 'Pendiente') {
    return res.status(400).json({ error: `Esta solicitud ya fue procesada (estado actual: ${requestRow.estado}).` });
  }

  db.prepare(`
    UPDATE solicitudes_acceso
    SET estado = 'Rechazada',
        motivo_rechazo = ?,
        revisado_por = ?,
        fecha_revision = datetime('now', 'localtime')
    WHERE id = ?
  `).run(reason, req.user.full_name, id);

  logMovement({
    movement_type: 'Rechazo Solicitud',
    entity_type: 'user',
    entity_id: id,
    entity_code: requestRow.nombre_usuario,
    entity_title: requestRow.nombre_completo,
    user_id: req.user.id,
    details: `Solicitud de acceso #${id} rechazada por ${req.user.full_name}. Motivo: ${reason}`,
    user_name: req.user.full_name
  });

  const updatedReq = db.prepare(`SELECT ${COLS.solicitudAcceso()} FROM solicitudes_acceso WHERE id = ?`).get(id);
  res.json({
    ok: true,
    request: {
      ...updatedReq,
      institutional_check: evaluateInstitutionalMatch(updatedReq)
    },
    message: 'Solicitud rechazada y motivo registrado correctamente.'
  });
});

export default router;
