import { Router } from 'express';
import { db, formatDbError, logMovement } from '../../baseDatos.js';
import { requireAuth } from '../../autenticacion.js';

const router = Router();
router.use(requireAuth);

// Shelves (Estantes - RF12, RF30)
router.get('/shelves', (_req, res) => {
  const shelves = db.prepare(`
    SELECT s.*,
      (SELECT COUNT(*) FROM boxes b WHERE b.shelf_id = s.id) AS box_count,
      (SELECT COUNT(*) FROM folders f JOIN boxes b ON b.id = f.box_id WHERE b.shelf_id = s.id) AS folder_count
    FROM shelves s
    ORDER BY s.code ASC
  `).all();
  res.json({ shelves });
});

router.post('/shelves', (req, res) => {
  const { code, name, location_area = 'Archivo Central', levels = 5, notes = '' } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre del estante son obligatorios.' });
  }
  const levelsNum = Number(levels);
  if (!Number.isInteger(levelsNum) || levelsNum < 1 || levelsNum > 50) {
    return res.status(400).json({ error: 'La cantidad de niveles debe ser un número entero entre 1 y 50.' });
  }
  try {
    const r = db.prepare(
      'INSERT INTO shelves (code, name, location_area, levels, notes) VALUES (?, ?, ?, ?, ?)'
    ).run(code.trim().toUpperCase(), name.trim(), location_area.trim(), levelsNum, notes.trim());
    const shelf = db.prepare('SELECT * FROM shelves WHERE id = ?').get(r.lastInsertRowid);
    logMovement({
      movement_type: 'Ubicación',
      entity_type: 'shelf',
      entity_id: shelf.id,
      entity_code: shelf.code,
      entity_title: shelf.name,
      user_id: req.user.id,
      details: `Estante registrado en ${shelf.location_area} (${shelf.levels} niveles).`,
      user_name: req.user.full_name
    });
    res.status(201).json({ shelf });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/shelves/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM shelves WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Estante no encontrado.' });
  const { code, name, location_area, levels, notes } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre del estante son obligatorios.' });
  }
  const levelsNum = Number(levels ?? existing.levels);
  if (!Number.isInteger(levelsNum) || levelsNum < 1 || levelsNum > 50) {
    return res.status(400).json({ error: 'La cantidad de niveles debe estar entre 1 y 50.' });
  }
  try {
    db.prepare(
      'UPDATE shelves SET code = ?, name = ?, location_area = ?, levels = ?, notes = ? WHERE id = ?'
    ).run(
      code.trim().toUpperCase(),
      name.trim(),
      (location_area ?? existing.location_area).trim(),
      levelsNum,
      (notes ?? existing.notes).trim(),
      id
    );
    res.json({ shelf: db.prepare('SELECT * FROM shelves WHERE id = ?').get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/shelves/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM shelves WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Boxes (Cajas - RF11, RF12, RF30)
router.get('/boxes', (req, res) => {
  const shelfId = req.query.shelf_id ? Number(req.query.shelf_id) : null;
  let sql = `
    SELECT b.*, s.code AS shelf_code, s.name AS shelf_name, s.location_area,
      (SELECT COUNT(*) FROM folders f WHERE f.box_id = b.id) AS folder_count
    FROM boxes b
    JOIN shelves s ON s.id = b.shelf_id
  `;
  const params = [];
  if (shelfId) {
    sql += ' WHERE b.shelf_id = ?';
    params.push(shelfId);
  }
  sql += ' ORDER BY s.code ASC, b.code ASC';
  const boxes = db.prepare(sql).all(...params);
  res.json({ boxes });
});

router.post('/boxes', (req, res) => {
  const { code, shelf_id, level_label = 'Nivel 1', max_folders = 10, description = '' } = req.body || {};
  if (!code?.trim() || !shelf_id) {
    return res.status(400).json({ error: 'Código de caja y estante son obligatorios.' });
  }
  const maxNum = Number(max_folders);
  if (!Number.isInteger(maxNum) || maxNum < 1 || maxNum > 500) {
    return res.status(400).json({ error: 'La capacidad máxima de carpetas por caja debe ser un entero entre 1 y 500.' });
  }
  try {
    const r = db.prepare(
      'INSERT INTO boxes (code, shelf_id, level_label, max_folders, description) VALUES (?, ?, ?, ?, ?)'
    ).run(code.trim().toUpperCase(), Number(shelf_id), level_label.trim(), maxNum, description.trim());
    const box = db.prepare(`
      SELECT b.*, s.code AS shelf_code, s.name AS shelf_name
      FROM boxes b JOIN shelves s ON s.id = b.shelf_id WHERE b.id = ?
    `).get(r.lastInsertRowid);
    logMovement({
      movement_type: 'Ubicación',
      entity_type: 'box',
      entity_id: box.id,
      entity_code: box.code,
      entity_title: box.description || box.code,
      user_id: req.user.id,
      details: `Caja registrada en estante ${box.shelf_code} (${box.level_label}), capacidad máxima: ${box.max_folders} carpetas.`,
      user_name: req.user.full_name
    });
    res.status(201).json({ box });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/boxes/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM boxes WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Caja no encontrada.' });
  const { code, shelf_id, level_label, max_folders, description } = req.body || {};
  if (!code?.trim() || !shelf_id) {
    return res.status(400).json({ error: 'Código y estante son obligatorios.' });
  }
  const maxNum = Number(max_folders ?? existing.max_folders);
  const currentCount = db.prepare('SELECT COUNT(*) AS c FROM folders WHERE box_id = ?').get(id).c;
  if (!Number.isInteger(maxNum) || maxNum < currentCount) {
    return res.status(400).json({
      error: `La capacidad máxima (${maxNum}) no puede ser menor que las carpetas actualmente almacenadas en la caja (${currentCount}).`
    });
  }
  try {
    db.prepare(
      'UPDATE boxes SET code = ?, shelf_id = ?, level_label = ?, max_folders = ?, description = ? WHERE id = ?'
    ).run(
      code.trim().toUpperCase(),
      Number(shelf_id),
      (level_label ?? existing.level_label).trim(),
      maxNum,
      (description ?? existing.description).trim(),
      id
    );
    res.json({ box: db.prepare('SELECT * FROM boxes WHERE id = ?').get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/boxes/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM boxes WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Hierarchical tree: Estante -> Caja -> Carpetas (RF30)
router.get('/hierarchy', (_req, res) => {
  const shelves = db.prepare('SELECT * FROM shelves ORDER BY code ASC').all();
  const boxes = db.prepare('SELECT * FROM boxes ORDER BY code ASC').all();
  const folders = db.prepare(`
    SELECT f.*, d.name AS dependency_name, dt.name AS document_type_name,
      COALESCE(NULLIF(f.accounting_category, ''), ac.code, '') AS accounting_category_code,
      (SELECT COUNT(*) FROM expedientes e WHERE e.folder_id = f.id) AS expediente_count
    FROM folders f
    JOIN dependencies d ON d.id = f.dependency_id
    JOIN document_types dt ON dt.id = f.document_type_id
    LEFT JOIN document_types ac ON ac.id = f.accounting_category_id
    ORDER BY f.code ASC
  `).all();

  const foldersByBox = new Map();
  for (const f of folders) {
    if (!foldersByBox.has(f.box_id)) foldersByBox.set(f.box_id, []);
    foldersByBox.get(f.box_id).push(f);
  }

  const boxesByShelf = new Map();
  for (const b of boxes) {
    const boxFolders = foldersByBox.get(b.id) || [];
    const enriched = { ...b, folder_count: boxFolders.length, folders: boxFolders };
    if (!boxesByShelf.has(b.shelf_id)) boxesByShelf.set(b.shelf_id, []);
    boxesByShelf.get(b.shelf_id).push(enriched);
  }

  const tree = shelves.map((s) => ({
    ...s,
    boxes: boxesByShelf.get(s.id) || []
  }));

  res.json({ tree });
});

export default router;
