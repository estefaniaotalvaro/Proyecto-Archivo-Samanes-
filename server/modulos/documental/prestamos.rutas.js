import { Router } from 'express';
import { db, formatDbError, generateConsecutive, logMovement, withTransaction } from '../../baseDatos.js';
import { requireAuth } from '../../autenticacion.js';

const router = Router();
router.use(requireAuth);

function enrichLoans(loans) {
  if (!loans.length) return [];
  const today = new Date().toISOString().slice(0, 10);
  const itemStmt = db.prepare(`
    SELECT li.*,
      f.code AS folder_code, f.name AS folder_name,
      fb.code AS folder_box_code, fs.code AS folder_shelf_code,
      e.code AS expediente_code, e.name AS expediente_name,
      ef.code AS exp_folder_code, eb.code AS exp_box_code, es.code AS exp_shelf_code
    FROM loan_items li
    LEFT JOIN folders f ON f.id = li.folder_id
    LEFT JOIN boxes fb ON fb.id = f.box_id
    LEFT JOIN shelves fs ON fs.id = fb.shelf_id
    LEFT JOIN expedientes e ON e.id = li.expediente_id
    LEFT JOIN folders ef ON ef.id = e.folder_id
    LEFT JOIN boxes eb ON eb.id = ef.box_id
    LEFT JOIN shelves es ON es.id = eb.shelf_id
    WHERE li.loan_id = ?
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

// RF15, RF16, RF18: Consultar solicitudes de préstamo y préstamos pendientes
router.get('/', (req, res) => {
  const { q = '', status = '', borrower_id = '', pending_only = '', from_date = '', to_date = '' } = req.query;
  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push(`(
      l.consecutive LIKE ? OR br.full_name LIKE ? OR br.identification LIKE ?
      OR l.purpose LIKE ? OR l.observations LIKE ?
      OR EXISTS (SELECT 1 FROM loan_items li WHERE li.loan_id = l.id AND li.item_label LIKE ?)
    )`);
    params.push(like, like, like, like, like, like);
  }
  if (status) { where.push('l.status = ?'); params.push(status); }
  if (pending_only === '1' || pending_only === 'true') {
    where.push("l.status IN ('Solicitado', 'En préstamo')");
  }
  if (borrower_id) { where.push('l.borrower_id = ?'); params.push(Number(borrower_id)); }
  if (from_date) { where.push('l.request_date >= ?'); params.push(from_date); }
  if (to_date) { where.push('l.request_date <= ?'); params.push(to_date); }

  const sql = `
    SELECT l.*,
      br.full_name AS borrower_name, br.identification AS borrower_identification,
      br.role_position AS borrower_role, br.phone AS borrower_phone,
      d.id AS borrower_dependency_id, d.name AS borrower_dependency_name
    FROM loans l
    JOIN borrowers br ON br.id = l.borrower_id
    LEFT JOIN dependencies d ON d.id = br.dependency_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY l.id DESC
  `;

  const loans = db.prepare(sql).all(...params);
  res.json({ loans: enrichLoans(loans) });
});

router.get('/next-consecutive', (_req, res) => {
  res.json({ consecutive: generateConsecutive('loans', 'PRE') });
});

// RF14, RF16, RF17: Registrar solicitud de préstamo (con carpetas y/o expedientes)
router.post('/', (req, res) => {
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

  const borrower = db.prepare('SELECT * FROM borrowers WHERE id = ?').get(Number(borrower_id));
  if (!borrower) return res.status(400).json({ error: 'El responsable seleccionado no existe.' });

  // Validate availability of items
  const resolvedItems = [];
  for (const it of items) {
    if (it.item_type === 'folder' && it.folder_id) {
      const folder = db.prepare('SELECT * FROM folders WHERE id = ?').get(Number(it.folder_id));
      if (!folder) return res.status(400).json({ error: 'Una de las carpetas seleccionadas no existe.' });
      if (folder.status === 'En préstamo' && status === 'En préstamo') {
        return res.status(400).json({ error: `La carpeta ${folder.code} ya se encuentra en préstamo.` });
      }
      resolvedItems.push({
        item_type: 'folder',
        folder_id: folder.id,
        expediente_id: null,
        item_label: `${folder.code} – ${folder.name}`
      });
    } else if (it.item_type === 'expediente' && it.expediente_id) {
      const exp = db.prepare('SELECT * FROM expedientes WHERE id = ?').get(Number(it.expediente_id));
      if (!exp) return res.status(400).json({ error: 'Uno de los expedientes seleccionados no existe.' });
      if (exp.status === 'En préstamo' && status === 'En préstamo') {
        return res.status(400).json({ error: `El expediente ${exp.code} ya se encuentra en préstamo.` });
      }
      resolvedItems.push({
        item_type: 'expediente',
        folder_id: null,
        expediente_id: exp.id,
        item_label: `${exp.code} – ${exp.name}`
      });
    }
  }

  if (resolvedItems.length === 0) {
    return res.status(400).json({ error: 'Seleccione carpetas o expedientes válidos para el préstamo.' });
  }

  const finalConsecutive = consecutive?.trim()
    ? consecutive.trim().toUpperCase()
    : generateConsecutive('loans', 'PRE');
  const finalStatus = ['Solicitado', 'En préstamo'].includes(status) ? status : 'En préstamo';
  const finalDeliveryDate = finalStatus === 'En préstamo' ? (delivery_date || request_date) : delivery_date;

  try {
    const loanId = withTransaction(() => {
      const r = db.prepare(`
        INSERT INTO loans (
          consecutive, borrower_id, request_date, delivery_date, due_date,
          status, purpose, observations, created_by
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
        'INSERT INTO loan_items (loan_id, item_type, folder_id, expediente_id, item_label) VALUES (?, ?, ?, ?, ?)'
      );

      for (const ri of resolvedItems) {
        insertItem.run(createdLoanId, ri.item_type, ri.folder_id, ri.expediente_id, ri.item_label);
        if (finalStatus === 'En préstamo') {
          if (ri.folder_id) {
            db.prepare("UPDATE folders SET status = 'En préstamo', updated_at = datetime('now', 'localtime') WHERE id = ?").run(ri.folder_id);
          }
          if (ri.expediente_id) {
            db.prepare("UPDATE expedientes SET status = 'En préstamo', updated_at = datetime('now', 'localtime') WHERE id = ?").run(ri.expediente_id);
          }
        }
      }

      logMovement({
        movement_date: finalDeliveryDate || request_date,
        movement_type: finalStatus === 'En préstamo' ? 'Entrega Préstamo' : 'Solicitud Préstamo',
        entity_type: 'loan',
        entity_id: createdLoanId,
        entity_code: finalConsecutive,
        entity_title: `${resolvedItems.length} elemento(s): ${resolvedItems.map((i) => i.item_label).join(', ').slice(0, 160)}`,
        dependency_id: borrower.dependency_id,
        user_id: req.user.id,
        responsible_name: borrower.full_name,
        details: `${finalStatus === 'En préstamo' ? 'Préstamo entregado' : 'Solicitud registrada'} a ${borrower.full_name}. Devolución estimada: ${due_date}.`,
        user_name: req.user.full_name
      });

      return createdLoanId;
    });

    const created = db.prepare(`
      SELECT l.*, br.full_name AS borrower_name, br.identification AS borrower_identification
      FROM loans l JOIN borrowers br ON br.id = l.borrower_id WHERE l.id = ?
    `).get(loanId);

    res.status(201).json({ loan: enrichLoans([created])[0] });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Deliver a requested loan (Solicitado -> En préstamo)
