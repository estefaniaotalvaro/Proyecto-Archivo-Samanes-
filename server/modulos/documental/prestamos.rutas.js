import { Router } from 'express';
import { COLS, db, formatDbError, generateConsecutive, logMovement, withTransaction } from '../../baseDatos.js';
import { requireAuth, requirePermission } from '../../autenticacion.js';
import { PERMISOS } from '../../permisos.js';

const router = Router();
router.use(requireAuth);

const canRequestLoans = requirePermission(PERMISOS.PRESTAMOS_SOLICITAR, PERMISOS.PRESTAMOS_GESTIONAR);
const canManageLoans = requirePermission(PERMISOS.PRESTAMOS_GESTIONAR);

function findOrCreateStaffBorrower(user) {
  let borrower = null;
  if (user.identification) {
    borrower = db.prepare('SELECT * FROM responsables_prestamo WHERE LOWER(identificacion) = LOWER(?)').get(user.identification);
  }
  if (!borrower && user.email) {
    borrower = db.prepare("SELECT * FROM responsables_prestamo WHERE correo_electronico != '' AND LOWER(correo_electronico) = LOWER(?)").get(user.email);
  }
  if (borrower) return borrower;

  const staff = user.staff_id
    ? db.prepare('SELECT id_dependencia FROM funcionarios_institucionales WHERE id = ?').get(user.staff_id)
    : null;
  const fallbackId = user.identification || `USR-${user.id}`;
  const r = db.prepare(`
    INSERT INTO responsables_prestamo (
      nombre_completo, identificacion, cargo, id_dependencia, telefono, correo_electronico, activo, observaciones
    ) VALUES (?, ?, ?, ?, ?, ?, 1, 'Vinculado automáticamente desde cuenta institucional')
  `).run(
    user.full_name,
    fallbackId,
    user.position || user.role,
    staff?.id_dependencia ?? null,
    user.phone || '',
    user.email || ''
  );
  return db.prepare('SELECT * FROM responsables_prestamo WHERE id = ?').get(r.lastInsertRowid);
}

function enrichLoans(loans) {
  if (!loans.length) return [];
  const today = new Date().toISOString().slice(0, 10);
  const itemStmt = db.prepare(`
    SELECT ${COLS.elementoPrestamo('ep.')},
      c.codigo AS folder_code, c.nombre AS folder_name,
      ccj.codigo AS folder_box_code, ce.codigo AS folder_shelf_code,
      ex.codigo AS expediente_code, ex.nombre AS expediente_name,
      exc.codigo AS exp_folder_code, excj.codigo AS exp_box_code, exe.codigo AS exp_shelf_code
    FROM elementos_prestamo ep
    LEFT JOIN carpetas c ON c.id = ep.id_carpeta
    LEFT JOIN cajas ccj ON ccj.id = c.id_caja
    LEFT JOIN estantes ce ON ce.id = ccj.id_estante
    LEFT JOIN expedientes ex ON ex.id = ep.id_expediente
    LEFT JOIN carpetas exc ON exc.id = ex.id_carpeta
    LEFT JOIN cajas excj ON excj.id = exc.id_caja
    LEFT JOIN estantes exe ON exe.id = excj.id_estante
    WHERE ep.id_prestamo = ?
  `);

  return loans.map((loan) => {
    const items = itemStmt.all(loan.id);
    const isPending = loan.status === 'Solicitado' || loan.status === 'En préstamo';
    const isOverdue = isPending && loan.due_date && loan.due_date < today;
    let daysOverdue = 0;
    if (isOverdue) {
      const diffMs = new Date(today).getTime() - new Date(loan.due_date).getTime();
      daysOverdue = Math.max(0, Math.floor(diffMs / 86400000));
    }
    return { ...loan, items, is_overdue: isOverdue, days_overdue: daysOverdue };
  });
}

// ============================================================================
// ENDPOINTS PARA FUNCIONARIOS (CONSULTA DE DISPONIBILIDAD Y SOLICITUDES PROPIAS)
// ============================================================================

