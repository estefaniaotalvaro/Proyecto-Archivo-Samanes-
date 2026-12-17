import React, { useEffect, useState } from 'react';
import {
  Archive,
  BookOpen,
  Box,
  Calendar,
  Download,
  Edit2,
  Eye,
  FileCheck2,
  FileText,
  FolderOpen,
  GraduationCap,
  History,
  Link2,
  MapPin,
  MessageSquarePlus,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  Users
} from 'lucide-react';
import { api } from '../../../api.js';
import { STUDENT_PDF_TYPES, formatBytes } from '../../../constantes.js';
import Modal from '../../../componentes/Modal.jsx';
import StatusBadge from '../../../componentes/InsigniaEstado.jsx';
import LoadingState from '../../../componentes/EstadoCarga.jsx';
import { VisorPdfPanel } from '../../../componentes/VisorPdfModal.jsx';

function parseGradeAndGroup(gradeRaw) {
  const value = String(gradeRaw || '').trim();
  if (!value) return { level: '', group: '' };
  const match = value.match(/^(\d{1,2})\s*([A-Za-z])$/);
  if (match) {
    return { level: `Grado ${match[1]}°`, group: `Grupo ${match[2].toUpperCase()}` };
  }
  return { level: value, group: '' };
}

function formatDisplayDate(val) {
  if (!val) return '';
  return String(val).slice(0, 16);
}

