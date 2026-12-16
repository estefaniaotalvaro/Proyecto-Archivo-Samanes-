import React from 'react';
import { Download, ExternalLink, FileText } from 'lucide-react';
import Modal from './Modal.jsx';
import { api } from '../api.js';
import { formatBytes } from '../constantes.js';

export default function PdfViewerModal({ pdf, studentName, onClose }) {
  if (!pdf) return null;
  const viewUrl = api.pdfViewUrl(pdf.id, false);
  const downloadUrl = api.pdfViewUrl(pdf.id, true);

  return (
    <Modal
      open={Boolean(pdf)}
      onClose={onClose}
      wide
      title={`PDF Vida Estudiantil – ${pdf.title}`}
      footer={
        <>
          <a href={viewUrl} target="_blank" rel="noreferrer" className="btn btn-secondary">
            <ExternalLink size={15} /> Abrir en nueva pestaña
          </a>
          <a href={downloadUrl} className="btn btn-primary">
            <Download size={15} /> Descargar PDF
          </a>
        </>
      }
    >
      <div className="detail-banner mb-3">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <FileText size={16} color="var(--brand-800)" />
          <strong>{studentName}</strong>
          <span className="text-muted text-sm">• {pdf.original_filename}</span>
        </div>
        <div className="text-muted text-sm">
          {formatBytes(pdf.file_size)} • Cargado por {pdf.uploaded_by} ({pdf.uploaded_at})
        </div>
      </div>

      {pdf.notes && (
        <div className="info-panel mb-3">
          <strong>Observaciones:</strong> {pdf.notes}
        </div>
      )}

      <div className="pdf-viewer-frame">
        <iframe
          src={viewUrl}
          title={pdf.title}
          style={{ width: '100%', height: '100%', border: 'none' }}
        />
      </div>
    </Modal>
  );
}
