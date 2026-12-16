import { Router } from 'express';
import { db, formatDbError, logMovement, resolveAccountingCategory } from '../../baseDatos.js';
import { requireAuth } from '../../autenticacion.js';

const router = Router();
router.use(requireAuth);

// List Folders (RF07, RF08, RF10, RF11, RF12, RF13, RF29, RF30)
router.get('/folders', (req, res) => {
  const {
    q = '',
    dependency_id = '',
    document_type_id = '',
    classification_group = '',
    exclude_classification = '',
    classification_sub = '',
    accounting_category = '',
    accounting_category_id = '',
    shelf_id = '',
    box_id = '',
    status = ''
  } = req.query;

  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push('(f.code LIKE ? OR f.name LIKE ? OR f.notes LIKE ? OR f.accounting_category LIKE ? OR b.code LIKE ? OR s.code LIKE ?)');
    params.push(like, like, like, like, like, like);
  }
  if (dependency_id) { where.push('f.dependency_id = ?'); params.push(Number(dependency_id)); }
  if (document_type_id) { where.push('f.document_type_id = ?'); params.push(Number(document_type_id)); }
  if (classification_group) { where.push('f.classification_group = ?'); params.push(classification_group); }
  if (exclude_classification) {
    const excluded = String(exclude_classification).split(',').map((s) => s.trim()).filter(Boolean);
    if (excluded.length) {
      where.push(`f.classification_group NOT IN (${excluded.map(() => '?').join(', ')})`);
      params.push(...excluded);
    }
  }
  if (classification_sub) { where.push('f.classification_sub = ?'); params.push(classification_sub); }
  if (accounting_category.trim()) {
    where.push("(COALESCE(NULLIF(f.accounting_category, ''), ac.code, '') LIKE ?)");
    params.push(`%${accounting_category.trim()}%`);
  }
  if (accounting_category_id) { where.push('f.accounting_category_id = ?'); params.push(Number(accounting_category_id)); }
  if (shelf_id) { where.push('s.id = ?'); params.push(Number(shelf_id)); }
  if (box_id) { where.push('f.box_id = ?'); params.push(Number(box_id)); }
  if (status) { where.push('f.status = ?'); params.push(status); }

  const sql = `
    SELECT f.*,
      b.code AS box_code, b.level_label, b.max_folders,
      s.id AS shelf_id, s.code AS shelf_code, s.name AS shelf_name, s.location_area,
      d.name AS dependency_name,
      dt.name AS document_type_name,
      COALESCE(NULLIF(f.accounting_category, ''), ac.code, '') AS accounting_category_code,
      COALESCE(ac.name, NULLIF(f.accounting_category, ''), '') AS accounting_category_name,
      (SELECT COUNT(*) FROM expedientes e WHERE e.folder_id = f.id) AS expediente_count
    FROM folders f
    JOIN boxes b ON b.id = f.box_id
    JOIN shelves s ON s.id = b.shelf_id
    JOIN dependencies d ON d.id = f.dependency_id
    JOIN document_types dt ON dt.id = f.document_type_id
    LEFT JOIN document_types ac ON ac.id = f.accounting_category_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY f.id DESC
  `;

  res.json({ folders: db.prepare(sql).all(...params) });
});

