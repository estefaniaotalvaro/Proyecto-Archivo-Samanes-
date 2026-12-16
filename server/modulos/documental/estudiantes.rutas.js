import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { COLS, UPLOADS_DIR, db, formatDbError, logMovement } from '../../baseDatos.js';
import { requireAuth } from '../../autenticacion.js';

const router = Router();
router.use(requireAuth);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.pdf').toLowerCase() || '.pdf';
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, unique);
  }
});

const uploadPdf = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (file.mimetype === 'application/pdf' || ext === '.pdf') {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos en formato PDF (.pdf).'));
    }
  }
});

// RF33: Consultar información de los niños
router.get('/', (req, res) => {
  const { q = '', grade = '', status = '', has_pdf = '' } = req.query;
  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push('(es.nombre_completo LIKE ? OR es.identificacion LIKE ? OR es.nombre_acudiente LIKE ? OR es.observaciones LIKE ?)');
    params.push(like, like, like, like);
  }
  if (grade) { where.push('es.grado = ?'); params.push(grade); }
  if (status) { where.push('es.estado = ?'); params.push(status); }

  const sql = `
    SELECT ${COLS.estudiante('es.')},
      c.codigo AS folder_code, c.nombre AS folder_name,
      cj.codigo AS box_code, e.codigo AS shelf_code,
      (SELECT COUNT(*) FROM pdfs_estudiantes pe WHERE pe.id_estudiante = es.id) AS pdf_count
    FROM estudiantes es
    LEFT JOIN carpetas c ON c.id = es.id_carpeta
    LEFT JOIN cajas cj ON cj.id = c.id_caja
    LEFT JOIN estantes e ON e.id = cj.id_estante
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY es.nombre_completo ASC
  `;
  let students = db.prepare(sql).all(...params);
  if (has_pdf === '1') students = students.filter((s) => s.pdf_count > 0);
  if (has_pdf === '0') students = students.filter((s) => s.pdf_count === 0);

  const pdfStmt = db.prepare(`SELECT ${COLS.pdfEstudiante()} FROM pdfs_estudiantes WHERE id_estudiante = ? ORDER BY id DESC`);
  students = students.map((st) => ({ ...st, pdfs: pdfStmt.all(st.id) }));

  res.json({ students });
});

router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const student = db.prepare(`
    SELECT ${COLS.estudiante('es.')},
      c.codigo AS folder_code, c.nombre AS folder_name,
      cj.codigo AS box_code, e.codigo AS shelf_code, e.area_ubicacion AS location_area
    FROM estudiantes es
    LEFT JOIN carpetas c ON c.id = es.id_carpeta
    LEFT JOIN cajas cj ON cj.id = c.id_caja
    LEFT JOIN estantes e ON e.id = cj.id_estante
    WHERE es.id = ?
  `).get(id);
  if (!student) return res.status(404).json({ error: 'Estudiante no encontrado.' });
  const pdfs = db.prepare(`SELECT ${COLS.pdfEstudiante()} FROM pdfs_estudiantes WHERE id_estudiante = ? ORDER BY id DESC`).all(id);
  res.json({ student: { ...student, pdfs } });
});

