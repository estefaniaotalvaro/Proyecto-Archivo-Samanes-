import React, { useEffect, useState } from 'react';
import { Building2, Calculator, FileSpreadsheet, Folder, Tags } from 'lucide-react';
import { api } from '../../api.js';
import LoadingState from '../../componentes/EstadoCarga.jsx';
import AccountingDocumentsTab from './componentes/DocumentosContablesTab.jsx';
import AccountingFoldersTab from './componentes/CarpetasContablesTab.jsx';
import AccountingCategoriesTab from './componentes/CategoriasContablesTab.jsx';
import AccountingUnitsTab from './componentes/UnidadesContablesTab.jsx';

export default function AccountingPage({ user, catalogs, onReloadCatalogs, notify }) {
  const [tab, setTab] = useState('documents');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    totals: { documents: 0, folders: 0, docs_with_novelty: 0, categories_used: 0 },
    units: [],
    by_subgroup: [],
    categories: []
  });
  const [documents, setDocuments] = useState([]);
  const [folders, setFolders] = useState([]);
  const [boxes, setBoxes] = useState([]);

  const [docFilters, setDocFilters] = useState({
    q: '',
    classification_sub: '',
    accounting_category: '',
    status: '',
    from_date: '',
    to_date: ''
  });
  const [folderFilters, setFolderFilters] = useState({
    q: '',
    classification_sub: '',
    accounting_category: '',
    box_id: ''
  });

  const loadDocuments = async (active = docFilters) => {
    const sp = new URLSearchParams();
    Object.entries(active).forEach(([k, v]) => v && sp.set(k, v));
    const res = await api.get(`/api/accounting/documents?${sp.toString()}`);
    setDocuments(res.documents);
  };

  const loadFolders = async (active = folderFilters) => {
    const sp = new URLSearchParams();
    Object.entries(active).forEach(([k, v]) => v && sp.set(k, v));
    const res = await api.get(`/api/accounting/folders?${sp.toString()}`);
    setFolders(res.folders);
  };

  const loadAll = async (nextDocFilters = docFilters, nextFolderFilters = folderFilters) => {
    setLoading(true);
    try {
      const dSp = new URLSearchParams();
      Object.entries(nextDocFilters).forEach(([k, v]) => v && dSp.set(k, v));
      const fSp = new URLSearchParams();
      Object.entries(nextFolderFilters).forEach(([k, v]) => v && fSp.set(k, v));

      const [sumRes, docRes, folRes, boxRes] = await Promise.all([
        api.get('/api/accounting/summary'),
        api.get(`/api/accounting/documents?${dSp.toString()}`),
        api.get(`/api/accounting/folders?${fSp.toString()}`),
        api.get('/api/locations/boxes')
      ]);
      setSummary(sumRes);
      setDocuments(docRes.documents);
      setFolders(folRes.folders);
      setBoxes(boxRes.boxes);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleRefreshAll = async () => {
    await loadAll(docFilters, folderFilters);
    onReloadCatalogs?.();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge badge-leaf" style={{ marginBottom: '6px' }}>Módulo Independiente</span>
          <h1 className="page-title">Contabilidad</h1>
          <p className="page-subtitle">
            Gestión independiente de documentos contables, carpetas físicas de Contabilidad, unidades (Samanes, Inversiones, Jardines) y categorías contables de texto libre (RF07, RF29).
          </p>
        </div>
      </div>

      {/* KPI Strip for Accounting */}
      <div className="grid-kpi">
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Documentos Contables</div>
            <div className="kpi-value">{summary.totals.documents}</div>
            <div className="kpi-meta">{summary.totals.docs_with_novelty} con novedad</div>
          </div>
          <div className="kpi-icon">
            <FileSpreadsheet size={20} />
          </div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Carpetas Contables</div>
            <div className="kpi-value">{summary.totals.folders}</div>
            <div className="kpi-meta">Ubicadas en cajas y estantes</div>
          </div>
          <div className="kpi-icon info">
            <Folder size={20} />
          </div>
        </div>
        <div className="kpi-card kpi-leaf">
          <div>
            <div className="kpi-label">Categorías en Uso</div>
            <div className="kpi-value">{summary.totals.categories_used}</div>
            <div className="kpi-meta">Ejemplos: RC1, RC2, FC1...</div>
          </div>
          <div className="kpi-icon leaf">
            <Tags size={20} />
          </div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Unidades Contables</div>
            <div className="kpi-value">{summary.by_subgroup.length}</div>
            <div className="kpi-meta">
              {summary.by_subgroup.map((s) => `${s.subgroup}: ${s.documents_count + s.folders_count}`).join(' • ')}
            </div>
          </div>
          <div className="kpi-icon">
            <Calculator size={20} />
          </div>
        </div>
      </div>

      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === 'documents' ? 'active' : ''}`} onClick={() => setTab('documents')}>
          <FileSpreadsheet size={15} /> Documentos Contables ({documents.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'folders' ? 'active' : ''}`} onClick={() => setTab('folders')}>
          <Folder size={15} /> Carpetas Contables ({folders.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'units' ? 'active' : ''}`} onClick={() => setTab('units')}>
          <Building2 size={15} /> Unidades Contables ({summary.units.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'categories' ? 'active' : ''}`} onClick={() => setTab('categories')}>
          <Tags size={15} /> Categorías Contables ({summary.categories.length})
        </button>
      </div>

      {loading ? (
        <div className="card">
          <LoadingState message="Cargando información del módulo de Contabilidad..." />
        </div>
      ) : (
        <>
          {tab === 'documents' && (
            <AccountingDocumentsTab
              user={user}
              catalogs={catalogs}
              units={summary.units}
              documents={documents}
              folders={folders}
              filters={docFilters}
              onFiltersChange={setDocFilters}
              onSearch={async (f) => {
                try { await loadDocuments(f); } catch (err) { notify(err.message, 'error'); }
              }}
              onRefresh={handleRefreshAll}
              notify={notify}
            />
          )}

          {tab === 'folders' && (
            <AccountingFoldersTab
              catalogs={catalogs}
              units={summary.units}
              folders={folders}
              boxes={boxes}
              filters={folderFilters}
              onFiltersChange={setFolderFilters}
              onSearch={async (f) => {
                try { await loadFolders(f); } catch (err) { notify(err.message, 'error'); }
              }}
              onRefresh={handleRefreshAll}
              notify={notify}
            />
          )}

          {tab === 'units' && (
            <AccountingUnitsTab
              units={summary.units}
              onReloadAll={handleRefreshAll}
              notify={notify}
            />
          )}

          {tab === 'categories' && (
            <AccountingCategoriesTab
              categories={summary.categories}
              onReloadAll={handleRefreshAll}
              notify={notify}
            />
          )}
        </>
      )}
    </div>
  );
}
