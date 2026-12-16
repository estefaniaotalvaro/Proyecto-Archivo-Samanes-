import React, { useEffect, useState } from 'react';
import { api } from '../../../api.js';
import Modal from '../../../componentes/Modal.jsx';
import LocationBadge from '../../../componentes/InsigniaUbicacion.jsx';
import StatusBadge from '../../../componentes/InsigniaEstado.jsx';
import LoadingState from '../../../componentes/EstadoCarga.jsx';

export default function FolderDetailModal({ folderId, onClose, notify }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [noteText, setNoteText] = useState('');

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
