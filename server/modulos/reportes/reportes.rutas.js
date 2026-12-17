import { Router } from 'express';
import fs from 'node:fs';
import multer from 'multer';
import { COLS, DB_PATH, db, generateConsecutive, logMovement } from '../../baseDatos.js';
import { requireAuth, requirePermission } from '../../autenticacion.js';
import { PERMISOS } from '../../permisos.js';
import { listAccountingCategoriesSummary } from '../contabilidad/contabilidad.servicio.js';

const router = Router();
router.use(requireAuth, requirePermission(PERMISOS.REPORTES_GESTIONAR));

const uploadCsv = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// Panel General & RF27: Indicadores de gestión documental
router.get('/dashboard', (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);

  const totals = {
    shelves: db.prepare('SELECT COUNT(*) AS c FROM estantes').get().c,
    boxes: db.prepare('SELECT COUNT(*) AS c FROM cajas').get().c,
    folders: db.prepare('SELECT COUNT(*) AS c FROM carpetas').get().c,
    expedientes: db.prepare('SELECT COUNT(*) AS c FROM expedientes').get().c,
    received_documents: db.prepare('SELECT COUNT(*) AS c FROM documentos_recibidos').get().c,
    historical_records: db.prepare('SELECT COUNT(*) AS c FROM registros_historicos').get().c,
    students: db.prepare('SELECT COUNT(*) AS c FROM estudiantes').get().c,
    students_with_pdf: db.prepare('SELECT COUNT(DISTINCT id_estudiante) AS c FROM pdfs_estudiantes').get().c,
    borrowers: db.prepare('SELECT COUNT(*) AS c FROM responsables_prestamo WHERE activo = 1').get().c,
    active_loans: db.prepare("SELECT COUNT(*) AS c FROM prestamos WHERE estado IN ('Solicitado', 'En préstamo')").get().c,
    overdue_loans: db.prepare("SELECT COUNT(*) AS c FROM prestamos WHERE estado IN ('Solicitado', 'En préstamo') AND fecha_vencimiento < ?").get(today).c,
    returned_loans: db.prepare("SELECT COUNT(*) AS c FROM prestamos WHERE estado = 'Devuelto'").get().c
  };

  const boxCapacity = db.prepare(`
    SELECT cj.id, cj.codigo AS code, e.codigo AS shelf_code, cj.maximo_carpetas AS max_folders,
      (SELECT COUNT(*) FROM carpetas c WHERE c.id_caja = cj.id) AS folder_count
    FROM cajas cj
    JOIN estantes e ON e.id = cj.id_estante
    ORDER BY (CAST((SELECT COUNT(*) FROM carpetas c WHERE c.id_caja = cj.id) AS REAL) / cj.maximo_carpetas) DESC
    LIMIT 8
  `).all();

  const pendingLoans = db.prepare(`
    SELECT p.id, p.consecutivo AS consecutive, p.fecha_solicitud AS request_date,
      p.fecha_entrega AS delivery_date, p.fecha_vencimiento AS due_date, p.estado AS status,
      rp.nombre_completo AS borrower_name, rp.identificacion AS borrower_identification,
      (SELECT COUNT(*) FROM elementos_prestamo ep WHERE ep.id_prestamo = p.id) AS items_count
    FROM prestamos p
    JOIN responsables_prestamo rp ON rp.id = p.id_responsable
    WHERE p.estado IN ('Solicitado', 'En préstamo')
    ORDER BY p.fecha_vencimiento ASC
    LIMIT 10
  `).all().map((l) => ({ ...l, is_overdue: Boolean(l.due_date && l.due_date < today) }));

  const recentMovements = db.prepare(`
    SELECT ${COLS.movimiento('m.')}, d.nombre AS dependency_name, COALESCE(u.nombre_completo, m.nombre_usuario) AS user_name
    FROM movimientos m
    LEFT JOIN dependencias d ON d.id = m.id_dependencia
    LEFT JOIN usuarios u ON u.id = m.id_usuario
    ORDER BY m.id DESC
    LIMIT 12
  `).all();

  const byClassification = db.prepare(`
    SELECT grupo_clasificacion AS classification_group, COUNT(*) AS count
    FROM carpetas
    GROUP BY grupo_clasificacion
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
  if (from_date) { docDateFilter.push('dr.fecha_recepcion >= ?'); docParams.push(from_date); }
  if (to_date) { docDateFilter.push('dr.fecha_recepcion <= ?'); docParams.push(to_date); }

  const movDateFilter = [];
  const movParams = [];
  if (from_date) { movDateFilter.push('m.fecha_movimiento >= ?'); movParams.push(from_date); }
  if (to_date) { movDateFilter.push('m.fecha_movimiento <= ?'); movParams.push(to_date); }

  const dependencies = db.prepare('SELECT id, codigo AS code, nombre AS name FROM dependencias ORDER BY nombre ASC').all();

  const consolidated = dependencies.map((dep) => {
    const folders = db.prepare('SELECT COUNT(*) AS c FROM carpetas WHERE id_dependencia = ?').get(dep.id).c;
    const expedientes = db.prepare('SELECT COUNT(*) AS c FROM expedientes WHERE id_dependencia = ?').get(dep.id).c;
    const historical = db.prepare('SELECT COUNT(*) AS c FROM registros_historicos WHERE id_dependencia = ?').get(dep.id).c;

    const receivedDocs = db.prepare(
      `SELECT COUNT(*) AS c FROM documentos_recibidos dr WHERE dr.id_dependencia = ? ${docDateFilter.length ? 'AND ' + docDateFilter.join(' AND ') : ''}`
    ).get(dep.id, ...docParams).c;

    const receivedUnits = db.prepare(
      `SELECT COALESCE(SUM(dr.cantidad), 0) AS s FROM documentos_recibidos dr WHERE dr.id_dependencia = ? ${docDateFilter.length ? 'AND ' + docDateFilter.join(' AND ') : ''}`
    ).get(dep.id, ...docParams).s;

    const activeLoans = db.prepare(`
      SELECT COUNT(*) AS c
      FROM prestamos p
      JOIN responsables_prestamo rp ON rp.id = p.id_responsable
      WHERE rp.id_dependencia = ? AND p.estado IN ('Solicitado', 'En préstamo')
    `).get(dep.id).c;

    const totalLoans = db.prepare(`
      SELECT COUNT(*) AS c
      FROM prestamos p
      JOIN responsables_prestamo rp ON rp.id = p.id_responsable
      WHERE rp.id_dependencia = ?
    `).get(dep.id).c;

    const movements = db.prepare(
      `SELECT COUNT(*) AS c FROM movimientos m WHERE m.id_dependencia = ? ${movDateFilter.length ? 'AND ' + movDateFilter.join(' AND ') : ''}`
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
  if (from_date) { dWhere.push('dr.fecha_recepcion >= ?'); dParams.push(from_date); }
  if (to_date) { dWhere.push('dr.fecha_recepcion <= ?'); dParams.push(to_date); }
  if (dependency_id) { dWhere.push('dr.id_dependencia = ?'); dParams.push(Number(dependency_id)); }

  const deliveries = db.prepare(`
    SELECT dr.consecutivo AS consecutive, dr.fecha_recepcion AS received_date, dr.fecha_entrega AS delivery_date,
      dr.titulo AS title, dr.cantidad AS quantity, dr.entregado_por AS delivered_by, dr.recibido_por AS received_by,
      dr.estado AS status, dr.grupo_clasificacion AS classification_group, dr.subclasificacion AS classification_sub,
      dr.observaciones AS observations, d.nombre AS dependency_name, td.nombre AS document_type_name,
      COALESCE(NULLIF(dr.categoria_contable, ''), cc.codigo, '') AS accounting_category_code
    FROM documentos_recibidos dr
    JOIN dependencias d ON d.id = dr.id_dependencia
    JOIN tipos_documentales td ON td.id = dr.id_tipo_documento
    LEFT JOIN tipos_documentales cc ON cc.id = dr.id_categoria_contable
    ${dWhere.length ? 'WHERE ' + dWhere.join(' AND ') : ''}
    ORDER BY dr.fecha_recepcion DESC, dr.id DESC
  `).all(...dParams);

  const lWhere = [];
  const lParams = [];
  if (from_date) { lWhere.push('p.fecha_solicitud >= ?'); lParams.push(from_date); }
  if (to_date) { lWhere.push('p.fecha_solicitud <= ?'); lParams.push(to_date); }
  if (dependency_id) { lWhere.push('rp.id_dependencia = ?'); lParams.push(Number(dependency_id)); }

  const loans = db.prepare(`
    SELECT p.id, p.consecutivo AS consecutive, p.fecha_solicitud AS request_date,
      p.fecha_entrega AS delivery_date, p.fecha_vencimiento AS due_date, p.fecha_devolucion AS return_date,
      p.estado AS status, p.motivo AS purpose, p.observaciones AS observations,
      p.observaciones_devolucion AS return_observations,
      rp.nombre_completo AS borrower_name, rp.identificacion AS borrower_identification,
      d.nombre AS dependency_name,
      (SELECT GROUP_CONCAT(ep.etiqueta_elemento, ' | ') FROM elementos_prestamo ep WHERE ep.id_prestamo = p.id) AS items_summary
    FROM prestamos p
    JOIN responsables_prestamo rp ON rp.id = p.id_responsable
    LEFT JOIN dependencias d ON d.id = rp.id_dependencia
    ${lWhere.length ? 'WHERE ' + lWhere.join(' AND ') : ''}
    ORDER BY p.fecha_solicitud DESC, p.id DESC
  `).all(...lParams);

  res.json({ deliveries, loans });
});

// Exportación CSV compatible con Excel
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
  return '\uFEFF' + lines.join('\r\n');
}

router.get('/export/:type', (req, res) => {
  const { type } = req.params;
  const { from_date = '', to_date = '', dependency_id = '' } = req.query;

  if (type === 'deliveries') {
    const where = [];
    const params = [];
    if (from_date) { where.push('dr.fecha_recepcion >= ?'); params.push(from_date); }
    if (to_date) { where.push('dr.fecha_recepcion <= ?'); params.push(to_date); }
    if (dependency_id) { where.push('dr.id_dependencia = ?'); params.push(Number(dependency_id)); }
    const rows = db.prepare(`
      SELECT dr.consecutivo, dr.fecha_recepcion, dr.fecha_entrega, d.nombre AS dep, td.nombre AS td,
        dr.grupo_clasificacion, dr.subclasificacion, COALESCE(NULLIF(dr.categoria_contable, ''), cc.codigo, '') AS cat,
        dr.titulo, dr.entregado_por, dr.recibido_por, dr.cantidad, dr.estado, dr.observaciones
      FROM documentos_recibidos dr
      JOIN dependencias d ON d.id = dr.id_dependencia
      JOIN tipos_documentales td ON td.id = dr.id_tipo_documento
      LEFT JOIN tipos_documentales cc ON cc.id = dr.id_categoria_contable
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY dr.fecha_recepcion DESC
    `).all(...params);

    const csv = toCsv(
      ['Consecutivo', 'Fecha Recepción', 'Fecha Entrega', 'Dependencia', 'Tipo Documental', 'Clasificación', 'Subclasificación', 'Cat. Contable', 'Título/Asunto', 'Entregado Por', 'Recibido Por', 'Cantidad', 'Estado', 'Observaciones'],
      rows.map((r) => [r.consecutivo, r.fecha_recepcion, r.fecha_entrega, r.dep, r.td, r.grupo_clasificacion, r.subclasificacion, r.cat, r.titulo, r.entregado_por, r.recibido_por, r.cantidad, r.estado, r.observaciones])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="reporte_entregas_colegio_los_samanes.csv"');
    return res.send(csv);
  }

  if (type === 'loans') {
    const where = [];
    const params = [];
    if (from_date) { where.push('p.fecha_solicitud >= ?'); params.push(from_date); }
    if (to_date) { where.push('p.fecha_solicitud <= ?'); params.push(to_date); }
    if (dependency_id) { where.push('rp.id_dependencia = ?'); params.push(Number(dependency_id)); }
    const rows = db.prepare(`
      SELECT p.consecutivo, p.fecha_solicitud, p.fecha_entrega, p.fecha_vencimiento, p.fecha_devolucion, p.estado,
        rp.nombre_completo, rp.identificacion, COALESCE(d.nombre, '') AS dep,
        (SELECT GROUP_CONCAT(ep.etiqueta_elemento, ' | ') FROM elementos_prestamo ep WHERE ep.id_prestamo = p.id) AS items,
        p.motivo, p.observaciones, p.observaciones_devolucion
      FROM prestamos p
      JOIN responsables_prestamo rp ON rp.id = p.id_responsable
      LEFT JOIN dependencias d ON d.id = rp.id_dependencia
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY p.fecha_solicitud DESC
    `).all(...params);

    const csv = toCsv(
      ['Consecutivo', 'Fecha Solicitud', 'Fecha Entrega', 'Fecha Est. Devolución', 'Fecha Real Devolución', 'Estado', 'Responsable', 'Identificación', 'Dependencia', 'Carpetas/Expedientes', 'Motivo', 'Observaciones', 'Obs. Devolución'],
      rows.map((r) => [r.consecutivo, r.fecha_solicitud, r.fecha_entrega, r.fecha_vencimiento, r.fecha_devolucion, r.estado, r.nombre_completo, r.identificacion, r.dep, r.items, r.motivo, r.observaciones, r.observaciones_devolucion])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="reporte_prestamos_colegio_los_samanes.csv"');
    return res.send(csv);
  }

  if (type === 'inventory') {
    const rows = db.prepare(`
      SELECT e.codigo AS estante, cj.codigo AS caja, cj.etiqueta_nivel, c.codigo AS carpeta, c.nombre,
        d.nombre AS dep, td.nombre AS td, c.grupo_clasificacion, c.subclasificacion,
        COALESCE(NULLIF(c.categoria_contable, ''), cc.codigo, '') AS cat, c.anio, c.cantidad_folios, c.estado
      FROM carpetas c
      JOIN cajas cj ON cj.id = c.id_caja
      JOIN estantes e ON e.id = cj.id_estante
      JOIN dependencias d ON d.id = c.id_dependencia
      JOIN tipos_documentales td ON td.id = c.id_tipo_documento
      LEFT JOIN tipos_documentales cc ON cc.id = c.id_categoria_contable
      ORDER BY e.codigo, cj.codigo, c.codigo
    `).all();
    const csv = toCsv(
      ['Estante', 'Caja', 'Nivel', 'Código Carpeta', 'Nombre Carpeta', 'Dependencia', 'Tipo Documental', 'Clasificación', 'Subclasificación', 'Cat. Contable', 'Año', 'Folios', 'Estado'],
      rows.map((r) => [r.estante, r.caja, r.etiqueta_nivel, r.carpeta, r.nombre, r.dep, r.td, r.grupo_clasificacion, r.subclasificacion, r.cat, r.anio, r.cantidad_folios, r.estado])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="inventario_carpetas_colegio_los_samanes.csv"');
    return res.send(csv);
  }

  res.status(400).json({ error: 'Tipo de reporte no válido.' });
});

// Migración de registros existentes desde CSV/Excel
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
    const defaultDep = db.prepare('SELECT id FROM dependencias ORDER BY id ASC LIMIT 1').get();
    const defaultDt = db.prepare("SELECT id FROM tipos_documentales WHERE tipo_categoria = 'general' ORDER BY id ASC LIMIT 1").get();
    const allDeps = db.prepare('SELECT id, nombre, codigo FROM dependencias').all();
    const allDts = db.prepare("SELECT id, nombre, codigo FROM tipos_documentales WHERE tipo_categoria = 'general'").all();

    rows.forEach((r, idx) => {
      const title = r.titulo || r.asunto || r.nombre || '';
      const deliveredBy = r.entregado_por || r.responsable || r.entrega || 'Migración Excel';
      const receivedDate = r.fecha_recepcion || r.fecha || new Date().toISOString().slice(0, 10);
      if (!title) { errors.push(`Fila ${idx + 2}: falta columna titulo/asunto.`); return; }

      const depText = (r.dependencia || '').toLowerCase();
      const depMatch = allDeps.find((d) => d.nombre.toLowerCase() === depText || d.codigo.toLowerCase() === depText) || defaultDep;
      const dtText = (r.tipo_documental || r.tipo || '').toLowerCase();
      const dtMatch = allDts.find((d) => d.nombre.toLowerCase() === dtText || d.codigo.toLowerCase() === dtText) || defaultDt;

      try {
        const cons = r.consecutivo ? r.consecutivo.toUpperCase() : generateConsecutive('documentos_recibidos', 'ENT');
        db.prepare(`
          INSERT INTO documentos_recibidos (
            consecutivo, fecha_recepcion, fecha_entrega, id_dependencia, id_tipo_documento,
            grupo_clasificacion, subclasificacion, titulo, entregado_por, recibido_por,
            cantidad, estado, observaciones, creado_por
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
          INSERT INTO estudiantes (
            nombre_completo, tipo_identificacion, identificacion, grado, anio_lectivo, nombre_acudiente, telefono_acudiente, estado, observaciones, creado_por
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

// Copias de seguridad de la base de datos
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
