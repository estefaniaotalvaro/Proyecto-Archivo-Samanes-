import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { UPLOADS_DIR, db, formatDbError, logMovement } from '../../baseDatos.js';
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
    where.push('(st.full_name LIKE ? OR st.identification LIKE ? OR st.guardian_name LIKE ? OR st.observations LIKE ?)');
    params.push(like, like, like, like);
  }
  if (grade) { where.push('st.grade = ?'); params.push(grade); }
  if (status) { where.push('st.status = ?'); params.push(status); }

  let sql = `
    SELECT st.*,
      f.code AS folder_code, f.name AS folder_name,
      b.code AS box_code, s.code AS shelf_code,
      (SELECT COUNT(*) FROM student_pdfs sp WHERE sp.student_id = st.id) AS pdf_count
    FROM students st
    LEFT JOIN folders f ON f.id = st.folder_id
    LEFT JOIN boxes b ON b.id = f.box_id
    LEFT JOIN shelves s ON s.id = b.shelf_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY st.full_name ASC
  `;
  let students = db.prepare(sql).all(...params);
  if (has_pdf === '1') students = students.filter((s) => s.pdf_count > 0);
  if (has_pdf === '0') students = students.filter((s) => s.pdf_count === 0);

  const pdfStmt = db.prepare('SELECT * FROM student_pdfs WHERE student_id = ? ORDER BY id DESC');
  students = students.map((st) => ({ ...st, pdfs: pdfStmt.all(st.id) }));

  res.json({ students });
});

router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const student = db.prepare(`
    SELECT st.*,
      f.code AS folder_code, f.name AS folder_name,
      b.code AS box_code, s.code AS shelf_code, s.location_area
    FROM students st
    LEFT JOIN folders f ON f.id = st.folder_id
    LEFT JOIN boxes b ON b.id = f.box_id
    LEFT JOIN shelves s ON s.id = b.shelf_id
    WHERE st.id = ?
  `).get(id);
  if (!student) return res.status(404).json({ error: 'Estudiante no encontrado.' });
  const pdfs = db.prepare('SELECT * FROM student_pdfs WHERE student_id = ? ORDER BY id DESC').all(id);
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
      INSERT INTO students (
        full_name, id_type, identification, grade, school_year,
        guardian_name, guardian_phone, status, folder_id, observations, created_by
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

    const created = db.prepare('SELECT * FROM students WHERE id = ?').get(r.lastInsertRowid);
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
  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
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
      UPDATE students SET
        full_name = ?, id_type = ?, identification = ?, grade = ?, school_year = ?,
        guardian_name = ?, guardian_phone = ?, status = ?, folder_id = ?, observations = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      full_name.trim(),
      id_type || existing.id_type,
      identification.trim(),
      grade || existing.grade,
      Number(school_year) || existing.school_year,
      (guardian_name ?? existing.guardian_name).trim(),
      (guardian_phone ?? existing.guardian_phone).trim(),
      status || existing.status,
      folder_id ? Number(folder_id) : null,
      (observations ?? existing.observations).trim(),
      id
    );

    logMovement({
      movement_type: 'Actualización Estudiante',
      entity_type: 'student',
      entity_id: id,
      entity_code: identification.trim(),
      entity_title: full_name.trim(),
      user_id: req.user.id,
      details: `Información del estudiante actualizada (Grado ${grade || existing.grade}, Estado ${status || existing.status}).`,
      user_name: req.user.full_name
    });

    const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
    const pdfs = db.prepare('SELECT * FROM student_pdfs WHERE student_id = ? ORDER BY id DESC').all(id);
    res.json({ student: { ...updated, pdfs } });
  } catch (err) {
    res.status(400).json({ error: formatDbError(err) });
  }
});

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const pdfs = db.prepare('SELECT stored_filename FROM student_pdfs WHERE student_id = ?').all(id);
  try {
    db.prepare('DELETE FROM students WHERE id = ?').run(id);
    for (const p of pdfs) {
      const fp = path.join(UPLOADS_DIR, p.stored_filename);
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
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!student) return res.status(404).json({ error: 'Estudiante no encontrado.' });

  uploadPdf.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Error al cargar el archivo PDF.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Debe seleccionar un archivo PDF para cargar.' });
    }

    // Verify PDF header magic bytes (%PDF-)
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

    const title = (req.body?.title || '').trim() || `Vida estudiantil – ${student.full_name}`;
    const notes = (req.body?.notes || '').trim();

    const r = db.prepare(`
      INSERT INTO student_pdfs (
        student_id, title, original_filename, stored_filename, file_size, notes, uploaded_by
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

    const created = db.prepare('SELECT * FROM student_pdfs WHERE id = ?').get(r.lastInsertRowid);
    logMovement({
      movement_type: 'Carga PDF',
      entity_type: 'student',
      entity_id: id,
      entity_code: student.identification,
      entity_title: student.full_name,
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
  const pdf = db.prepare('SELECT * FROM student_pdfs WHERE id = ?').get(pdfId);
  if (!pdf) return res.status(404).json({ error: 'PDF no encontrado.' });
  const filePath = path.join(UPLOADS_DIR, pdf.stored_filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'El archivo físico PDF no se encontró en el servidor.' });
  }
  const disposition = req.query.download === '1' ? 'attachment' : 'inline';
  const safeName = pdf.original_filename.replace(/["\r\n]/g, '');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${disposition}; filename="${safeName}"`);
  fs.createReadStream(filePath).pipe(res);
});

router.delete('/pdfs/:pdfId', (req, res) => {
  const pdfId = Number(req.params.pdfId);
  const pdf = db.prepare('SELECT * FROM student_pdfs WHERE id = ?').get(pdfId);
  if (!pdf) return res.status(404).json({ error: 'PDF no encontrado.' });
  const filePath = path.join(UPLOADS_DIR, pdf.stored_filename);
  db.prepare('DELETE FROM student_pdfs WHERE id = ?').run(pdfId);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  res.json({ ok: true });
});

export default router;
