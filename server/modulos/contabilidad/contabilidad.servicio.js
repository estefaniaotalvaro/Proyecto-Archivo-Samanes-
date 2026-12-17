import { COLS, db, generateConsecutive, logMovement, resolveAccountingCategory, withTransaction } from '../../baseDatos.js';

export function listAccountingUnits() {
  const units = db.prepare(`SELECT ${COLS.unidadContable()} FROM unidades_contables ORDER BY id ASC`).all();
  return units.map((u) => ({
    ...u,
    documents_count: db.prepare(
      "SELECT COUNT(*) AS c FROM documentos_recibidos WHERE grupo_clasificacion = 'Contabilidad' AND subclasificacion = ?"
    ).get(u.name).c,
    folders_count: db.prepare(
      "SELECT COUNT(*) AS c FROM carpetas WHERE grupo_clasificacion = 'Contabilidad' AND subclasificacion = ?"
    ).get(u.name).c
  }));
}

export function createAccountingUnit({ name, description = '' }) {
  const cleanName = (name || '').trim();
  if (!cleanName) {
    throw Object.assign(new Error('El nombre de la unidad contable es obligatorio.'), { statusCode: 400 });
  }
  const dup = db.prepare('SELECT id FROM unidades_contables WHERE LOWER(nombre) = LOWER(?)').get(cleanName);
  if (dup) {
    throw Object.assign(new Error(`Ya existe una unidad contable llamada "${cleanName}".`), { statusCode: 400 });
  }
  const r = db.prepare('INSERT INTO unidades_contables (nombre, descripcion) VALUES (?, ?)').run(cleanName, description.trim());
  const created = db.prepare(`SELECT ${COLS.unidadContable()} FROM unidades_contables WHERE id = ?`).get(r.lastInsertRowid);
  return { ...created, documents_count: 0, folders_count: 0 };
}

export function updateAccountingUnit(id, { name, description, active }) {
  const existing = db.prepare('SELECT * FROM unidades_contables WHERE id = ?').get(id);
  if (!existing) return null;

  const cleanName = (name ?? existing.nombre).trim();
  if (!cleanName) {
    throw Object.assign(new Error('El nombre de la unidad contable es obligatorio.'), { statusCode: 400 });
  }
  const dup = db.prepare('SELECT id FROM unidades_contables WHERE LOWER(nombre) = LOWER(?) AND id != ?').get(cleanName, id);
  if (dup) {
    throw Object.assign(new Error(`Ya existe otra unidad contable llamada "${cleanName}".`), { statusCode: 400 });
  }

  withTransaction(() => {
    db.prepare('UPDATE unidades_contables SET nombre = ?, descripcion = ?, activo = ? WHERE id = ?').run(
      cleanName,
      (description ?? existing.descripcion).trim(),
      typeof active === 'boolean' ? (active ? 1 : 0) : existing.activo,
      id
    );
    if (cleanName !== existing.nombre) {
      db.prepare(
        "UPDATE documentos_recibidos SET subclasificacion = ?, fecha_actualizacion = datetime('now', 'localtime') WHERE grupo_clasificacion = 'Contabilidad' AND subclasificacion = ?"
      ).run(cleanName, existing.nombre);
      db.prepare(
        "UPDATE carpetas SET subclasificacion = ?, fecha_actualizacion = datetime('now', 'localtime') WHERE grupo_clasificacion = 'Contabilidad' AND subclasificacion = ?"
      ).run(cleanName, existing.nombre);
    }
  });

  const updated = db.prepare(`SELECT ${COLS.unidadContable()} FROM unidades_contables WHERE id = ?`).get(id);
  return {
    ...updated,
    documents_count: db.prepare(
      "SELECT COUNT(*) AS c FROM documentos_recibidos WHERE grupo_clasificacion = 'Contabilidad' AND subclasificacion = ?"
    ).get(updated.name).c,
    folders_count: db.prepare(
      "SELECT COUNT(*) AS c FROM carpetas WHERE grupo_clasificacion = 'Contabilidad' AND subclasificacion = ?"
    ).get(updated.name).c
  };
}

