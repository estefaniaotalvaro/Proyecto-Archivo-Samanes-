import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Database,
  Download,
  FileSpreadsheet,
  Printer,
  Search,
  Upload
} from 'lucide-react';
import { api } from '../../api.js';
import { INSTITUTION } from '../../constantes.js';
import StatusBadge from '../../componentes/InsigniaEstado.jsx';
import LoadingState from '../../componentes/EstadoCarga.jsx';

const LOGO_URL = '/logo-colegio-los-samanes.jpeg';

export default function ReportsPage({ catalogs, notify }) {
  const [filters, setFilters] = useState({ from_date: '', to_date: '', dependency_id: '' });
  const [consolidated, setConsolidated] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [loans, setLoans] = useState([]);
  const [loading, setLoading] = useState(true);

  // CSV Migration state (Propuesta: Migrar registros existentes en Excel)
  const [importTarget, setImportTarget] = useState('documents');
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const loadReports = async (active = filters) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (active.from_date) sp.set('from_date', active.from_date);
      if (active.to_date) sp.set('to_date', active.to_date);
      if (active.dependency_id) sp.set('dependency_id', active.dependency_id);

      const [depRes, dlRes] = await Promise.all([
        api.get(`/api/reports/by-dependency?${sp.toString()}`),
        api.get(`/api/reports/deliveries-and-loans?${sp.toString()}`)
      ]);
      setConsolidated(depRes.consolidated);
      setDeliveries(dlRes.deliveries);
      setLoans(dlRes.loans);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleImportCsv = async (e) => {
    e.preventDefault();
    if (!importFile) {
      notify('Seleccione un archivo CSV exportado desde Excel.', 'error');
      return;
    }
    setImporting(true);
    setImportResult(null);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      const res = await api.upload(`/api/reports/import-csv/${importTarget}`, fd);
      setImportResult(res);
      notify(`Migración completada: ${res.imported} de ${res.total_rows} filas importadas.`);
      setImportFile(null);
      loadReports();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setImporting(false);
    }
  };

  const exportParams = {};
  if (filters.from_date) exportParams.from_date = filters.from_date;
  if (filters.to_date) exportParams.to_date = filters.to_date;
  if (filters.dependency_id) exportParams.dependency_id = filters.dependency_id;

  return (
    <div>
      {/* Print header */}
      <div className="print-only print-header">
        <div>
          <h2 style={{ margin: 0, color: 'var(--brand-950)' }}>{INSTITUTION.name} — {INSTITUTION.area}</h2>
          <div className="text-sm text-muted">
            Reporte de Gestión Documental • Generado el {new Date().toLocaleString('es-CO')}
            {filters.from_date || filters.to_date ? ` • Periodo: ${filters.from_date || 'Inicio'} a ${filters.to_date || 'Hoy'}` : ''}
          </div>
        </div>
        <img src={LOGO_URL} alt={`Logotipo ${INSTITUTION.name}`} className="print-header-logo" />
      </div>

      <div className="page-header no-print">
        <div>
          <h1 className="page-title">Reportes, Estadísticas y Respaldo</h1>
          <p className="page-subtitle">
            Consolidación por dependencia (RF24), reportes de entregas y préstamos por periodos (RF25–RF26), seguimiento documental (RF27), migración Excel/CSV y copias de seguridad.
          </p>
        </div>
        <div className="actions-row">
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={15} /> Imprimir / Guardar PDF
          </button>
          <a href={api.backupUrl()} className="btn btn-secondary">
            <Database size={15} /> Copia de seguridad (.db)
          </a>
        </div>
      </div>

      {/* Period & Dependency Filters */}
      <div className="card card-filter no-print">
        <div className="filter-bar compact">
          <div className="form-field" style={{ width: '155px' }}>
            <label className="form-label">Fecha Desde (RF26)</label>
            <input type="date" className="input" value={filters.from_date} onChange={(e) => setFilters({ ...filters, from_date: e.target.value })} />
          </div>
          <div className="form-field" style={{ width: '155px' }}>
            <label className="form-label">Fecha Hasta (RF26)</label>
            <input type="date" className="input" value={filters.to_date} onChange={(e) => setFilters({ ...filters, to_date: e.target.value })} />
          </div>
          <div className="form-field" style={{ minWidth: '200px' }}>
            <label className="form-label">Dependencia</label>
            <select className="select" value={filters.dependency_id} onChange={(e) => setFilters({ ...filters, dependency_id: e.target.value })}>
              <option value="">Todas las dependencias</option>
              {catalogs.dependencies.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="actions-row">
            <button type="button" className="btn btn-primary" onClick={() => loadReports(filters)}>
              <Search size={14} /> Aplicar periodo
            </button>
            <a href={api.exportUrl('deliveries', exportParams)} className="btn btn-secondary">
              <Download size={14} /> CSV Entregas
            </a>
            <a href={api.exportUrl('loans', exportParams)} className="btn btn-secondary">
              <Download size={14} /> CSV Préstamos
            </a>
            <a href={api.exportUrl('inventory')} className="btn btn-secondary">
              <Download size={14} /> CSV Inventario
            </a>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="card">
          <LoadingState message="Generando consolidados y reportes..." />
        </div>
      ) : (
        <div className="stack-lg">
          {/* RF24: Consolidación por dependencia */}
          <div className="card">
            <div className="card-header">
              <h2 className="card-title"><BarChart3 size={17} /> Consolidación de Información por Dependencia (RF24)</h2>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Dependencia</th>
                    <th>Entregas</th>
                    <th>Unidades</th>
                    <th>Carpetas</th>
                    <th>Expedientes</th>
                    <th>Históricos</th>
                    <th>Préstamos Activos / Total</th>
                    <th>Movimientos</th>
                  </tr>
                </thead>
                <tbody>
                  {consolidated.map((row) => (
                    <tr key={row.id}>
                      <td className="mono">{row.code}</td>
                      <td style={{ fontWeight: 600 }}>{row.name}</td>
                      <td>{row.received_documents}</td>
                      <td>{row.received_units}</td>
                      <td>{row.folders}</td>
                      <td>{row.expedientes}</td>
                      <td>{row.historical}</td>
                      <td>
                        <strong>{row.active_loans}</strong> / {row.total_loans}
                      </td>
                      <td>{row.movements}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* RF25: Reporte de Entregas */}
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Reporte de Entregas / Documentos Recibidos ({deliveries.length})</h2>
            </div>
            {deliveries.length === 0 ? (
              <p style={{ color: 'var(--text-500)', fontSize: '13px', margin: 0 }}>Sin entregas registradas en el periodo seleccionado.</p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Consecutivo</th>
                      <th>Fecha</th>
                      <th>Dependencia</th>
                      <th>Asunto / Tipo</th>
                      <th>Clasificación</th>
                      <th>Entrega / Recibe</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deliveries.map((d, idx) => (
                      <tr key={idx}>
                        <td className="mono">{d.consecutive}</td>
                        <td className="mono">{d.received_date}</td>
                        <td>{d.dependency_name}</td>
                        <td>
                          <div>{d.title}</div>
                          <small style={{ color: 'var(--text-500)' }}>{d.document_type_name} ({d.quantity} und.)</small>
                        </td>
                        <td>
                          {d.classification_group} {d.classification_sub} {d.accounting_category_code ? `[${d.accounting_category_code}]` : ''}
                        </td>
                        <td>{d.delivered_by} → {d.received_by}</td>
                        <td><StatusBadge status={d.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* RF25: Reporte de Préstamos */}
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Reporte de Préstamos y Devoluciones ({loans.length})</h2>
            </div>
            {loans.length === 0 ? (
              <p style={{ color: 'var(--text-500)', fontSize: '13px', margin: 0 }}>Sin préstamos registrados en el periodo seleccionado.</p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Consecutivo</th>
                      <th>Responsable</th>
                      <th>Dependencia</th>
                      <th>Carpetas / Expedientes</th>
                      <th>Entrega / Límite / Dev.</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loans.map((l) => (
                      <tr key={l.id}>
                        <td className="mono">{l.consecutive}</td>
                        <td>{l.borrower_name} ({l.borrower_identification})</td>
                        <td>{l.dependency_name || '—'}</td>
                        <td style={{ fontSize: '12px' }}>{l.items_summary || '—'}</td>
                        <td className="mono" style={{ fontSize: '11.5px' }}>
                          {l.delivery_date || l.request_date} / {l.due_date} / {l.return_date || 'Pendiente'}
                        </td>
                        <td><StatusBadge status={l.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Propuesta: Migración de archivos existentes en Excel (CSV) */}
          <div className="card no-print">
            <div className="card-header">
              <h2 className="card-title"><FileSpreadsheet size={17} /> Migración desde Excel (CSV) — Propuesta 2027</h2>
            </div>
            <p className="text-sm text-muted" style={{ marginTop: 0 }}>
              Para migrar los registros actualmente manejados en archivos de Excel, guárdelos como <strong>CSV UTF-8</strong> y cárguelos aquí.
              <br />
              • Columnas para <strong>Documentos Recibidos</strong>: <span className="mono">titulo, dependencia, tipo_documental, fecha_recepcion, entregado_por, clasificacion, subclasificacion, cantidad, observaciones</span>
              <br />
              • Columnas para <strong>Niños / Estudiantes</strong>: <span className="mono">nombre, tipo_id, identificacion, grado, anio, acudiente, telefono, estado, observaciones</span>
            </p>
            <form onSubmit={handleImportCsv} className="filter-bar compact">
              <div className="form-field" style={{ minWidth: '190px' }}>
                <label className="form-label">Destino de migración</label>
                <select className="select" value={importTarget} onChange={(e) => setImportTarget(e.target.value)}>
                  <option value="documents">Documentos Recibidos / Entregas</option>
                  <option value="students">Niños / Estudiantes</option>
                </select>
              </div>
              <div className="form-field" style={{ flex: '1 1 260px' }}>
                <label className="form-label">Archivo CSV</label>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="input"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                />
              </div>
              <button type="submit" className="btn btn-accent" disabled={importing}>
                <Upload size={14} /> {importing ? 'Importando...' : 'Migrar archivo CSV'}
              </button>
            </form>

            {importResult && (
              <div className="info-panel-brand mt-3">
                <strong>Resultado:</strong> {importResult.imported} registro(s) importado(s) de {importResult.total_rows} fila(s).
                {importResult.errors?.length > 0 && (
                  <ul className="text-danger text-xs" style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
                    {importResult.errors.map((er, i) => <li key={i}>{er}</li>)}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
