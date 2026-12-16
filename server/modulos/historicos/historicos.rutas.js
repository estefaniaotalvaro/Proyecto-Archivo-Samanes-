import { Router } from 'express';
import { db, formatDbError, logMovement } from '../../baseDatos.js';
import { requireAuth } from '../../autenticacion.js';

const router = Router();
router.use(requireAuth);

// RF19, RF23, RF26: Historial de movimientos y trazabilidad documental (Módulo Históricos)
router.get('/movements', (req, res) => {
  const { q = '', movement_type = '', entity_type = '', dependency_id = '', from_date = '', to_date = '', limit = '200' } = req.query;
  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push('(m.entity_code LIKE ? OR m.entity_title LIKE ? OR m.responsible_name LIKE ? OR m.details LIKE ? OR m.user_name LIKE ? OR m.note_type LIKE ?)');
    params.push(like, like, like, like, like, like);
  }
  if (movement_type) { where.push('m.movement_type = ?'); params.push(movement_type); }
  if (entity_type) { where.push('m.entity_type = ?'); params.push(entity_type); }
  if (dependency_id) { where.push('m.dependency_id = ?'); params.push(Number(dependency_id)); }
  if (from_date) { where.push('m.movement_date >= ?'); params.push(from_date); }
  if (to_date) { where.push('m.movement_date <= ?'); params.push(to_date); }

  const maxLimit = Math.min(1000, Math.max(10, Number(limit) || 200));
  const movements = db.prepare(`
    SELECT m.*, d.name AS dependency_name, COALESCE(u.full_name, m.user_name) AS user_name
    FROM movements m
    LEFT JOIN dependencies d ON d.id = m.dependency_id
    LEFT JOIN users u ON u.id = m.user_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY m.movement_date DESC, m.id DESC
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
      h.code LIKE ? OR h.title LIKE ? OR h.person_name LIKE ? OR h.person_identification LIKE ?
      OR h.description LIKE ? OR h.observations LIKE ?
    )`);
    params.push(like, like, like, like, like, like);
  }
  if (dependency_id) { where.push('h.dependency_id = ?'); params.push(Number(dependency_id)); }
  if (document_type_id) { where.push('h.document_type_id = ?'); params.push(Number(document_type_id)); }
  if (period_year.trim()) { where.push('h.period_year LIKE ?'); params.push(`%${period_year.trim()}%`); }
  if (conservation_status) { where.push('h.conservation_status = ?'); params.push(conservation_status); }

  const sql = `
    SELECT h.*,
      d.name AS dependency_name,
      dt.name AS document_type_name,
      f.code AS folder_code, f.name AS folder_name,
      COALESCE(fb.code, b.code) AS box_code,
      COALESCE(fs.code, bs.code, s.code) AS shelf_code,
      COALESCE(fs.location_area, bs.location_area, s.location_area) AS location_area
    FROM historical_records h
    JOIN dependencies d ON d.id = h.dependency_id
    JOIN document_types dt ON dt.id = h.document_type_id
    LEFT JOIN folders f ON f.id = h.folder_id
    LEFT JOIN boxes fb ON fb.id = f.box_id
    LEFT JOIN shelves fs ON fs.id = fb.shelf_id
    LEFT JOIN boxes b ON b.id = h.box_id
    LEFT JOIN shelves bs ON bs.id = b.shelf_id
    LEFT JOIN shelves s ON s.id = h.shelf_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY h.period_year DESC, h.id DESC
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
      INSERT INTO historical_records (
        code, title, period_year, record_date, dependency_id, document_type_id,
        person_name, person_identification, folder_id, box_id, shelf_id,
        conservation_status, description, observations, created_by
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

    const created = db.prepare('SELECT * FROM historical_records WHERE id = ?').get(r.lastInsertRowid);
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
  const existing = db.prepare('SELECT * FROM historical_records WHERE id = ?').get(id);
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
      UPDATE historical_records SET
        code = ?, title = ?, period_year = ?, record_date = ?, dependency_id = ?, document_type_id = ?,
        person_name = ?, person_identification = ?, folder_id = ?, box_id = ?, shelf_id = ?,
        conservation_status = ?, description = ?, observations = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      code.trim().toUpperCase(),
      title.trim(),
      String(period_year ?? existing.period_year).trim(),
      record_date ?? existing.record_date,
      Number(dependency_id),
      Number(document_type_id),
      (person_name ?? existing.person_name).trim(),
      (person_identification ?? existing.person_identification).trim(),
      normFolderId,
      normBoxId,
      normShelfId,
      conservation_status || existing.conservation_status,
      (description ?? existing.description).trim(),
      (observations ?? existing.observations).trim(),
      id
    );
    res.json({ record: db.prepare('SELECT * FROM historical_records WHERE id = ?').get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM historical_records WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

export default router;