// Folder details (RF13)
router.get('/folders/:id', (req, res) => {
  const id = Number(req.params.id);
  const folder = db.prepare(`
    SELECT f.*,
      b.code AS box_code, b.level_label, b.max_folders,
      s.id AS shelf_id, s.code AS shelf_code, s.name AS shelf_name, s.location_area,
      d.name AS dependency_name,
      dt.name AS document_type_name,
      COALESCE(NULLIF(f.accounting_category, ''), ac.code, '') AS accounting_category_code,
      COALESCE(ac.name, NULLIF(f.accounting_category, ''), '') AS accounting_category_name
    FROM folders f
    JOIN boxes b ON b.id = f.box_id
    JOIN shelves s ON s.id = b.shelf_id
    JOIN dependencies d ON d.id = f.dependency_id
    JOIN document_types dt ON dt.id = f.document_type_id
    LEFT JOIN document_types ac ON ac.id = f.accounting_category_id
    WHERE f.id = ?
  `).get(id);

  if (!folder) return res.status(404).json({ error: 'Carpeta no encontrada.' });

  const expedientes = db.prepare(`
    SELECT e.*, d.name AS dependency_name, dt.name AS document_type_name
    FROM expedientes e
    JOIN dependencies d ON d.id = e.dependency_id
    JOIN document_types dt ON dt.id = e.document_type_id
    WHERE e.folder_id = ?
    ORDER BY e.code ASC
  `).all(id);

  const notes = db.prepare(`
    SELECT m.id, m.entity_type, m.entity_id, m.note_type,
      m.details AS description,
      COALESCE(u.full_name, m.user_name) AS created_by,
      m.created_at
    FROM movements m
    LEFT JOIN users u ON u.id = m.user_id
    WHERE m.entity_type = 'folder' AND m.entity_id = ? AND m.note_type != ''
    ORDER BY m.id DESC
  `).all(id);

  const loanHistory = db.prepare(`
    SELECT l.id, l.consecutive, l.request_date, l.delivery_date, l.due_date, l.return_date, l.status,
      br.full_name AS borrower_name, br.identification AS borrower_id
    FROM loan_items li
    JOIN loans l ON l.id = li.loan_id
    JOIN borrowers br ON br.id = l.borrower_id
    WHERE li.folder_id = ?
    ORDER BY l.id DESC
  `).all(id);

  const movements = db.prepare(`
    SELECT m.*, COALESCE(u.full_name, m.user_name) AS user_name
    FROM movements m
    LEFT JOIN users u ON u.id = m.user_id
    WHERE m.entity_type = 'folder' AND m.entity_id = ?
    ORDER BY m.id DESC LIMIT 30
  `).all(id);

  res.json({ folder, expedientes, notes, loanHistory, movements });
});

