import { Router } from 'express';
import fs from 'node:fs';
import multer from 'multer';
import { DB_PATH, db, generateConsecutive, logMovement } from '../../baseDatos.js';
import { requireAuth } from '../../autenticacion.js';
import { listAccountingCategoriesSummary } from '../contabilidad/contabilidad.servicio.js';

const router = Router();
router.use(requireAuth);

const uploadCsv = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// Dashboard & RF27: Indicadores de gestión documental
router.get('/dashboard', (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);

  const totals = {
    shelves: db.prepare('SELECT COUNT(*) AS c FROM shelves').get().c,
    boxes: db.prepare('SELECT COUNT(*) AS c FROM boxes').get().c,
    folders: db.prepare('SELECT COUNT(*) AS c FROM folders').get().c,
    expedientes: db.prepare('SELECT COUNT(*) AS c FROM expedientes').get().c,
    received_documents: db.prepare('SELECT COUNT(*) AS c FROM received_documents').get().c,
    historical_records: db.prepare('SELECT COUNT(*) AS c FROM historical_records').get().c,
    students: db.prepare('SELECT COUNT(*) AS c FROM students').get().c,
    students_with_pdf: db.prepare('SELECT COUNT(DISTINCT student_id) AS c FROM student_pdfs').get().c,
    borrowers: db.prepare('SELECT COUNT(*) AS c FROM borrowers WHERE active = 1').get().c,
    active_loans: db.prepare("SELECT COUNT(*) AS c FROM loans WHERE status IN ('Solicitado', 'En préstamo')").get().c,
    overdue_loans: db.prepare("SELECT COUNT(*) AS c FROM loans WHERE status IN ('Solicitado', 'En préstamo') AND due_date < ?").get(today).c,
    returned_loans: db.prepare("SELECT COUNT(*) AS c FROM loans WHERE status = 'Devuelto'").get().c
  };

  const boxCapacity = db.prepare(`
    SELECT b.id, b.code, s.code AS shelf_code, b.max_folders,
      (SELECT COUNT(*) FROM folders f WHERE f.box_id = b.id) AS folder_count
    FROM boxes b
    JOIN shelves s ON s.id = b.shelf_id
    ORDER BY (CAST((SELECT COUNT(*) FROM folders f WHERE f.box_id = b.id) AS REAL) / b.max_folders) DESC
    LIMIT 8
  `).all();

  const pendingLoans = db.prepare(`
    SELECT l.id, l.consecutive, l.request_date, l.delivery_date, l.due_date, l.status,
      br.full_name AS borrower_name, br.identification AS borrower_identification,
      (SELECT COUNT(*) FROM loan_items li WHERE li.loan_id = l.id) AS items_count
    FROM loans l
    JOIN borrowers br ON br.id = l.borrower_id
    WHERE l.status IN ('Solicitado', 'En préstamo')
    ORDER BY l.due_date ASC
    LIMIT 10
  `).all().map((l) => ({ ...l, is_overdue: Boolean(l.due_date && l.due_date < today) }));

  const recentMovements = db.prepare(`
    SELECT m.*, d.name AS dependency_name, COALESCE(u.full_name, m.user_name) AS user_name
    FROM movements m
    LEFT JOIN dependencies d ON d.id = m.dependency_id
    LEFT JOIN users u ON u.id = m.user_id
    ORDER BY m.id DESC
    LIMIT 12
  `).all();

  const byClassification = db.prepare(`
    SELECT classification_group, COUNT(*) AS count
    FROM folders
    GROUP BY classification_group
    ORDER BY count DESC
  `).all();

  const byAccountingCategory = listAccountingCategoriesSummary();

  res.json({
    totals,
    boxCapacity,
    pendingLoans,
    recentMovements,
    byClassification,
    byAccountingCategory
  });
});