// RF31: Registrar información de un niño
router.post('/', (req, res) => {
  const {
    full_name,
    id_type = 'TI',
    identification,
    grade = '1A',
    school_year = 2027,
    guardian_name = '',
    guardian_phone = '',
    status = 'Activo',
    folder_id = null,
    observations = ''
  } = req.body || {};

  if (!full_name?.trim() || !identification?.trim()) {
    return res.status(400).json({ error: 'Nombre completo y número de identificación del niño son obligatorios.' });
  }

  try {
    const r = db.prepare(`
      INSERT INTO estudiantes (
        nombre_completo, tipo_identificacion, identificacion, grado, anio_lectivo,
        nombre_acudiente, telefono_acudiente, estado, id_carpeta, observaciones, creado_por
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      full_name.trim(),
      id_type,
      identification.trim(),
      grade,
      Number(school_year) || 2027,
      guardian_name.trim(),
      guardian_phone.trim(),
      status,
      folder_id ? Number(folder_id) : null,
      observations.trim(),
      req.user.full_name
    );

    const created = db.prepare(`SELECT ${COLS.estudiante()} FROM estudiantes WHERE id = ?`).get(r.lastInsertRowid);
    logMovement({
      movement_type: 'Registro Estudiante',
      entity_type: 'student',
      entity_id: created.id,
      entity_code: created.identification,
      entity_title: created.full_name,
      user_id: req.user.id,
      details: `Registro de estudiante creado (Grado ${created.grade}, Año ${created.school_year}).`,
      user_name: req.user.full_name
    });

    res.status(201).json({ student: { ...created, pdfs: [] } });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// RF32: Actualizar información de un niño
router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM estudiantes WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Estudiante no encontrado.' });

  const {
    full_name, id_type, identification, grade, school_year,
    guardian_name, guardian_phone, status, folder_id, observations
  } = req.body || {};

  if (!full_name?.trim() || !identification?.trim()) {
    return res.status(400).json({ error: 'Nombre completo e identificación son obligatorios.' });
  }

  try {
    db.prepare(`
      UPDATE estudiantes SET
        nombre_completo = ?, tipo_identificacion = ?, identificacion = ?, grado = ?, anio_lectivo = ?,
        nombre_acudiente = ?, telefono_acudiente = ?, estado = ?, id_carpeta = ?, observaciones = ?,
        fecha_actualizacion = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      full_name.trim(),
      id_type || existing.tipo_identificacion,
      identification.trim(),
      grade || existing.grado,
      Number(school_year) || existing.anio_lectivo,
      (guardian_name ?? existing.nombre_acudiente).trim(),
      (guardian_phone ?? existing.telefono_acudiente).trim(),
      status || existing.estado,
      folder_id ? Number(folder_id) : null,
      (observations ?? existing.observaciones).trim(),
      id
    );

    logMovement({
      movement_type: 'Actualización Estudiante',
      entity_type: 'student',
      entity_id: id,
      entity_code: identification.trim(),
      entity_title: full_name.trim(),
      user_id: req.user.id,
      details: `Información del estudiante actualizada (Grado ${grade || existing.grado}, Estado ${status || existing.estado}).`,
      user_name: req.user.full_name
    });

    const updated = db.prepare(`SELECT ${COLS.estudiante()} FROM estudiantes WHERE id = ?`).get(id);
    const pdfs = db.prepare(`SELECT ${COLS.pdfEstudiante()} FROM pdfs_estudiantes WHERE id_estudiante = ? ORDER BY id DESC`).all(id);
    res.json({ student: { ...updated, pdfs } });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const pdfs = db.prepare('SELECT nombre_archivo_guardado FROM pdfs_estudiantes WHERE id_estudiante = ?').all(id);
  try {
    db.prepare('DELETE FROM estudiantes WHERE id = ?').run(id);
    for (const p of pdfs) {
      const fp = path.join(UPLOADS_DIR, p.nombre_archivo_guardado);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

// RF34: Cargar PDF de vida estudiantil
router.post('/:id/pdfs', (req, res) => {
  const id = Number(req.params.id);
  const student = db.prepare('SELECT * FROM estudiantes WHERE id = ?').get(id);
  if (!student) return res.status(404).json({ error: 'Estudiante no encontrado.' });

  uploadPdf.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Error al cargar el archivo PDF.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Debe seleccionar un archivo PDF para cargar.' });
    }

    // Verificar encabezado mágico PDF (%PDF-)
    const filePath = path.join(UPLOADS_DIR, req.file.filename);
    try {
      const fd = fs.openSync(filePath, 'r');
      const buf = Buffer.alloc(5);
      fs.readSync(fd, buf, 0, 5, 0);
      fs.closeSync(fd);
      if (buf.toString('utf8') !== '%PDF-') {
        fs.unlinkSync(filePath);
        return res.status(400).json({ error: 'El archivo seleccionado no es un documento PDF válido.' });
      }
    } catch {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      return res.status(400).json({ error: 'No se pudo validar el archivo PDF cargado.' });
    }

    const title = (req.body?.title || '').trim() || `Vida estudiantil – ${student.nombre_completo}`;
    const notes = (req.body?.notes || '').trim();

    const r = db.prepare(`
      INSERT INTO pdfs_estudiantes (
        id_estudiante, titulo, nombre_archivo_original, nombre_archivo_guardado, tamano_archivo, observaciones, cargado_por
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      title,
      req.file.originalname,
      req.file.filename,
      req.file.size,
      notes,
      req.user.full_name
    );

    const created = db.prepare(`SELECT ${COLS.pdfEstudiante()} FROM pdfs_estudiantes WHERE id = ?`).get(r.lastInsertRowid);
    logMovement({
      movement_type: 'Carga PDF',
      entity_type: 'student',
      entity_id: id,
      entity_code: student.identificacion,
      entity_title: student.nombre_completo,
      user_id: req.user.id,
      details: `PDF de vida estudiantil cargado: "${title}" (${req.file.originalname}).`,
      user_name: req.user.full_name
    });

    res.status(201).json({ pdf: created });
  });
});

// RF35: Consultar / visualizar / descargar PDF de vida estudiantil
router.get('/pdfs/:pdfId/view', (req, res) => {
  const pdfId = Number(req.params.pdfId);
  const pdf = db.prepare('SELECT * FROM pdfs_estudiantes WHERE id = ?').get(pdfId);
  if (!pdf) return res.status(404).json({ error: 'PDF no encontrado.' });
  const filePath = path.join(UPLOADS_DIR, pdf.nombre_archivo_guardado);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'El archivo físico PDF no se encontró en el servidor.' });
  }
  const disposition = req.query.download === '1' ? 'attachment' : 'inline';
  const safeName = pdf.nombre_archivo_original.replace(/["\r\n]/g, '');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${disposition}; filename="${safeName}"`);
  fs.createReadStream(filePath).pipe(res);
});

router.delete('/pdfs/:pdfId', (req, res) => {
  const pdfId = Number(req.params.pdfId);
  const pdf = db.prepare('SELECT * FROM pdfs_estudiantes WHERE id = ?').get(pdfId);
  if (!pdf) return res.status(404).json({ error: 'PDF no encontrado.' });
  const filePath = path.join(UPLOADS_DIR, pdf.nombre_archivo_guardado);
  db.prepare('DELETE FROM pdfs_estudiantes WHERE id = ?').run(pdfId);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  res.json({ ok: true });
});

export default router;
