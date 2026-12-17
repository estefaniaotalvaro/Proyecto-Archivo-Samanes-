import { Router } from 'express';
import { COLS, db, formatDbError, generateConsecutive, logMovement, resolveAccountingCategory } from '../../baseDatos.js';
import { requireAuth, requirePermission } from '../../autenticacion.js';
import { PERMISOS } from '../../permisos.js';

const router = Router();
router.use(requireAuth, requirePermission(PERMISOS.DOCUMENTAL_GESTIONAR));

router.get('/next-consecutive', (_req, res) => {
  res.json({ consecutive: generateConsecutive('documentos_recibidos', 'ENT') });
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
      dr.consecutivo LIKE ? OR dr.titulo LIKE ? OR dr.entregado_por LIKE ?
      OR dr.recibido_por LIKE ? OR dr.nombre_persona LIKE ? OR dr.identificacion_persona LIKE ?
      OR dr.observaciones LIKE ? OR dr.categoria_contable LIKE ?
    )`);
    params.push(like, like, like, like, like, like, like, like);
  }
  if (dependency_id) { where.push('dr.id_dependencia = ?'); params.push(Number(dependency_id)); }
  if (document_type_id) { where.push('dr.id_tipo_documento = ?'); params.push(Number(document_type_id)); }
  if (classification_group) { where.push('dr.grupo_clasificacion = ?'); params.push(classification_group); }
  if (exclude_classification) {
    const excluded = String(exclude_classification).split(',').map((s) => s.trim()).filter(Boolean);
    if (excluded.length) {
      where.push(`dr.grupo_clasificacion NOT IN (${excluded.map(() => '?').join(', ')})`);
      params.push(...excluded);
    }
  }
  if (classification_sub) { where.push('dr.subclasificacion = ?'); params.push(classification_sub); }
  if (accounting_category.trim()) {
    where.push("(COALESCE(NULLIF(dr.categoria_contable, ''), cc.codigo, '') LIKE ?)");
    params.push(`%${accounting_category.trim()}%`);
  }
  if (accounting_category_id) { where.push('dr.id_categoria_contable = ?'); params.push(Number(accounting_category_id)); }
  if (status) { where.push('dr.estado = ?'); params.push(status); }
  if (from_date) { where.push('dr.fecha_recepcion >= ?'); params.push(from_date); }
  if (to_date) { where.push('dr.fecha_recepcion <= ?'); params.push(to_date); }

  const sql = `
    SELECT ${COLS.documentoRecibido('dr.')},
      d.nombre AS dependency_name,
      td.nombre AS document_type_name,
      COALESCE(NULLIF(dr.categoria_contable, ''), cc.codigo, '') AS accounting_category_code,
      COALESCE(cc.nombre, NULLIF(dr.categoria_contable, ''), '') AS accounting_category_name,
      c.codigo AS folder_code, c.nombre AS folder_name,
      cj.codigo AS box_code, e.codigo AS shelf_code,
      (
        (SELECT COUNT(*) FROM movimientos m WHERE m.tipo_entidad = 'received_document' AND m.id_entidad = dr.id AND m.tipo_nota != '')
        + CASE WHEN TRIM(dr.observaciones) != '' THEN 1 ELSE 0 END
      ) AS notes_count
    FROM documentos_recibidos dr
    JOIN dependencias d ON d.id = dr.id_dependencia
    JOIN tipos_documentales td ON td.id = dr.id_tipo_documento
    LEFT JOIN tipos_documentales cc ON cc.id = dr.id_categoria_contable
    LEFT JOIN carpetas c ON c.id = dr.id_carpeta
    LEFT JOIN cajas cj ON cj.id = c.id_caja
    LEFT JOIN estantes e ON e.id = cj.id_estante
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY dr.fecha_recepcion DESC, dr.id DESC
  `;
  res.json({ documents: db.prepare(sql).all(...params) });
});

router.get('/:id/notes', (req, res) => {
  const id = Number(req.params.id);
  const doc = db.prepare(
    'SELECT id, observaciones, estado, creado_por, recibido_por, fecha_creacion FROM documentos_recibidos WHERE id = ?'
  ).get(id);
  const notes = db.prepare(`
    SELECT m.id, m.tipo_entidad AS entity_type, m.id_entidad AS entity_id, m.tipo_nota AS note_type,
      m.detalles AS description,
      COALESCE(u.nombre_completo, m.nombre_usuario) AS created_by,
      m.fecha_creacion AS created_at
    FROM movimientos m
    LEFT JOIN usuarios u ON u.id = m.id_usuario
    WHERE m.tipo_entidad = 'received_document' AND m.id_entidad = ? AND m.tipo_nota != ''
    ORDER BY m.id DESC
  `).all(id);

  if (doc && doc.observaciones && doc.observaciones.trim()) {
    notes.push({
      id: 0,
      entity_type: 'received_document',
      entity_id: id,
      note_type: doc.estado === 'Con novedad' ? 'Novedad' : 'Observación',
      description: doc.observaciones.trim(),
      created_by: doc.creado_por || doc.recibido_por || '',
      created_at: doc.fecha_creacion
    });
  }
  res.json({ notes });
});

// RF06: Registrar observaciones o novedades (almacenadas en movimientos unificado)
router.post('/:id/notes', (req, res) => {
  const id = Number(req.params.id);
  const doc = db.prepare('SELECT * FROM documentos_recibidos WHERE id = ?').get(id);
  if (!doc) return res.status(404).json({ error: 'Documento no encontrado.' });
  const { note_type = 'Novedad', description = '', mark_with_novelty = false } = req.body || {};
  if (!description.trim()) {
    return res.status(400).json({ error: 'La descripción de la observación o novedad es obligatoria.' });
  }
  const validTypes = ['Observación', 'Novedad', 'Incidente', 'Actualización'];
  const finalNoteType = validTypes.includes(note_type) ? note_type : 'Novedad';

  if (mark_with_novelty || finalNoteType === 'Novedad' || finalNoteType === 'Incidente') {
    db.prepare("UPDATE documentos_recibidos SET estado = 'Con novedad', fecha_actualizacion = datetime('now', 'localtime') WHERE id = ?").run(id);
  }

  const movId = logMovement({
    movement_type: 'Novedad',
    note_type: finalNoteType,
    entity_type: 'received_document',
    entity_id: id,
    entity_code: doc.consecutivo,
    entity_title: doc.titulo,
    dependency_id: doc.id_dependencia,
    user_id: req.user.id,
    responsible_name: doc.entregado_por,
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
    : generateConsecutive('documentos_recibidos', 'ENT');
  if (db.prepare('SELECT id FROM documentos_recibidos WHERE LOWER(consecutivo) = LOWER(?)').get(finalConsecutive)) {
    return res.status(400).json({ error: `Ya existe un documento recibido con el consecutivo "${finalConsecutive}".` });
  }
  const finalReceivedBy = received_by?.trim() || req.user.full_name;
  const qty = Math.max(1, Number(quantity) || 1);

  const resolvedCat = classification_group === 'Contabilidad'
    ? resolveAccountingCategory(accounting_category, accounting_category_id)
    : { categoria_contable: '', id_categoria_contable: null };

  try {
    const r = db.prepare(`
      INSERT INTO documentos_recibidos (
        consecutivo, fecha_recepcion, fecha_entrega, id_dependencia, id_tipo_documento,
        grupo_clasificacion, subclasificacion, categoria_contable, id_categoria_contable,
        titulo, nombre_persona, identificacion_persona, entregado_por, recibido_por,
        cantidad, id_carpeta, estado, observaciones, creado_por
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      finalConsecutive,
      received_date,
      delivery_date || received_date,
      Number(dependency_id),
      Number(document_type_id),
      classification_group,
      classification_sub || '',
      resolvedCat.categoria_contable,
      resolvedCat.id_categoria_contable,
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

    const created = db.prepare(`SELECT ${COLS.documentoRecibido()} FROM documentos_recibidos WHERE id = ?`).get(r.lastInsertRowid);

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
  const existing = db.prepare('SELECT * FROM documentos_recibidos WHERE id = ?').get(id);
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

  const nextGroup = classification_group ?? existing.grupo_clasificacion;
  const resolvedCat = nextGroup === 'Contabilidad'
    ? (accounting_category !== undefined
        ? resolveAccountingCategory(accounting_category, null)
        : resolveAccountingCategory(existing.categoria_contable, accounting_category_id ?? existing.id_categoria_contable))
    : { categoria_contable: '', id_categoria_contable: null };

  try {
    db.prepare(`
      UPDATE documentos_recibidos SET
        consecutivo = ?, fecha_recepcion = ?, fecha_entrega = ?, id_dependencia = ?, id_tipo_documento = ?,
        grupo_clasificacion = ?, subclasificacion = ?, categoria_contable = ?, id_categoria_contable = ?,
        titulo = ?, nombre_persona = ?, identificacion_persona = ?, entregado_por = ?, recibido_por = ?,
        cantidad = ?, id_carpeta = ?, estado = ?, observaciones = ?, fecha_actualizacion = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      (consecutive || existing.consecutivo).trim().toUpperCase(),
      received_date,
      delivery_date ?? existing.fecha_entrega,
      Number(dependency_id),
      Number(document_type_id),
      nextGroup,
      classification_sub ?? existing.subclasificacion,
      resolvedCat.categoria_contable,
      resolvedCat.id_categoria_contable,
      title.trim(),
      (person_name ?? existing.nombre_persona).trim(),
      (person_identification ?? existing.identificacion_persona).trim(),
      delivered_by.trim(),
      (received_by || existing.recibido_por).trim(),
      Math.max(1, Number(quantity) || 1),
      folder_id ? Number(folder_id) : null,
      status || existing.estado,
      (observations ?? existing.observaciones).trim(),
      id
    );
    res.json({ document: db.prepare(`SELECT ${COLS.documentoRecibido()} FROM documentos_recibidos WHERE id = ?`).get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM documentos_recibidos WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

export default router;
