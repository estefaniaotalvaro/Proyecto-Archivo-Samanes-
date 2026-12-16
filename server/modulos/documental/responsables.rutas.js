import { Router } from 'express';
import { db, formatDbError } from '../../baseDatos.js';
import { requireAuth } from '../../autenticacion.js';

const router = Router();
router.use(requireAuth);

// RF05: Consultar información de los responsables del préstamo
router.get('/', (req, res) => {
  const { q = '', dependency_id = '', active = '' } = req.query;
  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push('(br.full_name LIKE ? OR br.identification LIKE ? OR br.role_position LIKE ? OR br.email LIKE ? OR br.phone LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (dependency_id) { where.push('br.dependency_id = ?'); params.push(Number(dependency_id)); }
  if (active === '1' || active === '0') { where.push('br.active = ?'); params.push(Number(active)); }

  const sql = `
    SELECT br.*, d.name AS dependency_name,
      (SELECT COUNT(*) FROM loans l WHERE l.borrower_id = br.id) AS total_loans,
      (SELECT COUNT(*) FROM loans l WHERE l.borrower_id = br.id AND l.status IN ('Solicitado', 'En préstamo')) AS active_loans
    FROM borrowers br
    LEFT JOIN dependencies d ON d.id = br.dependency_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY br.full_name ASC
  `;
  res.json({ borrowers: db.prepare(sql).all(...params) });
});

router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const borrower = db.prepare(`
    SELECT br.*, d.name AS dependency_name
    FROM borrowers br
    LEFT JOIN dependencies d ON d.id = br.dependency_id
    WHERE br.id = ?
  `).get(id);
  if (!borrower) return res.status(404).json({ error: 'Responsable no encontrado.' });

  const loans = db.prepare(`
    SELECT l.*,
      (SELECT COUNT(*) FROM loan_items li WHERE li.loan_id = l.id) AS items_count
    FROM loans l
    WHERE l.borrower_id = ?
    ORDER BY l.id DESC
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
      INSERT INTO borrowers (full_name, identification, role_position, dependency_id, phone, email, notes)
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
    res.status(201).json({ borrower: db.prepare('SELECT * FROM borrowers WHERE id = ?').get(r.lastInsertRowid) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM borrowers WHERE id = ?').get(id);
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
      UPDATE borrowers SET
        full_name = ?, identification = ?, role_position = ?, dependency_id = ?,
        phone = ?, email = ?, active = ?, notes = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      full_name.trim(),
      identification.trim(),
      (role_position ?? existing.role_position).trim(),
      dependency_id ? Number(dependency_id) : null,
      (phone ?? existing.phone).trim(),
      (email ?? existing.email).trim(),
      typeof active === 'boolean' ? (active ? 1 : 0) : existing.active,
      (notes ?? existing.notes).trim(),
      id
    );
    res.json({ borrower: db.prepare('SELECT * FROM borrowers WHERE id = ?').get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM borrowers WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

export default router;
