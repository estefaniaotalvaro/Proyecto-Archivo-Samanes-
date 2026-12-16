import { Router } from 'express';
import { COLS, db, formatDbError, logMovement } from '../../baseDatos.js';
import { requireAuth } from '../../autenticacion.js';

const router = Router();
router.use(requireAuth);

// Estantes (RF12, RF30)
router.get('/shelves', (_req, res) => {
  const shelves = db.prepare(`
    SELECT ${COLS.estante('e.')},
      (SELECT COUNT(*) FROM cajas cj WHERE cj.id_estante = e.id) AS box_count,
      (SELECT COUNT(*) FROM carpetas c JOIN cajas cj ON cj.id = c.id_caja WHERE cj.id_estante = e.id) AS folder_count
    FROM estantes e
    ORDER BY e.codigo ASC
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
      'INSERT INTO estantes (codigo, nombre, area_ubicacion, niveles, observaciones) VALUES (?, ?, ?, ?, ?)'
    ).run(code.trim().toUpperCase(), name.trim(), location_area.trim(), levelsNum, notes.trim());
    const shelf = db.prepare(`SELECT ${COLS.estante()} FROM estantes WHERE id = ?`).get(r.lastInsertRowid);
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
  const existing = db.prepare('SELECT * FROM estantes WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Estante no encontrado.' });
  const { code, name, location_area, levels, notes } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre del estante son obligatorios.' });
  }
  const levelsNum = Number(levels ?? existing.niveles);
  if (!Number.isInteger(levelsNum) || levelsNum < 1 || levelsNum > 50) {
    return res.status(400).json({ error: 'La cantidad de niveles debe estar entre 1 y 50.' });
  }
  try {
    db.prepare(
      'UPDATE estantes SET codigo = ?, nombre = ?, area_ubicacion = ?, niveles = ?, observaciones = ? WHERE id = ?'
    ).run(
      code.trim().toUpperCase(),
      name.trim(),
      (location_area ?? existing.area_ubicacion).trim(),
      levelsNum,
      (notes ?? existing.observaciones).trim(),
      id
    );
    res.json({ shelf: db.prepare(`SELECT ${COLS.estante()} FROM estantes WHERE id = ?`).get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/shelves/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM estantes WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Cajas (RF11, RF12, RF30)
router.get('/boxes', (req, res) => {
  const shelfId = req.query.shelf_id ? Number(req.query.shelf_id) : null;
  let sql = `
    SELECT ${COLS.caja('cj.')}, e.codigo AS shelf_code, e.nombre AS shelf_name, e.area_ubicacion AS location_area,
      (SELECT COUNT(*) FROM carpetas c WHERE c.id_caja = cj.id) AS folder_count
    FROM cajas cj
    JOIN estantes e ON e.id = cj.id_estante
  `;
  const params = [];
  if (shelfId) {
    sql += ' WHERE cj.id_estante = ?';
    params.push(shelfId);
  }
  sql += ' ORDER BY e.codigo ASC, cj.codigo ASC';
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
      'INSERT INTO cajas (codigo, id_estante, etiqueta_nivel, maximo_carpetas, descripcion) VALUES (?, ?, ?, ?, ?)'
    ).run(code.trim().toUpperCase(), Number(shelf_id), level_label.trim(), maxNum, description.trim());
    const box = db.prepare(`
      SELECT ${COLS.caja('cj.')}, e.codigo AS shelf_code, e.nombre AS shelf_name
      FROM cajas cj JOIN estantes e ON e.id = cj.id_estante WHERE cj.id = ?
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
  const existing = db.prepare('SELECT * FROM cajas WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Caja no encontrada.' });
  const { code, shelf_id, level_label, max_folders, description } = req.body || {};
  if (!code?.trim() || !shelf_id) {
    return res.status(400).json({ error: 'Código y estante son obligatorios.' });
  }
  const maxNum = Number(max_folders ?? existing.maximo_carpetas);
  const currentCount = db.prepare('SELECT COUNT(*) AS c FROM carpetas WHERE id_caja = ?').get(id).c;
  if (!Number.isInteger(maxNum) || maxNum < currentCount) {
    return res.status(400).json({
      error: `La capacidad máxima (${maxNum}) no puede ser menor que las carpetas actualmente almacenadas en la caja (${currentCount}).`
    });
  }
  try {
    db.prepare(
      'UPDATE cajas SET codigo = ?, id_estante = ?, etiqueta_nivel = ?, maximo_carpetas = ?, descripcion = ? WHERE id = ?'
    ).run(
      code.trim().toUpperCase(),
      Number(shelf_id),
      (level_label ?? existing.etiqueta_nivel).trim(),
      maxNum,
      (description ?? existing.descripcion).trim(),
      id
    );
    res.json({ box: db.prepare(`SELECT ${COLS.caja()} FROM cajas WHERE id = ?`).get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/boxes/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM cajas WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Árbol jerárquico: Estante -> Caja -> Carpetas (RF30)
router.get('/hierarchy', (_req, res) => {
  const shelves = db.prepare(`SELECT ${COLS.estante()} FROM estantes ORDER BY codigo ASC`).all();
  const boxes = db.prepare(`SELECT ${COLS.caja()} FROM cajas ORDER BY codigo ASC`).all();
  const folders = db.prepare(`
    SELECT ${COLS.carpeta('c.')}, d.nombre AS dependency_name, td.nombre AS document_type_name,
      COALESCE(NULLIF(c.categoria_contable, ''), cc.codigo, '') AS accounting_category_code,
      (SELECT COUNT(*) FROM expedientes ex WHERE ex.id_carpeta = c.id) AS expediente_count
    FROM carpetas c
    JOIN dependencias d ON d.id = c.id_dependencia
    JOIN tipos_documentales td ON td.id = c.id_tipo_documento
    LEFT JOIN tipos_documentales cc ON cc.id = c.id_categoria_contable
    ORDER BY c.codigo ASC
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
