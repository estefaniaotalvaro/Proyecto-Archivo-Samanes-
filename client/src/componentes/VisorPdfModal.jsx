import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Layers,
  Maximize2,
  RotateCcw,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import Modal from './Modal.jsx';
import LoadingState from './EstadoCarga.jsx';
import { api } from '../api.js';
import { formatBytes } from '../constantes.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

function PdfCanvasPage({ pdfDoc, pageNumber, scale }) {
  const canvasRef = useRef(null);
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let renderTask = null;

    async function render() {
      if (!pdfDoc || !canvasRef.current) return;
      setRendering(true);
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch (err) {
        if (!cancelled && err?.name !== 'RenderingCancelledException') {
          console.error('[PDF Canvas Render]', err);
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    render();
    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignorar cancelación
        }
      }
    };
  }, [pdfDoc, pageNumber, scale]);

  return (
    <div className="pdf-canvas-page-wrap">
      <div className="pdf-canvas-page-label">Página {pageNumber}</div>
      <div className={`pdf-canvas-sheet ${rendering ? 'is-rendering' : ''}`}>
        <canvas ref={canvasRef} />
      </div>
    </div>
  );
}

export function VisorPdfPanel({ pdf, studentName, onBack, backLabel = 'Volver al expediente', embedded = false }) {
  const [pdfDoc, setPdfDoc] = useState(null);
  const [blobUrl, setBlobUrl] = useState('');
  const [useIframeFallback, setUseIframeFallback] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [scale, setScale] = useState(1.15);
  const [viewMode, setViewMode] = useState('single'); // 'single' | 'all'
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!pdf?.id) return undefined;
    let active = true;
    let loadedDoc = null;
    let createdBlobUrl = '';

    async function loadPdf() {
      setLoading(true);
      setError('');
      setUseIframeFallback(false);
      setPdfDoc(null);
      setNumPages(0);
      setCurrentPage(1);
      setPageInput('1');
      setScale(1.15);

      try {
        const blob = await api.fetchPdfBlob(pdf.id, false);
        if (!active) return;

        createdBlobUrl = URL.createObjectURL(blob);
        setBlobUrl(createdBlobUrl);

        try {
          const arrayBuffer = await blob.arrayBuffer();
          if (!active) return;
          const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
          loadedDoc = await loadingTask.promise;
          if (!active) {
            loadedDoc.destroy();
            return;
          }
          setPdfDoc(loadedDoc);
          setNumPages(loadedDoc.numPages || 1);
        } catch (pdfErr) {
          console.warn('[PDF.js fallback a visor nativo]', pdfErr);
          if (active) setUseIframeFallback(true);
        }
      } catch (err) {
        if (active) setError(err.message || 'No se pudo cargar el documento PDF.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadPdf();

    return () => {
      active = false;
      if (loadedDoc) {
        try {
          loadedDoc.destroy();
        } catch {
          // ignorar
        }
      }
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [pdf?.id]);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  if (!pdf) return null;

  const zoomIn = () => setScale((s) => Math.min(2.5, Number((s + 0.2).toFixed(2))));
  const zoomOut = () => setScale((s) => Math.max(0.5, Number((s - 0.2).toFixed(2))));
  const resetZoom = () => setScale(1.15);

  const prevPage = () => setCurrentPage((p) => Math.max(1, p - 1));
  const nextPage = () => setCurrentPage((p) => Math.min(numPages || 1, p + 1));

  const commitPageInput = (e) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= numPages) {
      setCurrentPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await api.downloadPdf(pdf.id, pdf.original_filename || `${pdf.title || 'documento'}.pdf`);
    } catch (err) {
      setError(err.message || 'No se pudo descargar el documento PDF.');
    } finally {
      setDownloading(false);
    }
  };

  const zoomPct = Math.round((scale / 1.15) * 100);

  return (
    <div className={`pdf-workspace ${embedded ? 'is-embedded card' : ''}`}>
      {/* Cabecera del visor */}
      <div className="pdf-workspace-header">
        <div className="pdf-workspace-title-group">
          {onBack && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
              <ArrowLeft size={14} /> {backLabel}
            </button>
          )}
          <div className="pdf-workspace-icon">
            <FileText size={18} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="pdf-workspace-title-row">
              <h3 className="pdf-workspace-title">{pdf.title}</h3>
              {pdf.document_type && (
                <span className="badge badge-brand">{pdf.document_type}</span>
              )}
              <span className="badge badge-neutral mono">PDF</span>
            </div>
            <div className="pdf-workspace-meta">
              {studentName && <strong>{studentName}</strong>}
              {studentName && ' • '}
              <span>{pdf.original_filename}</span>
              {' • '}
              <span>{formatBytes(pdf.file_size)}</span>
              {pdf.document_date && (
                <>
                  {' • '}
                  <span>Fecha doc.: {pdf.document_date}</span>
                </>
              )}
              {pdf.uploaded_by && (
                <>
                  {' • '}
                  <span>Cargado por {pdf.uploaded_by}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="actions-row">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleDownload}
            disabled={downloading}
          >
            <Download size={14} /> {downloading ? 'Descargando...' : 'Descargar PDF'}
          </button>
        </div>
      </div>

      {pdf.notes && (
        <div className="pdf-workspace-notes">
          <strong>Descripción / observaciones:</strong> {pdf.notes}
        </div>
      )}

      {/* Barra de controles: paginación + zoom + modo vista */}
      {!loading && !error && !useIframeFallback && pdfDoc && (
        <div className="pdf-controls-bar">
          <div className="pdf-controls-group">
            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'single' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setViewMode('single')}
              title="Ver página individual"
            >
              <Maximize2 size={13} /> Por página
            </button>
            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'all' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setViewMode('all')}
              title="Ver todas las páginas del documento"
            >
              <Layers size={13} /> Completo ({numPages})
            </button>
          </div>

          {viewMode === 'single' && (
            <form className="pdf-controls-group" onSubmit={commitPageInput}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={prevPage}
                disabled={currentPage <= 1}
                title="Página anterior"
              >
                <ChevronLeft size={15} />
              </button>
              <span className="pdf-page-indicator">
                Página
                <input
                  type="number"
                  min="1"
                  max={numPages}
                  className="input pdf-page-input"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={commitPageInput}
                  aria-label="Número de página"
                />
                de <strong>{numPages}</strong>
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={nextPage}
                disabled={currentPage >= numPages}
                title="Página siguiente"
              >
                <ChevronRight size={15} />
              </button>
            </form>
          )}

          <div className="pdf-controls-group">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={zoomOut}
              disabled={scale <= 0.55}
              title="Reducir zoom"
            >
              <ZoomOut size={15} />
            </button>
            <span className="pdf-zoom-label mono">{zoomPct}%</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={zoomIn}
              disabled={scale >= 2.45}
              title="Ampliar zoom"
            >
              <ZoomIn size={15} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={resetZoom}
              title="Restablecer tamaño"
            >
              <RotateCcw size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Lienzo del visor PDF */}
      <div className={`pdf-canvas-stage ${embedded ? 'is-embedded' : ''}`}>
        {loading ? (
          <LoadingState message="Cargando documento PDF de forma segura..." />
        ) : error ? (
          <div className="form-error" style={{ maxWidth: '520px', margin: '24px auto' }}>
            {error}
          </div>
        ) : useIframeFallback && blobUrl ? (
          <iframe
            src={blobUrl}
            title={pdf.title}
            className="pdf-fallback-iframe"
          />
        ) : pdfDoc ? (
          viewMode === 'single' ? (
            <PdfCanvasPage pdfDoc={pdfDoc} pageNumber={currentPage} scale={scale} />
          ) : (
            <div className="pdf-all-pages-stack">
              {Array.from({ length: numPages }, (_, idx) => (
                <PdfCanvasPage
                  key={idx + 1}
                  pdfDoc={pdfDoc}
                  pageNumber={idx + 1}
                  scale={scale}
                />
              ))}
            </div>
          )
        ) : null}
      </div>
    </div>
  );
}

export default function PdfViewerModal({ pdf, studentName, onClose }) {
  if (!pdf) return null;

  return (
    <Modal
      open={Boolean(pdf)}
      onClose={onClose}
      wide
      title={`Visor de Documento PDF – ${pdf.title}`}
    >
      <VisorPdfPanel
        pdf={pdf}
        studentName={studentName}
        onBack={onClose}
        backLabel="Volver"
      />
    </Modal>
  );
}