// RF24: Consolidación de información por dependencia
router.get('/by-dependency', (req, res) => {
  const { from_date = '', to_date = '' } = req.query;
  const docDateFilter = [];
  const docParams = [];
  if (from_date) { docDateFilter.push('rd.received_date >= ?'); docParams.push(from_date); }
  if (to_date) { docDateFilter.push('rd.received_date <= ?'); docParams.push(to_date); }

  const movDateFilter = [];
  const movParams = [];
  if (from_date) { movDateFilter.push('m.movement_date >= ?'); movParams.push(from_date); }
  if (to_date) { movDateFilter.push('m.movement_date <= ?'); movParams.push(to_date); }

  const dependencies = db.prepare('SELECT id, code, name FROM dependencies ORDER BY name ASC').all();

  const consolidated = dependencies.map((dep) => {
    const folders = db.prepare('SELECT COUNT(*) AS c FROM folders WHERE dependency_id = ?').get(dep.id).c;
    const expedientes = db.prepare('SELECT COUNT(*) AS c FROM expedientes WHERE dependency_id = ?').get(dep.id).c;
    const historical = db.prepare('SELECT COUNT(*) AS c FROM historical_records WHERE dependency_id = ?').get(dep.id).c;

    const receivedDocs = db.prepare(
      `SELECT COUNT(*) AS c FROM received_documents rd WHERE rd.dependency_id = ? ${docDateFilter.length ? 'AND ' + docDateFilter.join(' AND ') : ''}`
    ).get(dep.id, ...docParams).c;

    const receivedUnits = db.prepare(
      `SELECT COALESCE(SUM(rd.quantity), 0) AS s FROM received_documents rd WHERE rd.dependency_id = ? ${docDateFilter.length ? 'AND ' + docDateFilter.join(' AND ') : ''}`
    ).get(dep.id, ...docParams).s;

    const activeLoans = db.prepare(`
      SELECT COUNT(*) AS c
      FROM loans l
      JOIN borrowers br ON br.id = l.borrower_id
      WHERE br.dependency_id = ? AND l.status IN ('Solicitado', 'En préstamo')
    `).get(dep.id).c;

    const totalLoans = db.prepare(`
      SELECT COUNT(*) AS c
      FROM loans l
      JOIN borrowers br ON br.id = l.borrower_id
      WHERE br.dependency_id = ?
    `).get(dep.id).c;

    const movements = db.prepare(
      `SELECT COUNT(*) AS c FROM movements m WHERE m.dependency_id = ? ${movDateFilter.length ? 'AND ' + movDateFilter.join(' AND ') : ''}`
    ).get(dep.id, ...movParams).c;

    return {
      ...dep,
      received_documents: receivedDocs,
      received_units: receivedUnits,
      folders,
      expedientes,
      historical,
      active_loans: activeLoans,
      total_loans: totalLoans,
      movements
    };
  });

  res.json({ consolidated });
});