export function deleteAccountingUnit(id) {
  const existing = db.prepare('SELECT * FROM unidades_contables WHERE id = ?').get(id);
  if (!existing) return false;
  const docsCount = db.prepare(
    "SELECT COUNT(*) AS c FROM documentos_recibidos WHERE grupo_clasificacion = 'Contabilidad' AND subclasificacion = ?"
  ).get(existing.nombre).c;
  const foldersCount = db.prepare(
    "SELECT COUNT(*) AS c FROM carpetas WHERE grupo_clasificacion = 'Contabilidad' AND subclasificacion = ?"
  ).get(existing.nombre).c;
  if (docsCount > 0 || foldersCount > 0) {
    throw Object.assign(
      new Error(`No se puede eliminar "${existing.nombre}" porque tiene ${docsCount} documento(s) y ${foldersCount} carpeta(s) asociados.`),
      { statusCode: 400 }
    );
  }
  db.prepare('DELETE FROM unidades_contables WHERE id = ?').run(id);
  return true;
}

export function getAccountingSummary() {
  const docsCount = db.prepare(
    "SELECT COUNT(*) AS c FROM documentos_recibidos WHERE grupo_clasificacion = 'Contabilidad'"
  ).get().c;
  const foldersCount = db.prepare(
    "SELECT COUNT(*) AS c FROM carpetas WHERE grupo_clasificacion = 'Contabilidad'"
  ).get().c;
  const docsWithNovelty = db.prepare(
    "SELECT COUNT(*) AS c FROM documentos_recibidos WHERE grupo_clasificacion = 'Contabilidad' AND estado = 'Con novedad'"
  ).get().c;

  const units = listAccountingUnits();
  const bySubgroup = units.map((u) => ({
    id: u.id,
    subgroup: u.name,
    documents_count: u.documents_count,
    folders_count: u.folders_count
  }));

  const categories = listAccountingCategoriesSummary();

  return {
    totals: {
      documents: docsCount,
      folders: foldersCount,
      docs_with_novelty: docsWithNovelty,
      categories_used: categories.filter((c) => c.docs_count > 0 || c.folders_count > 0).length
    },
    units,
    by_subgroup: bySubgroup,
    categories
  };
}

export function listAccountingCategoriesSummary() {
  const map = new Map();

  const refRows = db.prepare(
    "SELECT id, codigo, nombre, descripcion, activo FROM tipos_documentales WHERE tipo_categoria = 'contable' ORDER BY codigo ASC"
  ).all();
  for (const r of refRows) {
    map.set(r.codigo.toLowerCase(), {
      id: r.id,
      code: r.codigo,
      name: r.nombre,
      description: r.descripcion,
      is_reference: true,
      docs_count: 0,
      folders_count: 0
    });
  }

  const docCats = db.prepare(`
    SELECT COALESCE(NULLIF(TRIM(dr.categoria_contable), ''), cc.codigo, '') AS cat_code, COUNT(*) AS c
    FROM documentos_recibidos dr
    LEFT JOIN tipos_documentales cc ON cc.id = dr.id_categoria_contable
    WHERE dr.grupo_clasificacion = 'Contabilidad'
      AND COALESCE(NULLIF(TRIM(dr.categoria_contable), ''), cc.codigo, '') != ''
    GROUP BY LOWER(cat_code)
  `).all();

  for (const row of docCats) {
    const key = row.cat_code.toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        id: null,
        code: row.cat_code,
        name: row.cat_code,
        description: 'Categoría ingresada libremente por el usuario.',
        is_reference: false,
        docs_count: 0,
        folders_count: 0
      });
    }
    map.get(key).docs_count += row.c;
  }

  const folderCats = db.prepare(`
    SELECT COALESCE(NULLIF(TRIM(c.categoria_contable), ''), cc.codigo, '') AS cat_code, COUNT(*) AS c
    FROM carpetas c
    LEFT JOIN tipos_documentales cc ON cc.id = c.id_categoria_contable
    WHERE c.grupo_clasificacion = 'Contabilidad'
      AND COALESCE(NULLIF(TRIM(c.categoria_contable), ''), cc.codigo, '') != ''
    GROUP BY LOWER(cat_code)
  `).all();

  for (const row of folderCats) {
    const key = row.cat_code.toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        id: null,
        code: row.cat_code,
        name: row.cat_code,
        description: 'Categoría ingresada libremente por el usuario.',
        is_reference: false,
        docs_count: 0,
        folders_count: 0
      });
    }
    map.get(key).folders_count += row.c;
  }

  return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code, 'es'));
}

