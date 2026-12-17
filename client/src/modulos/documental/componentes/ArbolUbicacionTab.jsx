import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  BookOpen,
  Box,
  Briefcase,
  Calculator,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Edit2,
  Eye,
  FileCheck2,
  FileText,
  Filter,
  Folder,
  FolderOpen,
  GraduationCap,
  History,
  Home,
  Layers,
  MapPin,
  Plus,
  Search,
  Users,
  X
} from 'lucide-react';
import StatusBadge from '../../../componentes/InsigniaEstado.jsx';
import EmptyState from '../../../componentes/EstadoVacio.jsx';
import ExpedienteDigitalCarpeta from './ExpedienteDigitalCarpeta.jsx';

function getCategoryVisual(categoryName) {
  const key = String(categoryName || '').toLowerCase();
  if (key.includes('acad')) return { Icon: GraduationCap, tag: 'Gestión escolar' };
  if (key.includes('contab')) return { Icon: Calculator, tag: 'Área contable' };
  if (key.includes('admin')) return { Icon: Briefcase, tag: 'Gestión institucional' };
  if (key.includes('talento') || key.includes('humano') || key.includes('personal')) return { Icon: Users, tag: 'Personal' };
  if (key.includes('matr')) return { Icon: ClipboardList, tag: 'Admisiones' };
  if (key.includes('hist')) return { Icon: History, tag: 'Conservación' };
  return { Icon: Folder, tag: 'Archivo documental' };
}

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function folderMatchesFilters(folder, queryNorm, docTypeId) {
  if (docTypeId && String(folder.document_type_id) !== String(docTypeId)) {
    const expMatchType = (folder.expedientes || []).some((ex) => String(ex.document_type_id) === String(docTypeId));
    const docMatchType = (folder.documents || []).some((d) => String(d.document_type_id) === String(docTypeId));
    if (!expMatchType && !docMatchType) return false;
  }
  if (!queryNorm) return true;
  const folderFields = [
    folder.code,
    folder.name,
    folder.dependency_name,
    folder.document_type_name,
    folder.classification_group,
    folder.classification_sub,
    folder.accounting_category_code,
    folder.status,
    folder.notes
  ];
  if (folderFields.some((v) => normalizeText(v).includes(queryNorm))) return true;
  if ((folder.expedientes || []).some((ex) =>
    [ex.code, ex.name, ex.subject_name, ex.subject_id_number, ex.document_type_name]
      .some((v) => normalizeText(v).includes(queryNorm))
  )) return true;
  if ((folder.documents || []).some((d) =>
    [d.consecutive, d.title, d.person_name, d.person_identification, d.document_type_name]
      .some((v) => normalizeText(v).includes(queryNorm))
  )) return true;
  if ((folder.students || []).some((st) =>
    [st.full_name, st.identification, st.grade, st.guardian_name]
      .some((v) => normalizeText(v).includes(queryNorm))
  )) return true;
  return false;
}