// RF25 & RF26: Reporte de entregas y préstamos por periodos
router.get('/deliveries-and-loans', (req, res) => {
  const { from_date = '', to_date = '', dependency_id = '' } = req.query;

  const dWhere = [];
  const dParams = [];
  if (from_date) { dWhere.push('rd.received_date >= ?'); dParams.push(from_date); }
  if (to_date) { dWhere.push('rd.received_date <= ?'); dParams.push(to_date); }
  if (dependency_id) { dWhere.push('rd.dependency_id = ?'); dParams.push(Number(dependency_id)); }

  const deliveries = db.prepare(`
    SELECT rd.consecutive, rd.received_date, rd.delivery_date, rd.title, rd.quantity,
      rd.delivered_by, rd.received_by, rd.status, rd.classification_group, rd.classification_sub,
      rd.observations, d.name AS dependency_name, dt.name AS document_type_name,
      COALESCE(NULLIF(rd.accounting_category, ''), ac.code, '') AS accounting_category_code
    FROM received_documents rd
    JOIN dependencies d ON d.id = rd.dependency_id
    JOIN document_types dt ON dt.id = rd.document_type_id
    LEFT JOIN document_types ac ON ac.id = rd.accounting_category_id
    ${dWhere.length ? 'WHERE ' + dWhere.join(' AND ') : ''}
    ORDER BY rd.received_date DESC, rd.id DESC
  `).all(...dParams);

  const lWhere = [];
  const lParams = [];
  if (from_date) { lWhere.push('l.request_date >= ?'); lParams.push(from_date); }
  if (to_date) { lWhere.push('l.request_date <= ?'); lParams.push(to_date); }
  if (dependency_id) { lWhere.push('br.dependency_id = ?'); lParams.push(Number(dependency_id)); }

  const loans = db.prepare(`
    SELECT l.id, l.consecutive, l.request_date, l.delivery_date, l.due_date, l.return_date,
      l.status, l.purpose, l.observations, l.return_observations,
      br.full_name AS borrower_name, br.identification AS borrower_identification,
      d.name AS dependency_name,
      (SELECT GROUP_CONCAT(li.item_label, ' | ') FROM loan_items li WHERE li.loan_id = l.id) AS items_summary
    FROM loans l
    JOIN borrowers br ON br.id = l.borrower_id
    LEFT JOIN dependencies d ON d.id = br.dependency_id
    ${lWhere.length ? 'WHERE ' + lWhere.join(' AND ') : ''}
    ORDER BY l.request_date DESC, l.id DESC
  `).all(...lParams);

  res.json({ deliveries, loans });
});

