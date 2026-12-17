import { Router } from 'express';
import {
  ACCOUNTING_SUBGROUPS_RF07,
  CLASSIFICATION_GROUPS,
  COLS,
  GRADES_RF07,
  db,
  formatDbError
} from '../../baseDatos.js';
import { requireAuth, requirePermission } from '../../autenticacion.js';
import { PERMISOS } from '../../permisos.js';

const router = Router();
router.use(requireAuth);
const canManageCatalogs = requirePermission(PERMISOS.DOCUMENTAL_GESTIONAR);

router.get('/all', (_req, res) => {
  const dependencies = db.prepare(`SELECT ${COLS.dependencia()} FROM dependencias ORDER BY nombre ASC`).all();
  const document_types = db.prepare(`SELECT ${COLS.tipoDocumental()} FROM tipos_documentales WHERE tipo_categoria = 'general' ORDER BY nombre ASC`).all();
  const accounting_categories = db.prepare(`SELECT ${COLS.tipoDocumental()} FROM tipos_documentales WHERE tipo_categoria = 'contable' ORDER BY codigo ASC`).all();
  const accounting_units = db.prepare(`SELECT ${COLS.unidadContable()} FROM unidades_contables WHERE activo = 1 ORDER BY id ASC`).all();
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

// Dependencias CRUD (RF10)
router.post('/dependencies', canManageCatalogs, (req, res) => {
  const { code, name, description = '' } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre de la dependencia son obligatorios.' });
  }
  try {
    const r = db.prepare('INSERT INTO dependencias (codigo, nombre, descripcion) VALUES (?, ?, ?)').run(
      code.trim().toUpperCase(),
      name.trim(),
      description.trim()
    );
    res.status(201).json({ item: db.prepare(`SELECT ${COLS.dependencia()} FROM dependencias WHERE id = ?`).get(r.lastInsertRowid) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/dependencies/:id', canManageCatalogs, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM dependencias WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Dependencia no encontrada.' });
  const { code, name, description, active } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre son obligatorios.' });
  }
  try {
    db.prepare('UPDATE dependencias SET codigo = ?, nombre = ?, descripcion = ?, activo = ? WHERE id = ?').run(
      code.trim().toUpperCase(),
      name.trim(),
      (description ?? existing.descripcion).trim(),
      typeof active === 'boolean' ? (active ? 1 : 0) : existing.activo,
      id
    );
    res.json({ item: db.prepare(`SELECT ${COLS.dependencia()} FROM dependencias WHERE id = ?`).get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/dependencies/:id', canManageCatalogs, (req, res) => {
  try {
    db.prepare('DELETE FROM dependencias WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Tipos Documentales CRUD (RF10)
router.post('/document-types', canManageCatalogs, (req, res) => {
  const { code, name, description = '' } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre del tipo documental son obligatorios.' });
  }
  try {
    const r = db.prepare(
      "INSERT INTO tipos_documentales (codigo, nombre, tipo_categoria, descripcion) VALUES (?, ?, 'general', ?)"
    ).run(
      code.trim().toUpperCase(),
      name.trim(),
      description.trim()
    );
    res.status(201).json({ item: db.prepare(`SELECT ${COLS.tipoDocumental()} FROM tipos_documentales WHERE id = ?`).get(r.lastInsertRowid) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/document-types/:id', canManageCatalogs, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM tipos_documentales WHERE id = ? AND tipo_categoria = 'general'").get(id);
  if (!existing) return res.status(404).json({ error: 'Tipo documental no encontrado.' });
  const { code, name, description, active } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre son obligatorios.' });
  }
  try {
    db.prepare("UPDATE tipos_documentales SET codigo = ?, nombre = ?, descripcion = ?, activo = ? WHERE id = ? AND tipo_categoria = 'general'").run(
      code.trim().toUpperCase(),
      name.trim(),
      (description ?? existing.descripcion).trim(),
      typeof active === 'boolean' ? (active ? 1 : 0) : existing.activo,
      id
    );
    res.json({ item: db.prepare(`SELECT ${COLS.tipoDocumental()} FROM tipos_documentales WHERE id = ?`).get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/document-types/:id', canManageCatalogs, (req, res) => {
  try {
    db.prepare("DELETE FROM tipos_documentales WHERE id = ? AND tipo_categoria = 'general'").run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Categorías Contables CRUD (RF29: RC1, RC2, FC1, etc. — unificado en tipos_documentales)
router.post('/accounting-categories', canManageCatalogs, (req, res) => {
  const { code, name, description = '' } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código (ej. RC1, FC1) y nombre son obligatorios.' });
  }
  try {
    const r = db.prepare(
      "INSERT INTO tipos_documentales (codigo, nombre, tipo_categoria, descripcion) VALUES (?, ?, 'contable', ?)"
    ).run(
      code.trim().toUpperCase(),
      name.trim(),
      description.trim()
    );
    res.status(201).json({ item: db.prepare(`SELECT ${COLS.tipoDocumental()} FROM tipos_documentales WHERE id = ?`).get(r.lastInsertRowid) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.put('/accounting-categories/:id', canManageCatalogs, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM tipos_documentales WHERE id = ? AND tipo_categoria = 'contable'").get(id);
  if (!existing) return res.status(404).json({ error: 'Categoría contable no encontrada.' });
  const { code, name, description, active } = req.body || {};
  if (!code?.trim() || !name?.trim()) {
    return res.status(400).json({ error: 'Código y nombre son obligatorios.' });
  }
  try {
    db.prepare("UPDATE tipos_documentales SET codigo = ?, nombre = ?, descripcion = ?, activo = ? WHERE id = ? AND tipo_categoria = 'contable'").run(
      code.trim().toUpperCase(),
      name.trim(),
      (description ?? existing.descripcion).trim(),
      typeof active === 'boolean' ? (active ? 1 : 0) : existing.activo,
      id
    );
    res.json({ item: db.prepare(`SELECT ${COLS.tipoDocumental()} FROM tipos_documentales WHERE id = ?`).get(id) });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/accounting-categories/:id', canManageCatalogs, (req, res) => {
  try {
    db.prepare("DELETE FROM tipos_documentales WHERE id = ? AND tipo_categoria = 'contable'").run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

export default router;
