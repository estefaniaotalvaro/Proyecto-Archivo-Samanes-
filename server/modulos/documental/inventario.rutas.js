import { Router } from 'express';
import { COLS, db, formatDbError, logMovement, resolveAccountingCategory } from '../../baseDatos.js';
import { requireAuth, requirePermission } from '../../autenticacion.js';
import { PERMISOS } from '../../permisos.js';

const router = Router();
router.use(requireAuth, requirePermission(PERMISOS.DOCUMENTAL_GESTIONAR));

// Listar Carpetas (RF07, RF08, RF10, RF11, RF12, RF13, RF29, RF30)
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
    where.push('(c.codigo LIKE ? OR c.nombre LIKE ? OR c.observaciones LIKE ? OR c.categoria_contable LIKE ? OR cj.codigo LIKE ? OR e.codigo LIKE ?)');
    params.push(like, like, like, like, like, like);
  }
  if (dependency_id) { where.push('c.id_dependencia = ?'); params.push(Number(dependency_id)); }
  if (document_type_id) { where.push('c.id_tipo_documento = ?'); params.push(Number(document_type_id)); }
  if (classification_group) { where.push('c.grupo_clasificacion = ?'); params.push(classification_group); }
  if (exclude_classification) {
    const excluded = String(exclude_classification).split(',').map((s) => s.trim()).filter(Boolean);
    if (excluded.length) {
      where.push(`c.grupo_clasificacion NOT IN (${excluded.map(() => '?').join(', ')})`);
      params.push(...excluded);
    }
  }
  if (classification_sub) { where.push('c.subclasificacion = ?'); params.push(classification_sub); }
  if (accounting_category.trim()) {
    where.push("(COALESCE(NULLIF(c.categoria_contable, ''), cc.codigo, '') LIKE ?)");
    params.push(`%${accounting_category.trim()}%`);
  }
  if (accounting_category_id) { where.push('c.id_categoria_contable = ?'); params.push(Number(accounting_category_id)); }
  if (shelf_id) { where.push('e.id = ?'); params.push(Number(shelf_id)); }
  if (box_id) { where.push('c.id_caja = ?'); params.push(Number(box_id)); }
  if (status) { where.push('c.estado = ?'); params.push(status); }

  const sql = `
    SELECT ${COLS.carpeta('c.')},
      cj.codigo AS box_code, cj.etiqueta_nivel AS level_label, cj.maximo_carpetas AS max_folders,
      e.id AS shelf_id, e.codigo AS shelf_code, e.nombre AS shelf_name, e.area_ubicacion AS location_area,
      d.nombre AS dependency_name,
      td.nombre AS document_type_name,
      COALESCE(NULLIF(c.categoria_contable, ''), cc.codigo, '') AS accounting_category_code,
      COALESCE(cc.nombre, NULLIF(c.categoria_contable, ''), '') AS accounting_category_name,
      (SELECT COUNT(*) FROM expedientes ex WHERE ex.id_carpeta = c.id) AS expediente_count
    FROM carpetas c
    JOIN cajas cj ON cj.id = c.id_caja
    JOIN estantes e ON e.id = cj.id_estante
    JOIN dependencias d ON d.id = c.id_dependencia
    JOIN tipos_documentales td ON td.id = c.id_tipo_documento
    LEFT JOIN tipos_documentales cc ON cc.id = c.id_categoria_contable
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY c.id DESC
  `;

  res.json({ folders: db.prepare(sql).all(...params) });
});

