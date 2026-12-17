import { Router } from 'express';
import { COLS, db, formatDbError } from '../../baseDatos.js';
import { requireAuth, requirePermission } from '../../autenticacion.js';
import { PERMISOS } from '../../permisos.js';

const router = Router();
router.use(requireAuth, requirePermission(PERMISOS.PRESTAMOS_GESTIONAR));

// RF05: Consultar información de los responsables del préstamo
router.get('/', (req, res) => {
  const { q = '', dependency_id = '', active = '' } = req.query;
  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push('(rp.nombre_completo LIKE ? OR rp.identificacion LIKE ? OR rp.cargo LIKE ? OR rp.correo_electronico LIKE ? OR rp.telefono LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (dependency_id) { where.push('rp.id_dependencia = ?'); params.push(Number(dependency_id)); }
  if (active === '1' || active === '0') { where.push('rp.activo = ?'); params.push(Number(active)); }

  const sql = `
    SELECT ${COLS.responsable('rp.')}, d.nombre AS dependency_name,
      (SELECT COUNT(*) FROM prestamos p WHERE p.id_responsable = rp.id) AS total_loans,
      (SELECT COUNT(*) FROM prestamos p WHERE p.id_responsable = rp.id AND p.estado IN ('Solicitado', 'En préstamo')) AS active_loans
    FROM responsables_prestamo rp
    LEFT JOIN dependencias d ON d.id = rp.id_dependencia
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY rp.nombre_completo ASC
  `;
  res.json({ borrowers: db.prepare(sql).all(...params) });
});

router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const borrower = db.prepare(`
    SELECT ${COLS.responsable('rp.')}, d.nombre AS dependency_name
    FROM responsables_prestamo rp
    LEFT JOIN dependencias d ON d.id = rp.id_dependencia
    WHERE rp.id = ?
  `).get(id);
  if (!borrower) return res.status(404).json({ error: 'Responsable no encontrado.' });

  const loans = db.prepare(`
    SELECT ${COLS.prestamo('p.')},
      (SELECT COUNT(*) FROM elementos_prestamo ep WHERE ep.id_prestamo = p.id) AS items_count
    FROM prestamos p
    WHERE p.id_responsable = ?
    ORDER BY p.id DESC
  `).all(id);

  res.json({ borrower, loans });
});

// RF04: Registrar a los responsables del préstamo
router.post('/', (req, res) => {
  const {
    full_name,
    identification,
    role_position = '',
    dependency_id = null,
    phone = '',
    email = '',
    notes = ''
  } = req.body || {};

  if (!full_name?.trim() || !identification?.trim()) {
    return res.status(400).json({ error: 'Nombre completo y número de identificación son obligatorios.' });
  }
  if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ error: 'El correo electrónico ingresado no tiene un formato válido.' });
  }

  try {
    const r = db.prepare(`
      INSERT INTO responsables_prestamo (nombre_completo, identificacion, cargo, id_dependencia, telefono, correo_electronico, observaciones)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      full_name.trim(),
      identification.trim(),
      role_position.trim(),
      dependency_id ? Number(dependency_id) : null,
      phone.trim(),
      email.trim(),
      notes.trim()
    );
    res.status(201).json({ borrower: db.prepare(`SELECT ${COLS.responsable()} FROM responsables_prestamo WHERE id = ?`).get(r.lastInsertRowid) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM responsables_prestamo WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Responsable no encontrado.' });

  const { full_name, identification, role_position, dependency_id, phone, email, active, notes } = req.body || {};
  if (!full_name?.trim() || !identification?.trim()) {
    return res.status(400).json({ error: 'Nombre completo e identificación son obligatorios.' });
  }
  if (email && email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ error: 'El correo electrónico no es válido.' });
  }

  try {
    db.prepare(`
      UPDATE responsables_prestamo SET
        nombre_completo = ?, identificacion = ?, cargo = ?, id_dependencia = ?,
        telefono = ?, correo_electronico = ?, activo = ?, observaciones = ?, fecha_actualizacion = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      full_name.trim(),
      identification.trim(),
      (role_position ?? existing.cargo).trim(),
      dependency_id ? Number(dependency_id) : null,
      (phone ?? existing.telefono).trim(),
      (email ?? existing.correo_electronico).trim(),
      typeof active === 'boolean' ? (active ? 1 : 0) : existing.activo,
      (notes ?? existing.observaciones).trim(),
      id
    );
    res.json({ borrower: db.prepare(`SELECT ${COLS.responsable()} FROM responsables_prestamo WHERE id = ?`).get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM responsables_prestamo WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

export default router;
