import { Router } from 'express';
import {
  ACCOUNTING_SUBGROUPS_RF07,
  CLASSIFICATION_GROUPS,
  GRADES_RF07,
  db,
  formatDbError
} from '../../baseDatos.js';
import { requireAuth } from '../../autenticacion.js';

const router = Router();
router.use(requireAuth);

router.get('/all', (_req, res) => {
  const dependencies = db.prepare('SELECT * FROM dependencies ORDER BY name ASC').all();
  const document_types = db.prepare("SELECT * FROM document_types WHERE category_type = 'general' ORDER BY name ASC").all();
  const accounting_categories = db.prepare("SELECT * FROM document_types WHERE category_type = 'accounting' ORDER BY code ASC").all();
  const accounting_units = db.prepare('SELECT * FROM accounting_units WHERE active = 1 ORDER BY id ASC').all();
  res.json({
    dependencies,
    document_types,
    accounting_categories,
    accounting_units,
    classifications: {
      groups: CLASSIFICATION_GROUPS,
      accounting_subgroups: accounting_units.length ? accounting_units.map((u) => u.name) : ACCOUNTING_SUBGROUPS_RF07,
      grades: GRADES_RF07
    }
  });
});

// Dependencies CRUD (RF10)
router.post('/dependencies', (req, res) => {
  const { code, name, description = '' } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre de la dependencia son obligatorios.' });
  }
  try {
    const r = db.prepare('INSERT INTO dependencies (code, name, description) VALUES (?, ?, ?)').run(
      code.trim().toUpperCase(),
      name.trim(),
      description.trim()
    );
    res.status(201).json({ item: db.prepare('SELECT * FROM dependencies WHERE id = ?').get(r.lastInsertRowid) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/dependencies/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM dependencies WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Dependencia no encontrada.' });
  const { code, name, description, active } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre son obligatorios.' });
  }
  try {
    db.prepare('UPDATE dependencies SET code = ?, name = ?, description = ?, active = ? WHERE id = ?').run(
      code.trim().toUpperCase(),
      name.trim(),
      (description ?? existing.description).trim(),
      typeof active === 'boolean' ? (active ? 1 : 0) : existing.active,
      id
    );
    res.json({ item: db.prepare('SELECT * FROM dependencies WHERE id = ?').get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/dependencies/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM dependencies WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Document Types CRUD (RF10)
router.post('/document-types', (req, res) => {
  const { code, name, description = '' } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre del tipo documental son obligatorios.' });
  }
  try {
    const r = db.prepare(
      "INSERT INTO document_types (code, name, category_type, description) VALUES (?, ?, 'general', ?)"
    ).run(
      code.trim().toUpperCase(),
      name.trim(),
      description.trim()
    );
    res.status(201).json({ item: db.prepare('SELECT * FROM document_types WHERE id = ?').get(r.lastInsertRowid) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/document-types/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM document_types WHERE id = ? AND category_type = 'general'").get(id);
  if (!existing) return res.status(404).json({ error: 'Tipo documental no encontrado.' });
  const { code, name, description, active } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre son obligatorios.' });
  }
  try {
    db.prepare("UPDATE document_types SET code = ?, name = ?, description = ?, active = ? WHERE id = ? AND category_type = 'general'").run(
      code.trim().toUpperCase(),
      name.trim(),
      (description ?? existing.description).trim(),
      typeof active === 'boolean' ? (active ? 1 : 0) : existing.active,
      id
    );
    res.json({ item: db.prepare('SELECT * FROM document_types WHERE id = ?').get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/document-types/:id', (req, res) => {
  try {
    db.prepare("DELETE FROM document_types WHERE id = ? AND category_type = 'general'").run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Accounting Categories CRUD (RF29: RC1, RC2, FC1, etc. — unified in document_types)
router.post('/accounting-categories', (req, res) => {
  const { code, name, description = '' } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código (ej. RC1, FC1) y nombre son obligatorios.' });
  }
  try {
    const r = db.prepare(
      "INSERT INTO document_types (code, name, category_type, description) VALUES (?, ?, 'accounting', ?)"
    ).run(
      code.trim().toUpperCase(),
      name.trim(),
      description.trim()
    );
    res.status(201).json({ item: db.prepare('SELECT * FROM document_types WHERE id = ?').get(r.lastInsertRowid) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/accounting-categories/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM document_types WHERE id = ? AND category_type = 'accounting'").get(id);
  if (!existing) return res.status(404).json({ error: 'Categoría contable no encontrada.' });
  const { code, name, description, active } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre son obligatorios.' });
  }
  try {
    db.prepare("UPDATE document_types SET code = ?, name = ?, description = ?, active = ? WHERE id = ? AND category_type = 'accounting'").run(
      code.trim().toUpperCase(),
      name.trim(),
      (description ?? existing.description).trim(),
      typeof active === 'boolean' ? (active ? 1 : 0) : existing.active,
      id
    );
    res.json({ item: db.prepare('SELECT * FROM document_types WHERE id = ?').get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/accounting-categories/:id', (req, res) => {
  try {
    db.prepare("DELETE FROM document_types WHERE id = ? AND category_type = 'accounting'").run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

export default router;
