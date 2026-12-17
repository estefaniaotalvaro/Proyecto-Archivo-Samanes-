import React, { useEffect, useState } from 'react';
import { Download, Eye, FileText, GraduationCap } from 'lucide-react';
import { api } from '../../../api.js';
import { formatBytes } from '../../../constantes.js';
import Modal from '../../../componentes/Modal.jsx';
import LocationBadge from '../../../componentes/InsigniaUbicacion.jsx';
import StatusBadge from '../../../componentes/InsigniaEstado.jsx';
import LoadingState from '../../../componentes/EstadoCarga.jsx';
import { VisorPdfPanel } from '../../../componentes/VisorPdfModal.jsx';

export default function FolderDetailModal({ folderId, onClose, notify }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [activePdf, setActivePdf] = useState(null);

  const loadDetail = async (id) => {
    setLoading(true);
    try {
      const res = await api.get(`/api/inventory/folders/${id}`);
      setDetail(res);
      setNoteText('');
    } catch (err) {
      notify(err.message, 'error');
      onClose?.();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setActivePdf(null);
    if (folderId) {
      loadDetail(folderId);
    } else {
      setDetail(null);
    }
  }, [folderId]);

  const addFolderNote = async (e) => {
    e.preventDefault();
    if (!noteText.trim() || !detail) return;
    try {
      await api.post(`/api/inventory/folders/${detail.folder.id}/notes`, {
        note_type: 'Observación',
        description: noteText.trim()
      });
      notify('Observación agregada a la carpeta.');
      loadDetail(detail.folder.id);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <Modal
      open={Boolean(folderId)}
      onClose={onClose}
      wide
      title={`Detalle de Carpeta – ${detail?.folder?.code || ''}`}
    >
      {loading || !detail ? (
        <LoadingState message="Cargando detalle de la carpeta..." />
      ) : activePdf ? (
        <VisorPdfPanel
          pdf={activePdf}
          studentName={activePdf.student_name || detail.students?.[0]?.full_name || detail.folder.name}
          onBack={() => setActivePdf(null)}
          backLabel="Volver al detalle de carpeta"
        />
      ) : (
        <div className="stack-md">
          <div className="detail-banner">
            <div>
              <h4>{detail.folder.name}</h4>
              <div className="text-sm text-muted">
                {detail.folder.dependency_name} • {detail.folder.document_type_name} • Vigencia {detail.folder.year} • {detail.folder.folios_count} folios
              </div>
              {detail.folder.accounting_category_code && (
                <div className="mt-1">
                  <span className="badge badge-leaf mono">Cat. Contable: {detail.folder.accounting_category_code}</span>
                </div>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
              <LocationBadge
                shelf={detail.folder.shelf_code}
                box={detail.folder.box_code}
                level={detail.folder.level_label}
              />
              <StatusBadge status={detail.folder.status} />
            </div>
          </div>

          {(detail.students || []).length > 0 && (
            <div>
              <strong className="text-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <GraduationCap size={15} color="var(--brand-800)" /> Estudiante(s) vinculado(s)
              </strong>
              <div className="stack-xs mt-2">
                {detail.students.map((st) => (
                  <div key={st.id} className="info-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <div>
                      <strong>{st.full_name}</strong> <span className="mono text-xs text-muted">({st.id_type} {st.identification})</span>
                      <div className="text-xs text-muted">
                        Grado {st.grade} • Vigencia {st.school_year}
                        {st.guardian_name ? ` • Acudiente: ${st.guardian_name}` : ''}
                        {st.guardian_phone ? ` (${st.guardian_phone})` : ''}
                      </div>
                    </div>
                    <StatusBadge status={st.status} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {(detail.studentPdfs || []).length > 0 && (
            <div>
              <strong className="text-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <FileText size={15} color="var(--brand-800)" /> Documentos PDF del expediente ({detail.studentPdfs.length})
              </strong>
              <div className="stack-xs mt-2">
                {detail.studentPdfs.map((pdf) => (
                  <div key={pdf.id} className="pdf-row">
                    <div style={{ minWidth: 0 }}>
                      <div className="text-sm text-strong">{pdf.title}</div>
                      <small className="text-muted">
                        {pdf.document_type || 'PDF'} • {formatBytes(pdf.file_size)} • {pdf.uploaded_at}
                      </small>
                    </div>
                    <div className="actions-row-nowrap">
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => setActivePdf(pdf)}>
                        <Eye size={13} /> Ver PDF
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => api.downloadPdf(pdf.id, pdf.original_filename).catch((err) => notify(err.message, 'error'))}
                      >
                        <Download size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(detail.loanHistory || []).length > 0 && (
            <div>
              <strong className="text-sm">Historial de préstamos ({detail.loanHistory.length})</strong>
              <div className="table-wrap mt-2">
                <table className="table">
                  <thead>
                    <tr><th>Consecutivo</th><th>Responsable</th><th>Entrega / Devolución</th><th>Estado</th></tr>
                  </thead>
                  <tbody>
                    {detail.loanHistory.map((loan) => (
                      <tr key={loan.id}>
                        <td className="mono">{loan.consecutive}</td>
                        <td>{loan.borrower_name}</td>
                        <td className="text-xs">{loan.delivery_date || loan.request_date}{loan.return_date ? ` → ${loan.return_date}` : ''}</td>
                        <td><StatusBadge status={loan.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div>
            <strong className="text-sm">Expedientes contenidos ({detail.expedientes.length})</strong>
            {detail.expedientes.length === 0 ? (
              <p className="text-sm text-muted">Esta carpeta no tiene expedientes individuales registrados.</p>
            ) : (
              <div className="table-wrap mt-2">
                <table className="table">
                  <thead>
                    <tr><th>Código</th><th>Nombre</th><th>Titular</th><th>Estado</th></tr>
                  </thead>
                  <tbody>
                    {detail.expedientes.map((ex) => (
                      <tr key={ex.id}>
                        <td className="mono">{ex.code}</td>
                        <td>{ex.name}</td>
                        <td>{ex.subject_name || '—'} {ex.subject_id_number ? `(${ex.subject_id_number})` : ''}</td>
                        <td><StatusBadge status={ex.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <strong className="text-sm">Observaciones y novedades ({detail.notes.length})</strong>
            <form onSubmit={addFolderNote} style={{ display: 'flex', gap: '8px', margin: '8px 0' }}>
              <input
                className="input"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Agregar una nueva observación o novedad a esta carpeta..."
              />
              <button type="submit" className="btn btn-primary btn-sm">Agregar</button>
            </form>
            <div className="stack-xs">
              {detail.notes.map((n) => (
                <div key={n.id} className={`note-item ${n.note_type === 'Novedad' || n.note_type === 'Incidente' ? 'is-warning' : ''}`}>
                  <strong>{n.note_type}:</strong> {n.description}
                  <div className="text-xs text-muted mt-1">{n.created_by} • {n.created_at}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
