import React, { useEffect, useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import { api } from '../../api.js';
import LocationBadge from '../../componentes/InsigniaUbicacion.jsx';
import StatusBadge from '../../componentes/InsigniaEstado.jsx';
import EmptyState from '../../componentes/EstadoVacio.jsx';

export default function DocumentSearchPage({ catalogs, initialQuery = '', notify }) {
  const [searchFilters, setSearchFilters] = useState({
    q: initialQuery,
    dependency_id: '',
    document_type_id: ''
  });
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);

  const runGlobalSearch = async (params = searchFilters) => {
    setSearching(true);
    try {
      const sp = new URLSearchParams();
      if (params.q.trim()) sp.set('q', params.q.trim());
      if (params.dependency_id) sp.set('dependency_id', params.dependency_id);
      if (params.document_type_id) sp.set('document_type_id', params.document_type_id);
      const res = await api.get(`/api/search/global?${sp.toString()}`);
      setResults(res);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      const next = { ...searchFilters, q: initialQuery };
      setSearchFilters(next);
      runGlobalSearch(next);
    }
  }, [initialQuery]);

  const totalHits = results
    ? results.folders.length +
      results.expedientes.length +
      results.documents.length +
      results.historical.length +
      results.students.length +
      results.borrowers.length
    : 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge badge-brand" style={{ marginBottom: '6px' }}>Gestión Documental</span>
          <h1 className="page-title">Búsqueda Documental y Ubicación Física</h1>
          <p className="page-subtitle">
            Localización inmediata por nombre, identificación, código, dependencia o tipo documental con su ubicación física en estante, caja y carpeta (RF12, RF20).
          </p>
        </div>
      </div>

      <form
        className="card card-filter"
        onSubmit={(e) => {
          e.preventDefault();
          runGlobalSearch(searchFilters);
        }}
      >
        <div className="filter-bar compact">
          <div className="form-field" style={{ flex: '1 1 260px' }}>
            <label className="form-label">Nombre, Identificación o Código (RF20)</label>
            <input
              className="input"
              placeholder="Ej. nombre de persona, cédula/TI, código de carpeta, caja o categoría..."
              value={searchFilters.q}
              onChange={(e) => setSearchFilters({ ...searchFilters, q: e.target.value })}
            />
          </div>
          <div className="form-field" style={{ minWidth: '185px' }}>
            <label className="form-label">Dependencia</label>
            <select
              className="select"
              value={searchFilters.dependency_id}
              onChange={(e) => setSearchFilters({ ...searchFilters, dependency_id: e.target.value })}
            >
              <option value="">Todas</option>
              {catalogs.dependencies.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="form-field" style={{ minWidth: '185px' }}>
            <label className="form-label">Tipo Documental</label>
            <select
              className="select"
              value={searchFilters.document_type_id}
              onChange={(e) => setSearchFilters({ ...searchFilters, document_type_id: e.target.value })}
            >
              <option value="">Todos</option>
              {catalogs.document_types.map((dt) => <option key={dt.id} value={dt.id}>{dt.name}</option>)}
            </select>
          </div>
          <button type="submit" className="btn btn-primary" disabled={searching}>
            <Search size={15} /> {searching ? 'Buscando...' : 'Buscar'}
          </button>
        </div>
      </form>

      {!results ? (
        <div className="card">
          <EmptyState
            icon={MapPin}
            title="Consulte cualquier documento y su ubicación física"
            description="Ingrese un nombre, número de identificación, código o seleccione una dependencia / tipo documental para buscar en todo el archivo institucional."
          />
        </div>
      ) : totalHits === 0 ? (
        <div className="card">
          <EmptyState
            icon={Search}
            title="Sin coincidencias"
            description="No se encontraron carpetas, expedientes, documentos, registros históricos ni estudiantes con los criterios ingresados."
          />
        </div>
      ) : (
        <div className="stack-md">
          <div className="text-sm text-muted">
            Se encontraron <strong>{totalHits}</strong> coincidencia(s) en la plataforma.
          </div>

          {results.folders.length > 0 && (
            <div className="card">
              <h3 className="card-title mb-3">Carpetas ({results.folders.length})</h3>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Código / Nombre</th><th>Dependencia / Tipo</th><th>Clasificación</th><th>Ubicación Física</th><th>Estado</th></tr></thead>
                  <tbody>
                    {results.folders.map((f) => (
                      <tr key={f.id}>
                        <td><strong className="mono text-brand">{f.code}</strong> — {f.name}</td>
                        <td>{f.dependency_name} • {f.document_type_name}</td>
                        <td>{f.classification_group} {f.classification_sub} {f.accounting_category_code}</td>
                        <td><LocationBadge shelf={f.shelf_code} box={f.box_code} /></td>
                        <td><StatusBadge status={f.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {results.expedientes.length > 0 && (
            <div className="card">
              <h3 className="card-title mb-3">Expedientes ({results.expedientes.length})</h3>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Código / Expediente</th><th>Titular / ID</th><th>Dependencia</th><th>Ubicación Física</th><th>Estado</th></tr></thead>
                  <tbody>
                    {results.expedientes.map((ex) => (
                      <tr key={ex.id}>
                        <td><strong className="mono text-brand">{ex.code}</strong> — {ex.name}</td>
                        <td>{ex.subject_name || '—'} {ex.subject_id_number ? `(${ex.subject_id_number})` : ''}</td>
                        <td>{ex.dependency_name}</td>
                        <td><LocationBadge shelf={ex.shelf_code} box={ex.box_code} folder={ex.folder_code} /></td>
                        <td><StatusBadge status={ex.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {results.documents.length > 0 && (
            <div className="card">
              <h3 className="card-title mb-3">Documentos Recibidos ({results.documents.length})</h3>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Consecutivo</th><th>Asunto</th><th>Dependencia / Fecha</th><th>Ubicación</th><th>Estado</th></tr></thead>
                  <tbody>
                    {results.documents.map((d) => (
                      <tr key={d.id}>
                        <td className="mono text-strong text-brand">{d.consecutive}</td>
                        <td>{d.title}</td>
                        <td>{d.dependency_name} ({d.received_date})</td>
                        <td><LocationBadge shelf={d.shelf_code} box={d.box_code} folder={d.folder_code} /></td>
                        <td><StatusBadge status={d.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {results.historical.length > 0 && (
            <div className="card">
              <h3 className="card-title mb-3">Registros Históricos ({results.historical.length})</h3>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Código</th><th>Título</th><th>Periodo</th><th>Ubicación Física</th><th>Conservación</th></tr></thead>
                  <tbody>
                    {results.historical.map((h) => (
                      <tr key={h.id}>
                        <td className="mono text-strong text-brand">{h.code}</td>
                        <td>{h.title}</td>
                        <td>{h.period_year || '—'}</td>
                        <td><LocationBadge shelf={h.shelf_code} box={h.box_code} folder={h.folder_code} /></td>
                        <td><StatusBadge status={h.conservation_status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {results.students.length > 0 && (
            <div className="card">
              <h3 className="card-title mb-3">Niños / Vida Estudiantil ({results.students.length})</h3>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Nombre</th><th>Identificación</th><th>Grado</th><th>Ubicación Física</th><th>PDF</th></tr></thead>
                  <tbody>
                    {results.students.map((st) => (
                      <tr key={st.id}>
                        <td><strong>{st.full_name}</strong></td>
                        <td className="mono">{st.id_type}: {st.identification}</td>
                        <td>Grado {st.grade}</td>
                        <td><LocationBadge shelf={st.shelf_code} box={st.box_code} folder={st.folder_code} /></td>
                        <td><span className={`badge ${st.pdf_count > 0 ? 'badge-success' : 'badge-warning'}`}>{st.pdf_count} PDF(s)</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