export default function ExpedienteDigitalCarpeta({
  folderId,
  categoryName,
  onOpenFolderForm,
  onOpenExpForm,
  onDataChanged,
  notify
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Visor PDF integrado dentro del expediente
  const [activePdf, setActivePdf] = useState(null);

  // Modal cargar documento PDF al expediente
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadForm, setUploadForm] = useState({
    student_id: '',
    document_type: 'Documentación académica',
    title: '',
    document_date: '',
    notes: ''
  });
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);

  // Modal vincular estudiante existente a la carpeta (cuando aún no hay niño asociado)
  const [linkOpen, setLinkOpen] = useState(false);
  const [allStudents, setAllStudents] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [linking, setLinking] = useState(false);

  // Observaciones de la carpeta física
  const [noteText, setNoteText] = useState('');
  const [noteType, setNoteType] = useState('Observación');
  const [savingNote, setSavingNote] = useState(false);

  const loadFolderDetail = async (id) => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/api/inventory/folders/${id}`);
      setDetail(res);
    } catch (err) {
      setError(err.message || 'No se pudo cargar el expediente de la carpeta.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setActivePdf(null);
    loadFolderDetail(folderId);
  }, [folderId]);

  const students = detail?.students || [];
  const studentPdfs = detail?.studentPdfs || [];
  const folder = detail?.folder || null;
  const loanHistory = detail?.loanHistory || [];
  const notes = detail?.notes || [];
  const expedientes = detail?.expedientes || [];
  const documents = detail?.documents || [];

  const openUploadModal = () => {
    setUploadError('');
    setUploadFile(null);
    setUploadForm({
      student_id: students[0]?.id ? String(students[0].id) : '',
      document_type: 'Documentación académica',
      title: '',
      document_date: '',
      notes: ''
    });
    setUploadOpen(true);
  };

  const handleUploadPdf = async (e) => {
    e.preventDefault();
    setUploadError('');
    if (!uploadForm.student_id) {
      setUploadError('Debe seleccionar el niño al que pertenece el documento.');
      return;
    }
    if (!uploadForm.title.trim()) {
      setUploadError('Ingrese el nombre del documento.');
      return;
    }
    if (!uploadFile) {
      setUploadError('Debe seleccionar un archivo en formato PDF (.pdf).');
      return;
    }
    if (!uploadFile.name.toLowerCase().endsWith('.pdf')) {
      setUploadError('Solo se permiten archivos en formato PDF (.pdf).');
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('document_type', uploadForm.document_type.trim() || 'Vida Estudiantil');
      fd.append('title', uploadForm.title.trim());
      fd.append('document_date', uploadForm.document_date || '');
      fd.append('notes', uploadForm.notes.trim());
      fd.append('folder_id', String(folderId));

      await api.upload(`/api/students/${uploadForm.student_id}/pdfs`, fd);
      notify?.('Documento PDF cargado y asociado al expediente correctamente.');
      setUploadOpen(false);
      await loadFolderDetail(folderId);
      onDataChanged?.();
    } catch (err) {
      setUploadError(err.message || 'No se pudo cargar el documento PDF.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeletePdf = async (pdf) => {
    if (!window.confirm(`¿Eliminar el documento PDF "${pdf.title}" del expediente? Esta acción eliminará el archivo del servidor.`)) {
      return;
    }
    try {
      await api.del(`/api/students/pdfs/${pdf.id}`);
      notify?.('Documento PDF eliminado del expediente.');
      await loadFolderDetail(folderId);
      onDataChanged?.();
    } catch (err) {
      notify?.(err.message || 'No se pudo eliminar el PDF.', 'error');
    }
  };

  const handleDownloadPdf = async (pdf) => {
    try {
      await api.downloadPdf(pdf.id, pdf.original_filename || `${pdf.title}.pdf`);
    } catch (err) {
      notify?.(err.message || 'No se pudo descargar el PDF.', 'error');
    }
  };

  const openLinkStudentModal = async () => {
    setLinkOpen(true);
    setSelectedStudentId('');
    try {
      const res = await api.get('/api/students');
      setAllStudents(res.students || []);
    } catch (err) {
      notify?.(err.message || 'No se pudo consultar el listado de niños.', 'error');
    }
  };

  const handleLinkStudent = async (e) => {
    e.preventDefault();
    if (!selectedStudentId) return;
    const st = allStudents.find((item) => String(item.id) === String(selectedStudentId));
    if (!st) return;
    setLinking(true);
    try {
      await api.put(`/api/students/${st.id}`, {
        full_name: st.full_name,
        id_type: st.id_type,
        identification: st.identification,
        birth_date: st.birth_date || '',
        grade: st.grade,
        school_year: st.school_year,
        guardian_name: st.guardian_name || '',
        guardian_phone: st.guardian_phone || '',
        address: st.address || '',
        status: st.status,
        folder_id: folderId,
        observations: st.observations || ''
      });
      notify?.(`${st.full_name} vinculado a la carpeta ${folder?.code}.`);
      setLinkOpen(false);
      await loadFolderDetail(folderId);
      onDataChanged?.();
    } catch (err) {
      notify?.(err.message || 'No se pudo vincular el estudiante.', 'error');
    } finally {
      setLinking(false);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteText.trim() || !folder) return;
    setSavingNote(true);
    try {
      await api.post(`/api/inventory/folders/${folder.id}/notes`, {
        note_type: noteType,
        description: noteText.trim()
      });
      setNoteText('');
      notify?.('Observación registrada en la carpeta física.');
      await loadFolderDetail(folderId);
    } catch (err) {
      notify?.(err.message || 'No se pudo guardar la observación.', 'error');
    } finally {
      setSavingNote(false);
    }
  };

  if (loading) {
    return (
      <div className="card">
        <LoadingState message="Cargando expediente digital de la carpeta..." />
      </div>
    );
  }

  if (error || !folder) {
    return (
      <div className="card">
        <div className="form-error">{error || 'No se encontró la información de la carpeta.'}</div>
      </div>
    );
  }

  // Si Kerly abrió un PDF, mostrar el visor integrado a pantalla amplia con botón "Volver al expediente"
  if (activePdf) {
    return (
      <VisorPdfPanel
        pdf={activePdf}
        studentName={activePdf.student_name || students[0]?.full_name || folder.name}
        onBack={() => setActivePdf(null)}
        backLabel="Volver al expediente"
        embedded
      />
    );
  }

  const resolvedCategory = folder.shelf_category || categoryName || 'General';

  return (
    <div className="expediente-shell">
      {/* Encabezado principal del Expediente Digital */}
      <div className="explorer-level-banner expediente-hero">
        <div className="explorer-level-banner-left">
          <div className="explorer-level-icon">
            {students.length > 0 ? <GraduationCap size={24} /> : <FolderOpen size={24} />}
          </div>
          <div>
            <div className="explorer-level-kicker">
              {students.length > 0 ? 'Expediente Digital del Estudiante' : 'Carpeta Documental'} · {resolvedCategory}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 className="explorer-section-title">
                <span className="mono text-brand">{folder.code}</span> — {folder.name}
              </h2>
              <StatusBadge status={folder.status} />
            </div>
            <p className="explorer-section-subtitle">
              Estante {folder.shelf_code} ({folder.shelf_name}) · Caja {folder.box_code} ({folder.level_label}) · {folder.dependency_name}
            </p>
          </div>
        </div>
        <div className="actions-row">
          {students.length > 0 && (
            <button type="button" className="btn btn-primary btn-sm" onClick={openUploadModal}>
              <Upload size={14} /> Cargar documento PDF
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onOpenFolderForm?.(folder)}
          >
            <Edit2 size={14} /> Editar carpeta
          </button>
        </div>
      </div>

      {/* =================================================================
          PRIMERA SECCIÓN: INFORMACIÓN DEL NIÑO
          ================================================================= */}
      <section className="card expediente-section">
        <div className="card-header">
          <h3 className="card-title">
            <GraduationCap size={17} /> Información del niño
            {students.length > 1 && <span className="badge badge-brand">{students.length} registros</span>}
          </h3>
          {students.length === 0 ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={openLinkStudentModal}>
              <Link2 size={14} /> Vincular niño a esta carpeta
            </button>
          ) : (
            <span className="expediente-security-pill">
              <ShieldCheck size={13} /> Datos vinculados a la base de datos institucional
            </span>
          )}
        </div>

        {students.length === 0 ? (
          <div className="explorer-empty-inline">
            Esta carpeta documental no tiene actualmente un niño vinculado en el módulo de <strong>Niños y Vida Estudiantil</strong>.
            Si corresponde al expediente de un estudiante, puede vincularlo con el botón <strong>«Vincular niño a esta carpeta»</strong> para consultar aquí su ficha completa y sus documentos PDF.
          </div>
        ) : (
          <div className="stack-md">
            {students.map((st) => {
              const { level, group } = parseGradeAndGroup(st.grade);
              return (
                <div key={st.id} className="expediente-student-card">
                  <div className="expediente-student-top">
                    <div className="expediente-student-identity">
                      <div className="expediente-student-avatar">
                        <User size={22} />
                      </div>
                      <div>
                        <h4 className="expediente-student-name">{st.full_name}</h4>
                        <div className="expediente-student-sub">
                          <span className="mono">{st.id_type || 'TI'}: {st.identification}</span>
                          <span>•</span>
                          <span>{level || st.grade}{group ? ` · ${group}` : ''}</span>
                          <span>•</span>
                          <span>Vigencia {st.school_year}</span>
                        </div>
                      </div>
                    </div>
                    <StatusBadge status={st.status} />
                  </div>

                  <div className="expediente-info-columns">
                    {/* Subbloque 1: Datos personales */}
                    <div className="expediente-info-group">
                      <div className="expediente-info-group-title">
                        <User size={14} /> Datos personales
                      </div>
                      <dl className="expediente-dl">
                        <div>
                          <dt>Nombres y apellidos</dt>
                          <dd>{st.full_name}</dd>
                        </div>
                        <div>
                          <dt>Identificación</dt>
                          <dd className="mono">{st.id_type || 'TI'} {st.identification}</dd>
                        </div>
                        {st.birth_date && (
                          <div>
                            <dt>Fecha de nacimiento</dt>
                            <dd>{st.birth_date}</dd>
                          </div>
                        )}
                        {st.address && (
                          <div>
                            <dt>Dirección</dt>
                            <dd>{st.address}</dd>
                          </div>
                        )}
                        <div>
                          <dt>Estado del estudiante</dt>
                          <dd><StatusBadge status={st.status} /></dd>
                        </div>
                      </dl>
                    </div>

                    {/* Subbloque 2: Datos académicos */}
                    <div className="expediente-info-group">
                      <div className="expediente-info-group-title">
                        <BookOpen size={14} /> Datos académicos
                      </div>
                      <dl className="expediente-dl">
                        <div>
                          <dt>Grado / Nivel educativo</dt>
                          <dd>{level || st.grade}</dd>
                        </div>
                        {group && (
                          <div>
                            <dt>Grupo / Curso</dt>
                            <dd>{group}</dd>
                          </div>
                        )}
                        <div>
                          <dt>Año / Vigencia académica</dt>
                          <dd>{st.school_year}</dd>
                        </div>
                        {st.observations && (
                          <div>
                            <dt>Observaciones académicas</dt>
                            <dd>{st.observations}</dd>
                          </div>
                        )}
                      </dl>
                    </div>

                    {/* Subbloque 3: Información del acudiente */}
                    <div className="expediente-info-group">
                      <div className="expediente-info-group-title">
                        <Users size={14} /> Información del acudiente
                      </div>
                      <dl className="expediente-dl">
                        <div>
                          <dt>Nombre del acudiente</dt>
                          <dd>{st.guardian_name || <span className="text-muted">Sin registrar</span>}</dd>
                        </div>
                        <div>
                          <dt>Teléfono de contacto</dt>
                          <dd>
                            {st.guardian_phone ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                <Phone size={12} color="var(--brand-800)" /> {st.guardian_phone}
                              </span>
                            ) : (
                              <span className="text-muted">Sin registrar</span>
                            )}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* =================================================================
          SEGUNDA SECCIÓN: DOCUMENTOS DEL EXPEDIENTE (PDF)
          ================================================================= */}
      <section className="card expediente-section">
        <div className="card-header">
          <h3 className="card-title">
            <FileText size={17} /> Documentos del expediente
            <span className="badge badge-brand">{studentPdfs.length} PDF</span>
          </h3>
          {students.length > 0 && (
            <button type="button" className="btn btn-primary btn-sm" onClick={openUploadModal}>
              <Upload size={14} /> Cargar nuevo PDF
            </button>
          )}
        </div>

        {studentPdfs.length === 0 ? (
          <div className="explorer-empty-inline">
            {students.length > 0 ? (
              <>
                Aún no hay archivos PDF cargados en el expediente de <strong>{students[0].full_name}</strong>.
                Use el botón <strong>«Cargar nuevo PDF»</strong> para adjuntar el registro civil, ficha de matrícula, certificados o documentación académica.
              </>
            ) : (
              'No hay archivos PDF asociados a esta carpeta. Vincule un niño a la carpeta para cargar y consultar sus documentos digitales en PDF.'
            )}
          </div>
        ) : (
          <div className="expediente-pdf-grid">
            {studentPdfs.map((pdf) => (
              <article key={pdf.id} className="expediente-pdf-card">
                <div className="expediente-pdf-card-top">
                  <div className="expediente-pdf-badge-icon">
                    <FileText size={20} />
                    <span>PDF</span>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="expediente-pdf-badges">
                      <span className="badge badge-brand">{pdf.document_type || 'Vida Estudiantil'}</span>
                      <span className="badge badge-neutral mono">{formatBytes(pdf.file_size)}</span>
                    </div>
                    <h4 className="expediente-pdf-title">{pdf.title}</h4>
                    <div className="expediente-pdf-filename" title={pdf.original_filename}>
                      {pdf.original_filename}
                    </div>
                  </div>
                </div>

                {pdf.notes && (
                  <p className="expediente-pdf-desc">{pdf.notes}</p>
                )}

                <div className="expediente-pdf-meta">
                  <span>
                    <Calendar size={12} />
                    {pdf.document_date ? `Doc.: ${pdf.document_date}` : `Reg.: ${formatDisplayDate(pdf.uploaded_at)}`}
                  </span>
                  {pdf.document_date && (
                    <span>Cargado: {formatDisplayDate(pdf.uploaded_at)}</span>
                  )}
                  {pdf.uploaded_by && <span>Por: {pdf.uploaded_by}</span>}
                </div>

                <div className="expediente-pdf-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setActivePdf(pdf)}
                  >
                    <Eye size={14} /> Visualizar PDF
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleDownloadPdf(pdf)}
                  >
                    <Download size={14} /> Descargar
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost-danger btn-sm"
                    title="Eliminar documento PDF"
                    onClick={() => handleDeletePdf(pdf)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* =================================================================
          TERCERA SECCIÓN: INFORMACIÓN DE LA CARPETA FÍSICA Y PRÉSTAMOS
          ================================================================= */}
      <section className="card expediente-section">
        <div className="card-header">
          <h3 className="card-title">
            <Archive size={17} /> Información de la carpeta física
          </h3>
          <StatusBadge status={folder.status} />
        </div>

        <div className="expediente-physical-grid">
          <div className="expediente-phys-item">
            <span className="expediente-phys-label">Código de carpeta</span>
            <span className="expediente-phys-val mono text-brand">{folder.code}</span>
          </div>
          <div className="expediente-phys-item">
            <span className="expediente-phys-label">Categoría documental</span>
            <span className="expediente-phys-val">{resolvedCategory}</span>
          </div>
          <div className="expediente-phys-item">
            <span className="expediente-phys-label">Estante físico</span>
            <span className="expediente-phys-val">
              <span className="mono">{folder.shelf_code}</span> · {folder.shelf_name}
            </span>
          </div>
          <div className="expediente-phys-item">
            <span className="expediente-phys-label">Caja y nivel</span>
            <span className="expediente-phys-val">
              <Box size={13} style={{ verticalAlign: '-2px', marginRight: '4px' }} />
              Caja <span className="mono">{folder.box_code}</span> · {folder.level_label}
            </span>
          </div>
          <div className="expediente-phys-item">
            <span className="expediente-phys-label">Sala / Dependencia</span>
            <span className="expediente-phys-val">
              <MapPin size={13} style={{ verticalAlign: '-2px', marginRight: '4px' }} />
              {folder.location_area} · {folder.dependency_name}
            </span>
          </div>
          <div className="expediente-phys-item">
            <span className="expediente-phys-label">Tipo documental / Folios</span>
            <span className="expediente-phys-val">
              {folder.document_type_name} · Vigencia {folder.year} · {folder.folios_count} folios
            </span>
          </div>
        </div>

        {folder.notes && (
          <div className="info-panel mt-3">
            <strong>Observaciones de la carpeta:</strong> {folder.notes}
          </div>
        )}

        {/* Historial de préstamos y devoluciones */}
        <div className="expediente-subblock">
          <h4 className="expediente-subtitle">
            <History size={15} /> Historial de préstamos y devoluciones ({loanHistory.length})
          </h4>
          {loanHistory.length === 0 ? (
            <div className="explorer-empty-inline">
              Esta carpeta física no registra préstamos ni devoluciones hasta el momento.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Consecutivo</th>
                    <th>Responsable</th>
                    <th>Solicitud / Entrega</th>
                    <th>Vencimiento / Devolución</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {loanHistory.map((loan) => (
                    <tr key={loan.id}>
                      <td className="mono text-strong text-brand">{loan.consecutive}</td>
                      <td>
                        <div className="text-strong">{loan.borrower_name}</div>
                        <small className="mono text-muted">{loan.borrower_id}</small>
                      </td>
                      <td>
                        <div className="text-xs">Sol.: {loan.request_date}</div>
                        {loan.delivery_date && <div className="text-xs text-muted">Ent.: {loan.delivery_date}</div>}
                      </td>
                      <td>
                        <div className="text-xs">Venc.: {loan.due_date}</div>
                        {loan.return_date && <div className="text-xs text-brand">Dev.: {loan.return_date}</div>}
                      </td>
                      <td><StatusBadge status={loan.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Observaciones y novedades */}
        <div className="expediente-subblock">
          <h4 className="expediente-subtitle">
            <MessageSquarePlus size={15} /> Observaciones y novedades de la carpeta ({notes.length})
          </h4>
          <form onSubmit={handleAddNote} className="expediente-note-form">
            <select
              className="select"
              style={{ maxWidth: '165px' }}
              value={noteType}
              onChange={(e) => setNoteType(e.target.value)}
            >
              <option value="Observación">Observación</option>
              <option value="Novedad">Novedad</option>
              <option value="Actualización">Actualización</option>
              <option value="Incidente">Incidente</option>
            </select>
            <input
              className="input"
              placeholder="Registrar una observación o novedad sobre esta carpeta física..."
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingNote || !noteText.trim()}>
              {savingNote ? 'Guardando...' : 'Agregar'}
            </button>
          </form>
          {notes.length > 0 && (
            <div className="stack-xs mt-2">
              {notes.map((n) => (
                <div key={n.id} className={`note-item ${n.note_type === 'Novedad' || n.note_type === 'Incidente' ? 'is-warning' : ''}`}>
                  <strong>{n.note_type}:</strong> {n.description}
                  <div className="text-xs text-muted mt-1">{n.created_by} • {n.created_at}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Expedientes individuales y Documentos recibidos adicionales (conserva 100% de la funcionalidad previa) */}
      {(expedientes.length > 0 || documents.length > 0 || students.length === 0) && (
        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <FileText size={16} /> Expedientes internos ({expedientes.length})
              </h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenExpForm?.(null, folder.id)}
              >
                <Plus size={14} /> Registrar expediente
              </button>
            </div>
            {expedientes.length === 0 ? (
              <div className="explorer-empty-inline">
                No hay expedientes internos adicionales en la carpeta <strong className="mono">{folder.code}</strong>.
              </div>
            ) : (
              <div className="stack-xs">
                {expedientes.map((ex) => (
                  <div key={ex.id} className="explorer-preview-row" onClick={() => onOpenExpForm?.(ex)}>
                    <span className="mono text-strong text-brand">{ex.code}</span>
                    <span className="explorer-preview-text">{ex.name}</span>
                    <StatusBadge status={ex.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <FileCheck2 size={16} /> Documentos recibidos archivados ({documents.length})
              </h3>
            </div>
            {documents.length === 0 ? (
              <div className="explorer-empty-inline">
                No hay documentos recibidos archivados directamente en esta carpeta.
              </div>
            ) : (
              <div className="stack-xs">
                {documents.map((doc) => (
                  <div key={doc.id} className="explorer-preview-row" style={{ cursor: 'default' }}>
                    <span className="mono text-strong text-brand">{doc.consecutive}</span>
                    <span className="explorer-preview-text">{doc.title} ({doc.received_date})</span>
                    <StatusBadge status={doc.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Cargar documento PDF al expediente */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title={`Cargar documento PDF – Carpeta ${folder.code}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setUploadOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="expediente-pdf-upload-form" className="btn btn-primary" disabled={uploading}>
              <Upload size={14} /> {uploading ? 'Cargando PDF...' : 'Guardar documento PDF'}
            </button>
          </>
        }
      >
        {uploadError && <div className="form-error">{uploadError}</div>}
        <form id="expediente-pdf-upload-form" onSubmit={handleUploadPdf} className="form-grid">
          {students.length > 1 && (
            <div className="form-field span-2">
              <label className="form-label">Niño / Estudiante <span className="req">*</span></label>
              <select
                className="select"
                value={uploadForm.student_id}
                onChange={(e) => setUploadForm({ ...uploadForm, student_id: e.target.value })}
                required
              >
                {students.map((st) => (
                  <option key={st.id} value={st.id}>{st.full_name} ({st.identification})</option>
                ))}
              </select>
            </div>
          )}

          <div className="form-field">
            <label className="form-label">Tipo de documento <span className="req">*</span></label>
            <input
              className="input"
              list="student-pdf-types-list"
              placeholder="Ej. Registro civil, Ficha de matrícula..."
              value={uploadForm.document_type}
              onChange={(e) => setUploadForm({ ...uploadForm, document_type: e.target.value })}
              required
            />
            <datalist id="student-pdf-types-list">
              {STUDENT_PDF_TYPES.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>

          <div className="form-field">
            <label className="form-label">Fecha del documento</label>
            <input
              type="date"
              className="input"
              value={uploadForm.document_date}
              onChange={(e) => setUploadForm({ ...uploadForm, document_date: e.target.value })}
            />
          </div>

          <div className="form-field span-2">
            <label className="form-label">Nombre del documento <span className="req">*</span></label>
            <input
              className="input"
              placeholder="Ej. Registro civil de nacimiento, Certificado académico 4C..."
              value={uploadForm.title}
              onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
              required
            />
          </div>

          <div className="form-field span-2">
            <label className="form-label">Archivo PDF (máx. 25 MB) <span className="req">*</span></label>
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="input"
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              required
            />
            <span className="form-hint">
              El archivo se valida en el servidor (formato PDF real) y se almacena de forma segura y protegida por permisos.
            </span>
          </div>

          <div className="form-field span-2">
            <label className="form-label">Descripción opcional</label>
            <textarea
              className="textarea"
              placeholder="Detalles relevantes sobre el contenido o vigencia del documento..."
              value={uploadForm.notes}
              onChange={(e) => setUploadForm({ ...uploadForm, notes: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* Modal: Vincular niño existente a esta carpeta */}
      <Modal
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        title={`Vincular niño a la carpeta ${folder.code}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setLinkOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="link-student-form" className="btn btn-primary" disabled={linking || !selectedStudentId}>
              <Link2 size={14} /> {linking ? 'Vinculando...' : 'Vincular a carpeta'}
            </button>
          </>
        }
      >
        <form id="link-student-form" onSubmit={handleLinkStudent} className="form-grid">
          <div className="form-field span-2">
            <label className="form-label">Seleccione el estudiante registrado <span className="req">*</span></label>
            <select
              className="select"
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              required
            >
              <option value="">Seleccione un niño...</option>
              {allStudents.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.full_name} — {st.id_type}: {st.identification} (Grado {st.grade})
                  {st.folder_code ? ` [Actualmente en ${st.folder_code}]` : ''}
                </option>
              ))}
            </select>
            <span className="form-hint">
              Al vincular el estudiante, su ficha personal y sus documentos PDF aparecerán automáticamente en este expediente.
            </span>
          </div>
        </form>
      </Modal>
    </div>
  );
}
