import { Router } from 'express';
import { db } from '../../baseDatos.js';
import { requireAuth } from '../../autenticacion.js';

const router = Router();
router.use(requireAuth);

// RF12 & RF20: Búsqueda global por nombre, identificación, dependencia o tipo documental con ubicación física
router.get('/global', (req, res) => {
  const { q = '', dependency_id = '', document_type_id = '' } = req.query;
  const term = q.trim();
  const depId = dependency_id ? Number(dependency_id) : null;
  const dtId = document_type_id ? Number(document_type_id) : null;

  if (!term && !depId && !dtId) {
    return res.json({
      folders: [],
      expedientes: [],
      documents: [],
      historical: [],
      students: [],
      borrowers: []
    });
  }

  const like = `%${term}%`;

  // 1. Folders
  const fWhere = [];
  const fParams = [];
  if (term) {
    fWhere.push('(f.code LIKE ? OR f.name LIKE ? OR f.classification_sub LIKE ? OR f.accounting_category LIKE ? OR b.code LIKE ? OR s.code LIKE ?)');
    fParams.push(like, like, like, like, like, like);
  }
  if (depId) { fWhere.push('f.dependency_id = ?'); fParams.push(depId); }
  if (dtId) { fWhere.push('f.document_type_id = ?'); fParams.push(dtId); }

  const folders = db.prepare(`
    SELECT f.id, f.code, f.name, f.classification_group, f.classification_sub, f.status,
      d.name AS dependency_name, dt.name AS document_type_name,
      b.code AS box_code, s.code AS shelf_code, s.location_area,
      COALESCE(NULLIF(f.accounting_category, ''), ac.code, '') AS accounting_category_code
    FROM folders f
    JOIN boxes b ON b.id = f.box_id
    JOIN shelves s ON s.id = b.shelf_id
    JOIN dependencies d ON d.id = f.dependency_id
    JOIN document_types dt ON dt.id = f.document_type_id
    LEFT JOIN document_types ac ON ac.id = f.accounting_category_id
    ${fWhere.length ? 'WHERE ' + fWhere.join(' AND ') : ''}
    ORDER BY f.id DESC LIMIT 50
  `).all(...fParams);

  // 2. Expedientes
  const eWhere = [];
  const eParams = [];
  if (term) {
    eWhere.push('(e.code LIKE ? OR e.name LIKE ? OR e.subject_name LIKE ? OR e.subject_id_number LIKE ?)');
    eParams.push(like, like, like, like);
  }
  if (depId) { eWhere.push('e.dependency_id = ?'); eParams.push(depId); }
  if (dtId) { eWhere.push('e.document_type_id = ?'); eParams.push(dtId); }

  const expedientes = db.prepare(`
    SELECT e.id, e.code, e.name, e.subject_name, e.subject_id_number, e.status,
      d.name AS dependency_name, dt.name AS document_type_name,
      f.code AS folder_code, b.code AS box_code, s.code AS shelf_code, s.location_area
    FROM expedientes e
    JOIN folders f ON f.id = e.folder_id
    JOIN boxes b ON b.id = f.box_id
    JOIN shelves s ON s.id = b.shelf_id
    JOIN dependencies d ON d.id = e.dependency_id
    JOIN document_types dt ON dt.id = e.document_type_id
    ${eWhere.length ? 'WHERE ' + eWhere.join(' AND ') : ''}
    ORDER BY e.id DESC LIMIT 50
  `).all(...eParams);

  // 3. Received Documents
  const dWhere = [];
  const dParams = [];
  if (term) {
    dWhere.push('(rd.consecutive LIKE ? OR rd.title LIKE ? OR rd.person_name LIKE ? OR rd.person_identification LIKE ? OR rd.delivered_by LIKE ? OR rd.accounting_category LIKE ?)');
    dParams.push(like, like, like, like, like, like);
  }
  if (depId) { dWhere.push('rd.dependency_id = ?'); dParams.push(depId); }
  if (dtId) { dWhere.push('rd.document_type_id = ?'); dParams.push(dtId); }

  const documents = db.prepare(`
    SELECT rd.id, rd.consecutive, rd.title, rd.received_date, rd.person_name, rd.person_identification,
      rd.delivered_by, rd.status, d.name AS dependency_name, dt.name AS document_type_name,
      f.code AS folder_code, b.code AS box_code, s.code AS shelf_code
    FROM received_documents rd
    JOIN dependencies d ON d.id = rd.dependency_id
    JOIN document_types dt ON dt.id = rd.document_type_id
    LEFT JOIN folders f ON f.id = rd.folder_id
    LEFT JOIN boxes b ON b.id = f.box_id
    LEFT JOIN shelves s ON s.id = b.shelf_id
    ${dWhere.length ? 'WHERE ' + dWhere.join(' AND ') : ''}
    ORDER BY rd.id DESC LIMIT 50
  `).all(...dParams);

  // 4. Historical
  const hWhere = [];
  const hParams = [];
  if (term) {
    hWhere.push('(h.code LIKE ? OR h.title LIKE ? OR h.person_name LIKE ? OR h.person_identification LIKE ? OR h.period_year LIKE ?)');
    hParams.push(like, like, like, like, like);
  }
  if (depId) { hWhere.push('h.dependency_id = ?'); hParams.push(depId); }
  if (dtId) { hWhere.push('h.document_type_id = ?'); hParams.push(dtId); }

  const historical = db.prepare(`
    SELECT h.id, h.code, h.title, h.period_year, h.person_name, h.person_identification, h.conservation_status,
      d.name AS dependency_name, dt.name AS document_type_name,
      f.code AS folder_code, COALESCE(fb.code, b.code) AS box_code, COALESCE(fs.code, bs.code, s.code) AS shelf_code
    FROM historical_records h
    JOIN dependencies d ON d.id = h.dependency_id
    JOIN document_types dt ON dt.id = h.document_type_id
    LEFT JOIN folders f ON f.id = h.folder_id
    LEFT JOIN boxes fb ON fb.id = f.box_id
    LEFT JOIN shelves fs ON fs.id = fb.shelf_id
    LEFT JOIN boxes b ON b.id = h.box_id
    LEFT JOIN shelves bs ON bs.id = b.shelf_id
    LEFT JOIN shelves s ON s.id = h.shelf_id
    ${hWhere.length ? 'WHERE ' + hWhere.join(' AND ') : ''}
    ORDER BY h.id DESC LIMIT 50
  `).all(...hParams);

  // 5. Students (when searching by name/ID)
  const students = term
    ? db.prepare(`
        SELECT st.id, st.full_name, st.id_type, st.identification, st.grade, st.status,
          f.code AS folder_code, b.code AS box_code, s.code AS shelf_code,
          (SELECT COUNT(*) FROM student_pdfs sp WHERE sp.student_id = st.id) AS pdf_count
        FROM students st
        LEFT JOIN folders f ON f.id = st.folder_id
        LEFT JOIN boxes b ON b.id = f.box_id
        LEFT JOIN shelves s ON s.id = b.shelf_id
        WHERE st.full_name LIKE ? OR st.identification LIKE ? OR st.grade LIKE ?
        ORDER BY st.full_name ASC LIMIT 50
      `).all(like, like, like)
    : [];

  // 6. Borrowers
  const bWhere = [];
  const bParams = [];
  if (term) {
    bWhere.push('(br.full_name LIKE ? OR br.identification LIKE ? OR br.role_position LIKE ?)');
    bParams.push(like, like, like);
  }
  if (depId) { bWhere.push('br.dependency_id = ?'); bParams.push(depId); }

  const borrowers = (term || depId)
    ? db.prepare(`
        SELECT br.id, br.full_name, br.identification, br.role_position, br.phone, d.name AS dependency_name
        FROM borrowers br
        LEFT JOIN dependencies d ON d.id = br.dependency_id
        ${bWhere.length ? 'WHERE ' + bWhere.join(' AND ') : ''}
        ORDER BY br.full_name ASC LIMIT 30
      `).all(...bParams)
    : [];

  res.json({ folders, expedientes, documents, historical, students, borrowers });
});

// RF19, RF23, RF26: Historial y seguimiento de movimientos documentales por periodos
router.get('/movements', (req, res) => {
  const { q = '', movement_type = '', dependency_id = '', from_date = '', to_date = '', limit = '200' } = req.query;
  const where = [];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push('(m.entity_code LIKE ? OR m.entity_title LIKE ? OR m.responsible_name LIKE ? OR m.details LIKE ? OR m.user_name LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (movement_type) { where.push('m.movement_type = ?'); params.push(movement_type); }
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

export default router;
