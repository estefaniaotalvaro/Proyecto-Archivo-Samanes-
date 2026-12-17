import { Router } from 'express';
import { COLS, db, formatDbError, logMovement } from '../../baseDatos.js';
import { requireAuth, requirePermission } from '../../autenticacion.js';
import { PERMISOS } from '../../permisos.js';

const router = Router();
router.use(requireAuth, requirePermission(PERMISOS.HISTORICOS_GESTIONAR));

// RF19, RF23, RF26: Historial de movimientos y trazabilidad documental (Módulo Históricos)
router.get('/movements', (req, res) => {
  const { q = '', movement_type = '', entity_type = '', dependency_id = '', from_date = '', to_date = '', limit = '200' } = req.query;
  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push('(m.codigo_entidad LIKE ? OR m.titulo_entidad LIKE ? OR m.nombre_responsable LIKE ? OR m.detalles LIKE ? OR m.nombre_usuario LIKE ? OR m.tipo_nota LIKE ?)');
    params.push(like, like, like, like, like, like);
  }
  if (movement_type) { where.push('m.tipo_movimiento = ?'); params.push(movement_type); }
  if (entity_type) { where.push('m.tipo_entidad = ?'); params.push(entity_type); }
  if (dependency_id) { where.push('m.id_dependencia = ?'); params.push(Number(dependency_id)); }
  if (from_date) { where.push('m.fecha_movimiento >= ?'); params.push(from_date); }
  if (to_date) { where.push('m.fecha_movimiento <= ?'); params.push(to_date); }

  const maxLimit = Math.min(1000, Math.max(10, Number(limit) || 200));
  const movements = db.prepare(`
    SELECT ${COLS.movimiento('m.')}, d.nombre AS dependency_name, COALESCE(u.nombre_completo, m.nombre_usuario) AS user_name
    FROM movimientos m
    LEFT JOIN dependencias d ON d.id = m.id_dependencia
    LEFT JOIN usuarios u ON u.id = m.id_usuario
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY m.fecha_movimiento DESC, m.id DESC
    LIMIT ${maxLimit}
  `).all(...params);

  res.json({ movements });
});

// RF21: Consultar registros históricos del fondo histórico
router.get('/', (req, res) => {
  const { q = '', dependency_id = '', document_type_id = '', period_year = '', conservation_status = '' } = req.query;
  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push(`(
      rh.codigo LIKE ? OR rh.titulo LIKE ? OR rh.nombre_persona LIKE ? OR rh.identificacion_persona LIKE ?
      OR rh.descripcion LIKE ? OR rh.observaciones LIKE ?
    )`);
    params.push(like, like, like, like, like, like);
  }
  if (dependency_id) { where.push('rh.id_dependencia = ?'); params.push(Number(dependency_id)); }
  if (document_type_id) { where.push('rh.id_tipo_documento = ?'); params.push(Number(document_type_id)); }
  if (period_year.trim()) { where.push('rh.periodo_anio LIKE ?'); params.push(`%${period_year.trim()}%`); }
  if (conservation_status) { where.push('rh.estado_conservacion = ?'); params.push(conservation_status); }

  const sql = `
    SELECT ${COLS.registroHistorico('rh.')},
      d.nombre AS dependency_name,
      td.nombre AS document_type_name,
      c.codigo AS folder_code, c.nombre AS folder_name,
      COALESCE(ccj.codigo, cj.codigo) AS box_code,
      COALESCE(ce.codigo, cje.codigo, e.codigo) AS shelf_code,
      COALESCE(ce.area_ubicacion, cje.area_ubicacion, e.area_ubicacion) AS location_area
    FROM registros_historicos rh
    JOIN dependencias d ON d.id = rh.id_dependencia
    JOIN tipos_documentales td ON td.id = rh.id_tipo_documento
    LEFT JOIN carpetas c ON c.id = rh.id_carpeta
    LEFT JOIN cajas ccj ON ccj.id = c.id_caja
    LEFT JOIN estantes ce ON ce.id = ccj.id_estante
    LEFT JOIN cajas cj ON cj.id = rh.id_caja
    LEFT JOIN estantes cje ON cje.id = cj.id_estante
    LEFT JOIN estantes e ON e.id = rh.id_estante
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY rh.periodo_anio DESC, rh.id DESC
  `;
  res.json({ records: db.prepare(sql).all(...params) });
});

