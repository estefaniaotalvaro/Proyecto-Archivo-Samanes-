import { Router } from 'express';
import { db, formatDbError, generateConsecutive, logMovement, resolveAccountingCategory } from '../../baseDatos.js';
import { requireAuth } from '../../autenticacion.js';

const router = Router();
router.use(requireAuth);

router.get('/next-consecutive', (_req, res) => {
  res.json({ consecutive: generateConsecutive('received_documents', 'ENT') });
});

// RF02: Consultar documentos recibidos por dependencia, clasificación, categoría contable, fechas
router.get('/', (req, res) => {
  const {
    q = '',
    dependency_id = '',
    document_type_id = '',
    classification_group = '',
    exclude_classification = '',
    classification_sub = '',
    accounting_category = '',
    accounting_category_id = '',
    status = '',
    from_date = '',
    to_date = ''
  } = req.query;

  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push(`(
      rd.consecutive LIKE ? OR rd.title LIKE ? OR rd.delivered_by LIKE ?
      OR rd.received_by LIKE ? OR rd.person_name LIKE ? OR rd.person_identification LIKE ?
      OR rd.observations LIKE ? OR rd.accounting_category LIKE ?
    )`);
    params.push(like, like, like, like, like, like, like, like);
  }
  if (dependency_id) { where.push('rd.dependency_id = ?'); params.push(Number(dependency_id)); }
  if (document_type_id) { where.push('rd.document_type_id = ?'); params.push(Number(document_type_id)); }
  if (classification_group) { where.push('rd.classification_group = ?'); params.push(classification_group); }
  if (exclude_classification) {
    const excluded = String(exclude_classification).split(',').map((s) => s.trim()).filter(Boolean);
    if (excluded.length) {
      where.push(`rd.classification_group NOT IN (${excluded.map(() => '?').join(', ')})`);
      params.push(...excluded);
    }
  }
  if (classification_sub) { where.push('rd.classification_sub = ?'); params.push(classification_sub); }
  if (accounting_category.trim()) {
    where.push("(COALESCE(NULLIF(rd.accounting_category, ''), ac.code, '') LIKE ?)");
    params.push(`%${accounting_category.trim()}%`);
  }
  if (accounting_category_id) { where.push('rd.accounting_category_id = ?'); params.push(Number(accounting_category_id)); }
  if (status) { where.push('rd.status = ?'); params.push(status); }
  if (from_date) { where.push('rd.received_date >= ?'); params.push(from_date); }
  if (to_date) { where.push('rd.received_date <= ?'); params.push(to_date); }

  const sql = `
    SELECT rd.*,
      d.name AS dependency_name,
      dt.name AS document_type_name,
      COALESCE(NULLIF(rd.accounting_category, ''), ac.code, '') AS accounting_category_code,
      COALESCE(ac.name, NULLIF(rd.accounting_category, ''), '') AS accounting_category_name,
      f.code AS folder_code, f.name AS folder_name,
      b.code AS box_code, s.code AS shelf_code,
      (
        (SELECT COUNT(*) FROM movements m WHERE m.entity_type = 'received_document' AND m.entity_id = rd.id AND m.note_type != '')
        + CASE WHEN TRIM(rd.observations) != '' THEN 1 ELSE 0 END
      ) AS notes_count
    FROM received_documents rd
    JOIN dependencies d ON d.id = rd.dependency_id
    JOIN document_types dt ON dt.id = rd.document_type_id
    LEFT JOIN document_types ac ON ac.id = rd.accounting_category_id
    LEFT JOIN folders f ON f.id = rd.folder_id
    LEFT JOIN boxes b ON b.id = f.box_id
    LEFT JOIN shelves s ON s.id = b.shelf_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY rd.received_date DESC, rd.id DESC
  `;
  res.json({ documents: db.prepare(sql).all(...params) });
});