// Detalles de carpeta y expediente digital completo (RF13)
router.get('/folders/:id', (req, res) => {
  const id = Number(req.params.id);
  const folder = db.prepare(`
    SELECT ${COLS.carpeta('c.')},
      cj.codigo AS box_code, cj.etiqueta_nivel AS level_label, cj.maximo_carpetas AS max_folders, cj.descripcion AS box_description,
      e.id AS shelf_id, e.codigo AS shelf_code, e.nombre AS shelf_name, e.categoria_documental AS shelf_category, e.area_ubicacion AS location_area,
      d.nombre AS dependency_name,
      td.nombre AS document_type_name,
      COALESCE(NULLIF(c.categoria_contable, ''), cc.codigo, '') AS accounting_category_code,
      COALESCE(cc.nombre, NULLIF(c.categoria_contable, ''), '') AS accounting_category_name
    FROM carpetas c
    JOIN cajas cj ON cj.id = c.id_caja
    JOIN estantes e ON e.id = cj.id_estante
    JOIN dependencias d ON d.id = c.id_dependencia
    JOIN tipos_documentales td ON td.id = c.id_tipo_documento
    LEFT JOIN tipos_documentales cc ON cc.id = c.id_categoria_contable
    WHERE c.id = ?
  `).get(id);

  if (!folder) return res.status(404).json({ error: 'Carpeta no encontrada.' });

  const students = db.prepare(`
    SELECT ${COLS.estudiante('es.')}
    FROM estudiantes es
    WHERE es.id_carpeta = ?
    ORDER BY es.nombre_completo ASC
  `).all(id);

  const studentPdfs = db.prepare(`
    SELECT ${COLS.pdfEstudiante('pe.')},
      es.nombre_completo AS student_name,
      es.identificacion AS student_identification,
      es.grado AS student_grade
    FROM pdfs_estudiantes pe
    JOIN estudiantes es ON es.id = pe.id_estudiante
    WHERE pe.id_carpeta = ? OR es.id_carpeta = ?
    ORDER BY pe.id DESC
  `).all(id, id);

  const documents = db.prepare(`
    SELECT ${COLS.documentoRecibido('dr.')}, d.nombre AS dependency_name, td.nombre AS document_type_name
    FROM documentos_recibidos dr
    JOIN dependencias d ON d.id = dr.id_dependencia
    JOIN tipos_documentales td ON td.id = dr.id_tipo_documento
    WHERE dr.id_carpeta = ?
    ORDER BY dr.fecha_recepcion DESC, dr.id DESC
  `).all(id);

  const expedientes = db.prepare(`
    SELECT ${COLS.expediente('ex.')}, d.nombre AS dependency_name, td.nombre AS document_type_name
    FROM expedientes ex
    JOIN dependencias d ON d.id = ex.id_dependencia
    JOIN tipos_documentales td ON td.id = ex.id_tipo_documento
    WHERE ex.id_carpeta = ?
    ORDER BY ex.codigo ASC
  `).all(id);

  const notes = db.prepare(`
    SELECT m.id, m.tipo_entidad AS entity_type, m.id_entidad AS entity_id, m.tipo_nota AS note_type,
      m.detalles AS description,
      COALESCE(u.nombre_completo, m.nombre_usuario) AS created_by,
      m.fecha_creacion AS created_at
    FROM movimientos m
    LEFT JOIN usuarios u ON u.id = m.id_usuario
    WHERE m.tipo_entidad = 'folder' AND m.id_entidad = ? AND m.tipo_nota != ''
    ORDER BY m.id DESC
  `).all(id);

  const loanHistory = db.prepare(`
    SELECT p.id, p.consecutivo AS consecutive, p.fecha_solicitud AS request_date,
      p.fecha_entrega AS delivery_date, p.fecha_vencimiento AS due_date,
      p.fecha_devolucion AS return_date, p.estado AS status, p.motivo AS purpose,
      rp.nombre_completo AS borrower_name, rp.identificacion AS borrower_id
    FROM elementos_prestamo ep
    JOIN prestamos p ON p.id = ep.id_prestamo
    JOIN responsables_prestamo rp ON rp.id = p.id_responsable
    WHERE ep.id_carpeta = ?
    ORDER BY p.id DESC
  `).all(id);

  const movements = db.prepare(`
    SELECT ${COLS.movimiento('m.')}, COALESCE(u.nombre_completo, m.nombre_usuario) AS user_name
    FROM movimientos m
    LEFT JOIN usuarios u ON u.id = m.id_usuario
    WHERE m.tipo_entidad = 'folder' AND m.id_entidad = ?
    ORDER BY m.id DESC LIMIT 30
  `).all(id);

  res.json({ folder, students, studentPdfs, documents, expedientes, notes, loanHistory, movements });
});

