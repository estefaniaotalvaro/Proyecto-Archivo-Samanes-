import { Router } from 'express';
import { COLS, DOCUMENTAL_CATEGORIES, db, formatDbError, logMovement } from '../../baseDatos.js';
import { requireAuth, requirePermission } from '../../autenticacion.js';
import { PERMISOS } from '../../permisos.js';

const router = Router();
router.use(requireAuth, requirePermission(PERMISOS.DOCUMENTAL_GESTIONAR));

const CATEGORY_DESCRIPTIONS = {
  'Académico': 'Actas académicas, boletines, expedientes por grados y documentación escolar.',
  'Contabilidad': 'Comprobantes contables, recibos de caja, facturas y soportes financieros.',
  'Administrativo': 'Correspondencia oficial, resoluciones, actas y procesos administrativos.',
  'Talento humano': 'Hojas de vida, contratos, novedades y expedientes del personal institucional.',
  'Matrículas': 'Documentos de inscripción, admisiones y registro de matrícula escolar.',
  'Históricos': 'Archivo histórico institucional y registros de conservación permanente.',
  'General': 'Documentación general clasificada en el archivo central institucional.'
};

function normalizeCategory(value) {
  const cleaned = String(value || '').trim().replace(/\s+/g, ' ');
  return cleaned || 'General';
}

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
  const { code, name, category = 'General', location_area = 'Archivo Central', levels = 5, notes = '' } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre del estante son obligatorios.' });
  }
  const levelsNum = Number(levels);
  if (!Number.isInteger(levelsNum) || levelsNum < 1 || levelsNum > 50) {
    return res.status(400).json({ error: 'La cantidad de niveles debe ser un número entero entre 1 y 50.' });
  }
  const categoryName = normalizeCategory(category);
  try {
    const r = db.prepare(
      'INSERT INTO estantes (codigo, nombre, categoria_documental, area_ubicacion, niveles, observaciones) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(code.trim().toUpperCase(), name.trim(), categoryName, location_area.trim(), levelsNum, notes.trim());
    const shelf = db.prepare(`SELECT ${COLS.estante()} FROM estantes WHERE id = ?`).get(r.lastInsertRowid);
    logMovement({
      movement_type: 'Ubicación',
      entity_type: 'shelf',
      entity_id: shelf.id,
      entity_code: shelf.code,
      entity_title: shelf.name,
      user_id: req.user.id,
      details: `Estante registrado en categoría ${shelf.category} (${shelf.location_area}, ${shelf.levels} niveles).`,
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
  const { code, name, category, location_area, levels, notes } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre del estante son obligatorios.' });
  }
  const levelsNum = Number(levels ?? existing.niveles);
  if (!Number.isInteger(levelsNum) || levelsNum < 1 || levelsNum > 50) {
    return res.status(400).json({ error: 'La cantidad de niveles debe estar entre 1 y 50.' });
  }
  const categoryName = category !== undefined
    ? normalizeCategory(category)
    : normalizeCategory(existing.categoria_documental);
  try {
    db.prepare(
      'UPDATE estantes SET codigo = ?, nombre = ?, categoria_documental = ?, area_ubicacion = ?, niveles = ?, observaciones = ? WHERE id = ?'
    ).run(
      code.trim().toUpperCase(),
      name.trim(),
      categoryName,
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
    SELECT ${COLS.caja('cj.')}, e.codigo AS shelf_code, e.nombre AS shelf_name, e.categoria_documental AS shelf_category, e.area_ubicacion AS location_area,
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

// Árbol jerárquico agrupado por Categoría -> Estante -> Caja -> Carpetas -> Expedientes / Documentos (RF30)
router.get('/hierarchy', (_req, res) => {
  const shelves = db.prepare(`SELECT ${COLS.estante()} FROM estantes ORDER BY codigo ASC`).all();
  const boxes = db.prepare(`SELECT ${COLS.caja()} FROM cajas ORDER BY codigo ASC`).all();
  const folders = db.prepare(`
    SELECT ${COLS.carpeta('c.')}, d.nombre AS dependency_name, td.nombre AS document_type_name,
      COALESCE(NULLIF(c.categoria_contable, ''), cc.codigo, '') AS accounting_category_code
    FROM carpetas c
    JOIN dependencias d ON d.id = c.id_dependencia
    JOIN tipos_documentales td ON td.id = c.id_tipo_documento
    LEFT JOIN tipos_documentales cc ON cc.id = c.id_categoria_contable
    ORDER BY c.codigo ASC
  `).all();

  const expedientes = db.prepare(`
    SELECT ${COLS.expediente('ex.')}, d.nombre AS dependency_name, td.nombre AS document_type_name
    FROM expedientes ex
    JOIN dependencias d ON d.id = ex.id_dependencia
    JOIN tipos_documentales td ON td.id = ex.id_tipo_documento
    ORDER BY ex.codigo ASC
  `).all();

  const documents = db.prepare(`
    SELECT ${COLS.documentoRecibido('dr.')}, d.nombre AS dependency_name, td.nombre AS document_type_name
    FROM documentos_recibidos dr
    JOIN dependencias d ON d.id = dr.id_dependencia
    JOIN tipos_documentales td ON td.id = dr.id_tipo_documento
    WHERE dr.id_carpeta IS NOT NULL
    ORDER BY dr.fecha_recepcion DESC, dr.id DESC
  `).all();

  const linkedStudents = db.prepare(`
    SELECT ${COLS.estudiante('es.')},
      (SELECT COUNT(*) FROM pdfs_estudiantes pe WHERE pe.id_estudiante = es.id) AS pdf_count
    FROM estudiantes es
    WHERE es.id_carpeta IS NOT NULL
    ORDER BY es.nombre_completo ASC
  `).all();

  const pdfCountsByFolder = db.prepare(`
    SELECT COALESCE(pe.id_carpeta, es.id_carpeta) AS folder_id, COUNT(*) AS c
    FROM pdfs_estudiantes pe
    JOIN estudiantes es ON es.id = pe.id_estudiante
    WHERE COALESCE(pe.id_carpeta, es.id_carpeta) IS NOT NULL
    GROUP BY COALESCE(pe.id_carpeta, es.id_carpeta)
  `).all();

  const pdfCountMap = new Map();
  for (const row of pdfCountsByFolder) {
    pdfCountMap.set(Number(row.folder_id), Number(row.c) || 0);
  }

  const studentsByFolder = new Map();
  for (const st of linkedStudents) {
    if (!studentsByFolder.has(st.folder_id)) studentsByFolder.set(st.folder_id, []);
    studentsByFolder.get(st.folder_id).push(st);
  }

  const expsByFolder = new Map();
  for (const ex of expedientes) {
    if (!expsByFolder.has(ex.folder_id)) expsByFolder.set(ex.folder_id, []);
    expsByFolder.get(ex.folder_id).push(ex);
  }

  const docsByFolder = new Map();
  for (const doc of documents) {
    if (!docsByFolder.has(doc.folder_id)) docsByFolder.set(doc.folder_id, []);
    docsByFolder.get(doc.folder_id).push(doc);
  }

  const foldersByBox = new Map();
  for (const f of folders) {
    const folderExps = expsByFolder.get(f.id) || [];
    const folderDocs = docsByFolder.get(f.id) || [];
    const folderStudents = studentsByFolder.get(f.id) || [];
    const folderPdfCount = pdfCountMap.get(f.id) || 0;
    const enrichedFolder = {
      ...f,
      expediente_count: folderExps.length,
      document_count: folderDocs.length,
      pdf_count: folderPdfCount,
      students: folderStudents,
      expedientes: folderExps,
      documents: folderDocs
    };
    if (!foldersByBox.has(f.box_id)) foldersByBox.set(f.box_id, []);
    foldersByBox.get(f.box_id).push(enrichedFolder);
  }

  const boxesByShelf = new Map();
  for (const b of boxes) {
    const boxFolders = foldersByBox.get(b.id) || [];
    const expedienteCount = boxFolders.reduce((sum, f) => sum + f.expediente_count, 0);
    const documentCount = boxFolders.reduce((sum, f) => sum + f.document_count, 0);
    const enrichedBox = {
      ...b,
      folder_count: boxFolders.length,
      expediente_count: expedienteCount,
      document_count: documentCount,
      folders: boxFolders
    };
    if (!boxesByShelf.has(b.shelf_id)) boxesByShelf.set(b.shelf_id, []);
    boxesByShelf.get(b.shelf_id).push(enrichedBox);
  }

  const tree = shelves.map((s) => {
    const shelfBoxes = boxesByShelf.get(s.id) || [];
    const folderCount = shelfBoxes.reduce((sum, b) => sum + b.folder_count, 0);
    const expedienteCount = shelfBoxes.reduce((sum, b) => sum + b.expediente_count, 0);
    const documentCount = shelfBoxes.reduce((sum, b) => sum + b.document_count, 0);
    return {
      ...s,
      category: normalizeCategory(s.category),
      box_count: shelfBoxes.length,
      folder_count: folderCount,
      expediente_count: expedienteCount,
      document_count: documentCount,
      boxes: shelfBoxes
    };
  });

  // Agrupar estantes existentes por categoría documental (sin crear categorías ficticias vacías)
  const categoryMap = new Map();
  for (const shelf of tree) {
    const catName = shelf.category;
    if (!categoryMap.has(catName)) {
      categoryMap.set(catName, {
        name: catName,
        description: CATEGORY_DESCRIPTIONS[catName] || `Estantes, cajas y carpetas pertenecientes a la categoría ${catName}.`,
        shelf_count: 0,
        box_count: 0,
        folder_count: 0,
        expediente_count: 0,
        document_count: 0,
        shelves: []
      });
    }
    const entry = categoryMap.get(catName);
    entry.shelves.push(shelf);
    entry.shelf_count += 1;
    entry.box_count += shelf.box_count;
    entry.folder_count += shelf.folder_count;
    entry.expediente_count += shelf.expediente_count;
    entry.document_count += shelf.document_count;
  }

  const categories = Array.from(categoryMap.values()).sort((a, b) => {
    if (a.name === 'General' && b.name !== 'General') return 1;
    if (b.name === 'General' && a.name !== 'General') return -1;
    return a.name.localeCompare(b.name, 'es');
  });

  const availableSet = new Set(DOCUMENTAL_CATEGORIES);
  for (const cat of categories) availableSet.add(cat.name);

  res.json({
    tree,
    categories,
    available_categories: Array.from(availableSet)
  });
});

export default router;