router.get('/:id/notes', (req, res) => {
  const id = Number(req.params.id);
  const doc = db.prepare('SELECT id, observations, status, created_by, received_by, created_at FROM received_documents WHERE id = ?').get(id);
  const notes = db.prepare(`
    SELECT m.id, m.entity_type, m.entity_id, m.note_type,
      m.details AS description,
      COALESCE(u.full_name, m.user_name) AS created_by,
      m.created_at
    FROM movements m
    LEFT JOIN users u ON u.id = m.user_id
    WHERE m.entity_type = 'received_document' AND m.entity_id = ? AND m.note_type != ''
    ORDER BY m.id DESC
  `).all(id);

  if (doc && doc.observations && doc.observations.trim()) {
    notes.push({
      id: 0,
      entity_type: 'received_document',
      entity_id: id,
      note_type: doc.status === 'Con novedad' ? 'Novedad' : 'Observación',
      description: doc.observations.trim(),
      created_by: doc.created_by || doc.received_by || '',
      created_at: doc.created_at
    });
  }
  res.json({ notes });
});

// RF06: Registrar observaciones o novedades (almacenadas en movements unificado)
router.post('/:id/notes', (req, res) => {
  const id = Number(req.params.id);
  const doc = db.prepare('SELECT * FROM received_documents WHERE id = ?').get(id);
  if (!doc) return res.status(404).json({ error: 'Documento no encontrado.' });
  const { note_type = 'Novedad', description = '', mark_with_novelty = false } = req.body || {};
  if (!description.trim()) {
    return res.status(400).json({ error: 'La descripción de la observación o novedad es obligatoria.' });
  }
  const validTypes = ['Observación', 'Novedad', 'Incidente', 'Actualización'];
  const finalNoteType = validTypes.includes(note_type) ? note_type : 'Novedad';

  if (mark_with_novelty || finalNoteType === 'Novedad' || finalNoteType === 'Incidente') {
    db.prepare("UPDATE received_documents SET status = 'Con novedad', updated_at = datetime('now', 'localtime') WHERE id = ?").run(id);
  }

  const movId = logMovement({
    movement_type: 'Novedad',
    note_type: finalNoteType,
    entity_type: 'received_document',
    entity_id: id,
    entity_code: doc.consecutive,
    entity_title: doc.title,
    dependency_id: doc.dependency_id,
    user_id: req.user.id,
    responsible_name: doc.delivered_by,
    details: description.trim(),
    user_name: req.user.full_name
  });

  const note = db.prepare(`
    SELECT m.id, m.entity_type, m.entity_id, m.note_type,
      m.details AS description,
      COALESCE(u.full_name, m.user_name) AS created_by,
      m.created_at
    FROM movements m
    LEFT JOIN users u ON u.id = m.user_id
    WHERE m.id = ?
  `).get(movId);

  res.status(201).json({ note });
});