// Crear Carpeta (RF08, RF11 validación de capacidad de caja)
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
  const cleanCode = code.trim().toUpperCase();
  if (db.prepare('SELECT id FROM carpetas WHERE LOWER(codigo) = LOWER(?)').get(cleanCode)) {
    return res.status(400).json({ error: `Ya existe una carpeta registrada con el código "${cleanCode}".` });
  }

  // RF11: Control de cantidades de carpetas por caja
  const box = db.prepare(
    'SELECT cj.*, e.codigo AS shelf_code FROM cajas cj JOIN estantes e ON e.id = cj.id_estante WHERE cj.id = ?'
  ).get(Number(box_id));
  if (!box) return res.status(400).json({ error: 'La caja seleccionada no existe.' });
  const currentInBox = db.prepare('SELECT COUNT(*) AS c FROM carpetas WHERE id_caja = ?').get(box.id).c;
  if (currentInBox >= box.maximo_carpetas) {
    return res.status(400).json({
      error: `La caja ${box.codigo} ya alcanzó su capacidad máxima (${currentInBox}/${box.maximo_carpetas} carpetas). Seleccione otra caja o amplíe su capacidad.`
    });
  }

  const resolvedCat = classification_group === 'Contabilidad'
    ? resolveAccountingCategory(accounting_category, accounting_category_id)
    : { categoria_contable: '', id_categoria_contable: null };

  try {
    const r = db.prepare(`
      INSERT INTO carpetas (
        codigo, nombre, id_caja, id_dependencia, id_tipo_documento,
        grupo_clasificacion, subclasificacion, categoria_contable, id_categoria_contable,
        anio, cantidad_folios, estado, observaciones, creado_por
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      code.trim().toUpperCase(),
      name.trim(),
      Number(box_id),
      Number(dependency_id),
      Number(document_type_id),
      classification_group,
      classification_sub || '',
      resolvedCat.categoria_contable,
      resolvedCat.id_categoria_contable,
      Number(year) || 2027,
      Math.max(0, Number(folios_count) || 0),
      status,
      notes.trim(),
      req.user.full_name
    );

    const created = db.prepare(`SELECT ${COLS.carpeta()} FROM carpetas WHERE id = ?`).get(r.lastInsertRowid);
    logMovement({
      movement_type: 'Ubicación',
      entity_type: 'folder',
      entity_id: created.id,
      entity_code: created.code,
      entity_title: created.name,
      dependency_id: created.dependency_id,
      user_id: req.user.id,
      details: `Carpeta registrada en Estante ${box.shelf_code} / Caja ${box.codigo}. Clasificación: ${classification_group}${classification_sub ? ' - ' + classification_sub : ''}.`,
      user_name: req.user.full_name
    });

    res.status(201).json({ folder: created });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Actualizar Carpeta
router.put('/folders/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM carpetas WHERE id = ?').get(id);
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
  if (nextBoxId !== existing.id_caja) {
    const box = db.prepare('SELECT * FROM cajas WHERE id = ?').get(nextBoxId);
    if (!box) return res.status(400).json({ error: 'La caja destino no existe.' });
    const currentInBox = db.prepare('SELECT COUNT(*) AS c FROM carpetas WHERE id_caja = ?').get(box.id).c;
    if (currentInBox >= box.maximo_carpetas) {
      return res.status(400).json({
        error: `La caja destino ${box.codigo} ya está llena (${currentInBox}/${box.maximo_carpetas} carpetas).`
      });
    }
  }

  const nextGroup = classification_group ?? existing.grupo_clasificacion;
  const resolvedCat = nextGroup === 'Contabilidad'
    ? (accounting_category !== undefined
        ? resolveAccountingCategory(accounting_category, null)
        : resolveAccountingCategory(existing.categoria_contable, accounting_category_id ?? existing.id_categoria_contable))
    : { categoria_contable: '', id_categoria_contable: null };

  try {
    db.prepare(`
      UPDATE carpetas SET
        codigo = ?, nombre = ?, id_caja = ?, id_dependencia = ?, id_tipo_documento = ?,
        grupo_clasificacion = ?, subclasificacion = ?, categoria_contable = ?, id_categoria_contable = ?,
        anio = ?, cantidad_folios = ?, estado = ?, observaciones = ?, fecha_actualizacion = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      code.trim().toUpperCase(),
      name.trim(),
      nextBoxId,
      Number(dependency_id),
      Number(document_type_id),
      nextGroup,
      classification_sub ?? existing.subclasificacion,
      resolvedCat.categoria_contable,
      resolvedCat.id_categoria_contable,
      Number(year) || existing.anio,
      Math.max(0, Number(folios_count) || 0),
      status || existing.estado,
      (notes ?? existing.observaciones).trim(),
      id
    );

    if (nextBoxId !== existing.id_caja) {
      const box = db.prepare('SELECT cj.codigo, e.codigo AS shelf_code FROM cajas cj JOIN estantes e ON e.id = cj.id_estante WHERE cj.id = ?').get(nextBoxId);
      logMovement({
        movement_type: 'Ubicación',
        entity_type: 'folder',
        entity_id: id,
        entity_code: code.trim().toUpperCase(),
        entity_title: name.trim(),
        dependency_id: Number(dependency_id),
        user_id: req.user.id,
        details: `Carpeta reubicada a Estante ${box.shelf_code} / Caja ${box.codigo}.`,
        user_name: req.user.full_name
      });
    }

    res.json({ folder: db.prepare(`SELECT ${COLS.carpeta()} FROM carpetas WHERE id = ?`).get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/folders/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM carpetas WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Agregar nota / novedad a una carpeta (RF06 — unificado en movimientos)
router.post('/folders/:id/notes', (req, res) => {
  const id = Number(req.params.id);
  const folder = db.prepare('SELECT * FROM carpetas WHERE id = ?').get(id);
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
    entity_code: folder.codigo,
    entity_title: folder.nombre,
    dependency_id: folder.id_dependencia,
    user_id: req.user.id,
    details: description.trim(),
    user_name: req.user.full_name
  });

  const note = db.prepare(`
    SELECT m.id, m.tipo_entidad AS entity_type, m.id_entidad AS entity_id, m.tipo_nota AS note_type,
      m.detalles AS description,
      COALESCE(u.nombre_completo, m.nombre_usuario) AS created_by,
      m.fecha_creacion AS created_at
    FROM movimientos m
    LEFT JOIN usuarios u ON u.id = m.id_usuario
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
    where.push('(ex.codigo LIKE ? OR ex.nombre LIKE ? OR ex.nombre_titular LIKE ? OR ex.identificacion_titular LIKE ? OR c.codigo LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (folder_id) { where.push('ex.id_carpeta = ?'); params.push(Number(folder_id)); }
  if (dependency_id) { where.push('ex.id_dependencia = ?'); params.push(Number(dependency_id)); }
  if (document_type_id) { where.push('ex.id_tipo_documento = ?'); params.push(Number(document_type_id)); }
  if (status) { where.push('ex.estado = ?'); params.push(status); }

  const sql = `
    SELECT ${COLS.expediente('ex.')},
      c.codigo AS folder_code, c.nombre AS folder_name,
      cj.codigo AS box_code, cj.etiqueta_nivel AS level_label,
      e.codigo AS shelf_code, e.nombre AS shelf_name, e.area_ubicacion AS location_area,
      d.nombre AS dependency_name,
      td.nombre AS document_type_name
    FROM expedientes ex
    JOIN carpetas c ON c.id = ex.id_carpeta
    JOIN cajas cj ON cj.id = c.id_caja
    JOIN estantes e ON e.id = cj.id_estante
    JOIN dependencias d ON d.id = ex.id_dependencia
    JOIN tipos_documentales td ON td.id = ex.id_tipo_documento
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ex.id DESC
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
  const cleanExpCode = code.trim().toUpperCase();
  if (db.prepare('SELECT id FROM expedientes WHERE LOWER(codigo) = LOWER(?)').get(cleanExpCode)) {
    return res.status(400).json({ error: `Ya existe un expediente registrado con el código "${cleanExpCode}".` });
  }

  try {
    const r = db.prepare(`
      INSERT INTO expedientes (
        codigo, nombre, id_carpeta, nombre_titular, identificacion_titular,
        id_dependencia, id_tipo_documento, fecha_documento, cantidad_folios, estado, observaciones, creado_por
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
    const created = db.prepare(`SELECT ${COLS.expediente()} FROM expedientes WHERE id = ?`).get(r.lastInsertRowid);
    const folder = db.prepare('SELECT codigo FROM carpetas WHERE id = ?').get(Number(folder_id));
    logMovement({
      movement_type: 'Ubicación',
      entity_type: 'expediente',
      entity_id: created.id,
      entity_code: created.code,
      entity_title: created.name,
      dependency_id: created.dependency_id,
      user_id: req.user.id,
      responsible_name: subject_name.trim(),
      details: `Expediente registrado en carpeta ${folder?.codigo || folder_id}.`,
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
        codigo = ?, nombre = ?, id_carpeta = ?, nombre_titular = ?, identificacion_titular = ?,
        id_dependencia = ?, id_tipo_documento = ?, fecha_documento = ?, cantidad_folios = ?,
        estado = ?, observaciones = ?, fecha_actualizacion = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      code.trim().toUpperCase(),
      name.trim(),
      Number(folder_id),
      (subject_name ?? existing.nombre_titular).trim(),
      (subject_id_number ?? existing.identificacion_titular).trim(),
      Number(dependency_id),
      Number(document_type_id),
      document_date ?? existing.fecha_documento,
      Math.max(0, Number(folios_count) || 0),
      status || existing.estado,
      (notes ?? existing.observaciones).trim(),
      id
    );
    res.json({ expediente: db.prepare(`SELECT ${COLS.expediente()} FROM expedientes WHERE id = ?`).get(id) });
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