router.post('/:id/deliver', (req, res) => {
  const id = Number(req.params.id);
  const loan = db.prepare(`
    SELECT l.*, br.full_name AS borrower_name, br.dependency_id AS borrower_dependency_id
    FROM loans l JOIN borrowers br ON br.id = l.borrower_id WHERE l.id = ?
  `).get(id);
  if (!loan) return res.status(404).json({ error: 'Préstamo no encontrado.' });
  if (loan.status !== 'Solicitado') {
    return res.status(400).json({ error: 'Solo se pueden entregar solicitudes en estado Solicitado.' });
  }

  const deliveryDate = req.body?.delivery_date || new Date().toISOString().slice(0, 10);
  const items = db.prepare('SELECT * FROM loan_items WHERE loan_id = ?').all(id);

  withTransaction(() => {
    db.prepare("UPDATE loans SET status = 'En préstamo', delivery_date = ?, updated_at = datetime('now', 'localtime') WHERE id = ?")
      .run(deliveryDate, id);

    for (const it of items) {
      if (it.folder_id) {
        db.prepare("UPDATE folders SET status = 'En préstamo', updated_at = datetime('now', 'localtime') WHERE id = ?").run(it.folder_id);
      }
      if (it.expediente_id) {
        db.prepare("UPDATE expedientes SET status = 'En préstamo', updated_at = datetime('now', 'localtime') WHERE id = ?").run(it.expediente_id);
      }
    }

    logMovement({
      movement_date: deliveryDate,
      movement_type: 'Entrega Préstamo',
      entity_type: 'loan',
      entity_id: id,
      entity_code: loan.consecutive,
      entity_title: `Entrega de préstamo a ${loan.borrower_name}`,
      dependency_id: loan.borrower_dependency_id,
      user_id: req.user.id,
      responsible_name: loan.borrower_name,
      details: `Carpetas/expedientes entregados el ${deliveryDate}. Fecha límite devolución: ${loan.due_date}.`,
      user_name: req.user.full_name
    });
  });

  res.json({ ok: true });
});