// CSV Export for Excel compatibility
function toCsv(headers, rows) {
  const esc = (v) => {
    const s = String(v ?? '');
    if (/[",\r\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [headers.map(esc).join(',')];
  for (const r of rows) {
    lines.push(r.map(esc).join(','));
  }
  return '\uFEFF' + lines.join('\r\n'); // UTF-8 BOM for Excel Spanish accents
}

router.get('/export/:type', (req, res) => {
  const { type } = req.params;
  const { from_date = '', to_date = '', dependency_id = '' } = req.query;

  if (type === 'deliveries') {
    const where = [];
    const params = [];
    if (from_date) { where.push('rd.received_date >= ?'); params.push(from_date); }
    if (to_date) { where.push('rd.received_date <= ?'); params.push(to_date); }
    if (dependency_id) { where.push('rd.dependency_id = ?'); params.push(Number(dependency_id)); }
    const rows = db.prepare(`
      SELECT rd.consecutive, rd.received_date, rd.delivery_date, d.name AS dep, dt.name AS dt,
        rd.classification_group, rd.classification_sub, COALESCE(NULLIF(rd.accounting_category, ''), ac.code, '') AS cat,
        rd.title, rd.delivered_by, rd.received_by, rd.quantity, rd.status, rd.observations
      FROM received_documents rd
      JOIN dependencies d ON d.id = rd.dependency_id
      JOIN document_types dt ON dt.id = rd.document_type_id
      LEFT JOIN document_types ac ON ac.id = rd.accounting_category_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY rd.received_date DESC
    `).all(...params);

    const csv = toCsv(
      ['Consecutivo', 'Fecha Recepción', 'Fecha Entrega', 'Dependencia', 'Tipo Documental', 'Clasificación', 'Subclasificación', 'Cat. Contable', 'Título/Asunto', 'Entregado Por', 'Recibido Por', 'Cantidad', 'Estado', 'Observaciones'],
      rows.map((r) => [r.consecutive, r.received_date, r.delivery_date, r.dep, r.dt, r.classification_group, r.classification_sub, r.cat, r.title, r.delivered_by, r.received_by, r.quantity, r.status, r.observations])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="reporte_entregas_colegio_los_samanes.csv"');
    return res.send(csv);
  }

  if (type === 'loans') {
    const where = [];
    const params = [];
    if (from_date) { where.push('l.request_date >= ?'); params.push(from_date); }
    if (to_date) { where.push('l.request_date <= ?'); params.push(to_date); }
    if (dependency_id) { where.push('br.dependency_id = ?'); params.push(Number(dependency_id)); }
    const rows = db.prepare(`
      SELECT l.consecutive, l.request_date, l.delivery_date, l.due_date, l.return_date, l.status,
        br.full_name, br.identification, COALESCE(d.name,'') AS dep,
        (SELECT GROUP_CONCAT(li.item_label, ' | ') FROM loan_items li WHERE li.loan_id = l.id) AS items,
        l.purpose, l.observations, l.return_observations
      FROM loans l
      JOIN borrowers br ON br.id = l.borrower_id
      LEFT JOIN dependencies d ON d.id = br.dependency_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY l.request_date DESC
    `).all(...params);

    const csv = toCsv(
      ['Consecutivo', 'Fecha Solicitud', 'Fecha Entrega', 'Fecha Est. Devolución', 'Fecha Real Devolución', 'Estado', 'Responsable', 'Identificación', 'Dependencia', 'Carpetas/Expedientes', 'Motivo', 'Observaciones', 'Obs. Devolución'],
      rows.map((r) => [r.consecutive, r.request_date, r.delivery_date, r.due_date, r.return_date, r.status, r.full_name, r.identification, r.dep, r.items, r.purpose, r.observations, r.return_observations])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="reporte_prestamos_colegio_los_samanes.csv"');
    return res.send(csv);
  }

  if (type === 'inventory') {
    const rows = db.prepare(`
      SELECT s.code AS shelf, b.code AS box, b.level_label, f.code AS folder, f.name,
        d.name AS dep, dt.name AS dt, f.classification_group, f.classification_sub,
        COALESCE(NULLIF(f.accounting_category, ''), ac.code, '') AS cat, f.year, f.folios_count, f.status
      FROM folders f
      JOIN boxes b ON b.id = f.box_id
      JOIN shelves s ON s.id = b.shelf_id
      JOIN dependencies d ON d.id = f.dependency_id
      JOIN document_types dt ON dt.id = f.document_type_id
      LEFT JOIN document_types ac ON ac.id = f.accounting_category_id
      ORDER BY s.code, b.code, f.code
    `).all();
    const csv = toCsv(
      ['Estante', 'Caja', 'Nivel', 'Código Carpeta', 'Nombre Carpeta', 'Dependencia', 'Tipo Documental', 'Clasificación', 'Subclasificación', 'Cat. Contable', 'Año', 'Folios', 'Estado'],
      rows.map((r) => [r.shelf, r.box, r.level_label, r.folder, r.name, r.dep, r.dt, r.classification_group, r.classification_sub, r.cat, r.year, r.folios_count, r.status])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="inventario_carpetas_colegio_los_samanes.csv"');
    return res.send(csv);
  }

  res.status(400).json({ error: 'Tipo de reporte no válido.' });
});

// Propuesta: Migrar registros existentes en Excel (CSV import for received documents or students)
function parseCsvLines(text) {
  const clean = text.replace(/^\uFEFF/, '').trim();
  if (!clean) return [];
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const sep = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';

  const parseLine = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === sep && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = parseLine(lines[0]).map((h) => h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  return lines.slice(1).map((line) => {
    const cols = parseLine(line);
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = cols[idx] ?? ''; });
    return obj;
  });
}

router.post('/import-csv/:target', uploadCsv.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Seleccione un archivo CSV exportado desde Excel.' });
  const rows = parseCsvLines(req.file.buffer.toString('utf8'));
  if (!rows.length) {
    return res.status(400).json({ error: 'El archivo CSV está vacío o no contiene filas válidas después del encabezado.' });
  }

  const { target } = req.params;
  let imported = 0;
  const errors = [];

  if (target === 'documents') {
    const defaultDep = db.prepare('SELECT id FROM dependencies ORDER BY id ASC LIMIT 1').get();
    const defaultDt = db.prepare("SELECT id FROM document_types WHERE category_type = 'general' ORDER BY id ASC LIMIT 1").get();
    const allDeps = db.prepare('SELECT id, name, code FROM dependencies').all();
    const allDts = db.prepare("SELECT id, name, code FROM document_types WHERE category_type = 'general'").all();

    rows.forEach((r, idx) => {
      const title = r.titulo || r.asunto || r.nombre || '';
      const deliveredBy = r.entregado_por || r.responsable || r.entrega || 'Migración Excel';
      const receivedDate = r.fecha_recepcion || r.fecha || new Date().toISOString().slice(0, 10);
      if (!title) { errors.push(`Fila ${idx + 2}: falta columna titulo/asunto.`); return; }

      const depText = (r.dependencia || '').toLowerCase();
      const depMatch = allDeps.find((d) => d.name.toLowerCase() === depText || d.code.toLowerCase() === depText) || defaultDep;
      const dtText = (r.tipo_documental || r.tipo || '').toLowerCase();
      const dtMatch = allDts.find((d) => d.name.toLowerCase() === dtText || d.code.toLowerCase() === dtText) || defaultDt;

      try {
        const cons = r.consecutivo ? r.consecutivo.toUpperCase() : generateConsecutive('received_documents', 'ENT');
        db.prepare(`
          INSERT INTO received_documents (
            consecutive, received_date, delivery_date, dependency_id, document_type_id,
            classification_group, classification_sub, title, delivered_by, received_by,
            quantity, status, observations, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          cons,
          receivedDate,
          r.fecha_entrega || receivedDate,
          depMatch.id,
          dtMatch.id,
          r.clasificacion || 'General',
          r.subclasificacion || '',
          title,
          deliveredBy,
          r.recibido_por || req.user.full_name,
          Math.max(1, Number(r.cantidad) || 1),
          'Recibido',
          r.observaciones || 'Importado desde CSV/Excel',
          req.user.full_name
        );
        imported++;
      } catch (err) {
        errors.push(`Fila ${idx + 2}: ${err.message}`);
      }
    });
  } else if (target === 'students') {
    rows.forEach((r, idx) => {
      const fullName = r.nombre || r.nombre_completo || r.estudiante || '';
      const identification = r.identificacion || r.documento || '';
      if (!fullName || !identification) {
        errors.push(`Fila ${idx + 2}: faltan columnas nombre e identificacion.`);
        return;
      }
      try {
        db.prepare(`
          INSERT INTO students (
            full_name, id_type, identification, grade, school_year, guardian_name, guardian_phone, status, observations, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          fullName,
          r.tipo_id || 'TI',
          identification,
          r.grado || '1A',
          Number(r.anio || r.ano) || 2027,
          r.acudiente || '',
          r.telefono || '',
          r.estado || 'Activo',
          r.observaciones || 'Importado desde CSV/Excel',
          req.user.full_name
        );
        imported++;
      } catch (err) {
        errors.push(`Fila ${idx + 2}: ${err.message}`);
      }
    });
  } else {
    return res.status(400).json({ error: 'Destino de importación no soportado (use documents o students).' });
  }

  if (imported > 0) {
    logMovement({
      movement_type: 'Migración CSV',
      entity_type: target,
      entity_code: `CSV-${imported}`,
      entity_title: `Importación masiva (${target})`,
      user_id: req.user.id,
      details: `${imported} registro(s) migrado(s) desde archivo CSV/Excel "${req.file.originalname}".`,
      user_name: req.user.full_name
    });
  }

  res.json({ imported, total_rows: rows.length, errors: errors.slice(0, 20) });
});

// Propuesta Sección 9: Copias de seguridad de la base de datos
router.get('/backup', (_req, res) => {
  if (!fs.existsSync(DB_PATH)) {
    return res.status(404).json({ error: 'No se encontró el archivo de base de datos.' });
  }
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch {
    // fallback if checkpoint busy
  }
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="respaldo_archivo_samanes_${stamp}.db"`);
  fs.createReadStream(DB_PATH).pipe(res);
});

export default router;
