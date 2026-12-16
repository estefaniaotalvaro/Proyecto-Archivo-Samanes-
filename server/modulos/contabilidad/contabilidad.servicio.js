import { db, generateConsecutive, logMovement, resolveAccountingCategory, withTransaction } from '../../baseDatos.js';

export function listAccountingUnits() {
  const units = db.prepare('SELECT * FROM accounting_units ORDER BY id ASC').all();
  return units.map((u) => ({
    ...u,
    documents_count: db.prepare(
      "SELECT COUNT(*) AS c FROM received_documents WHERE classification_group = 'Contabilidad' AND classification_sub = ?"
    ).get(u.name).c,
    folders_count: db.prepare(
      "SELECT COUNT(*) AS c FROM folders WHERE classification_group = 'Contabilidad' AND classification_sub = ?"
    ).get(u.name).c
  }));
}

export function createAccountingUnit({ name, description = '' }) {
  const cleanName = (name || '').trim();
  if (!cleanName) {
    throw Object.assign(new Error('El nombre de la unidad contable es obligatorio.'), { statusCode: 400 });
  }
  const dup = db.prepare('SELECT id FROM accounting_units WHERE LOWER(name) = LOWER(?)').get(cleanName);
  if (dup) {
    throw Object.assign(new Error(`Ya existe una unidad contable llamada "${cleanName}".`), { statusCode: 400 });
  }
  const r = db.prepare('INSERT INTO accounting_units (name, description) VALUES (?, ?)').run(cleanName, description.trim());
  const created = db.prepare('SELECT * FROM accounting_units WHERE id = ?').get(r.lastInsertRowid);
  return { ...created, documents_count: 0, folders_count: 0 };
}

export function updateAccountingUnit(id, { name, description, active }) {
  const existing = db.prepare('SELECT * FROM accounting_units WHERE id = ?').get(id);
  if (!existing) return null;

  const cleanName = (name ?? existing.name).trim();
  if (!cleanName) {
    throw Object.assign(new Error('El nombre de la unidad contable es obligatorio.'), { statusCode: 400 });
  }
  const dup = db.prepare('SELECT id FROM accounting_units WHERE LOWER(name) = LOWER(?) AND id != ?').get(cleanName, id);
  if (dup) {
    throw Object.assign(new Error(`Ya existe otra unidad contable llamada "${cleanName}".`), { statusCode: 400 });
  }

  withTransaction(() => {
    db.prepare('UPDATE accounting_units SET name = ?, description = ?, active = ? WHERE id = ?').run(
      cleanName,
      (description ?? existing.description).trim(),
      typeof active === 'boolean' ? (active ? 1 : 0) : existing.active,
      id
    );
    if (cleanName !== existing.name) {
      db.prepare(
        "UPDATE received_documents SET classification_sub = ?, updated_at = datetime('now', 'localtime') WHERE classification_group = 'Contabilidad' AND classification_sub = ?"
      ).run(cleanName, existing.name);
      db.prepare(
        "UPDATE folders SET classification_sub = ?, updated_at = datetime('now', 'localtime') WHERE classification_group = 'Contabilidad' AND classification_sub = ?"
      ).run(cleanName, existing.name);
    }
  });

  const updated = db.prepare('SELECT * FROM accounting_units WHERE id = ?').get(id);
  return {
    ...updated,
    documents_count: db.prepare(
      "SELECT COUNT(*) AS c FROM received_documents WHERE classification_group = 'Contabilidad' AND classification_sub = ?"
    ).get(updated.name).c,
    folders_count: db.prepare(
      "SELECT COUNT(*) AS c FROM folders WHERE classification_group = 'Contabilidad' AND classification_sub = ?"
    ).get(updated.name).c
  };
}

export function deleteAccountingUnit(id) {
  const existing = db.prepare('SELECT * FROM accounting_units WHERE id = ?').get(id);
  if (!existing) return false;
  const docsCount = db.prepare(
    "SELECT COUNT(*) AS c FROM received_documents WHERE classification_group = 'Contabilidad' AND classification_sub = ?"
  ).get(existing.name).c;
  const foldersCount = db.prepare(
    "SELECT COUNT(*) AS c FROM folders WHERE classification_group = 'Contabilidad' AND classification_sub = ?"
  ).get(existing.name).c;
  if (docsCount > 0 || foldersCount > 0) {
    throw Object.assign(
      new Error(`No se puede eliminar "${existing.name}" porque tiene ${docsCount} documento(s) y ${foldersCount} carpeta(s) asociados.`),
      { statusCode: 400 }
    );
  }
  db.prepare('DELETE FROM accounting_units WHERE id = ?').run(id);
  return true;
}