// RF17: Registrar devolución de préstamo
router.post('/:id/return', (req, res) => {
  const id = Number(req.params.id);
  const loan = db.prepare(`
    SELECT l.*, br.full_name AS borrower_name, br.dependency_id AS borrower_dependency_id
    FROM loans l JOIN borrowers br ON br.id = l.borrower_id WHERE l.id = ?
  `).get(id);
  if (!loan) return res.status(404).json({ error: 'Préstamo no encontrado.' });
  if (loan.status === 'Devuelto' || loan.status === 'Cancelado') {
    return res.status(400).json({ error: 'Este préstamo ya fue cerrado.' });
  }

  const returnDate = req.body?.return_date || new Date().toISOString().slice(0, 10);
  const returnObservations = (req.body?.return_observations || '').trim();

  if (loan.delivery_date && returnDate < loan.delivery_date) {
    return res.status(400).json({ error: 'La fecha de devolución no puede ser anterior a la fecha de entrega.' });
  }

  const items = db.prepare('SELECT * FROM loan_items WHERE loan_id = ?').all(id);

  withTransaction(() => {
    db.prepare(`
      UPDATE loans SET status = 'Devuelto', return_date = ?, return_observations = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(returnDate, returnObservations, id);

    for (const it of items) {
      if (it.folder_id) {
        db.prepare("UPDATE folders SET status = 'Disponible', updated_at = datetime('now', 'localtime') WHERE id = ?").run(it.folder_id);
      }
      if (it.expediente_id) {
        db.prepare("UPDATE expedientes SET status = 'Disponible', updated_at = datetime('now', 'localtime') WHERE id = ?").run(it.expediente_id);
      }
    }

    logMovement({
      movement_date: returnDate,
      movement_type: 'Devolución',
      entity_type: 'loan',
      entity_id: id,
      entity_code: loan.consecutive,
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

router.post('/:id/cancel', (req, res) => {
  const id = Number(req.params.id);
  const loan = db.prepare(`
    SELECT l.*, br.full_name AS borrower_name, br.dependency_id AS borrower_dependency_id
    FROM loans l JOIN borrowers br ON br.id = l.borrower_id WHERE l.id = ?
  `).get(id);
  if (!loan) return res.status(404).json({ error: 'Préstamo no encontrado.' });
  if (loan.status === 'Devuelto') {
    return res.status(400).json({ error: 'No se puede cancelar un préstamo ya devuelto.' });
  }
  const items = db.prepare('SELECT * FROM loan_items WHERE loan_id = ?').all(id);
  withTransaction(() => {
    for (const it of items) {
      if (it.folder_id) db.prepare("UPDATE folders SET status = 'Disponible', updated_at = datetime('now', 'localtime') WHERE id = ?").run(it.folder_id);
      if (it.expediente_id) db.prepare("UPDATE expedientes SET status = 'Disponible', updated_at = datetime('now', 'localtime') WHERE id = ?").run(it.expediente_id);
    }
    db.prepare("UPDATE loans SET status = 'Cancelado', updated_at = datetime('now', 'localtime') WHERE id = ?").run(id);

    logMovement({
      movement_type: 'Cancelación Préstamo',
      entity_type: 'loan',
      entity_id: id,
      entity_code: loan.consecutive,
      entity_title: `Préstamo cancelado (${loan.borrower_name})`,
      dependency_id: loan.borrower_dependency_id,
      user_id: req.user.id,
      responsible_name: loan.borrower_name,
      details: `Solicitud de préstamo ${loan.consecutive} cancelada.`,
      user_name: req.user.full_name
    });
  });
  res.json({ ok: true });
});

export default router;