// RF01, RF03, RF06, RF07, RF29: Registrar documento recibido por dependencia
router.post('/', (req, res) => {
  const {
    consecutive,
    received_date,
    delivery_date = '',
    dependency_id,
    document_type_id,
    classification_group = 'General',
    classification_sub = '',
    accounting_category = '',
    accounting_category_id = null,
    title,
    person_name = '',
    person_identification = '',
    delivered_by,
    received_by,
    quantity = 1,
    folder_id = null,
    status = 'Recibido',
    observations = ''
  } = req.body || {};

  if (!received_date || !dependency_id || !document_type_id || !title?.trim() || !delivered_by?.trim()) {
    return res.status(400).json({
      error: 'Fecha de recepción, dependencia, tipo documental, asunto/título y quien entrega son obligatorios.'
    });
  }

  const finalConsecutive = consecutive?.trim()
    ? consecutive.trim().toUpperCase()
    : generateConsecutive('received_documents', 'ENT');
  const finalReceivedBy = received_by?.trim() || req.user.full_name;
  const qty = Math.max(1, Number(quantity) || 1);

  const resolvedCat = classification_group === 'Contabilidad'
    ? resolveAccountingCategory(accounting_category, accounting_category_id)
    : { accounting_category: '', accounting_category_id: null };

  try {
    const r = db.prepare(`
      INSERT INTO received_documents (
        consecutive, received_date, delivery_date, dependency_id, document_type_id,
        classification_group, classification_sub, accounting_category, accounting_category_id,
        title, person_name, person_identification, delivered_by, received_by,
        quantity, folder_id, status, observations, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      finalConsecutive,
      received_date,
      delivery_date || received_date,
      Number(dependency_id),
      Number(document_type_id),
      classification_group,
      classification_sub || '',
      resolvedCat.accounting_category,
      resolvedCat.accounting_category_id,
      title.trim(),
      person_name.trim(),
      person_identification.trim(),
      delivered_by.trim(),
      finalReceivedBy,
      qty,
      folder_id ? Number(folder_id) : null,
      status,
      observations.trim(),
      req.user.full_name
    );

    const created = db.prepare('SELECT * FROM received_documents WHERE id = ?').get(r.lastInsertRowid);

    logMovement({
      movement_date: received_date,
      movement_type: 'Recepción',
      entity_type: 'received_document',
      entity_id: created.id,
      entity_code: created.consecutive,
      entity_title: created.title,
      dependency_id: created.dependency_id,
      user_id: req.user.id,
      responsible_name: created.delivered_by,
      details: `Entrega registrada (${qty} und.). Recibido por ${finalReceivedBy}. Clasificación: ${classification_group}${classification_sub ? ' - ' + classification_sub : ''}.`,
      user_name: req.user.full_name
    });

    res.status(201).json({ document: created });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM received_documents WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Documento no encontrado.' });

  const {
    consecutive,
    received_date,
    delivery_date,
    dependency_id,
    document_type_id,
    classification_group,
    classification_sub,
    accounting_category,
    accounting_category_id,
    title,
    person_name,
    person_identification,
    delivered_by,
    received_by,
    quantity,
    folder_id,
    status,
    observations
  } = req.body || {};

  if (!received_date || !dependency_id || !document_type_id || !title?.trim() || !delivered_by?.trim()) {
    return res.status(400).json({ error: 'Complete todos los campos obligatorios.' });
  }

  const nextGroup = classification_group ?? existing.classification_group;
  const resolvedCat = nextGroup === 'Contabilidad'
    ? (accounting_category !== undefined
        ? resolveAccountingCategory(accounting_category, null)
        : resolveAccountingCategory(existing.accounting_category, accounting_category_id ?? existing.accounting_category_id))
    : { accounting_category: '', accounting_category_id: null };

  try {
    db.prepare(`
      UPDATE received_documents SET
        consecutive = ?, received_date = ?, delivery_date = ?, dependency_id = ?, document_type_id = ?,
        classification_group = ?, classification_sub = ?, accounting_category = ?, accounting_category_id = ?,
        title = ?, person_name = ?, person_identification = ?, delivered_by = ?, received_by = ?,
        quantity = ?, folder_id = ?, status = ?, observations = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      (consecutive || existing.consecutive).trim().toUpperCase(),
      received_date,
      delivery_date ?? existing.delivery_date,
      Number(dependency_id),
      Number(document_type_id),
      nextGroup,
      classification_sub ?? existing.classification_sub,
      resolvedCat.accounting_category,
      resolvedCat.accounting_category_id,
      title.trim(),
      (person_name ?? existing.person_name).trim(),
      (person_identification ?? existing.person_identification).trim(),
      delivered_by.trim(),
      (received_by || existing.received_by).trim(),
      Math.max(1, Number(quantity) || 1),
      folder_id ? Number(folder_id) : null,
      status || existing.status,
      (observations ?? existing.observations).trim(),
      id
    );
    res.json({ document: db.prepare('SELECT * FROM received_documents WHERE id = ?').get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM received_documents WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

export default router;