// Consultar carpetas y su estado de disponibilidad (Disponible / En préstamo / En revisión / Archivada)
router.get('/available-folders', canRequestLoans, (req, res) => {
  const { q = '', status = '' } = req.query;
  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push('(c.codigo LIKE ? OR c.nombre LIKE ? OR d.nombre LIKE ? OR c.grupo_clasificacion LIKE ? OR c.subclasificacion LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (status) {
    where.push('c.estado = ?');
    params.push(status);
  }

  const folders = db.prepare(`
    SELECT c.id, c.codigo AS code, c.nombre AS name, c.grupo_clasificacion AS classification_group,
      c.subclasificacion AS classification_sub, c.anio AS year, c.estado AS status,
      d.nombre AS dependency_name, td.nombre AS document_type_name,
      cj.codigo AS box_code, e.codigo AS shelf_code, e.area_ubicacion AS location_area
    FROM carpetas c
    JOIN cajas cj ON cj.id = c.id_caja
    JOIN estantes e ON e.id = cj.id_estante
    JOIN dependencias d ON d.id = c.id_dependencia
    JOIN tipos_documentales td ON td.id = c.id_tipo_documento
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY CASE c.estado WHEN 'Disponible' THEN 0 WHEN 'En préstamo' THEN 1 ELSE 2 END, c.codigo ASC
  `).all(...params);

  res.json({ folders });
});

// Consultar únicamente los préstamos y solicitudes realizados por el funcionario autenticado
router.get('/my-loans', canRequestLoans, (req, res) => {
  let borrower = null;
  if (req.user.identification) {
    borrower = db.prepare('SELECT id FROM responsables_prestamo WHERE LOWER(identificacion) = LOWER(?)').get(req.user.identification);
  }
  if (!borrower && req.user.email) {
    borrower = db.prepare("SELECT id FROM responsables_prestamo WHERE correo_electronico != '' AND LOWER(correo_electronico) = LOWER(?)").get(req.user.email);
  }
  if (!borrower) {
    return res.json({ loans: [] });
  }

  const loans = db.prepare(`
    SELECT ${COLS.prestamo('p.')},
      rp.nombre_completo AS borrower_name, rp.identificacion AS borrower_identification,
      rp.cargo AS borrower_role, rp.telefono AS borrower_phone,
      d.id AS borrower_dependency_id, d.nombre AS borrower_dependency_name
    FROM prestamos p
    JOIN responsables_prestamo rp ON rp.id = p.id_responsable
    LEFT JOIN dependencias d ON d.id = rp.id_dependencia
    WHERE p.id_responsable = ?
    ORDER BY p.id DESC
  `).all(borrower.id);

  res.json({ loans: enrichLoans(loans) });
});

