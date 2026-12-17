import { Router } from 'express';
import { COLS, db } from '../../baseDatos.js';
import { requireAuth, requirePermission } from '../../autenticacion.js';
import { PERMISOS } from '../../permisos.js';

const router = Router();
router.use(requireAuth, requirePermission(PERMISOS.DOCUMENTAL_GESTIONAR));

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

  // 1. Carpetas
  const fWhere = [];
  const fParams = [];
  if (term) {
    fWhere.push('(c.codigo LIKE ? OR c.nombre LIKE ? OR c.subclasificacion LIKE ? OR c.categoria_contable LIKE ? OR cj.codigo LIKE ? OR e.codigo LIKE ?)');
    fParams.push(like, like, like, like, like, like);
  }
  if (depId) { fWhere.push('c.id_dependencia = ?'); fParams.push(depId); }
  if (dtId) { fWhere.push('c.id_tipo_documento = ?'); fParams.push(dtId); }

  const folders = db.prepare(`
    SELECT c.id, c.codigo AS code, c.nombre AS name, c.grupo_clasificacion AS classification_group,
      c.subclasificacion AS classification_sub, c.estado AS status,
      d.nombre AS dependency_name, td.nombre AS document_type_name,
      cj.codigo AS box_code, e.codigo AS shelf_code, e.area_ubicacion AS location_area,
      COALESCE(NULLIF(c.categoria_contable, ''), cc.codigo, '') AS accounting_category_code
    FROM carpetas c
    JOIN cajas cj ON cj.id = c.id_caja
    JOIN estantes e ON e.id = cj.id_estante
    JOIN dependencias d ON d.id = c.id_dependencia
    JOIN tipos_documentales td ON td.id = c.id_tipo_documento
    LEFT JOIN tipos_documentales cc ON cc.id = c.id_categoria_contable
    ${fWhere.length ? 'WHERE ' + fWhere.join(' AND ') : ''}
    ORDER BY c.id DESC LIMIT 50
  `).all(...fParams);

  // 2. Expedientes
  const eWhere = [];
  const eParams = [];
  if (term) {
    eWhere.push('(ex.codigo LIKE ? OR ex.nombre LIKE ? OR ex.nombre_titular LIKE ? OR ex.identificacion_titular LIKE ?)');
    eParams.push(like, like, like, like);
  }
  if (depId) { eWhere.push('ex.id_dependencia = ?'); eParams.push(depId); }
  if (dtId) { eWhere.push('ex.id_tipo_documento = ?'); eParams.push(dtId); }

  const expedientes = db.prepare(`
    SELECT ex.id, ex.codigo AS code, ex.nombre AS name, ex.nombre_titular AS subject_name,
      ex.identificacion_titular AS subject_id_number, ex.estado AS status,
      d.nombre AS dependency_name, td.nombre AS document_type_name,
      c.codigo AS folder_code, cj.codigo AS box_code, e.codigo AS shelf_code, e.area_ubicacion AS location_area
    FROM expedientes ex
    JOIN carpetas c ON c.id = ex.id_carpeta
    JOIN cajas cj ON cj.id = c.id_caja
    JOIN estantes e ON e.id = cj.id_estante
    JOIN dependencias d ON d.id = ex.id_dependencia
    JOIN tipos_documentales td ON td.id = ex.id_tipo_documento
    ${eWhere.length ? 'WHERE ' + eWhere.join(' AND ') : ''}
    ORDER BY ex.id DESC LIMIT 50
  `).all(...eParams);

  // 3. Documentos Recibidos
  const dWhere = [];
  const dParams = [];
  if (term) {
    dWhere.push('(dr.consecutivo LIKE ? OR dr.titulo LIKE ? OR dr.nombre_persona LIKE ? OR dr.identificacion_persona LIKE ? OR dr.entregado_por LIKE ? OR dr.categoria_contable LIKE ?)');
    dParams.push(like, like, like, like, like, like);
  }
  if (depId) { dWhere.push('dr.id_dependencia = ?'); dParams.push(depId); }
  if (dtId) { dWhere.push('dr.id_tipo_documento = ?'); dParams.push(dtId); }

  const documents = db.prepare(`
    SELECT dr.id, dr.consecutivo AS consecutive, dr.titulo AS title, dr.fecha_recepcion AS received_date,
      dr.nombre_persona AS person_name, dr.identificacion_persona AS person_identification,
      dr.entregado_por AS delivered_by, dr.estado AS status, d.nombre AS dependency_name, td.nombre AS document_type_name,
      c.codigo AS folder_code, cj.codigo AS box_code, e.codigo AS shelf_code
    FROM documentos_recibidos dr
    JOIN dependencias d ON d.id = dr.id_dependencia
    JOIN tipos_documentales td ON td.id = dr.id_tipo_documento
    LEFT JOIN carpetas c ON c.id = dr.id_carpeta
    LEFT JOIN cajas cj ON cj.id = c.id_caja
    LEFT JOIN estantes e ON e.id = cj.id_estante
    ${dWhere.length ? 'WHERE ' + dWhere.join(' AND ') : ''}
    ORDER BY dr.id DESC LIMIT 50
  `).all(...dParams);

  // 4. Registros Históricos
  const hWhere = [];
  const hParams = [];
  if (term) {
    hWhere.push('(rh.codigo LIKE ? OR rh.titulo LIKE ? OR rh.nombre_persona LIKE ? OR rh.identificacion_persona LIKE ? OR rh.periodo_anio LIKE ?)');
    hParams.push(like, like, like, like, like);
  }
  if (depId) { hWhere.push('rh.id_dependencia = ?'); hParams.push(depId); }
  if (dtId) { hWhere.push('rh.id_tipo_documento = ?'); hParams.push(dtId); }

  const historical = db.prepare(`
    SELECT rh.id, rh.codigo AS code, rh.titulo AS title, rh.periodo_anio AS period_year,
      rh.nombre_persona AS person_name, rh.identificacion_persona AS person_identification,
      rh.estado_conservacion AS conservation_status,
      d.nombre AS dependency_name, td.nombre AS document_type_name,
      c.codigo AS folder_code, COALESCE(ccj.codigo, cj.codigo) AS box_code,
      COALESCE(ce.codigo, cje.codigo, e.codigo) AS shelf_code
    FROM registros_historicos rh
    JOIN dependencias d ON d.id = rh.id_dependencia
    JOIN tipos_documentales td ON td.id = rh.id_tipo_documento
    LEFT JOIN carpetas c ON c.id = rh.id_carpeta
    LEFT JOIN cajas ccj ON ccj.id = c.id_caja
    LEFT JOIN estantes ce ON ce.id = ccj.id_estante
    LEFT JOIN cajas cj ON cj.id = rh.id_caja
    LEFT JOIN estantes cje ON cje.id = cj.id_estante
    LEFT JOIN estantes e ON e.id = rh.id_estante
    ${hWhere.length ? 'WHERE ' + hWhere.join(' AND ') : ''}
    ORDER BY rh.id DESC LIMIT 50
  `).all(...hParams);

  // 5. Estudiantes
  const students = term
    ? db.prepare(`
        SELECT es.id, es.nombre_completo AS full_name, es.tipo_identificacion AS id_type,
          es.identificacion AS identification, es.grado AS grade, es.estado AS status,
          c.codigo AS folder_code, cj.codigo AS box_code, e.codigo AS shelf_code,
          (SELECT COUNT(*) FROM pdfs_estudiantes pe WHERE pe.id_estudiante = es.id) AS pdf_count
        FROM estudiantes es
        LEFT JOIN carpetas c ON c.id = es.id_carpeta
        LEFT JOIN cajas cj ON cj.id = c.id_caja
        LEFT JOIN estantes e ON e.id = cj.id_estante
        WHERE es.nombre_completo LIKE ? OR es.identificacion LIKE ? OR es.grado LIKE ?
        ORDER BY es.nombre_completo ASC LIMIT 50
      `).all(like, like, like)
    : [];

  // 6. Responsables de préstamo
  const bWhere = [];
  const bParams = [];
  if (term) {
    bWhere.push('(rp.nombre_completo LIKE ? OR rp.identificacion LIKE ? OR rp.cargo LIKE ?)');
    bParams.push(like, like, like);
  }
  if (depId) { bWhere.push('rp.id_dependencia = ?'); bParams.push(depId); }

  const borrowers = (term || depId)
    ? db.prepare(`
        SELECT rp.id, rp.nombre_completo AS full_name, rp.identificacion AS identification,
          rp.cargo AS role_position, rp.telefono AS phone, d.nombre AS dependency_name
        FROM responsables_prestamo rp
        LEFT JOIN dependencias d ON d.id = rp.id_dependencia
        ${bWhere.length ? 'WHERE ' + bWhere.join(' AND ') : ''}
        ORDER BY rp.nombre_completo ASC LIMIT 30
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
    where.push('(m.codigo_entidad LIKE ? OR m.titulo_entidad LIKE ? OR m.nombre_responsable LIKE ? OR m.detalles LIKE ? OR m.nombre_usuario LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (movement_type) { where.push('m.tipo_movimiento = ?'); params.push(movement_type); }
  if (dependency_id) { where.push('m.id_dependencia = ?'); params.push(Number(dependency_id)); }
  if (from_date) { where.push('m.fecha_movimiento >= ?'); params.push(from_date); }
  if (to_date) { where.push('m.fecha_movimiento <= ?'); params.push(to_date); }

  const maxLimit = Math.min(1000, Math.max(10, Number(limit) || 200));
  const movements = db.prepare(`
    SELECT ${COLS.movimiento('m.')}, d.nombre AS dependency_name, COALESCE(u.nombre_completo, m.nombre_usuario) AS user_name
    FROM movimientos m
    LEFT JOIN dependencias d ON d.id = m.id_dependencia
    LEFT JOIN usuarios u ON u.id = m.id_usuario
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY m.fecha_movimiento DESC, m.id DESC
    LIMIT ${maxLimit}
  `).all(...params);

  res.json({ movements });
});

export default router;
