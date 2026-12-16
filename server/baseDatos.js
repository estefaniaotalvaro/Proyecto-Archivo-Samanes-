import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from './autenticacion.js';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads', 'pdfs');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(DATA_DIR, 'archivo.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export const GRADES_RF07 = [
  '1A', '1B', '1C',
  '2A', '2B', '2C',
  '3A', '3B', '3C',
  '4A', '4B', '4C',
  '5A', '5B', '5C',
  '6A', '6B', '6C',
  '7A', '7B', '7C',
  '8A', '8B', '8C',
  '9A', '9B', '9C',
  '10A', '10B', '10C',
  '11A', '11B'
];

export const ACCOUNTING_SUBGROUPS_RF07 = ['Samanes', 'Inversiones', 'Jardines'];

export const CLASSIFICATION_GROUPS = ['Contabilidad', 'Históricos', 'Grados', 'General'];

const OPTIMIZED_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL CHECK(role IN ('Administrador', 'Archivista')),
    position TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1)),
    token_version INTEGER NOT NULL DEFAULT 1,
    preferences TEXT NOT NULL DEFAULT '{"theme":"light","density":"comfortable"}',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS dependencies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS document_types (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category_type TEXT NOT NULL DEFAULT 'general' CHECK(category_type IN ('general', 'accounting')),
    description TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(category_type, name)
  );

  CREATE TABLE IF NOT EXISTS accounting_units (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS shelves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    location_area TEXT NOT NULL DEFAULT 'Archivo Central',
    levels INTEGER NOT NULL DEFAULT 5 CHECK(levels >= 1),
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS boxes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    shelf_id INTEGER NOT NULL,
    level_label TEXT NOT NULL DEFAULT 'Nivel 1',
    max_folders INTEGER NOT NULL DEFAULT 10 CHECK(max_folders >= 1),
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (shelf_id) REFERENCES shelves(id) ON DELETE RESTRICT
  );

  CREATE TABLE IF NOT EXISTS folders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    box_id INTEGER NOT NULL,
    dependency_id INTEGER NOT NULL,
    document_type_id INTEGER NOT NULL,
    classification_group TEXT NOT NULL DEFAULT 'General' CHECK(classification_group IN ('Contabilidad', 'Históricos', 'Grados', 'General')),
    classification_sub TEXT NOT NULL DEFAULT '',
    accounting_category TEXT NOT NULL DEFAULT '',
    accounting_category_id INTEGER,
    year INTEGER NOT NULL DEFAULT 2027,
    folios_count INTEGER NOT NULL DEFAULT 0 CHECK(folios_count >= 0),
    status TEXT NOT NULL DEFAULT 'Disponible' CHECK(status IN ('Disponible', 'En préstamo', 'En revisión', 'Archivada')),
    notes TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (box_id) REFERENCES boxes(id) ON DELETE RESTRICT,
    FOREIGN KEY (dependency_id) REFERENCES dependencies(id) ON DELETE RESTRICT,
    FOREIGN KEY (document_type_id) REFERENCES document_types(id) ON DELETE RESTRICT,
    FOREIGN KEY (accounting_category_id) REFERENCES document_types(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS expedientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    folder_id INTEGER NOT NULL,
    subject_name TEXT NOT NULL DEFAULT '',
    subject_id_number TEXT NOT NULL DEFAULT '',
    dependency_id INTEGER NOT NULL,
    document_type_id INTEGER NOT NULL,
    document_date TEXT NOT NULL DEFAULT '',
    folios_count INTEGER NOT NULL DEFAULT 0 CHECK(folios_count >= 0),
    status TEXT NOT NULL DEFAULT 'Disponible' CHECK(status IN ('Disponible', 'En préstamo', 'Archivado')),
    notes TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE RESTRICT,
    FOREIGN KEY (dependency_id) REFERENCES dependencies(id) ON DELETE RESTRICT,
    FOREIGN KEY (document_type_id) REFERENCES document_types(id) ON DELETE RESTRICT
  );

  CREATE TABLE IF NOT EXISTS received_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    consecutive TEXT NOT NULL UNIQUE,
    received_date TEXT NOT NULL,
    delivery_date TEXT NOT NULL DEFAULT '',
    dependency_id INTEGER NOT NULL,
    document_type_id INTEGER NOT NULL,
    classification_group TEXT NOT NULL DEFAULT 'General' CHECK(classification_group IN ('Contabilidad', 'Históricos', 'Grados', 'General')),
    classification_sub TEXT NOT NULL DEFAULT '',
    accounting_category TEXT NOT NULL DEFAULT '',
    accounting_category_id INTEGER,
    title TEXT NOT NULL,
    person_name TEXT NOT NULL DEFAULT '',
    person_identification TEXT NOT NULL DEFAULT '',
    delivered_by TEXT NOT NULL,
    received_by TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity >= 1),
    folder_id INTEGER,
    status TEXT NOT NULL DEFAULT 'Recibido' CHECK(status IN ('Recibido', 'Clasificado', 'Archivado', 'Con novedad')),
    observations TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (dependency_id) REFERENCES dependencies(id) ON DELETE RESTRICT,
    FOREIGN KEY (document_type_id) REFERENCES document_types(id) ON DELETE RESTRICT,
    FOREIGN KEY (accounting_category_id) REFERENCES document_types(id) ON DELETE SET NULL,
    FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS historical_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    period_year TEXT NOT NULL DEFAULT '',
    record_date TEXT NOT NULL DEFAULT '',
    dependency_id INTEGER NOT NULL,
    document_type_id INTEGER NOT NULL,
    person_name TEXT NOT NULL DEFAULT '',
    person_identification TEXT NOT NULL DEFAULT '',
    folder_id INTEGER,
    box_id INTEGER,
    shelf_id INTEGER,
    conservation_status TEXT NOT NULL DEFAULT 'Bueno' CHECK(conservation_status IN ('Bueno', 'Regular', 'Delicado', 'Restauración')),
    description TEXT NOT NULL DEFAULT '',
    observations TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (dependency_id) REFERENCES dependencies(id) ON DELETE RESTRICT,
    FOREIGN KEY (document_type_id) REFERENCES document_types(id) ON DELETE RESTRICT,
    FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE SET NULL,
    FOREIGN KEY (box_id) REFERENCES boxes(id) ON DELETE SET NULL,
    FOREIGN KEY (shelf_id) REFERENCES shelves(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS borrowers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    identification TEXT NOT NULL UNIQUE,
    role_position TEXT NOT NULL DEFAULT '',
    dependency_id INTEGER,
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1)),
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (dependency_id) REFERENCES dependencies(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS loans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    consecutive TEXT NOT NULL UNIQUE,
    borrower_id INTEGER NOT NULL,
    request_date TEXT NOT NULL,
    delivery_date TEXT NOT NULL DEFAULT '',
    due_date TEXT NOT NULL,
    return_date TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Solicitado' CHECK(status IN ('Solicitado', 'En préstamo', 'Devuelto', 'Cancelado')),
    purpose TEXT NOT NULL DEFAULT '',
    observations TEXT NOT NULL DEFAULT '',
    return_observations TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (borrower_id) REFERENCES borrowers(id) ON DELETE RESTRICT
  );

  CREATE TABLE IF NOT EXISTS loan_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    loan_id INTEGER NOT NULL,
    item_type TEXT NOT NULL CHECK(item_type IN ('folder', 'expediente')),
    folder_id INTEGER,
    expediente_id INTEGER,
    item_label TEXT NOT NULL DEFAULT '',
    CHECK(NOT (folder_id IS NOT NULL AND expediente_id IS NOT NULL)),
    FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE,
    FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE SET NULL,
    FOREIGN KEY (expediente_id) REFERENCES expedientes(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    id_type TEXT NOT NULL DEFAULT 'TI' CHECK(id_type IN ('TI', 'RC', 'CC', 'CE', 'NUIP', 'Otro')),
    identification TEXT NOT NULL UNIQUE,
    grade TEXT NOT NULL DEFAULT '1A',
    school_year INTEGER NOT NULL DEFAULT 2027,
    guardian_name TEXT NOT NULL DEFAULT '',
    guardian_phone TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Activo' CHECK(status IN ('Activo', 'Egresado', 'Retirado')),
    folder_id INTEGER,
    observations TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS student_pdfs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    original_filename TEXT NOT NULL,
    stored_filename TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0 CHECK(file_size >= 0),
    notes TEXT NOT NULL DEFAULT '',
    uploaded_by TEXT NOT NULL DEFAULT '',
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    movement_date TEXT NOT NULL DEFAULT (date('now', 'localtime')),
    movement_type TEXT NOT NULL,
    note_type TEXT NOT NULL DEFAULT '' CHECK(note_type IN ('', 'Observación', 'Novedad', 'Incidente', 'Actualización')),
    entity_type TEXT NOT NULL,
    entity_id INTEGER,
    entity_code TEXT NOT NULL DEFAULT '',
    entity_title TEXT NOT NULL DEFAULT '',
    dependency_id INTEGER,
    user_id INTEGER,
    responsible_name TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '',
    user_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (dependency_id) REFERENCES dependencies(id) ON DELETE SET NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_document_types_category ON document_types(category_type);
  CREATE INDEX IF NOT EXISTS idx_boxes_shelf ON boxes(shelf_id);
  CREATE INDEX IF NOT EXISTS idx_folders_box ON folders(box_id);
  CREATE INDEX IF NOT EXISTS idx_folders_dep ON folders(dependency_id);
  CREATE INDEX IF NOT EXISTS idx_folders_doc_type ON folders(document_type_id);
  CREATE INDEX IF NOT EXISTS idx_folders_status ON folders(status);
  CREATE INDEX IF NOT EXISTS idx_expedientes_folder ON expedientes(folder_id);
  CREATE INDEX IF NOT EXISTS idx_expedientes_dep ON expedientes(dependency_id);
  CREATE INDEX IF NOT EXISTS idx_expedientes_status ON expedientes(status);
  CREATE INDEX IF NOT EXISTS idx_received_docs_dep ON received_documents(dependency_id);
  CREATE INDEX IF NOT EXISTS idx_received_docs_date ON received_documents(received_date);
  CREATE INDEX IF NOT EXISTS idx_received_docs_folder ON received_documents(folder_id);
  CREATE INDEX IF NOT EXISTS idx_received_docs_status ON received_documents(status);
  CREATE INDEX IF NOT EXISTS idx_historical_dep ON historical_records(dependency_id);
  CREATE INDEX IF NOT EXISTS idx_historical_folder ON historical_records(folder_id);
  CREATE INDEX IF NOT EXISTS idx_borrowers_dep ON borrowers(dependency_id);
  CREATE INDEX IF NOT EXISTS idx_loans_status ON loans(status);
  CREATE INDEX IF NOT EXISTS idx_loans_borrower ON loans(borrower_id);
  CREATE INDEX IF NOT EXISTS idx_loans_due_date ON loans(due_date);
  CREATE INDEX IF NOT EXISTS idx_loan_items_loan ON loan_items(loan_id);
  CREATE INDEX IF NOT EXISTS idx_loan_items_folder ON loan_items(folder_id);
  CREATE INDEX IF NOT EXISTS idx_loan_items_exp ON loan_items(expediente_id);
  CREATE INDEX IF NOT EXISTS idx_students_grade ON students(grade);
  CREATE INDEX IF NOT EXISTS idx_students_folder ON students(folder_id);
  CREATE INDEX IF NOT EXISTS idx_student_pdfs_student ON student_pdfs(student_id);
  CREATE INDEX IF NOT EXISTS idx_movements_date ON movements(movement_date);
  CREATE INDEX IF NOT EXISTS idx_movements_entity ON movements(entity_type, entity_id);
  CREATE INDEX IF NOT EXISTS idx_movements_dep ON movements(dependency_id);
  CREATE INDEX IF NOT EXISTS idx_movements_type ON movements(movement_type);
`;

function getTableNames() {
  return new Set(
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name)
  );
}

function getColumnNames(tableName) {
  return new Set(db.prepare(`PRAGMA table_info("${tableName}")`).all().map((r) => r.name));
}

function needsSchemaMigration(tables) {
  if (tables.size === 0) return false;
  if (tables.has('accounting_categories') || tables.has('document_notes') || tables.has('files_expedientes')) {
    return true;
  }
  if (tables.has('document_types') && !getColumnNames('document_types').has('category_type')) return true;
  if (tables.has('boxes') && getColumnNames('boxes').has('notes')) return true;
  if (tables.has('loan_items') && getColumnNames('loan_items').has('condition_notes')) return true;
  if (tables.has('student_pdfs') && getColumnNames('student_pdfs').has('mime_type')) return true;
  if (tables.has('movements')) {
    const movCols = getColumnNames('movements');
    if (!movCols.has('note_type') || !movCols.has('user_id')) return true;
  }
  return false;
}

function migrateLegacySchema(existingTables) {
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE;');
  try {
    // Drop custom indexes so names never conflict
    const customIndexes = db.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL"
    ).all();
    for (const idx of customIndexes) {
      db.exec(`DROP INDEX IF EXISTS "${idx.name}";`);
    }

    // Rename all existing user tables to __legacy_*
    const legacyTables = new Set();
    for (const tbl of existingTables) {
      const legacyName = `__legacy_${tbl}`;
      db.exec(`ALTER TABLE "${tbl}" RENAME TO "${legacyName}";`);
      legacyTables.add(tbl);
    }

    // Create the optimized schema
    db.exec(OPTIMIZED_SCHEMA_SQL);

    // 1. users
    if (legacyTables.has('users')) {
      const uCols = getColumnNames('__legacy_users');
      const emailExpr = uCols.has('email') ? 'email' : "''";
      const tvExpr = uCols.has('token_version') ? 'token_version' : '1';
      const prefExpr = uCols.has('preferences') ? 'preferences' : `'{"theme":"light","density":"comfortable"}'`;
      db.exec(`
        INSERT INTO users (id, username, full_name, email, role, position, password_hash, active, token_version, preferences, created_at)
        SELECT id, username, full_name, ${emailExpr}, role, position, password_hash, active, ${tvExpr}, ${prefExpr}, created_at
        FROM __legacy_users;
      `);
    }

    // 2. dependencies
    if (legacyTables.has('dependencies')) {
      db.exec(`
        INSERT INTO dependencies (id, code, name, description, active, created_at)
        SELECT id, code, name, description, active, created_at
        FROM __legacy_dependencies;
      `);
    }

    // 3. document_types + accounting_categories (integrated via category_type)
    const acIdMap = new Map();
    if (legacyTables.has('document_types')) {
      const dtCols = getColumnNames('__legacy_document_types');
      if (dtCols.has('category_type')) {
        db.exec(`
          INSERT INTO document_types (id, code, name, category_type, description, active, created_at)
          SELECT id, code, name, category_type, description, active, created_at
          FROM __legacy_document_types;
        `);
      } else {
        db.exec(`
          INSERT INTO document_types (id, code, name, category_type, description, active, created_at)
          SELECT id, code, name, 'general', description, active, created_at
          FROM __legacy_document_types;
        `);
      }
    }
    if (legacyTables.has('accounting_categories')) {
      const oldAcRows = db.prepare('SELECT * FROM __legacy_accounting_categories ORDER BY id ASC').all();
      const insertAc = db.prepare(`
        INSERT INTO document_types (code, name, category_type, description, active, created_at)
        VALUES (?, ?, 'accounting', ?, ?, ?)
      `);
      for (const ac of oldAcRows) {
        const res = insertAc.run(ac.code, ac.name, ac.description || '', ac.active ?? 1, ac.created_at);
        acIdMap.set(ac.id, Number(res.lastInsertRowid));
      }
    }

    // 3b. accounting_units
    if (legacyTables.has('accounting_units')) {
      db.exec(`
        INSERT INTO accounting_units (id, name, description, active, created_at)
        SELECT id, name, description, active, created_at
        FROM __legacy_accounting_units;
      `);
    }

    // 4. shelves
    if (legacyTables.has('shelves')) {
      db.exec(`
        INSERT INTO shelves (id, code, name, location_area, levels, notes, created_at)
        SELECT id, code, name, location_area, CASE WHEN levels < 1 THEN 1 ELSE levels END, notes, created_at
        FROM __legacy_shelves;
      `);
    }

    // 5. boxes (consolidate unused notes into description if non-empty)
    if (legacyTables.has('boxes')) {
      const boxCols = getColumnNames('__legacy_boxes');
      if (boxCols.has('notes')) {
        db.exec(`
          INSERT INTO boxes (id, code, shelf_id, level_label, max_folders, description, created_at)
          SELECT id, code, shelf_id, level_label,
            CASE WHEN max_folders < 1 THEN 1 ELSE max_folders END,
            CASE
              WHEN TRIM(COALESCE(notes, '')) != '' AND TRIM(COALESCE(description, '')) != '' THEN description || ' — ' || notes
              WHEN TRIM(COALESCE(notes, '')) != '' THEN notes
              ELSE COALESCE(description, '')
            END,
            created_at
          FROM __legacy_boxes;
        `);
      } else {
        db.exec(`
          INSERT INTO boxes (id, code, shelf_id, level_label, max_folders, description, created_at)
          SELECT id, code, shelf_id, level_label, CASE WHEN max_folders < 1 THEN 1 ELSE max_folders END, description, created_at
          FROM __legacy_boxes;
        `);
      }
    }

    // 6. folders (remap accounting_category_id if accounting_categories was merged)
    if (legacyTables.has('folders')) {
      const fCols = getColumnNames('__legacy_folders');
      const acCodeByNewId = new Map(
        db.prepare("SELECT id, code FROM document_types WHERE category_type = 'accounting'").all().map((r) => [r.id, r.code])
      );
      const oldFolders = db.prepare('SELECT * FROM __legacy_folders ORDER BY id ASC').all();
      const insFolder = db.prepare(`
        INSERT INTO folders (
          id, code, name, box_id, dependency_id, document_type_id,
          classification_group, classification_sub, accounting_category, accounting_category_id,
          year, folios_count, status, notes, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const f of oldFolders) {
        const mappedAc = f.accounting_category_id != null
          ? (acIdMap.has(f.accounting_category_id) ? acIdMap.get(f.accounting_category_id) : f.accounting_category_id)
          : null;
        const acText = fCols.has('accounting_category') && f.accounting_category
          ? f.accounting_category
          : (mappedAc != null ? (acCodeByNewId.get(mappedAc) || '') : '');
        const group = CLASSIFICATION_GROUPS.includes(f.classification_group) ? f.classification_group : 'General';
        insFolder.run(
          f.id, f.code, f.name, f.box_id, f.dependency_id, f.document_type_id,
          group, f.classification_sub || '', acText, mappedAc,
          f.year ?? 2027, Math.max(0, f.folios_count ?? 0), f.status || 'Disponible',
          f.notes || '', f.created_by || '', f.created_at, f.updated_at
        );
      }
    }

    // 7. expedientes (from files_expedientes or expedientes)
    const expLegacy = legacyTables.has('files_expedientes')
      ? '__legacy_files_expedientes'
      : legacyTables.has('expedientes')
        ? '__legacy_expedientes'
        : null;
    if (expLegacy) {
      db.exec(`
        INSERT INTO expedientes (
          id, code, name, folder_id, subject_name, subject_id_number,
          dependency_id, document_type_id, document_date, folios_count,
          status, notes, created_by, created_at, updated_at
        )
        SELECT id, code, name, folder_id, subject_name, subject_id_number,
          dependency_id, document_type_id, document_date,
          CASE WHEN folios_count < 0 THEN 0 ELSE folios_count END,
          status, notes, created_by, created_at, updated_at
        FROM ${expLegacy};
      `);
    }

    // 8. received_documents (remap accounting_category_id)
    if (legacyTables.has('received_documents')) {
      const rdCols = getColumnNames('__legacy_received_documents');
      const acCodeByNewId = new Map(
        db.prepare("SELECT id, code FROM document_types WHERE category_type = 'accounting'").all().map((r) => [r.id, r.code])
      );
      const oldDocs = db.prepare('SELECT * FROM __legacy_received_documents ORDER BY id ASC').all();
      const insDoc = db.prepare(`
        INSERT INTO received_documents (
          id, consecutive, received_date, delivery_date, dependency_id, document_type_id,
          classification_group, classification_sub, accounting_category, accounting_category_id,
          title, person_name, person_identification, delivered_by, received_by,
          quantity, folder_id, status, observations, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const d of oldDocs) {
        const mappedAc = d.accounting_category_id != null
          ? (acIdMap.has(d.accounting_category_id) ? acIdMap.get(d.accounting_category_id) : d.accounting_category_id)
          : null;
        const acText = rdCols.has('accounting_category') && d.accounting_category
          ? d.accounting_category
          : (mappedAc != null ? (acCodeByNewId.get(mappedAc) || '') : '');
        const group = CLASSIFICATION_GROUPS.includes(d.classification_group) ? d.classification_group : 'General';
        insDoc.run(
          d.id, d.consecutive, d.received_date, d.delivery_date || '', d.dependency_id, d.document_type_id,
          group, d.classification_sub || '', acText, mappedAc,
          d.title, d.person_name || '', d.person_identification || '', d.delivered_by, d.received_by,
          Math.max(1, d.quantity ?? 1), d.folder_id ?? null, d.status || 'Recibido',
          d.observations || '', d.created_by || '', d.created_at, d.updated_at
        );
      }
    }

    // 9. historical_records (normalize redundant location hierarchy)
    if (legacyTables.has('historical_records')) {
      db.exec(`
        INSERT INTO historical_records (
          id, code, title, period_year, record_date, dependency_id, document_type_id,
          person_name, person_identification, folder_id, box_id, shelf_id,
          conservation_status, description, observations, created_by, created_at, updated_at
        )
        SELECT id, code, title, period_year, record_date, dependency_id, document_type_id,
          person_name, person_identification,
          folder_id,
          CASE WHEN folder_id IS NOT NULL THEN NULL ELSE box_id END,
          CASE WHEN folder_id IS NOT NULL OR box_id IS NOT NULL THEN NULL ELSE shelf_id END,
          conservation_status, description, observations, created_by, created_at, updated_at
        FROM __legacy_historical_records;
      `);
    }

    // 10. borrowers
    if (legacyTables.has('borrowers')) {
      db.exec(`
        INSERT INTO borrowers (
          id, full_name, identification, role_position, dependency_id,
          phone, email, active, notes, created_at, updated_at
        )
        SELECT id, full_name, identification, role_position, dependency_id,
          phone, email, active, notes, created_at, updated_at
        FROM __legacy_borrowers;
      `);
    }

    // 11. loans
    if (legacyTables.has('loans')) {
      db.exec(`
        INSERT INTO loans (
          id, consecutive, borrower_id, request_date, delivery_date, due_date, return_date,
          status, purpose, observations, return_observations, created_by, created_at, updated_at
        )
        SELECT id, consecutive, borrower_id, request_date, delivery_date, due_date, return_date,
          status, purpose, observations, return_observations, created_by, created_at, updated_at
        FROM __legacy_loans;
      `);
    }

    // 12. loan_items (drop unused/redundant columns)
    if (legacyTables.has('loan_items')) {
      db.exec(`
        INSERT INTO loan_items (id, loan_id, item_type, folder_id, expediente_id, item_label)
        SELECT id, loan_id, item_type, folder_id, expediente_id, item_label
        FROM __legacy_loan_items;
      `);
    }

    // 13. students
    if (legacyTables.has('students')) {
      db.exec(`
        INSERT INTO students (
          id, full_name, id_type, identification, grade, school_year,
          guardian_name, guardian_phone, status, folder_id, observations,
          created_by, created_at, updated_at
        )
        SELECT id, full_name, id_type, identification, grade, school_year,
          guardian_name, guardian_phone, status, folder_id, observations,
          created_by, created_at, updated_at
        FROM __legacy_students;
      `);
    }

    // 14. student_pdfs (drop constant mime_type column)
    if (legacyTables.has('student_pdfs')) {
      db.exec(`
        INSERT INTO student_pdfs (
          id, student_id, title, original_filename, stored_filename,
          file_size, notes, uploaded_by, uploaded_at
        )
        SELECT id, student_id, title, original_filename, stored_filename,
          CASE WHEN file_size < 0 THEN 0 ELSE file_size END,
          notes, uploaded_by, uploaded_at
        FROM __legacy_student_pdfs;
      `);
    }

    // 15. movements + document_notes (integrated via note_type + linked user_id)
    const userIdByName = new Map(
      db.prepare('SELECT id, full_name FROM users').all().map((u) => [u.full_name, u.id])
    );
    const VALID_NOTE_TYPES = new Set(['Observación', 'Novedad', 'Incidente', 'Actualización']);

    if (legacyTables.has('movements')) {
      const movCols = getColumnNames('__legacy_movements');
      const oldMovs = db.prepare('SELECT * FROM __legacy_movements ORDER BY id ASC').all();
      const insMov = db.prepare(`
        INSERT INTO movements (
          id, movement_date, movement_type, note_type, entity_type, entity_id,
          entity_code, entity_title, dependency_id, user_id, responsible_name,
          details, user_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const m of oldMovs) {
        let noteType = movCols.has('note_type') ? (m.note_type || '') : '';
        let details = m.details || '';
        if (!noteType && m.movement_type === 'Novedad') {
          const match = details.match(/^\[(Observación|Novedad|Incidente|Actualización)\]\s*(.*)$/s);
          if (match) {
            noteType = match[1];
            details = match[2];
          } else {
            noteType = 'Novedad';
          }
        }
        if (noteType && !VALID_NOTE_TYPES.has(noteType)) noteType = 'Observación';
        const uid = movCols.has('user_id') && m.user_id != null
          ? m.user_id
          : (userIdByName.get(m.user_name) ?? null);
        insMov.run(
          m.id, m.movement_date, m.movement_type, noteType, m.entity_type, m.entity_id ?? null,
          m.entity_code || '', m.entity_title || '', m.dependency_id ?? null, uid,
          m.responsible_name || '', details, m.user_name || '', m.created_at
        );
      }
    }

    if (legacyTables.has('document_notes')) {
      const oldNotes = db.prepare('SELECT * FROM __legacy_document_notes ORDER BY id ASC').all();
      const checkExists = db.prepare(
        'SELECT 1 FROM movements WHERE entity_type = ? AND entity_id = ? AND note_type != \'\' AND details = ? LIMIT 1'
      );
      const insNoteMov = db.prepare(`
        INSERT INTO movements (
          movement_date, movement_type, note_type, entity_type, entity_id,
          user_id, details, user_name, created_at
        ) VALUES (?, 'Novedad', ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const n of oldNotes) {
        const exists = checkExists.get(n.entity_type, n.entity_id, n.description);
        if (!exists) {
          const datePart = (n.created_at || new Date().toISOString()).slice(0, 10);
          const nType = VALID_NOTE_TYPES.has(n.note_type) ? n.note_type : 'Observación';
          insNoteMov.run(
            datePart, nType, n.entity_type, n.entity_id,
            userIdByName.get(n.created_by) ?? null,
            n.description, n.created_by || '', n.created_at
          );
        }
      }
    }

    // Drop all legacy tables
    for (const tbl of legacyTables) {
      db.exec(`DROP TABLE IF EXISTS "__legacy_${tbl}";`);
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  const fkErrors = db.prepare('PRAGMA foreign_key_check;').all();
  if (fkErrors.length > 0) {
    throw new Error(`Error de integridad referencial tras la migración: ${JSON.stringify(fkErrors)}`);
  }
}

function ensureAccountingCategoryTextColumns() {
  const folderCols = getColumnNames('folders');
  if (!folderCols.has('accounting_category')) {
    db.exec("ALTER TABLE folders ADD COLUMN accounting_category TEXT NOT NULL DEFAULT '';");
    db.exec(`
      UPDATE folders
      SET accounting_category = COALESCE(
        (SELECT dt.code FROM document_types dt WHERE dt.id = folders.accounting_category_id),
        ''
      )
      WHERE accounting_category_id IS NOT NULL;
    `);
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_folders_acc_cat ON folders(accounting_category);');

  const docCols = getColumnNames('received_documents');
  if (!docCols.has('accounting_category')) {
    db.exec("ALTER TABLE received_documents ADD COLUMN accounting_category TEXT NOT NULL DEFAULT '';");
    db.exec(`
      UPDATE received_documents
      SET accounting_category = COALESCE(
        (SELECT dt.code FROM document_types dt WHERE dt.id = received_documents.accounting_category_id),
        ''
      )
      WHERE accounting_category_id IS NOT NULL;
    `);
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_received_docs_acc_cat ON received_documents(accounting_category);');
}

export function resolveAccountingCategory(rawCategory, rawCategoryId = null) {
  const text = typeof rawCategory === 'string' ? rawCategory.trim() : '';
  if (text) {
    const matched = db.prepare(
      "SELECT id, code FROM document_types WHERE category_type = 'accounting' AND LOWER(code) = LOWER(?)"
    ).get(text);
    return {
      accounting_category: matched ? matched.code : text,
      accounting_category_id: matched ? matched.id : null
    };
  }
  if (rawCategoryId) {
    const row = db.prepare(
      "SELECT id, code FROM document_types WHERE id = ? AND category_type = 'accounting'"
    ).get(Number(rawCategoryId));
    if (row) {
      return { accounting_category: row.code, accounting_category_id: row.id };
    }
  }
  return { accounting_category: '', accounting_category_id: null };
}

function ensureUserSecurityColumns() {
  const userCols = getColumnNames('users');
  if (!userCols.has('email')) {
    db.exec("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT '';");
  }
  if (!userCols.has('token_version')) {
    db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;');
  }
  if (!userCols.has('preferences')) {
    db.exec(`ALTER TABLE users ADD COLUMN preferences TEXT NOT NULL DEFAULT '{"theme":"light","density":"comfortable"}';`);
  }
}

export function initDatabase() {
  const existingTables = getTableNames();
  if (needsSchemaMigration(existingTables)) {
    migrateLegacySchema(existingTables);
  } else {
    db.exec(OPTIMIZED_SCHEMA_SQL);
  }
  ensureUserSecurityColumns();
  ensureAccountingCategoryTextColumns();
  seedInstitutionalDefaults();
}

function seedInstitutionalDefaults() {
  // 1. Institutional users grounded in Documento 2 (Propuesta 2027)
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    const insertUser = db.prepare(
      'INSERT INTO users (username, full_name, role, position, password_hash) VALUES (?, ?, ?, ?, ?)'
    );
    insertUser.run(
      'archivista',
      'Kerly del Mar Rodríguez',
      'Archivista',
      'Encargada del Área de Archivo – Colegio Los Samanes',
      hashPassword('Archivo2027*')
    );
    insertUser.run(
      'admin',
      'Luz Elena Castaño Mejía',
      'Administrador',
      'Jefe – Administración, Colegio Los Samanes',
      hashPassword('Admin2027*')
    );
  }

  // 2. Dependencies grounded in the institutional context and RF07/RF10
  const depCount = db.prepare('SELECT COUNT(*) AS c FROM dependencies').get().c;
  if (depCount === 0) {
    const insertDep = db.prepare(
      'INSERT INTO dependencies (code, name, description) VALUES (?, ?, ?)'
    );
    const deps = [
      ['DEP-ARC', 'Área de Archivo', 'Gestión documental, custodia física, préstamos e inventario del Colegio Los Samanes.'],
      ['DEP-ADM', 'Administración', 'Jefatura administrativa y gestión operativa institucional.'],
      ['DEP-CON', 'Contabilidad', 'Documentación contable de Samanes, Inversiones y Jardines (categorías RC1, RC2, FC1, etc.).'],
      ['DEP-ACA', 'Secretaría Académica y Grados', 'Documentación estudiantil organizada por grados (1A a 11B) y vida estudiantil.'],
      ['DEP-HIS', 'Archivo Histórico', 'Registros y documentos históricos institucionales de conservación permanente.']
    ];
    for (const d of deps) insertDep.run(...d);
  }

  // 3. Base Document Types (RF10)
  const dtCount = db.prepare("SELECT COUNT(*) AS c FROM document_types WHERE category_type = 'general'").get().c;
  if (dtCount === 0) {
    const insertDt = db.prepare(
      "INSERT INTO document_types (code, name, category_type, description) VALUES (?, ?, 'general', ?)"
    );
    const dts = [
      ['TD-RC', 'Recibo de Caja', 'Comprobantes contables de ingresos y recaudos.'],
      ['TD-FC', 'Factura', 'Facturación y soportes de compras o servicios.'],
      ['TD-VE', 'Vida Estudiantil', 'Expediente académico y documentos de trayectoria del estudiante.'],
      ['TD-ACT', 'Acta', 'Actas institucionales, académicas o administrativas.'],
      ['TD-CER', 'Certificado / Constancia', 'Certificaciones emitidas o recibidas por la institución.'],
      ['TD-HIS', 'Registro Histórico', 'Documentación histórica institucional para consulta y preservación.'],
      ['TD-COR', 'Correspondencia / Oficio', 'Comunicaciones oficiales recibidas o remitidas por dependencias.']
    ];
    for (const dt of dts) insertDt.run(...dt);
  }

  // 4. Accounting Categories explicitly specified in RF29 (RC1, RC2, FC1, etc.)
  const acCount = db.prepare("SELECT COUNT(*) AS c FROM document_types WHERE category_type = 'accounting'").get().c;
  if (acCount === 0) {
    const insertAc = db.prepare(
      "INSERT INTO document_types (code, name, category_type, description) VALUES (?, ?, 'accounting', ?)"
    );
    const cats = [
      ['RC1', 'Recibo de Caja 1 (RC1)', 'Categoría contable RC1 para separación de documentos de contabilidad.'],
      ['RC2', 'Recibo de Caja 2 (RC2)', 'Categoría contable RC2 para separación de documentos de contabilidad.'],
      ['FC1', 'Factura de Compra / Venta 1 (FC1)', 'Categoría contable FC1 para separación de documentos de contabilidad.']
    ];
    for (const c of cats) insertAc.run(...c);
  }

  // 5. Base Accounting Units (RF07: Samanes, Inversiones, Jardines — extensible by users)
  const auCount = db.prepare('SELECT COUNT(*) AS c FROM accounting_units').get().c;
  if (auCount === 0) {
    const insertAu = db.prepare(
      'INSERT INTO accounting_units (name, description) VALUES (?, ?)'
    );
    const units = [
      ['Samanes', 'Unidad contable principal del Colegio Los Samanes.'],
      ['Inversiones', 'Unidad contable de Inversiones.'],
      ['Jardines', 'Unidad contable de Jardines.']
    ];
    for (const u of units) insertAu.run(...u);
  }
}

export function withTransaction(fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

const CONSECUTIVE_TABLES = new Set(['received_documents', 'loans']);

export function generateConsecutive(table, prefix) {
  if (!CONSECUTIVE_TABLES.has(table)) {
    throw new Error(`Tabla no permitida para consecutivo: ${table}`);
  }
  const year = new Date().getFullYear();
  const pattern = `${prefix}-${year}-%`;
  const row = db.prepare(
    `SELECT consecutive FROM ${table} WHERE consecutive LIKE ? ORDER BY id DESC LIMIT 1`
  ).get(pattern);

  let nextNum = 1;
  if (row && row.consecutive) {
    const parts = row.consecutive.split('-');
    const parsed = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(parsed)) nextNum = parsed + 1;
  }
  return `${prefix}-${year}-${String(nextNum).padStart(4, '0')}`;
}

export function logMovement({
  movement_date = null,
  movement_type,
  note_type = '',
  entity_type,
  entity_id = null,
  entity_code = '',
  entity_title = '',
  dependency_id = null,
  user_id = null,
  responsible_name = '',
  details = '',
  user_name = ''
}) {
  const dateVal = movement_date || new Date().toISOString().slice(0, 10);
  const result = db.prepare(`
    INSERT INTO movements (
      movement_date, movement_type, note_type, entity_type, entity_id, entity_code,
      entity_title, dependency_id, user_id, responsible_name, details, user_name
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    dateVal,
    movement_type,
    note_type || '',
    entity_type,
    entity_id,
    entity_code || '',
    entity_title || '',
    dependency_id || null,
    user_id || null,
    responsible_name || '',
    details || '',
    user_name || ''
  );
  return Number(result.lastInsertRowid);
}

export function formatDbError(err) {
  const msg = String(err?.message || err);
  if (msg.includes('UNIQUE constraint failed')) {
    if (msg.includes('code')) return 'Ya existe un registro con ese código.';
    if (msg.includes('consecutive')) return 'Ya existe un registro con ese consecutivo.';
    if (msg.includes('identification')) return 'Ya existe un registro con ese número de identificación.';
    if (msg.includes('username')) return 'Ese nombre de usuario ya está registrado.';
    if (msg.includes('name')) return 'Ya existe un registro con ese nombre.';
    return 'Ya existe un registro con un valor único duplicado.';
  }
  if (msg.includes('FOREIGN KEY constraint failed')) {
    return 'No se puede completar la operación porque existen registros relacionados o una referencia no es válida.';
  }
  if (msg.includes('CHECK constraint failed')) {
    return 'Alguno de los valores ingresados no cumple con las reglas de validación de la base de datos.';
  }
  return msg;
}