// Solicitar préstamo de una o más carpetas (queda en estado Solicitado hasta entrega por Archivista)
router.post('/request', canRequestLoans, (req, res) => {
  const { folder_ids = [], due_date = '', purpose = '', observations = '' } = req.body || {};
  const today = new Date().toISOString().slice(0, 10);

  if (!Array.isArray(folder_ids) || folder_ids.length === 0) {
    return res.status(400).json({ error: 'Debe seleccionar al menos una carpeta disponible para solicitar en préstamo.' });
  }
  if (!due_date || due_date < today) {
    return res.status(400).json({ error: 'La fecha estimada de devolución es obligatoria y no puede ser anterior a hoy.' });
  }
  if (!String(purpose).trim()) {
    return res.status(400).json({ error: 'Indique el motivo o propósito de la solicitud de préstamo.' });
  }

  const uniqueIds = [...new Set(folder_ids.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0))];
  const resolvedItems = [];
  for (const fid of uniqueIds) {
    const folder = db.prepare('SELECT * FROM carpetas WHERE id = ?').get(fid);
    if (!folder) {
      return res.status(400).json({ error: 'Una de las carpetas seleccionadas no existe.' });
    }
    if (folder.estado !== 'Disponible') {
      return res.status(400).json({
        error: `La carpeta ${folder.codigo} no está disponible actualmente (estado: ${folder.estado}).`
      });
    }
    const existingPending = db.prepare(`
      SELECT p.consecutivo, p.estado
      FROM elementos_prestamo ep
      JOIN prestamos p ON p.id = ep.id_prestamo
      WHERE ep.id_carpeta = ? AND p.estado IN ('Solicitado', 'En préstamo')
      LIMIT 1
    `).get(folder.id);
    if (existingPending) {
      return res.status(400).json({
        error: `La carpeta ${folder.codigo} ya tiene una operación activa (${existingPending.consecutivo} — ${existingPending.estado}). No se permiten solicitudes duplicadas.`
      });
    }
    resolvedItems.push({
      tipo_elemento: 'carpeta',
      id_carpeta: folder.id,
      id_expediente: null,
      etiqueta_elemento: `${folder.codigo} – ${folder.nombre}`
    });
  }

  if (resolvedItems.length === 0) {
    return res.status(400).json({ error: 'Seleccione al menos una carpeta válida.' });
  }

  const borrower = findOrCreateStaffBorrower(req.user);
  const consecutive = generateConsecutive('prestamos', 'PRE');

  try {
    const loanId = withTransaction(() => {
      const r = db.prepare(`
        INSERT INTO prestamos (
          consecutivo, id_responsable, fecha_solicitud, fecha_entrega, fecha_vencimiento,
          estado, motivo, observaciones, creado_por
        ) VALUES (?, ?, ?, '', ?, 'Solicitado', ?, ?, ?)
      `).run(
        consecutive,
        borrower.id,
        today,
        due_date,
        String(purpose).trim(),
        String(observations || '').trim(),
        req.user.full_name
      );

      const createdLoanId = Number(r.lastInsertRowid);
      const insertItem = db.prepare(
        'INSERT INTO elementos_prestamo (id_prestamo, tipo_elemento, id_carpeta, id_expediente, etiqueta_elemento) VALUES (?, ?, ?, ?, ?)'
      );
      for (const ri of resolvedItems) {
        insertItem.run(createdLoanId, ri.tipo_elemento, ri.id_carpeta, ri.id_expediente, ri.etiqueta_elemento);
      }

      logMovement({
        movement_date: today,
        movement_type: 'Solicitud Préstamo',
        entity_type: 'loan',
        entity_id: createdLoanId,
        entity_code: consecutive,
        entity_title: `${resolvedItems.length} carpeta(s): ${resolvedItems.map((i) => i.etiqueta_elemento).join(', ').slice(0, 160)}`,
        dependency_id: borrower.id_dependencia,
        user_id: req.user.id,
        responsible_name: req.user.full_name,
        details: `Solicitud de préstamo enviada por ${req.user.full_name} (${req.user.role}). Devolución estimada: ${due_date}.`,
        user_name: req.user.full_name
      });

      return createdLoanId;
    });

    const created = db.prepare(`
      SELECT ${COLS.prestamo('p.')}, rp.nombre_completo AS borrower_name, rp.identificacion AS borrower_identification
      FROM prestamos p JOIN responsables_prestamo rp ON rp.id = p.id_responsable WHERE p.id = ?
    `).get(loanId);

    res.status(201).json({
      loan: enrichLoans([created])[0],
      message: `Solicitud ${consecutive} registrada correctamente. Queda pendiente de entrega por el Área de Archivo.`
    });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// ============================================================================
// GESTIÓN INTEGRAL DE PRÉSTAMOS (EXCLUSIVO ARCHIVISTA)
// ============================================================================

// RF15, RF16, RF18: Consultar solicitudes de préstamo y préstamos pendientes
router.get('/', canManageLoans, (req, res) => {
  const { q = '', status = '', borrower_id = '', pending_only = '', from_date = '', to_date = '' } = req.query;
  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push(`(
      p.consecutivo LIKE ? OR rp.nombre_completo LIKE ? OR rp.identificacion LIKE ?
      OR p.motivo LIKE ? OR p.observaciones LIKE ?
      OR EXISTS (SELECT 1 FROM elementos_prestamo ep WHERE ep.id_prestamo = p.id AND ep.etiqueta_elemento LIKE ?)
    )`);
    params.push(like, like, like, like, like, like);
  }
  if (status) { where.push('p.estado = ?'); params.push(status); }
  if (pending_only === '1' || pending_only === 'true') {
    where.push("p.estado IN ('Solicitado', 'En préstamo')");
  }
  if (borrower_id) { where.push('p.id_responsable = ?'); params.push(Number(borrower_id)); }
  if (from_date) { where.push('p.fecha_solicitud >= ?'); params.push(from_date); }
  if (to_date) { where.push('p.fecha_solicitud <= ?'); params.push(to_date); }

  const sql = `
    SELECT ${COLS.prestamo('p.')},
      rp.nombre_completo AS borrower_name, rp.identificacion AS borrower_identification,
      rp.cargo AS borrower_role, rp.telefono AS borrower_phone,
      d.id AS borrower_dependency_id, d.nombre AS borrower_dependency_name
    FROM prestamos p
    JOIN responsables_prestamo rp ON rp.id = p.id_responsable
    LEFT JOIN dependencias d ON d.id = rp.id_dependencia
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY p.id DESC
  `;

  const loans = db.prepare(sql).all(...params);
  res.json({ loans: enrichLoans(loans) });
});

router.get('/next-consecutive', canManageLoans, (_req, res) => {
  res.json({ consecutive: generateConsecutive('prestamos', 'PRE') });
});

// RF14, RF16, RF17: Registrar solicitud de préstamo (con carpetas y/o expedientes)
router.post('/', canManageLoans, (req, res) => {
  const {
    consecutive,
    borrower_id,
    request_date,
    delivery_date = '',
    due_date,
    status = 'En préstamo',
    purpose = '',
    observations = '',
    items = []
  } = req.body || {};

  if (!borrower_id || !request_date || !due_date) {
    return res.status(400).json({ error: 'Responsable del préstamo, fecha de solicitud y fecha estimada de devolución son obligatorios.' });
  }
  if (due_date < request_date) {
    return res.status(400).json({ error: 'La fecha estimada de devolución no puede ser anterior a la fecha de solicitud.' });
  }
  if (delivery_date && delivery_date < request_date) {
    return res.status(400).json({ error: 'La fecha de entrega no puede ser anterior a la fecha de solicitud.' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Debe seleccionar al menos una carpeta o expediente solicitado.' });
  }

  const borrower = db.prepare('SELECT * FROM responsables_prestamo WHERE id = ?').get(Number(borrower_id));
  if (!borrower) return res.status(400).json({ error: 'El responsable seleccionado no existe.' });

  // Validar disponibilidad de carpetas y expedientes
  const resolvedItems = [];
  for (const it of items) {
    if ((it.item_type === 'folder' || it.item_type === 'carpeta') && it.folder_id) {
      const folder = db.prepare('SELECT * FROM carpetas WHERE id = ?').get(Number(it.folder_id));
      if (!folder) return res.status(400).json({ error: 'Una de las carpetas seleccionadas no existe.' });
      if (folder.estado === 'En préstamo' && status === 'En préstamo') {
        return res.status(400).json({ error: `La carpeta ${folder.codigo} ya se encuentra en préstamo.` });
      }
      const dupFolderLoan = db.prepare(`
        SELECT p.consecutivo, p.estado
        FROM elementos_prestamo ep
        JOIN prestamos p ON p.id = ep.id_prestamo
        WHERE ep.id_carpeta = ? AND p.estado IN ('Solicitado', 'En préstamo')
        LIMIT 1
      `).get(folder.id);
      if (dupFolderLoan) {
        return res.status(400).json({
          error: `La carpeta ${folder.codigo} ya está incluida en una solicitud o préstamo activo (${dupFolderLoan.consecutivo}).`
        });
      }
      resolvedItems.push({
        tipo_elemento: 'carpeta',
        id_carpeta: folder.id,
        id_expediente: null,
        etiqueta_elemento: `${folder.codigo} – ${folder.nombre}`
      });
    } else if (it.item_type === 'expediente' && it.expediente_id) {
      const exp = db.prepare('SELECT * FROM expedientes WHERE id = ?').get(Number(it.expediente_id));
      if (!exp) return res.status(400).json({ error: 'Uno de los expedientes seleccionados no existe.' });
      if (exp.estado === 'En préstamo' && status === 'En préstamo') {
        return res.status(400).json({ error: `El expediente ${exp.codigo} ya se encuentra en préstamo.` });
      }
      const dupExpLoan = db.prepare(`
        SELECT p.consecutivo, p.estado
        FROM elementos_prestamo ep
        JOIN prestamos p ON p.id = ep.id_prestamo
        WHERE ep.id_expediente = ? AND p.estado IN ('Solicitado', 'En préstamo')
        LIMIT 1
      `).get(exp.id);
      if (dupExpLoan) {
        return res.status(400).json({
          error: `El expediente ${exp.codigo} ya está incluido en una solicitud o préstamo activo (${dupExpLoan.consecutivo}).`
        });
      }
      resolvedItems.push({
        tipo_elemento: 'expediente',
        id_carpeta: null,
        id_expediente: exp.id,
        etiqueta_elemento: `${exp.codigo} – ${exp.nombre}`
      });
    }
  }

  if (resolvedItems.length === 0) {
    return res.status(400).json({ error: 'Seleccione carpetas o expedientes válidos para el préstamo.' });
  }

  const finalConsecutive = consecutive?.trim()
    ? consecutive.trim().toUpperCase()
    : generateConsecutive('prestamos', 'PRE');
  const finalStatus = ['Solicitado', 'En préstamo'].includes(status) ? status : 'En préstamo';
  const finalDeliveryDate = finalStatus === 'En préstamo' ? (delivery_date || request_date) : delivery_date;

  try {
    const loanId = withTransaction(() => {
      const r = db.prepare(`
        INSERT INTO prestamos (
          consecutivo, id_responsable, fecha_solicitud, fecha_entrega, fecha_vencimiento,
          estado, motivo, observaciones, creado_por
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        finalConsecutive,
        borrower.id,
        request_date,
        finalDeliveryDate,
        due_date,
        finalStatus,
        purpose.trim(),
        observations.trim(),
        req.user.full_name
      );

      const createdLoanId = Number(r.lastInsertRowid);
      const insertItem = db.prepare(
        'INSERT INTO elementos_prestamo (id_prestamo, tipo_elemento, id_carpeta, id_expediente, etiqueta_elemento) VALUES (?, ?, ?, ?, ?)'
      );

      for (const ri of resolvedItems) {
        insertItem.run(createdLoanId, ri.tipo_elemento, ri.id_carpeta, ri.id_expediente, ri.etiqueta_elemento);
        if (finalStatus === 'En préstamo') {
          if (ri.id_carpeta) {
            db.prepare("UPDATE carpetas SET estado = 'En préstamo', fecha_actualizacion = datetime('now', 'localtime') WHERE id = ?").run(ri.id_carpeta);
          }
          if (ri.id_expediente) {
            db.prepare("UPDATE expedientes SET estado = 'En préstamo', fecha_actualizacion = datetime('now', 'localtime') WHERE id = ?").run(ri.id_expediente);
          }
        }
      }

      logMovement({
        movement_date: finalDeliveryDate || request_date,
        movement_type: finalStatus === 'En préstamo' ? 'Entrega Préstamo' : 'Solicitud Préstamo',
        entity_type: 'loan',
        entity_id: createdLoanId,
        entity_code: finalConsecutive,
        entity_title: `${resolvedItems.length} elemento(s): ${resolvedItems.map((i) => i.etiqueta_elemento).join(', ').slice(0, 160)}`,
        dependency_id: borrower.id_dependencia,
        user_id: req.user.id,
        responsible_name: borrower.nombre_completo,
        details: `${finalStatus === 'En préstamo' ? 'Préstamo entregado' : 'Solicitud registrada'} a ${borrower.nombre_completo}. Devolución estimada: ${due_date}.`,
        user_name: req.user.full_name
      });

      return createdLoanId;
    });

    const created = db.prepare(`
      SELECT ${COLS.prestamo('p.')}, rp.nombre_completo AS borrower_name, rp.identificacion AS borrower_identification
      FROM prestamos p JOIN responsables_prestamo rp ON rp.id = p.id_responsable WHERE p.id = ?
    `).get(loanId);

    res.status(201).json({ loan: enrichLoans([created])[0] });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Entregar un préstamo solicitado (Solicitado -> En préstamo)
router.post('/:id/deliver', canManageLoans, (req, res) => {
  const id = Number(req.params.id);
  const loan = db.prepare(`
    SELECT p.*, rp.nombre_completo AS borrower_name, rp.id_dependencia AS borrower_dependency_id
    FROM prestamos p JOIN responsables_prestamo rp ON rp.id = p.id_responsable WHERE p.id = ?
  `).get(id);
  if (!loan) return res.status(404).json({ error: 'Préstamo no encontrado.' });
  if (loan.estado !== 'Solicitado') {
    return res.status(400).json({ error: 'Solo se pueden entregar solicitudes en estado Solicitado.' });
  }

  const deliveryDate = req.body?.delivery_date || new Date().toISOString().slice(0, 10);
  const items = db.prepare('SELECT * FROM elementos_prestamo WHERE id_prestamo = ?').all(id);

  withTransaction(() => {
    db.prepare("UPDATE prestamos SET estado = 'En préstamo', fecha_entrega = ?, fecha_actualizacion = datetime('now', 'localtime') WHERE id = ?")
      .run(deliveryDate, id);

    for (const it of items) {
      if (it.id_carpeta) {
        db.prepare("UPDATE carpetas SET estado = 'En préstamo', fecha_actualizacion = datetime('now', 'localtime') WHERE id = ?").run(it.id_carpeta);
      }
      if (it.id_expediente) {
        db.prepare("UPDATE expedientes SET estado = 'En préstamo', fecha_actualizacion = datetime('now', 'localtime') WHERE id = ?").run(it.id_expediente);
      }
    }

    logMovement({
      movement_date: deliveryDate,
      movement_type: 'Entrega Préstamo',
      entity_type: 'loan',
      entity_id: id,
      entity_code: loan.consecutivo,
      entity_title: `Entrega de préstamo a ${loan.borrower_name}`,
      dependency_id: loan.borrower_dependency_id,
      user_id: req.user.id,
      responsible_name: loan.borrower_name,
      details: `Carpetas/expedientes entregados el ${deliveryDate}. Fecha límite devolución: ${loan.fecha_vencimiento}.`,
      user_name: req.user.full_name
    });
  });

  res.json({ ok: true });
});

// RF17: Registrar devolución de préstamo
router.post('/:id/return', canManageLoans, (req, res) => {
  const id = Number(req.params.id);
  const loan = db.prepare(`
    SELECT p.*, rp.nombre_completo AS borrower_name, rp.id_dependencia AS borrower_dependency_id
    FROM prestamos p JOIN responsables_prestamo rp ON rp.id = p.id_responsable WHERE p.id = ?
  `).get(id);
  if (!loan) return res.status(404).json({ error: 'Préstamo no encontrado.' });
  if (loan.estado === 'Devuelto' || loan.estado === 'Cancelado') {
    return res.status(400).json({ error: 'Este préstamo ya fue cerrado.' });
  }

  const returnDate = req.body?.return_date || new Date().toISOString().slice(0, 10);
  const returnObservations = (req.body?.return_observations || '').trim();

  if (loan.fecha_entrega && returnDate < loan.fecha_entrega) {
    return res.status(400).json({ error: 'La fecha de devolución no puede ser anterior a la fecha de entrega.' });
  }

  const items = db.prepare('SELECT * FROM elementos_prestamo WHERE id_prestamo = ?').all(id);

  withTransaction(() => {
    db.prepare(`
      UPDATE prestamos SET estado = 'Devuelto', fecha_devolucion = ?, observaciones_devolucion = ?, fecha_actualizacion = datetime('now', 'localtime')
      WHERE id = ?
    `).run(returnDate, returnObservations, id);

    for (const it of items) {
      if (it.id_carpeta) {
        db.prepare("UPDATE carpetas SET estado = 'Disponible', fecha_actualizacion = datetime('now', 'localtime') WHERE id = ?").run(it.id_carpeta);
      }
      if (it.id_expediente) {
        db.prepare("UPDATE expedientes SET estado = 'Disponible', fecha_actualizacion = datetime('now', 'localtime') WHERE id = ?").run(it.id_expediente);
      }
    }

    logMovement({
      movement_date: returnDate,
      movement_type: 'Devolución',
      entity_type: 'loan',
      entity_id: id,
      entity_code: loan.consecutivo,
      entity_title: `Devolución de préstamo (${items.length} elemento(s))`,
      dependency_id: loan.borrower_dependency_id,
      user_id: req.user.id,
      responsible_name: loan.borrower_name,
      details: `Préstamo devuelto el ${returnDate}.${returnObservations ? ' Observaciones: ' + returnObservations : ''}`,
      user_name: req.user.full_name
    });
  });

  res.json({ ok: true });
});

router.post('/:id/cancel', canManageLoans, (req, res) => {
  const id = Number(req.params.id);
  const loan = db.prepare(`
    SELECT p.*, rp.nombre_completo AS borrower_name, rp.id_dependencia AS borrower_dependency_id
    FROM prestamos p JOIN responsables_prestamo rp ON rp.id = p.id_responsable WHERE p.id = ?
  `).get(id);
  if (!loan) return res.status(404).json({ error: 'Préstamo no encontrado.' });
  if (loan.estado === 'Devuelto') {
    return res.status(400).json({ error: 'No se puede cancelar un préstamo ya devuelto.' });
  }
  const items = db.prepare('SELECT * FROM elementos_prestamo WHERE id_prestamo = ?').all(id);
  withTransaction(() => {
    for (const it of items) {
      if (it.id_carpeta) db.prepare("UPDATE carpetas SET estado = 'Disponible', fecha_actualizacion = datetime('now', 'localtime') WHERE id = ?").run(it.id_carpeta);
      if (it.id_expediente) db.prepare("UPDATE expedientes SET estado = 'Disponible', fecha_actualizacion = datetime('now', 'localtime') WHERE id = ?").run(it.id_expediente);
    }
    db.prepare("UPDATE prestamos SET estado = 'Cancelado', fecha_actualizacion = datetime('now', 'localtime') WHERE id = ?").run(id);

    logMovement({
      movement_type: 'Cancelación Préstamo',
      entity_type: 'loan',
      entity_id: id,
      entity_code: loan.consecutivo,
      entity_title: `Préstamo cancelado (${loan.borrower_name})`,
      dependency_id: loan.borrower_dependency_id,
      user_id: req.user.id,
      responsible_name: loan.borrower_name,
      details: `Solicitud de préstamo ${loan.consecutivo} cancelada.`,
      user_name: req.user.full_name
    });
  });
  res.json({ ok: true });
});

export default router;