export function getAccountingSummary() {
  const docsCount = db.prepare(
    "SELECT COUNT(*) AS c FROM received_documents WHERE classification_group = 'Contabilidad'"
  ).get().c;
  const foldersCount = db.prepare(
    "SELECT COUNT(*) AS c FROM folders WHERE classification_group = 'Contabilidad'"
  ).get().c;
  const docsWithNovelty = db.prepare(
    "SELECT COUNT(*) AS c FROM received_documents WHERE classification_group = 'Contabilidad' AND status = 'Con novedad'"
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
  // Combine predefined reference categories with any custom free-text categories entered by users
  const map = new Map();

  const refRows = db.prepare(
    "SELECT id, code, name, description, active FROM document_types WHERE category_type = 'accounting' ORDER BY code ASC"
  ).all();
  for (const r of refRows) {
    map.set(r.code.toLowerCase(), {
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      is_reference: true,
      docs_count: 0,
      folders_count: 0
    });
  }

  const docCats = db.prepare(`
    SELECT COALESCE(NULLIF(TRIM(rd.accounting_category), ''), ac.code, '') AS cat_code, COUNT(*) AS c
    FROM received_documents rd
    LEFT JOIN document_types ac ON ac.id = rd.accounting_category_id
    WHERE rd.classification_group = 'Contabilidad'
      AND COALESCE(NULLIF(TRIM(rd.accounting_category), ''), ac.code, '') != ''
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
    SELECT COALESCE(NULLIF(TRIM(f.accounting_category), ''), ac.code, '') AS cat_code, COUNT(*) AS c
    FROM folders f
    LEFT JOIN document_types ac ON ac.id = f.accounting_category_id
    WHERE f.classification_group = 'Contabilidad'
      AND COALESCE(NULLIF(TRIM(f.accounting_category), ''), ac.code, '') != ''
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

  const where = ["rd.classification_group = 'Contabilidad'"];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push(`(
      rd.consecutive LIKE ? OR rd.title LIKE ? OR rd.delivered_by LIKE ?
      OR rd.received_by LIKE ? OR rd.person_name LIKE ? OR rd.person_identification LIKE ?
      OR rd.observations LIKE ? OR rd.accounting_category LIKE ? OR ac.code LIKE ?
    )`);
    params.push(like, like, like, like, like, like, like, like, like);
  }
  if (classification_sub) {
    where.push('rd.classification_sub = ?');
    params.push(classification_sub);
  }
  if (accounting_category.trim()) {
    const likeCat = `%${accounting_category.trim()}%`;
    where.push("(COALESCE(NULLIF(rd.accounting_category, ''), ac.code, '') LIKE ?)");
    params.push(likeCat);
  }
  if (document_type_id) {
    where.push('rd.document_type_id = ?');
    params.push(Number(document_type_id));
  }
  if (status) {
    where.push('rd.status = ?');
    params.push(status);
  }
  if (from_date) {
    where.push('rd.received_date >= ?');
    params.push(from_date);
  }
  if (to_date) {
    where.push('rd.received_date <= ?');
    params.push(to_date);
  }

  return db.prepare(`
    SELECT rd.*,
      d.name AS dependency_name,
      dt.name AS document_type_name,
      COALESCE(NULLIF(rd.accounting_category, ''), ac.code, '') AS accounting_category_code,
      COALESCE(ac.name, NULLIF(rd.accounting_category, ''), '') AS accounting_category_name,
      f.code AS folder_code, f.name AS folder_name,
      b.code AS box_code, s.code AS shelf_code,
      (
        (SELECT COUNT(*) FROM movements m WHERE m.entity_type = 'received_document' AND m.entity_id = rd.id AND m.note_type != '')
        + CASE WHEN TRIM(rd.observations) != '' THEN 1 ELSE 0 END
      ) AS notes_count
    FROM received_documents rd
    JOIN dependencies d ON d.id = rd.dependency_id
    JOIN document_types dt ON dt.id = rd.document_type_id
    LEFT JOIN document_types ac ON ac.id = rd.accounting_category_id
    LEFT JOIN folders f ON f.id = rd.folder_id
    LEFT JOIN boxes b ON b.id = f.box_id
    LEFT JOIN shelves s ON s.id = b.shelf_id
    WHERE ${where.join(' AND ')}
    ORDER BY rd.received_date DESC, rd.id DESC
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
    : generateConsecutive('received_documents', 'ENT');
  const finalReceivedBy = received_by?.trim() || user.full_name;
  const qty = Math.max(1, Number(quantity) || 1);
  const resolvedCat = resolveAccountingCategory(accounting_category, accounting_category_id);

  const r = db.prepare(`
    INSERT INTO received_documents (
      consecutive, received_date, delivery_date, dependency_id, document_type_id,
      classification_group, classification_sub, accounting_category, accounting_category_id,
      title, person_name, person_identification, delivered_by, received_by,
      quantity, folder_id, status, observations, created_by
    ) VALUES (?, ?, ?, ?, ?, 'Contabilidad', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    finalConsecutive,
    received_date,
    delivery_date || received_date,
    Number(dependency_id),
    Number(document_type_id),
    classification_sub || '',
    resolvedCat.accounting_category,
    resolvedCat.accounting_category_id,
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

  const created = db.prepare('SELECT * FROM received_documents WHERE id = ?').get(r.lastInsertRowid);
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
    details: `Documento contable registrado (${qty} und.). Unidad: ${classification_sub || 'N/D'}${resolvedCat.accounting_category ? ` • Cat. Contable: ${resolvedCat.accounting_category}` : ''}.`,
    user_name: user.full_name
  });

  return created;
}

export function updateAccountingDocument(id, payload) {
  const existing = db.prepare("SELECT * FROM received_documents WHERE id = ? AND classification_group = 'Contabilidad'").get(id);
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
    : resolveAccountingCategory(existing.accounting_category, accounting_category_id ?? existing.accounting_category_id);

  db.prepare(`
    UPDATE received_documents SET
      consecutive = ?, received_date = ?, delivery_date = ?, dependency_id = ?, document_type_id = ?,
      classification_group = 'Contabilidad', classification_sub = ?,
      accounting_category = ?, accounting_category_id = ?,
      title = ?, person_name = ?, person_identification = ?, delivered_by = ?, received_by = ?,
      quantity = ?, folder_id = ?, status = ?, observations = ?, updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(
    (consecutive || existing.consecutive).trim().toUpperCase(),
    received_date,
    delivery_date ?? existing.delivery_date,
    Number(dependency_id),
    Number(document_type_id),
    classification_sub ?? existing.classification_sub,
    resolvedCat.accounting_category,
    resolvedCat.accounting_category_id,
    title.trim(),
    (person_name ?? existing.person_name).trim(),
    (person_identification ?? existing.person_identification).trim(),
    delivered_by.trim(),
    (received_by || existing.received_by).trim(),
    Math.max(1, Number(quantity) || 1),
    folder_id ? Number(folder_id) : null,
    status || existing.status,
    (observations ?? existing.observations).trim(),
    id
  );

  return db.prepare('SELECT * FROM received_documents WHERE id = ?').get(id);
}

export function listAccountingFolders(filters = {}) {
  const {
    q = '',
    classification_sub = '',
    accounting_category = '',
    box_id = '',
    status = ''
  } = filters;

  const where = ["f.classification_group = 'Contabilidad'"];
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push('(f.code LIKE ? OR f.name LIKE ? OR f.notes LIKE ? OR f.accounting_category LIKE ? OR ac.code LIKE ? OR b.code LIKE ? OR s.code LIKE ?)');
    params.push(like, like, like, like, like, like, like);
  }
  if (classification_sub) {
    where.push('f.classification_sub = ?');
    params.push(classification_sub);
  }
  if (accounting_category.trim()) {
    const likeCat = `%${accounting_category.trim()}%`;
    where.push("(COALESCE(NULLIF(f.accounting_category, ''), ac.code, '') LIKE ?)");
    params.push(likeCat);
  }
  if (box_id) {
    where.push('f.box_id = ?');
    params.push(Number(box_id));
  }
  if (status) {
    where.push('f.status = ?');
    params.push(status);
  }

  return db.prepare(`
    SELECT f.*,
      b.code AS box_code, b.level_label, b.max_folders,
      s.id AS shelf_id, s.code AS shelf_code, s.name AS shelf_name, s.location_area,
      d.name AS dependency_name,
      dt.name AS document_type_name,
      COALESCE(NULLIF(f.accounting_category, ''), ac.code, '') AS accounting_category_code,
      COALESCE(ac.name, NULLIF(f.accounting_category, ''), '') AS accounting_category_name,
      (SELECT COUNT(*) FROM expedientes e WHERE e.folder_id = f.id) AS expediente_count
    FROM folders f
    JOIN boxes b ON b.id = f.box_id
    JOIN shelves s ON s.id = b.shelf_id
    JOIN dependencies d ON d.id = f.dependency_id
    JOIN document_types dt ON dt.id = f.document_type_id
    LEFT JOIN document_types ac ON ac.id = f.accounting_category_id
    WHERE ${where.join(' AND ')}
    ORDER BY f.id DESC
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

  const box = db.prepare('SELECT b.*, s.code AS shelf_code FROM boxes b JOIN shelves s ON s.id = b.shelf_id WHERE b.id = ?').get(Number(box_id));
  if (!box) throw Object.assign(new Error('La caja seleccionada no existe.'), { statusCode: 400 });
  const currentInBox = db.prepare('SELECT COUNT(*) AS c FROM folders WHERE box_id = ?').get(box.id).c;
  if (currentInBox >= box.max_folders) {
    throw Object.assign(
      new Error(`La caja ${box.code} ya alcanzó su capacidad máxima (${currentInBox}/${box.max_folders} carpetas). Seleccione otra caja o amplíe su capacidad.`),
      { statusCode: 400 }
    );
  }

  const resolvedCat = resolveAccountingCategory(accounting_category, accounting_category_id);

  const r = db.prepare(`
    INSERT INTO folders (
      code, name, box_id, dependency_id, document_type_id,
      classification_group, classification_sub, accounting_category, accounting_category_id,
      year, folios_count, status, notes, created_by
    ) VALUES (?, ?, ?, ?, ?, 'Contabilidad', ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    code.trim().toUpperCase(),
    name.trim(),
    Number(box_id),
    Number(dependency_id),
    Number(document_type_id),
    classification_sub || '',
    resolvedCat.accounting_category,
    resolvedCat.accounting_category_id,
    Number(year) || 2027,
    Math.max(0, Number(folios_count) || 0),
    status,
    notes.trim(),
    user.full_name
  );

  const created = db.prepare('SELECT * FROM folders WHERE id = ?').get(r.lastInsertRowid);
  logMovement({
    movement_type: 'Ubicación',
    entity_type: 'folder',
    entity_id: created.id,
    entity_code: created.code,
    entity_title: created.name,
    dependency_id: created.dependency_id,
    user_id: user.id,
    details: `Carpeta contable registrada en Estante ${box.shelf_code} / Caja ${box.code}. Unidad: ${classification_sub || 'N/D'}${resolvedCat.accounting_category ? ` • Cat. Contable: ${resolvedCat.accounting_category}` : ''}.`,
    user_name: user.full_name
  });

  return created;
}

export function updateAccountingFolder(id, payload, user) {
  const existing = db.prepare("SELECT * FROM folders WHERE id = ? AND classification_group = 'Contabilidad'").get(id);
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
  if (nextBoxId !== existing.box_id) {
    const box = db.prepare('SELECT * FROM boxes WHERE id = ?').get(nextBoxId);
    if (!box) throw Object.assign(new Error('La caja destino no existe.'), { statusCode: 400 });
    const currentInBox = db.prepare('SELECT COUNT(*) AS c FROM folders WHERE box_id = ?').get(box.id).c;
    if (currentInBox >= box.max_folders) {
      throw Object.assign(
        new Error(`La caja destino ${box.code} ya está llena (${currentInBox}/${box.max_folders} carpetas).`),
        { statusCode: 400 }
      );
    }
  }

  const resolvedCat = accounting_category !== undefined
    ? resolveAccountingCategory(accounting_category, null)
    : resolveAccountingCategory(existing.accounting_category, accounting_category_id ?? existing.accounting_category_id);

  db.prepare(`
    UPDATE folders SET
      code = ?, name = ?, box_id = ?, dependency_id = ?, document_type_id = ?,
      classification_group = 'Contabilidad', classification_sub = ?,
      accounting_category = ?, accounting_category_id = ?,
      year = ?, folios_count = ?, status = ?, notes = ?, updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(
    code.trim().toUpperCase(),
    name.trim(),
    nextBoxId,
    Number(dependency_id),
    Number(document_type_id),
    classification_sub ?? existing.classification_sub,
    resolvedCat.accounting_category,
    resolvedCat.accounting_category_id,
    Number(year) || existing.year,
    Math.max(0, Number(folios_count) || 0),
    status || existing.status,
    (notes ?? existing.notes).trim(),
    id
  );

  if (nextBoxId !== existing.box_id) {
    const box = db.prepare('SELECT b.code, s.code AS shelf_code FROM boxes b JOIN shelves s ON s.id = b.shelf_id WHERE b.id = ?').get(nextBoxId);
    logMovement({
      movement_type: 'Ubicación',
      entity_type: 'folder',
      entity_id: id,
      entity_code: code.trim().toUpperCase(),
      entity_title: name.trim(),
      dependency_id: Number(dependency_id),
      user_id: user.id,
      details: `Carpeta contable reubicada a Estante ${box.shelf_code} / Caja ${box.code}.`,
      user_name: user.full_name
    });
  }

  return db.prepare('SELECT * FROM folders WHERE id = ?').get(id);
}