export default function HierarchyTreeTab({
  categories = [],
  tree = [],
  catalogs = { document_types: [] },
  onOpenShelfForm,
  onOpenBoxForm,
  onOpenFolderForm,
  onOpenExpForm,
  onOpenFolderDetail,
  onDataChanged,
  notify
}) {
  // Navegación del explorador: Categoría -> Estante -> Caja -> Carpeta
  const [selectedCategoryName, setSelectedCategoryName] = useState(null);
  const [selectedShelfId, setSelectedShelfId] = useState(null);
  const [selectedBoxId, setSelectedBoxId] = useState(null);
  const [selectedFolderId, setSelectedFolderId] = useState(null);

  // Buscador, filtro por tipo documental y tarjetas expandidas
  const [searchQuery, setSearchQuery] = useState('');
  const [docTypeFilter, setDocTypeFilter] = useState('');
  const [expandedNodes, setExpandedNodes] = useState({});

  const toggleExpand = (key, e) => {
    e.stopPropagation();
    setExpandedNodes((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Respaldo si por alguna razón solo llegara `tree`
  const baseCategories = useMemo(() => {
    if (categories.length > 0) return categories;
    if (!tree.length) return [];
    const map = new Map();
    for (const s of tree) {
      const cat = s.category || 'General';
      if (!map.has(cat)) {
        map.set(cat, {
          name: cat,
          description: `Estantes, cajas y carpetas pertenecientes a la categoría ${cat}.`,
          shelf_count: 0,
          box_count: 0,
          folder_count: 0,
          expediente_count: 0,
          document_count: 0,
          shelves: []
        });
      }
      const entry = map.get(cat);
      entry.shelves.push(s);
      entry.shelf_count += 1;
      entry.box_count += (s.boxes || []).length;
      entry.folder_count += (s.boxes || []).reduce((acc, b) => acc + (b.folders || []).length, 0);
    }
    return Array.from(map.values());
  }, [categories, tree]);

  const queryNorm = useMemo(() => normalizeText(searchQuery.trim()), [searchQuery]);
  const hasFilters = Boolean(queryNorm || docTypeFilter);

  // Filtrar jerarquía respetando categorías sin mezclar
  const filteredCategories = useMemo(() => {
    if (!hasFilters) return baseCategories;

    const result = [];
    for (const cat of baseCategories) {
      const catNameMatches = queryNorm && !docTypeFilter && normalizeText(`${cat.name} ${cat.description}`).includes(queryNorm);
      const filteredShelves = [];

      for (const shelf of cat.shelves || []) {
        const shelfMatchesText = queryNorm && !docTypeFilter &&
          normalizeText(`${shelf.code} ${shelf.name} ${shelf.location_area} ${shelf.notes}`).includes(queryNorm);

        const filteredBoxes = [];
        for (const box of shelf.boxes || []) {
          const boxMatchesText = queryNorm && !docTypeFilter &&
            normalizeText(`${box.code} ${box.level_label} ${box.description}`).includes(queryNorm);

          const matchingFolders = (box.folders || []).filter((f) =>
            catNameMatches || shelfMatchesText || boxMatchesText || folderMatchesFilters(f, queryNorm, docTypeFilter)
          );

          if (catNameMatches || shelfMatchesText || boxMatchesText || matchingFolders.length > 0) {
            filteredBoxes.push({
              ...box,
              folders: matchingFolders,
              filtered_folder_count: matchingFolders.length
            });
          }
        }

        if (catNameMatches || shelfMatchesText || filteredBoxes.length > 0) {
          filteredShelves.push({
            ...shelf,
            boxes: filteredBoxes
          });
        }
      }

      if (catNameMatches || filteredShelves.length > 0) {
        const boxCount = filteredShelves.reduce((acc, s) => acc + s.boxes.length, 0);
        const folderCount = filteredShelves.reduce(
          (acc, s) => acc + s.boxes.reduce((bAcc, b) => bAcc + b.folders.length, 0),
          0
        );
        const expCount = filteredShelves.reduce(
          (acc, s) => acc + s.boxes.reduce(
            (bAcc, b) => bAcc + b.folders.reduce((fAcc, f) => fAcc + (f.expedientes?.length || 0), 0),
            0
          ),
          0
        );
        const docCount = filteredShelves.reduce(
          (acc, s) => acc + s.boxes.reduce(
            (bAcc, b) => bAcc + b.folders.reduce((fAcc, f) => fAcc + (f.documents?.length || 0), 0),
            0
          ),
          0
        );
        result.push({
          ...cat,
          shelves: filteredShelves,
          shelf_count: filteredShelves.length,
          box_count: boxCount,
          folder_count: folderCount,
          expediente_count: expCount,
          document_count: docCount
        });
      }
    }
    return result;
  }, [baseCategories, hasFilters, queryNorm, docTypeFilter]);

  // Coincidencias directas rápidas al buscar desde la raíz
  const quickSearchHits = useMemo(() => {
    if (!queryNorm || selectedCategoryName) return [];
    const hits = [];
    for (const cat of baseCategories) {
      for (const shelf of cat.shelves || []) {
        if (normalizeText(`${shelf.code} ${shelf.name}`).includes(queryNorm)) {
          hits.push({
            type: 'Estante',
            id: `sh-${shelf.id}`,
            code: shelf.code,
            title: shelf.name,
            path: `${cat.name}`,
            onClick: () => {
              setSelectedCategoryName(cat.name);
              setSelectedShelfId(shelf.id);
              setSelectedBoxId(null);
              setSelectedFolderId(null);
            }
          });
        }
        for (const box of shelf.boxes || []) {
          if (normalizeText(`${box.code} ${box.description} ${box.level_label}`).includes(queryNorm)) {
            hits.push({
              type: 'Caja',
              id: `bx-${box.id}`,
              code: box.code,
              title: box.description || box.level_label,
              path: `${cat.name} › ${shelf.code}`,
              onClick: () => {
                setSelectedCategoryName(cat.name);
                setSelectedShelfId(shelf.id);
                setSelectedBoxId(box.id);
                setSelectedFolderId(null);
              }
            });
          }
          for (const folder of box.folders || []) {
            if (folderMatchesFilters(folder, queryNorm, docTypeFilter)) {
              hits.push({
                type: 'Carpeta',
                id: `fl-${folder.id}`,
                code: folder.code,
                title: folder.name,
                status: folder.status,
                path: `${cat.name} › ${shelf.code} › ${box.code}`,
                onClick: () => {
                  setSelectedCategoryName(cat.name);
                  setSelectedShelfId(shelf.id);
                  setSelectedBoxId(box.id);
                  setSelectedFolderId(folder.id);
                }
              });
            }
          }
        }
      }
    }
    return hits.slice(0, 12);
  }, [baseCategories, queryNorm, docTypeFilter, selectedCategoryName]);

  // Resolver nodos activos dentro de la lista filtrada (con respaldo a baseCategories si el filtro cambia)
  const activeCategory = useMemo(
    () => filteredCategories.find((c) => c.name === selectedCategoryName) || null,
    [filteredCategories, selectedCategoryName]
  );
  const activeShelf = useMemo(
    () => activeCategory?.shelves.find((s) => s.id === selectedShelfId) || null,
    [activeCategory, selectedShelfId]
  );
  const activeBox = useMemo(
    () => activeShelf?.boxes.find((b) => b.id === selectedBoxId) || null,
    [activeShelf, selectedBoxId]
  );
  const activeFolder = useMemo(
    () => activeBox?.folders.find((f) => f.id === selectedFolderId) || null,
    [activeBox, selectedFolderId]
  );

  // Navegación
  const goToRoot = () => {
    setSelectedCategoryName(null);
    setSelectedShelfId(null);
    setSelectedBoxId(null);
    setSelectedFolderId(null);
  };

  const goToCategory = (catName) => {
    setSelectedCategoryName(catName);
    setSelectedShelfId(null);
    setSelectedBoxId(null);
    setSelectedFolderId(null);
  };

  const goToShelf = (shelfId) => {
    setSelectedShelfId(shelfId);
    setSelectedBoxId(null);
    setSelectedFolderId(null);
  };

  const goToBox = (boxId) => {
    setSelectedBoxId(boxId);
    setSelectedFolderId(null);
  };

  const goToFolder = (folderId) => {
    setSelectedFolderId(folderId);
  };

  const goBackOneLevel = () => {
    if (activeFolder) {
      setSelectedFolderId(null);
    } else if (activeBox) {
      setSelectedBoxId(null);
    } else if (activeShelf) {
      setSelectedShelfId(null);
    } else if (activeCategory) {
      setSelectedCategoryName(null);
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setDocTypeFilter('');
  };

  // Totales visibles
  const totals = useMemo(() => {
    return filteredCategories.reduce(
      (acc, c) => ({
        categories: acc.categories + 1,
        shelves: acc.shelves + (c.shelf_count || 0),
        boxes: acc.boxes + (c.box_count || 0),
        folders: acc.folders + (c.folder_count || 0)
      }),
      { categories: 0, shelves: 0, boxes: 0, folders: 0 }
    );
  }, [filteredCategories]);

  if (baseCategories.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon={Folder}
          title="Aún no hay categorías ni estantes registrados"
          description="Registre el primer estante asignándole una categoría documental (Académico, Contabilidad, Administrativo, etc.) para comenzar a organizar el archivo físico."
          action={
            <button type="button" className="btn btn-primary" onClick={() => onOpenShelfForm()}>
              <Plus size={15} /> Registrar primer estante
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="explorer-shell">
      {/* Barra superior del explorador: Breadcrumb + Buscador + Filtro */}
      <div className="explorer-toolbar card">
        <div className="explorer-nav-row">
          <div className="explorer-breadcrumb-wrap">
            {activeCategory && (
              <button
                type="button"
                className="btn btn-secondary btn-sm explorer-back-btn"
                onClick={goBackOneLevel}
                title="Regresar al nivel anterior"
              >
                <ArrowLeft size={14} /> Volver
              </button>
            )}

            <nav className="explorer-breadcrumb" aria-label="Ruta del archivo documental">
              <button
                type="button"
                className={`explorer-crumb ${!activeCategory ? 'current' : ''}`}
                onClick={goToRoot}
              >
                <Home size={14} />
                <span>Archivo documental</span>
              </button>

              {activeCategory && (
                <>
                  <ChevronRight size={14} className="explorer-crumb-sep" />
                  <button
                    type="button"
                    className={`explorer-crumb ${activeCategory && !activeShelf ? 'current' : ''}`}
                    onClick={() => goToCategory(activeCategory.name)}
                  >
                    <FolderOpen size={14} />
                    <span>{activeCategory.name}</span>
                  </button>
                </>
              )}

              {activeShelf && (
                <>
                  <ChevronRight size={14} className="explorer-crumb-sep" />
                  <button
                    type="button"
                    className={`explorer-crumb ${activeShelf && !activeBox ? 'current' : ''}`}
                    onClick={() => goToShelf(activeShelf.id)}
                  >
                    <Archive size={14} />
                    <span>{activeShelf.code} · {activeShelf.name}</span>
                  </button>
                </>
              )}

              {activeBox && (
                <>
                  <ChevronRight size={14} className="explorer-crumb-sep" />
                  <button
                    type="button"
                    className={`explorer-crumb ${activeBox && !activeFolder ? 'current' : ''}`}
                    onClick={() => goToBox(activeBox.id)}
                  >
                    <Box size={14} />
                    <span>Caja {activeBox.code}</span>
                  </button>
                </>
              )}

              {activeFolder && (
                <>
                  <ChevronRight size={14} className="explorer-crumb-sep" />
                  <span className="explorer-crumb current">
                    <FileText size={14} />
                    <span>{activeFolder.code} · {activeFolder.name}</span>
                  </span>
                </>
              )}
            </nav>
          </div>

          <div className="explorer-context-actions">
            {!activeCategory && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenShelfForm()}>
                <Plus size={14} /> Nuevo estante
              </button>
            )}
            {activeCategory && !activeShelf && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenShelfForm(null, activeCategory.name)}
              >
                <Plus size={14} /> Estante en {activeCategory.name}
              </button>
            )}
            {activeShelf && !activeBox && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenBoxForm(null, activeShelf.id)}
              >
                <Plus size={14} /> Nueva caja
              </button>
            )}
            {activeBox && !activeFolder && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenFolderForm(null, activeBox.id)}
              >
                <Plus size={14} /> Nueva carpeta
              </button>
            )}
            {activeFolder && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenExpForm(null, activeFolder.id)}
              >
                <Plus size={14} /> Nuevo expediente
              </button>
            )}
          </div>
        </div>

        <div className="explorer-filter-row">
          <div className="explorer-search-box">
            <Search size={15} className="explorer-search-icon" />
            <input
              type="text"
              className="input explorer-search-input"
              placeholder="Buscar categorías, estantes, cajas, carpetas, expedientes o documentos..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="explorer-search-clear"
                onClick={() => setSearchQuery('')}
                title="Limpiar búsqueda"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="explorer-type-filter">
            <Filter size={14} className="text-muted" />
            <select
              className="select"
              value={docTypeFilter}
              onChange={(e) => setDocTypeFilter(e.target.value)}
              aria-label="Filtrar por tipo documental"
            >
              <option value="">Todos los tipos documentales</option>
              {(catalogs.document_types || []).map((dt) => (
                <option key={dt.id} value={dt.id}>{dt.name}</option>
              ))}
            </select>
          </div>

          <div className="explorer-counters-strip">
            <span className="explorer-counter-pill">
              <strong>{totals.categories}</strong> {totals.categories === 1 ? 'categoría' : 'categorías'}
            </span>
            <span className="explorer-counter-pill">
              <strong>{totals.shelves}</strong> {totals.shelves === 1 ? 'estante' : 'estantes'}
            </span>
            <span className="explorer-counter-pill">
              <strong>{totals.boxes}</strong> {totals.boxes === 1 ? 'caja' : 'cajas'}
            </span>
            <span className="explorer-counter-pill">
              <strong>{totals.folders}</strong> {totals.folders === 1 ? 'carpeta' : 'carpetas'}
            </span>
            {hasFilters && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                Limpiar filtros
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Sin resultados con los filtros actuales */}
      {filteredCategories.length === 0 && (
        <div className="card">
          <EmptyState
            icon={Search}
            title="No se encontraron coincidencias"
            description="Ajuste el texto de búsqueda o el filtro de tipo documental para visualizar los elementos del archivo."
            action={
              <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                Limpiar búsqueda y filtros
              </button>
            }
          />
        </div>
      )}

      {/* NIVEL 0: CARPETAS DE CATEGORÍAS DOCUMENTALES */}
      {filteredCategories.length > 0 && !activeCategory && (
        <div className="explorer-section">
          <div className="explorer-section-header">
            <div>
              <h2 className="explorer-section-title">Categorías del Archivo Documental</h2>
              <p className="explorer-section-subtitle">
                Seleccione una carpeta de categoría para navegar por sus estantes, cajas, carpetas y documentos sin mezclar áreas.
              </p>
            </div>
          </div>

          <div className="explorer-category-grid">
            {filteredCategories.map((cat) => {
              const { Icon, tag } = getCategoryVisual(cat.name);
              const totalContent = (cat.box_count || 0) + (cat.folder_count || 0) + (cat.expediente_count || 0) + (cat.document_count || 0);
              return (
                <div
                  key={cat.name}
                  className="explorer-folder-card"
                  role="button"
                  tabIndex={0}
                  onClick={() => goToCategory(cat.name)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && goToCategory(cat.name)}
                >
                  <div className="explorer-folder-tab" />
                  <div className="explorer-folder-body">
                    <div className="explorer-folder-top">
                      <div className="explorer-folder-icon-wrap">
                        <Icon size={24} />
                      </div>
                      <span className="explorer-folder-tag">{tag}</span>
                    </div>

                    <div className="explorer-folder-info">
                      <h3 className="explorer-folder-title">{cat.name}</h3>
                      <p className="explorer-folder-desc">{cat.description}</p>
                    </div>

                    <div className="explorer-folder-metrics">
                      <div className="explorer-metric">
                        <span className="explorer-metric-value">{cat.shelf_count}</span>
                        <span className="explorer-metric-label">{cat.shelf_count === 1 ? 'Estante' : 'Estantes'}</span>
                      </div>
                      <div className="explorer-metric">
                        <span className="explorer-metric-value">{cat.box_count}</span>
                        <span className="explorer-metric-label">{cat.box_count === 1 ? 'Caja' : 'Cajas'}</span>
                      </div>
                      <div className="explorer-metric">
                        <span className="explorer-metric-value">{cat.folder_count}</span>
                        <span className="explorer-metric-label">{cat.folder_count === 1 ? 'Carpeta' : 'Carpetas'}</span>
                      </div>
                    </div>

                    <div className="explorer-folder-footer">
                      <span className="explorer-content-indicator">
                        <span className={`explorer-dot ${totalContent > 0 ? 'has-content' : ''}`} />
                        {totalContent > 0
                          ? `${cat.folder_count} carpeta(s)${cat.expediente_count ? ` · ${cat.expediente_count} exp.` : ''}${cat.document_count ? ` · ${cat.document_count} doc.` : ''}`
                          : 'Estante(s) disponible(s)'}
                      </span>
                      <span className="explorer-open-link">
                        Abrir <ChevronRight size={14} />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Coincidencias directas al buscar desde la vista principal */}
          {quickSearchHits.length > 0 && (
            <div className="card explorer-quick-hits">
              <div className="card-header">
                <h3 className="card-title"><Search size={15} /> Acceso directo a coincidencias ({quickSearchHits.length})</h3>
              </div>
              <div className="explorer-hits-grid">
                {quickSearchHits.map((hit) => (
                  <button key={hit.id} type="button" className="explorer-hit-item" onClick={hit.onClick}>
                    <div className="explorer-hit-top">
                      <span className="badge badge-brand">{hit.type}</span>
                      <span className="mono text-strong text-brand">{hit.code}</span>
                      {hit.status && <StatusBadge status={hit.status} />}
                    </div>
                    <div className="explorer-hit-title">{hit.title}</div>
                    <div className="explorer-hit-path">{hit.path}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* NIVEL 1: ESTANTES DENTRO DE LA CATEGORÍA */}
      {activeCategory && !activeShelf && (
        <div className="explorer-section">
          <div className="explorer-level-banner">
            <div className="explorer-level-banner-left">
              <div className="explorer-level-icon">
                <FolderOpen size={22} />
              </div>
              <div>
                <div className="explorer-level-kicker">Categoría documental</div>
                <h2 className="explorer-section-title">{activeCategory.name}</h2>
                <p className="explorer-section-subtitle">{activeCategory.description}</p>
              </div>
            </div>
            <div className="explorer-level-stats">
              <span className="badge badge-brand">{activeCategory.shelf_count} estante(s)</span>
              <span className="badge badge-neutral">{activeCategory.box_count} caja(s)</span>
              <span className="badge badge-neutral">{activeCategory.folder_count} carpeta(s)</span>
            </div>
          </div>

          {activeCategory.shelves.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={Archive}
                title={`No hay estantes en ${activeCategory.name}`}
                description="Registre un estante dentro de esta categoría para organizar sus cajas y carpetas."
                action={
                  <button type="button" className="btn btn-primary" onClick={() => onOpenShelfForm(null, activeCategory.name)}>
                    <Plus size={15} /> Crear estante en {activeCategory.name}
                  </button>
                }
              />
            </div>
          ) : (
            <div className="explorer-items-grid">
              {activeCategory.shelves.map((shelf) => {
                const expandKey = `shelf-${shelf.id}`;
                const isExpanded = Boolean(expandedNodes[expandKey]);
                const boxCount = (shelf.boxes || []).length;
                const folderCount = (shelf.boxes || []).reduce((acc, b) => acc + (b.folders || []).length, 0);

                return (
                  <div
                    key={shelf.id}
                    className="explorer-item-card"
                    role="button"
                    tabIndex={0}
                    onClick={() => goToShelf(shelf.id)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && goToShelf(shelf.id)}
                  >
                    <div className="explorer-item-header">
                      <div className="explorer-item-icon shelf">
                        <Archive size={20} />
                      </div>
                      <div className="explorer-item-titles">
                        <span className="mono explorer-item-code">{shelf.code}</span>
                        <h3 className="explorer-item-name">{shelf.name}</h3>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        title="Editar estante"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenShelfForm(shelf);
                        }}
                      >
                        <Edit2 size={14} />
                      </button>
                    </div>

                    <div className="explorer-item-meta">
                      <span><MapPin size={13} /> {shelf.location_area}</span>
                      <span><Layers size={13} /> {shelf.levels} niveles</span>
                    </div>

                    {shelf.notes && (
                      <p className="explorer-item-notes">{shelf.notes}</p>
                    )}

                    <div className="explorer-item-pills">
                      <span className="explorer-mini-pill">
                        <Box size={13} /> {boxCount} {boxCount === 1 ? 'caja' : 'cajas'}
                      </span>
                      <span className="explorer-mini-pill">
                        <Folder size={13} /> {folderCount} {folderCount === 1 ? 'carpeta' : 'carpetas'}
                      </span>
                    </div>

                    {/* Vista rápida expandible de cajas */}
                    {isExpanded && (
                      <div className="explorer-inline-preview" onClick={(e) => e.stopPropagation()}>
                        {boxCount === 0 ? (
                          <div className="text-xs text-muted">Sin cajas registradas en este estante.</div>
                        ) : (
                          shelf.boxes.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              className="explorer-preview-row"
                              onClick={() => {
                                setSelectedShelfId(shelf.id);
                                setSelectedBoxId(b.id);
                                setSelectedFolderId(null);
                              }}
                            >
                              <span className="mono text-strong text-brand">{b.code}</span>
                              <span className="explorer-preview-text">{b.description || b.level_label}</span>
                              <span className="badge badge-neutral">{(b.folders || []).length}/{b.max_folders}</span>
                            </button>
                          ))
                        )}
                      </div>
                    )}

                    <div className="explorer-item-footer">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={(e) => toggleExpand(expandKey, e)}
                      >
                        {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        {isExpanded ? 'Ocultar cajas' : 'Vista rápida'}
                      </button>
                      <span className="explorer-open-link">
                        Ver cajas <ChevronRight size={14} />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* NIVEL 2: CAJAS DENTRO DEL ESTANTE */}
      {activeShelf && !activeBox && (
        <div className="explorer-section">
          <div className="explorer-level-banner">
            <div className="explorer-level-banner-left">
              <div className="explorer-level-icon">
                <Archive size={22} />
              </div>
              <div>
                <div className="explorer-level-kicker">
                  {activeCategory.name} · Estante {activeShelf.code}
                </div>
                <h2 className="explorer-section-title">{activeShelf.name}</h2>
                <p className="explorer-section-subtitle">
                  {activeShelf.location_area} · {activeShelf.levels} niveles
                  {activeShelf.notes ? ` · ${activeShelf.notes}` : ''}
                </p>
              </div>
            </div>
            <div className="explorer-level-stats">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenShelfForm(activeShelf)}
              >
                <Edit2 size={14} /> Editar estante
              </button>
            </div>
          </div>

          {(activeShelf.boxes || []).length === 0 ? (
            <div className="card">
              <EmptyState
                icon={Box}
                title={`El estante ${activeShelf.code} aún no tiene cajas`}
                description="Registre una caja física dentro de este estante para almacenar sus carpetas documentales."
                action={
                  <button type="button" className="btn btn-primary" onClick={() => onOpenBoxForm(null, activeShelf.id)}>
                    <Plus size={15} /> Registrar caja en {activeShelf.code}
                  </button>
                }
              />
            </div>
          ) : (
            <div className="explorer-items-grid">
              {activeShelf.boxes.map((box) => {
                const expandKey = `box-${box.id}`;
                const isExpanded = Boolean(expandedNodes[expandKey]);
                const foldersInBox = box.folders || [];
                const realFolderCount = box.folder_count ?? foldersInBox.length;
                const pct = Math.min(100, Math.round((realFolderCount / Math.max(1, box.max_folders)) * 100));

                return (
                  <div
                    key={box.id}
                    className="explorer-item-card"
                    role="button"
                    tabIndex={0}
                    onClick={() => goToBox(box.id)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && goToBox(box.id)}
                  >
                    <div className="explorer-item-header">
                      <div className="explorer-item-icon box">
                        <Box size={20} />
                      </div>
                      <div className="explorer-item-titles">
                        <span className="mono explorer-item-code">Caja {box.code}</span>
                        <h3 className="explorer-item-name">{box.description || `Caja física ${box.code}`}</h3>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        title="Editar caja"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenBoxForm(box);
                        }}
                      >
                        <Edit2 size={14} />
                      </button>
                    </div>

                    <div className="explorer-item-meta">
                      <span><Layers size={13} /> {box.level_label || 'Nivel 1'}</span>
                      <span><Folder size={13} /> {foldersInBox.length} {foldersInBox.length === 1 ? 'carpeta' : 'carpetas'}</span>
                    </div>

                    <div className="explorer-occupancy">
                      <div className="explorer-occupancy-row">
                        <span className="text-xs text-muted">Ocupación física (RF11)</span>
                        <span className="text-xs text-strong">
                          {realFolderCount} / {box.max_folders} ({pct}%)
                        </span>
                      </div>
                      <div className="progress-track">
                        <div
                          className={`progress-fill ${pct >= 100 ? 'full' : pct >= 80 ? 'warn' : ''}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="explorer-inline-preview" onClick={(e) => e.stopPropagation()}>
                        {foldersInBox.length === 0 ? (
                          <div className="text-xs text-muted">Sin carpetas almacenadas en esta caja.</div>
                        ) : (
                          foldersInBox.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              className="explorer-preview-row"
                              onClick={() => {
                                setSelectedBoxId(box.id);
                                setSelectedFolderId(f.id);
                              }}
                            >
                              <span className="mono text-strong text-brand">{f.code}</span>
                              <span className="explorer-preview-text">{f.name}</span>
                              <StatusBadge status={f.status} />
                            </button>
                          ))
                        )}
                      </div>
                    )}

                    <div className="explorer-item-footer">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={(e) => toggleExpand(expandKey, e)}
                      >
                        {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        {isExpanded ? 'Ocultar carpetas' : 'Vista rápida'}
                      </button>
                      <span className="explorer-open-link">
                        Ver carpetas <ChevronRight size={14} />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* NIVEL 3: CARPETAS DENTRO DE LA CAJA */}
      {activeBox && !activeFolder && (
        <div className="explorer-section">
          <div className="explorer-level-banner">
            <div className="explorer-level-banner-left">
              <div className="explorer-level-icon">
                <Box size={22} />
              </div>
              <div>
                <div className="explorer-level-kicker">
                  {activeCategory.name} · {activeShelf.code} · {activeBox.level_label}
                </div>
                <h2 className="explorer-section-title">Caja {activeBox.code}</h2>
                <p className="explorer-section-subtitle">
                  {activeBox.description || 'Caja de almacenamiento documental'} · Capacidad: {activeBox.folder_count ?? activeBox.folders.length} / {activeBox.max_folders} carpetas
                </p>
              </div>
            </div>
            <div className="explorer-level-stats">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenBoxForm(activeBox)}
              >
                <Edit2 size={14} /> Editar caja
              </button>
            </div>
          </div>

          {(activeBox.folders || []).length === 0 ? (
            <div className="card">
              <EmptyState
                icon={Folder}
                title={`La caja ${activeBox.code} aún no contiene carpetas`}
                description="Registre una carpeta física en esta caja para organizar documentos y expedientes."
                action={
                  <button type="button" className="btn btn-primary" onClick={() => onOpenFolderForm(null, activeBox.id)}>
                    <Plus size={15} /> Registrar carpeta en {activeBox.code}
                  </button>
                }
              />
            </div>
          ) : (
            <div className="explorer-items-grid">
              {activeBox.folders.map((folder) => {
                const expCount = folder.expedientes?.length ?? folder.expediente_count ?? 0;
                const docCount = folder.documents?.length ?? folder.document_count ?? 0;
                const pdfCount = folder.pdf_count ?? 0;
                const linkedStudent = folder.students?.[0] || null;

                return (
                  <div
                    key={folder.id}
                    className="explorer-item-card folder-item"
                    role="button"
                    tabIndex={0}
                    onClick={() => goToFolder(folder.id)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && goToFolder(folder.id)}
                  >
                    <div className="explorer-item-header">
                      <div className="explorer-item-icon folder">
                        {linkedStudent ? <GraduationCap size={20} /> : <Folder size={20} />}
                      </div>
                      <div className="explorer-item-titles">
                        <span className="mono explorer-item-code">{folder.code}</span>
                        <h3 className="explorer-item-name">{folder.name}</h3>
                      </div>
                      <StatusBadge status={folder.status} />
                    </div>

                    {linkedStudent && (
                      <div className="explorer-student-chip">
                        <GraduationCap size={13} />
                        <span>
                          <strong>{linkedStudent.full_name}</strong> · Grado {linkedStudent.grade}
                        </span>
                      </div>
                    )}

                    <div className="explorer-folder-details">
                      <div className="explorer-detail-line">
                        <span className="text-muted">Dependencia:</span>
                        <span>{folder.dependency_name}</span>
                      </div>
                      <div className="explorer-detail-line">
                        <span className="text-muted">Tipo documental:</span>
                        <span>{folder.document_type_name}</span>
                      </div>
                      <div className="explorer-detail-line">
                        <span className="text-muted">Vigencia / Folios:</span>
                        <span>{folder.year} · {folder.folios_count} folios</span>
                      </div>
                    </div>

                    <div className="explorer-item-pills">
                      <span className="badge badge-brand">{folder.classification_group}</span>
                      {folder.classification_sub && (
                        <span className="badge badge-neutral">{folder.classification_sub}</span>
                      )}
                      {folder.accounting_category_code && (
                        <span className="badge badge-info">{folder.accounting_category_code}</span>
                      )}
                      {pdfCount > 0 && (
                        <span className="explorer-mini-pill is-pdf">
                          <FileText size={12} /> {pdfCount} PDF
                        </span>
                      )}
                      <span className="explorer-mini-pill">
                        <BookOpen size={12} /> {expCount} exp.
                      </span>
                      <span className="explorer-mini-pill">
                        <FileCheck2 size={12} /> {docCount} doc.
                      </span>
                    </div>

                    <div className="explorer-item-footer">
                      <div className="actions-row">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Consultar ficha, novedades y préstamos (RF13)"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenFolderDetail(folder.id);
                          }}
                        >
                          <Eye size={14} /> Ficha
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Editar carpeta"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenFolderForm(folder);
                          }}
                        >
                          <Edit2 size={14} />
                        </button>
                      </div>
                      <span className="explorer-open-link">
                        {linkedStudent ? 'Abrir expediente' : 'Abrir carpeta'} <ChevronRight size={14} />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* NIVEL 4: EXPEDIENTE DIGITAL COMPLETO DE LA CARPETA */}
      {activeFolder && (
        <ExpedienteDigitalCarpeta
          folderId={activeFolder.id}
          categoryName={activeCategory?.name}
          onOpenFolderForm={onOpenFolderForm}
          onOpenExpForm={onOpenExpForm}
          onDataChanged={onDataChanged}
          notify={notify}
        />
      )}
    </div>
  );
}