// Create Folder (RF08, RF11 box capacity validation)
router.post('/folders', (req, res) => {
  const {
    code,
    name,
    box_id,
    dependency_id,
    document_type_id,
    classification_group = 'General',
    classification_sub = '',
    accounting_category = '',
    accounting_category_id = null,
    year = 2027,
    folios_count = 0,
    status = 'Disponible',
    notes = ''
  } = req.body || {};

  if (!code?.trim() || !name?.trim() || !box_id || !dependency_id || !document_type_id) {
    return res.status(400).json({
      error: 'Código, nombre, caja, dependencia y tipo documental son obligatorios.'
    });
  }

  // RF11: Control de cantidades de carpetas por caja
  const box = db.prepare('SELECT b.*, s.code AS shelf_code FROM boxes b JOIN shelves s ON s.id = b.shelf_id WHERE b.id = ?').get(Number(box_id));
  if (!box) return res.status(400).json({ error: 'La caja seleccionada no existe.' });
  const currentInBox = db.prepare('SELECT COUNT(*) AS c FROM folders WHERE box_id = ?').get(box.id).c;
  if (currentInBox >= box.max_folders) {
    return res.status(400).json({
      error: `La caja ${box.code} ya alcanzó su capacidad máxima (${currentInBox}/${box.max_folders} carpetas). Seleccione otra caja o amplíe su capacidad.`
    });
  }

  const resolvedCat = classification_group === 'Contabilidad'
    ? resolveAccountingCategory(accounting_category, accounting_category_id)
    : { accounting_category: '', accounting_category_id: null };

  try {
    const r = db.prepare(`
      INSERT INTO folders (
        code, name, box_id, dependency_id, document_type_id,
        classification_group, classification_sub, accounting_category, accounting_category_id,
        year, folios_count, status, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      code.trim().toUpperCase(),
      name.trim(),
      Number(box_id),
      Number(dependency_id),
      Number(document_type_id),
      classification_group,
      classification_sub || '',
      resolvedCat.accounting_category,
      resolvedCat.accounting_category_id,
      Number(year) || 2027,
      Math.max(0, Number(folios_count) || 0),
      status,
      notes.trim(),
      req.user.full_name
    );

    const created = db.prepare('SELECT * FROM folders WHERE id = ?').get(r.lastInsertRowid);
    logMovement({
      movement_type: 'Ubicación',
      entity_type: 'folder',
      entity_id: created.id,
      entity_code: created.code,
      entity_title: created.name,
      dependency_id: created.dependency_id,
      user_id: req.user.id,
      details: `Carpeta registrada en Estante ${box.shelf_code} / Caja ${box.code}. Clasificación: ${classification_group}${classification_sub ? ' - ' + classification_sub : ''}.`,
      user_name: req.user.full_name
    });

    res.status(201).json({ folder: created });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Update Folder
router.put('/folders/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM folders WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Carpeta no encontrada.' });

  const {
    code,
    name,
    box_id,
    dependency_id,
    document_type_id,
    classification_group,
    classification_sub,
    accounting_category,
    accounting_category_id,
    year,
    folios_count,
    status,
    notes
  } = req.body || {};

  if (!code?.trim() || !name?.trim() || !box_id || !dependency_id || !document_type_id) {
    return res.status(400).json({ error: 'Complete todos los campos obligatorios de la carpeta.' });
  }

  const nextBoxId = Number(box_id);
  if (nextBoxId !== existing.box_id) {
    const box = db.prepare('SELECT * FROM boxes WHERE id = ?').get(nextBoxId);
    if (!box) return res.status(400).json({ error: 'La caja destino no existe.' });
    const currentInBox = db.prepare('SELECT COUNT(*) AS c FROM folders WHERE box_id = ?').get(box.id).c;
    if (currentInBox >= box.max_folders) {
      return res.status(400).json({
        error: `La caja destino ${box.code} ya está llena (${currentInBox}/${box.max_folders} carpetas).`
      });
    }
  }

  const nextGroup = classification_group ?? existing.classification_group;
  const resolvedCat = nextGroup === 'Contabilidad'
    ? (accounting_category !== undefined
        ? resolveAccountingCategory(accounting_category, null)
        : resolveAccountingCategory(existing.accounting_category, accounting_category_id ?? existing.accounting_category_id))
    : { accounting_category: '', accounting_category_id: null };

  try {
    db.prepare(`
      UPDATE folders SET
        code = ?, name = ?, box_id = ?, dependency_id = ?, document_type_id = ?,
        classification_group = ?, classification_sub = ?, accounting_category = ?, accounting_category_id = ?,
        year = ?, folios_count = ?, status = ?, notes = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      code.trim().toUpperCase(),
      name.trim(),
      nextBoxId,
      Number(dependency_id),
      Number(document_type_id),
      nextGroup,
      classification_sub ?? existing.classification_sub,
      resolvedCat.accounting_category,
      resolvedCat.accounting_category_id,
      Number(year) || existing.year,
      Math.max(0, Number(folios_count) || 0),
      status || existing.status,
      (notes ?? existing.notes).trim(),
      id
    );

    if (nextBoxId !== existing.box_id) {
      const box = db.prepare('SELECT b.code, s.code AS shelf_code FROM boxes b JOIN shelves s ON s.id = b.shelf_id WHERE b.id = ?').get(nextBoxId);
      logMovement({
        movement_type: 'Ubicación',
        entity_type: 'folder',
        entity_id: id,
        entity_code: code.trim().toUpperCase(),
        entity_title: name.trim(),
        dependency_id: Number(dependency_id),
        user_id: req.user.id,
        details: `Carpeta reubicada a Estante ${box.shelf_code} / Caja ${box.code}.`,
        user_name: req.user.full_name
      });
    }

    res.json({ folder: db.prepare('SELECT * FROM folders WHERE id = ?').get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/folders/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM folders WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Add note / novedad to a folder (RF06 — unified in movements)
router.post('/folders/:id/notes', (req, res) => {
  const id = Number(req.params.id);
  const folder = db.prepare('SELECT * FROM folders WHERE id = ?').get(id);
  if (!folder) return res.status(404).json({ error: 'Carpeta no encontrada.' });
  const { note_type = 'Observación', description = '' } = req.body || {};
  if (!description.trim()) {
    return res.status(400).json({ error: 'Debe describir la observación o novedad.' });
  }
  const validTypes = ['Observación', 'Novedad', 'Incidente', 'Actualización'];
  const finalNoteType = validTypes.includes(note_type) ? note_type : 'Observación';

  const movId = logMovement({
    movement_type: 'Novedad',
    note_type: finalNoteType,
    entity_type: 'folder',
    entity_id: id,
    entity_code: folder.code,
    entity_title: folder.name,
    dependency_id: folder.dependency_id,
    user_id: req.user.id,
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

// Expedientes CRUD (RF09, RF10, RF12, RF16, RF20)
router.get('/expedientes', (req, res) => {
  const { q = '', folder_id = '', dependency_id = '', document_type_id = '', status = '' } = req.query;
  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push('(e.code LIKE ? OR e.name LIKE ? OR e.subject_name LIKE ? OR e.subject_id_number LIKE ? OR f.code LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (folder_id) { where.push('e.folder_id = ?'); params.push(Number(folder_id)); }
  if (dependency_id) { where.push('e.dependency_id = ?'); params.push(Number(dependency_id)); }
  if (document_type_id) { where.push('e.document_type_id = ?'); params.push(Number(document_type_id)); }
  if (status) { where.push('e.status = ?'); params.push(status); }

  const sql = `
    SELECT e.*,
      f.code AS folder_code, f.name AS folder_name,
      b.code AS box_code, b.level_label,
      s.code AS shelf_code, s.name AS shelf_name, s.location_area,
      d.name AS dependency_name,
      dt.name AS document_type_name
    FROM expedientes e
    JOIN folders f ON f.id = e.folder_id
    JOIN boxes b ON b.id = f.box_id
    JOIN shelves s ON s.id = b.shelf_id
    JOIN dependencies d ON d.id = e.dependency_id
    JOIN document_types dt ON dt.id = e.document_type_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY e.id DESC
  `;
  res.json({ expedientes: db.prepare(sql).all(...params) });
});

router.post('/expedientes', (req, res) => {
  const {
    code,
    name,
    folder_id,
    subject_name = '',
    subject_id_number = '',
    dependency_id,
    document_type_id,
    document_date = '',
    folios_count = 0,
    status = 'Disponible',
    notes = ''
  } = req.body || {};

  if (!code?.trim() || !name?.trim() || !folder_id || !dependency_id || !document_type_id) {
    return res.status(400).json({ error: 'Código, nombre, carpeta, dependencia y tipo documental son obligatorios.' });
  }

  try {
    const r = db.prepare(`
      INSERT INTO expedientes (
        code, name, folder_id, subject_name, subject_id_number,
        dependency_id, document_type_id, document_date, folios_count, status, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      code.trim().toUpperCase(),
      name.trim(),
      Number(folder_id),
      subject_name.trim(),
      subject_id_number.trim(),
      Number(dependency_id),
      Number(document_type_id),
      document_date,
      Math.max(0, Number(folios_count) || 0),
      status,
      notes.trim(),
      req.user.full_name
    );
    const created = db.prepare('SELECT * FROM expedientes WHERE id = ?').get(r.lastInsertRowid);
    const folder = db.prepare('SELECT code FROM folders WHERE id = ?').get(Number(folder_id));
    logMovement({
      movement_type: 'Ubicación',
      entity_type: 'expediente',
      entity_id: created.id,
      entity_code: created.code,
      entity_title: created.name,
      dependency_id: created.dependency_id,
      user_id: req.user.id,
      responsible_name: subject_name.trim(),
      details: `Expediente registrado en carpeta ${folder?.code || folder_id}.`,
      user_name: req.user.full_name
    });
    res.status(201).json({ expediente: created });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/expedientes/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM expedientes WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Expediente no encontrado.' });
  const {
    code, name, folder_id, subject_name, subject_id_number,
    dependency_id, document_type_id, document_date, folios_count, status, notes
  } = req.body || {};

  if (!code?.trim() || !name?.trim() || !folder_id || !dependency_id || !document_type_id) {
    return res.status(400).json({ error: 'Complete todos los campos obligatorios del expediente.' });
  }
  try {
    db.prepare(`
      UPDATE expedientes SET
        code = ?, name = ?, folder_id = ?, subject_name = ?, subject_id_number = ?,
        dependency_id = ?, document_type_id = ?, document_date = ?, folios_count = ?,
        status = ?, notes = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      code.trim().toUpperCase(),
      name.trim(),
      Number(folder_id),
      (subject_name ?? existing.subject_name).trim(),
      (subject_id_number ?? existing.subject_id_number).trim(),
      Number(dependency_id),
      Number(document_type_id),
      document_date ?? existing.document_date,
      Math.max(0, Number(folios_count) || 0),
      status || existing.status,
      (notes ?? existing.notes).trim(),
      id
    );
    res.json({ expediente: db.prepare('SELECT * FROM expedientes WHERE id = ?').get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/expedientes/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM expedientes WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

export default router;