export function listAccountingDocuments(filters = {}) {
  const {
    q = '',
    classification_sub = '',
    accounting_category = '',
    document_type_id = '',
    status = '',
    from_date = '',
    to_date = ''
  } = filters;

  const where = ["dr.grupo_clasificacion = 'Contabilidad'"];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push(`(
      dr.consecutivo LIKE ? OR dr.titulo LIKE ? OR dr.entregado_por LIKE ?
      OR dr.recibido_por LIKE ? OR dr.nombre_persona LIKE ? OR dr.identificacion_persona LIKE ?
      OR dr.observaciones LIKE ? OR dr.categoria_contable LIKE ? OR cc.codigo LIKE ?
    )`);
    params.push(like, like, like, like, like, like, like, like, like);
  }
  if (classification_sub) {
    where.push('dr.subclasificacion = ?');
    params.push(classification_sub);
  }
  if (accounting_category.trim()) {
    const likeCat = `%${accounting_category.trim()}%`;
    where.push("(COALESCE(NULLIF(dr.categoria_contable, ''), cc.codigo, '') LIKE ?)");
    params.push(likeCat);
  }
  if (document_type_id) {
    where.push('dr.id_tipo_documento = ?');
    params.push(Number(document_type_id));
  }
  if (status) {
    where.push('dr.estado = ?');
    params.push(status);
  }
  if (from_date) {
    where.push('dr.fecha_recepcion >= ?');
    params.push(from_date);
  }
  if (to_date) {
    where.push('dr.fecha_recepcion <= ?');
    params.push(to_date);
  }

  return db.prepare(`
    SELECT ${COLS.documentoRecibido('dr.')},
      d.nombre AS dependency_name,
      td.nombre AS document_type_name,
      COALESCE(NULLIF(dr.categoria_contable, ''), cc.codigo, '') AS accounting_category_code,
      COALESCE(cc.nombre, NULLIF(dr.categoria_contable, ''), '') AS accounting_category_name,
      c.codigo AS folder_code, c.nombre AS folder_name,
      cj.codigo AS box_code, e.codigo AS shelf_code,
      (
        (SELECT COUNT(*) FROM movimientos m WHERE m.tipo_entidad = 'received_document' AND m.id_entidad = dr.id AND m.tipo_nota != '')
        + CASE WHEN TRIM(dr.observaciones) != '' THEN 1 ELSE 0 END
      ) AS notes_count
    FROM documentos_recibidos dr
    JOIN dependencias d ON d.id = dr.id_dependencia
    JOIN tipos_documentales td ON td.id = dr.id_tipo_documento
    LEFT JOIN tipos_documentales cc ON cc.id = dr.id_categoria_contable
    LEFT JOIN carpetas c ON c.id = dr.id_carpeta
    LEFT JOIN cajas cj ON cj.id = c.id_caja
    LEFT JOIN estantes e ON e.id = cj.id_estante
    WHERE ${where.join(' AND ')}
    ORDER BY dr.fecha_recepcion DESC, dr.id DESC
  `).all(...params);
}