// RF22: Registrar los históricos
router.post('/', (req, res) => {
  const {
    code,
    title,
    period_year = '',
    record_date = '',
    dependency_id,
    document_type_id,
    person_name = '',
    person_identification = '',
    folder_id = null,
    shelf_id = null,
    box_id = null,
    conservation_status = 'Bueno',
    description = '',
    observations = ''
  } = req.body || {};

  if (!code?.trim() || !title?.trim() || !dependency_id || !document_type_id) {
    return res.status(400).json({ error: 'Código, título, dependencia y tipo documental son obligatorios.' });
  }

  const normFolderId = folder_id ? Number(folder_id) : null;
  const normBoxId = normFolderId ? null : (box_id ? Number(box_id) : null);
  const normShelfId = (normFolderId || normBoxId) ? null : (shelf_id ? Number(shelf_id) : null);

  try {
    const r = db.prepare(`
      INSERT INTO registros_historicos (
        codigo, titulo, periodo_anio, fecha_registro, id_dependencia, id_tipo_documento,
        nombre_persona, identificacion_persona, id_carpeta, id_caja, id_estante,
        estado_conservacion, descripcion, observaciones, creado_por
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      code.trim().toUpperCase(),
      title.trim(),
      String(period_year).trim(),
      record_date,
      Number(dependency_id),
      Number(document_type_id),
      person_name.trim(),
      person_identification.trim(),
      normFolderId,
      normBoxId,
      normShelfId,
      conservation_status,
      description.trim(),
      observations.trim(),
      req.user.full_name
    );

    const created = db.prepare(`SELECT ${COLS.registroHistorico()} FROM registros_historicos WHERE id = ?`).get(r.lastInsertRowid);
    logMovement({
      movement_type: 'Registro Histórico',
      entity_type: 'historical',
      entity_id: created.id,
      entity_code: created.code,
      entity_title: created.title,
      dependency_id: created.dependency_id,
      user_id: req.user.id,
      responsible_name: person_name.trim(),
      details: `Registro histórico incorporado (Periodo: ${created.period_year || 'N/D'}, Conservación: ${created.conservation_status}).`,
      user_name: req.user.full_name
    });

    res.status(201).json({ record: created });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM registros_historicos WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Registro histórico no encontrado.' });

  const {
    code, title, period_year, record_date, dependency_id, document_type_id,
    person_name, person_identification, folder_id, shelf_id, box_id,
    conservation_status, description, observations
  } = req.body || {};

  if (!code?.trim() || !title?.trim() || !dependency_id || !document_type_id) {
    return res.status(400).json({ error: 'Complete todos los campos obligatorios.' });
  }

  const normFolderId = folder_id ? Number(folder_id) : null;
  const normBoxId = normFolderId ? null : (box_id ? Number(box_id) : null);
  const normShelfId = (normFolderId || normBoxId) ? null : (shelf_id ? Number(shelf_id) : null);

  try {
    db.prepare(`
      UPDATE registros_historicos SET
        codigo = ?, titulo = ?, periodo_anio = ?, fecha_registro = ?, id_dependencia = ?, id_tipo_documento = ?,
        nombre_persona = ?, identificacion_persona = ?, id_carpeta = ?, id_caja = ?, id_estante = ?,
        estado_conservacion = ?, descripcion = ?, observaciones = ?, fecha_actualizacion = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      code.trim().toUpperCase(),
      title.trim(),
      String(period_year ?? existing.periodo_anio).trim(),
      record_date ?? existing.fecha_registro,
      Number(dependency_id),
      Number(document_type_id),
      (person_name ?? existing.nombre_persona).trim(),
      (person_identification ?? existing.identificacion_persona).trim(),
      normFolderId,
      normBoxId,
      normShelfId,
      conservation_status || existing.estado_conservacion,
      (description ?? existing.descripcion).trim(),
      (observations ?? existing.observaciones).trim(),
      id
    );
    res.json({ record: db.prepare(`SELECT ${COLS.registroHistorico()} FROM registros_historicos WHERE id = ?`).get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM registros_historicos WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

export default router;
