import { Router } from 'express';
import { db, formatDbError } from '../../baseDatos.js';
import { requireAuth, requirePermission } from '../../autenticacion.js';
import { PERMISOS } from '../../permisos.js';
import {
  createAccountingDocument,
  createAccountingFolder,
  createAccountingUnit,
  deleteAccountingUnit,
  getAccountingSummary,
  listAccountingCategoriesSummary,
  listAccountingDocuments,
  listAccountingFolders,
  listAccountingUnits,
  updateAccountingDocument,
  updateAccountingFolder,
  updateAccountingUnit
} from './contabilidad.servicio.js';

const router = Router();
router.use(requireAuth, requirePermission(PERMISOS.CONTABILIDAD_GESTIONAR));

router.get('/summary', (_req, res) => {
  res.json(getAccountingSummary());
});

router.get('/categories', (_req, res) => {
  res.json({ categories: listAccountingCategoriesSummary() });
});

// Accounting Units (Unidades Contables: Samanes, Inversiones, Jardines + nuevas unidades)
router.get('/units', (_req, res) => {
  res.json({ units: listAccountingUnits() });
});

router.post('/units', (req, res) => {
  try {
    const unit = createAccountingUnit(req.body || {});
    res.status(201).json({ unit });
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: formatDbError(err) });
  }
});

router.put('/units/:id', (req, res) => {
  try {
    const updated = updateAccountingUnit(Number(req.params.id), req.body || {});
    if (!updated) return res.status(404).json({ error: 'Unidad contable no encontrada.' });
    res.json({ unit: updated });
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: formatDbError(err) });
  }
});

router.delete('/units/:id', (req, res) => {
  try {
    const ok = deleteAccountingUnit(Number(req.params.id));
    if (!ok) return res.status(404).json({ error: 'Unidad contable no encontrada.' });
    res.json({ ok: true });
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: formatDbError(err) });
  }
});

// Accounting Documents (Entregas y Documentos Contables)
router.get('/documents', (req, res) => {
  res.json({ documents: listAccountingDocuments(req.query) });
});

router.post('/documents', (req, res) => {
  const { received_date, dependency_id, document_type_id, title, delivered_by } = req.body || {};
  if (!received_date || !dependency_id || !document_type_id || !title?.trim() || !delivered_by?.trim()) {
    return res.status(400).json({
      error: 'Fecha de recepción, dependencia, tipo documental, asunto/título y quien entrega son obligatorios.'
    });
  }
  try {
    const document = createAccountingDocument(req.body, req.user);
    res.status(201).json({ document });
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: formatDbError(err) });
  }
});

router.put('/documents/:id', (req, res) => {
  const id = Number(req.params.id);
  const { received_date, dependency_id, document_type_id, title, delivered_by } = req.body || {};
  if (!received_date || !dependency_id || !document_type_id || !title?.trim() || !delivered_by?.trim()) {
    return res.status(400).json({ error: 'Complete todos los campos obligatorios.' });
  }
  try {
    const updated = updateAccountingDocument(id, req.body);
    if (!updated) return res.status(404).json({ error: 'Documento contable no encontrado.' });
    res.json({ document: updated });
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: formatDbError(err) });
  }
});

router.delete('/documents/:id', (req, res) => {
  try {
    db.prepare("DELETE FROM documentos_recibidos WHERE id = ? AND grupo_clasificacion = 'Contabilidad'").run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// Accounting Folders (Carpetas Contables)
router.get('/folders', (req, res) => {
  res.json({ folders: listAccountingFolders(req.query) });
});

router.post('/folders', (req, res) => {
  const { code, name, box_id, dependency_id, document_type_id } = req.body || {};
  if (!code?.trim() || !name?.trim() || !box_id || !dependency_id || !document_type_id) {
    return res.status(400).json({
      error: 'Código, nombre, caja, dependencia y tipo documental son obligatorios.'
    });
  }
  try {
    const folder = createAccountingFolder(req.body, req.user);
    res.status(201).json({ folder });
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: formatDbError(err) });
  }
});

router.put('/folders/:id', (req, res) => {
  const id = Number(req.params.id);
  const { code, name, box_id, dependency_id, document_type_id } = req.body || {};
  if (!code?.trim() || !name?.trim() || !box_id || !dependency_id || !document_type_id) {
    return res.status(400).json({ error: 'Complete todos los campos obligatorios de la carpeta contable.' });
  }
  try {
    const updated = updateAccountingFolder(id, req.body, req.user);
    if (!updated) return res.status(404).json({ error: 'Carpeta contable no encontrada.' });
    res.json({ folder: updated });
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: formatDbError(err) });
  }
});

router.delete('/folders/:id', (req, res) => {
  try {
    db.prepare("DELETE FROM carpetas WHERE id = ? AND grupo_clasificacion = 'Contabilidad'").run(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

export default router;