export function createAccountingDocument(payload, user) {
  const {
    consecutive,
    received_date,
    delivery_date = '',
    dependency_id,
    document_type_id,
    classification_sub = '',
    accounting_category = '',
    accounting_category_id = null,
    title,
    person_name = '',
    person_identification = '',
    delivered_by,
    received_by,
    quantity = 1,
    folder_id = null,
    status = 'Recibido',
    observations = ''
  } = payload;

  const finalConsecutive = consecutive?.trim()
    ? consecutive.trim().toUpperCase()
    : generateConsecutive('documentos_recibidos', 'ENT');
  if (db.prepare('SELECT id FROM documentos_recibidos WHERE LOWER(consecutivo) = LOWER(?)').get(finalConsecutive)) {
    throw Object.assign(new Error(`Ya existe un documento contable o recibido con el consecutivo "${finalConsecutive}".`), { statusCode: 400 });
  }
  const finalReceivedBy = received_by?.trim() || user.full_name;
  const qty = Math.max(1, Number(quantity) || 1);
  const resolvedCat = resolveAccountingCategory(accounting_category, accounting_category_id);

  const r = db.prepare(`
    INSERT INTO documentos_recibidos (
      consecutivo, fecha_recepcion, fecha_entrega, id_dependencia, id_tipo_documento,
      grupo_clasificacion, subclasificacion, categoria_contable, id_categoria_contable,
      titulo, nombre_persona, identificacion_persona, entregado_por, recibido_por,
      cantidad, id_carpeta, estado, observaciones, creado_por
    ) VALUES (?, ?, ?, ?, ?, 'Contabilidad', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    finalConsecutive,
    received_date,
    delivery_date || received_date,
    Number(dependency_id),
    Number(document_type_id),
    classification_sub || '',
    resolvedCat.categoria_contable,
    resolvedCat.id_categoria_contable,
    title.trim(),
    person_name.trim(),
    person_identification.trim(),
    delivered_by.trim(),
    finalReceivedBy,
    qty,
    folder_id ? Number(folder_id) : null,
    status,
    observations.trim(),
    user.full_name
  );

  const created = db.prepare(`SELECT ${COLS.documentoRecibido()} FROM documentos_recibidos WHERE id = ?`).get(r.lastInsertRowid);
  logMovement({
    movement_date: received_date,
    movement_type: 'Recepción',
    entity_type: 'received_document',
    entity_id: created.id,
    entity_code: created.consecutive,
    entity_title: created.title,
    dependency_id: created.dependency_id,
    user_id: user.id,
    responsible_name: created.delivered_by,
    details: `Documento contable registrado (${qty} und.). Unidad: ${classification_sub || 'N/D'}${resolvedCat.categoria_contable ? ` • Cat. Contable: ${resolvedCat.categoria_contable}` : ''}.`,
    user_name: user.full_name
  });

  return created;
}

export function updateAccountingDocument(id, payload) {
  const existing = db.prepare("SELECT * FROM documentos_recibidos WHERE id = ? AND grupo_clasificacion = 'Contabilidad'").get(id);
  if (!existing) return null;

  const {
    consecutive,
    received_date,
    delivery_date,
    dependency_id,
    document_type_id,
    classification_sub,
    accounting_category,
    accounting_category_id,
    title,
    person_name,
    person_identification,
    delivered_by,
    received_by,
    quantity,
    folder_id,
    status,
    observations
  } = payload;

  const resolvedCat = accounting_category !== undefined
    ? resolveAccountingCategory(accounting_category, null)
    : resolveAccountingCategory(existing.categoria_contable, accounting_category_id ?? existing.id_categoria_contable);

  db.prepare(`
    UPDATE documentos_recibidos SET
      consecutivo = ?, fecha_recepcion = ?, fecha_entrega = ?, id_dependencia = ?, id_tipo_documento = ?,
      grupo_clasificacion = 'Contabilidad', subclasificacion = ?,
      categoria_contable = ?, id_categoria_contable = ?,
      titulo = ?, nombre_persona = ?, identificacion_persona = ?, entregado_por = ?, recibido_por = ?,
      cantidad = ?, id_carpeta = ?, estado = ?, observaciones = ?, fecha_actualizacion = datetime('now', 'localtime')
    WHERE id = ?
  `).run(
    (consecutive || existing.consecutivo).trim().toUpperCase(),
    received_date,
    delivery_date ?? existing.fecha_entrega,
    Number(dependency_id),
    Number(document_type_id),
    classification_sub ?? existing.subclasificacion,
    resolvedCat.categoria_contable,
    resolvedCat.id_categoria_contable,
    title.trim(),
    (person_name ?? existing.nombre_persona).trim(),
    (person_identification ?? existing.identificacion_persona).trim(),
    delivered_by.trim(),
    (received_by || existing.recibido_por).trim(),
    Math.max(1, Number(quantity) || 1),
    folder_id ? Number(folder_id) : null,
    status || existing.estado,
    (observations ?? existing.observaciones).trim(),
    id
  );

  return db.prepare(`SELECT ${COLS.documentoRecibido()} FROM documentos_recibidos WHERE id = ?`).get(id);
}

export function listAccountingFolders(filters = {}) {
  const {
    q = '',
    classification_sub = '',
    accounting_category = '',
    box_id = '',
    status = ''
  } = filters;

  const where = ["c.grupo_clasificacion = 'Contabilidad'"];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push('(c.codigo LIKE ? OR c.nombre LIKE ? OR c.observaciones LIKE ? OR c.categoria_contable LIKE ? OR cc.codigo LIKE ? OR cj.codigo LIKE ? OR e.codigo LIKE ?)');
    params.push(like, like, like, like, like, like, like);
  }
  if (classification_sub) {
    where.push('c.subclasificacion = ?');
    params.push(classification_sub);
  }
  if (accounting_category.trim()) {
    const likeCat = `%${accounting_category.trim()}%`;
    where.push("(COALESCE(NULLIF(c.categoria_contable, ''), cc.codigo, '') LIKE ?)");
    params.push(likeCat);
  }
  if (box_id) {
    where.push('c.id_caja = ?');
    params.push(Number(box_id));
  }
  if (status) {
    where.push('c.estado = ?');
    params.push(status);
  }

  return db.prepare(`
    SELECT ${COLS.carpeta('c.')},
      cj.codigo AS box_code, cj.etiqueta_nivel AS level_label, cj.maximo_carpetas AS max_folders,
      e.id AS shelf_id, e.codigo AS shelf_code, e.nombre AS shelf_name, e.area_ubicacion AS location_area,
      d.nombre AS dependency_name,
      td.nombre AS document_type_name,
      COALESCE(NULLIF(c.categoria_contable, ''), cc.codigo, '') AS accounting_category_code,
      COALESCE(cc.nombre, NULLIF(c.categoria_contable, ''), '') AS accounting_category_name,
      (SELECT COUNT(*) FROM expedientes ex WHERE ex.id_carpeta = c.id) AS expediente_count
    FROM carpetas c
    JOIN cajas cj ON cj.id = c.id_caja
    JOIN estantes e ON e.id = cj.id_estante
    JOIN dependencias d ON d.id = c.id_dependencia
    JOIN tipos_documentales td ON td.id = c.id_tipo_documento
    LEFT JOIN tipos_documentales cc ON cc.id = c.id_categoria_contable
    WHERE ${where.join(' AND ')}
    ORDER BY c.id DESC
  `).all(...params);
}

export function createAccountingFolder(payload, user) {
  const {
    code,
    name,
    box_id,
    dependency_id,
    document_type_id,
    classification_sub = '',
    accounting_category = '',
    accounting_category_id = null,
    year = 2027,
    folios_count = 0,
    status = 'Disponible',
    notes = ''
  } = payload;

  const cleanCode = code.trim().toUpperCase();
  if (db.prepare('SELECT id FROM carpetas WHERE LOWER(codigo) = LOWER(?)').get(cleanCode)) {
    throw Object.assign(new Error(`Ya existe una carpeta registrada con el código "${cleanCode}".`), { statusCode: 400 });
  }
  const box = db.prepare(
    'SELECT cj.*, e.codigo AS shelf_code FROM cajas cj JOIN estantes e ON e.id = cj.id_estante WHERE cj.id = ?'
  ).get(Number(box_id));
  if (!box) throw Object.assign(new Error('La caja seleccionada no existe.'), { statusCode: 400 });
  const currentInBox = db.prepare('SELECT COUNT(*) AS c FROM carpetas WHERE id_caja = ?').get(box.id).c;
  if (currentInBox >= box.maximo_carpetas) {
    throw Object.assign(
      new Error(`La caja ${box.codigo} ya alcanzó su capacidad máxima (${currentInBox}/${box.maximo_carpetas} carpetas). Seleccione otra caja o amplíe su capacidad.`),
      { statusCode: 400 }
    );
  }

  const resolvedCat = resolveAccountingCategory(accounting_category, accounting_category_id);

  const r = db.prepare(`
    INSERT INTO carpetas (
      codigo, nombre, id_caja, id_dependencia, id_tipo_documento,
      grupo_clasificacion, subclasificacion, categoria_contable, id_categoria_contable,
      anio, cantidad_folios, estado, observaciones, creado_por
    ) VALUES (?, ?, ?, ?, ?, 'Contabilidad', ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    code.trim().toUpperCase(),
    name.trim(),
    Number(box_id),
    Number(dependency_id),
    Number(document_type_id),
    classification_sub || '',
    resolvedCat.categoria_contable,
    resolvedCat.id_categoria_contable,
    Number(year) || 2027,
    Math.max(0, Number(folios_count) || 0),
    status,
    notes.trim(),
    user.full_name
  );

  const created = db.prepare(`SELECT ${COLS.carpeta()} FROM carpetas WHERE id = ?`).get(r.lastInsertRowid);
  logMovement({
    movement_type: 'Ubicación',
    entity_type: 'folder',
    entity_id: created.id,
    entity_code: created.code,
    entity_title: created.name,
    dependency_id: created.dependency_id,
    user_id: user.id,
    details: `Carpeta contable registrada en Estante ${box.shelf_code} / Caja ${box.codigo}. Unidad: ${classification_sub || 'N/D'}${resolvedCat.categoria_contable ? ` • Cat. Contable: ${resolvedCat.categoria_contable}` : ''}.`,
    user_name: user.full_name
  });

  return created;
}

export function updateAccountingFolder(id, payload, user) {
  const existing = db.prepare("SELECT * FROM carpetas WHERE id = ? AND grupo_clasificacion = 'Contabilidad'").get(id);
  if (!existing) return null;

  const {
    code,
    name,
    box_id,
    dependency_id,
    document_type_id,
    classification_sub,
    accounting_category,
    accounting_category_id,
    year,
    folios_count,
    status,
    notes
  } = payload;

  const nextBoxId = Number(box_id);
  if (nextBoxId !== existing.id_caja) {
    const cleanCode = code.trim().toUpperCase();
  if (db.prepare('SELECT id FROM carpetas WHERE LOWER(codigo) = LOWER(?)').get(cleanCode)) {
    throw Object.assign(new Error(`Ya existe una carpeta registrada con el código "${cleanCode}".`), { statusCode: 400 });
  }
  const box = db.prepare('SELECT * FROM cajas WHERE id = ?').get(nextBoxId);
    if (!box) throw Object.assign(new Error('La caja destino no existe.'), { statusCode: 400 });
    const currentInBox = db.prepare('SELECT COUNT(*) AS c FROM carpetas WHERE id_caja = ?').get(box.id).c;
    if (currentInBox >= box.maximo_carpetas) {
      throw Object.assign(
        new Error(`La caja destino ${box.codigo} ya está llena (${currentInBox}/${box.maximo_carpetas} carpetas).`),
        { statusCode: 400 }
      );
    }
  }

  const resolvedCat = accounting_category !== undefined
    ? resolveAccountingCategory(accounting_category, null)
    : resolveAccountingCategory(existing.categoria_contable, accounting_category_id ?? existing.id_categoria_contable);

  db.prepare(`
    UPDATE carpetas SET
      codigo = ?, nombre = ?, id_caja = ?, id_dependencia = ?, id_tipo_documento = ?,
      grupo_clasificacion = 'Contabilidad', subclasificacion = ?,
      categoria_contable = ?, id_categoria_contable = ?,
      anio = ?, cantidad_folios = ?, estado = ?, observaciones = ?, fecha_actualizacion = datetime('now', 'localtime')
    WHERE id = ?
  `).run(
    code.trim().toUpperCase(),
    name.trim(),
    nextBoxId,
    Number(dependency_id),
    Number(document_type_id),
    classification_sub ?? existing.subclasificacion,
    resolvedCat.categoria_contable,
    resolvedCat.id_categoria_contable,
    Number(year) || existing.anio,
    Math.max(0, Number(folios_count) || 0),
    status || existing.estado,
    (notes ?? existing.observaciones).trim(),
    id
  );

  if (nextBoxId !== existing.id_caja) {
    const cleanCode = code.trim().toUpperCase();
  if (db.prepare('SELECT id FROM carpetas WHERE LOWER(codigo) = LOWER(?)').get(cleanCode)) {
    throw Object.assign(new Error(`Ya existe una carpeta registrada con el código "${cleanCode}".`), { statusCode: 400 });
  }
  const box = db.prepare('SELECT cj.codigo, e.codigo AS shelf_code FROM cajas cj JOIN estantes e ON e.id = cj.id_estante WHERE cj.id = ?').get(nextBoxId);
    logMovement({
      movement_type: 'Ubicación',
      entity_type: 'folder',
      entity_id: id,
      entity_code: code.trim().toUpperCase(),
      entity_title: name.trim(),
      dependency_id: Number(dependency_id),
      user_id: user.id,
      details: `Carpeta contable reubicada a Estante ${box.shelf_code} / Caja ${box.codigo}.`,
      user_name: user.full_name
    });
  }

  return db.prepare(`SELECT ${COLS.carpeta()} FROM carpetas WHERE id = ?`).get(id);
}
