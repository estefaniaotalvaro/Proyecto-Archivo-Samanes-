import React, { useEffect, useState } from 'react';
import {
  Download,
  Edit2,
  Eye,
  FileText,
  GraduationCap,
  Plus,
  Search,
  Trash2,
  Upload
} from 'lucide-react';
import { api } from '../../api.js';
import { GRADES_RF07, STUDENT_PDF_TYPES, formatBytes } from '../../constantes.js';
import Modal from '../../componentes/Modal.jsx';
import StatusBadge from '../../componentes/InsigniaEstado.jsx';
import LocationBadge from '../../componentes/InsigniaUbicacion.jsx';
import EmptyState from '../../componentes/EstadoVacio.jsx';
import PdfViewerModal from '../../componentes/VisorPdfModal.jsx';
import LoadingState from '../../componentes/EstadoCarga.jsx';
import Pagination from '../../componentes/Paginacion.jsx';

const EMPTY_STUDENT = {
  full_name: '',
  id_type: 'TI',
  identification: '',
  birth_date: '',
  grade: '1A',
  school_year: 2027,
  guardian_name: '',
  guardian_phone: '',
  address: '',
  status: 'Activo',
  folder_id: '',
  observations: ''
};

export default function StudentsPage({ user, notify }) {
  const canManage = Array.isArray(user?.permissions)
    ? user.permissions.includes('estudiantes:gestionar')
    : user?.role === 'Archivista';

  const [students, setStudents] = useState([]);
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ q: '', grade: '', status: '', has_pdf: '' });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_STUDENT);
  const [formError, setFormError] = useState('');

  // PDF Upload Modal (RF34)
  const [uploadStudent, setUploadStudent] = useState(null);
  const [pdfDocType, setPdfDocType] = useState('Vida Estudiantil');
  const [pdfDocDate, setPdfDocDate] = useState('');
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfNotes, setPdfNotes] = useState('');
  const [pdfFile, setPdfFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  // PDF Viewer Modal (RF35)
  const [viewingPdf, setViewingPdf] = useState(null);

  const loadStudents = async (active = filters) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      Object.entries(active).forEach(([k, v]) => v && sp.set(k, v));
      const requests = [api.get(`/api/students?${sp.toString()}`)];
      if (canManage) requests.push(api.get('/api/inventory/folders'));
      const [stRes, flRes] = await Promise.all(requests);
      setStudents(stRes.students);
      setPage(1);
      if (flRes?.folders) setFolders(flRes.folders);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setFormError('');
    setForm(EMPTY_STUDENT);
    setModalOpen(true);
  };

  const openEdit = (st) => {
    setEditing(st);
    setFormError('');
    setForm({
      full_name: st.full_name,
      id_type: st.id_type || 'TI',
      identification: st.identification,
      birth_date: st.birth_date || '',
      grade: st.grade || '1A',
      school_year: st.school_year || 2027,
      guardian_name: st.guardian_name || '',
      guardian_phone: st.guardian_phone || '',
      address: st.address || '',
      status: st.status || 'Activo',
      folder_id: st.folder_id ? String(st.folder_id) : '',
      observations: st.observations || ''
    });
    setModalOpen(true);
  };

  const saveStudent = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      if (editing) {
        await api.put(`/api/students/${editing.id}`, form);
        notify('Información del estudiante actualizada (RF32).');
      } else {
        await api.post('/api/students', form);
        notify('Información del estudiante registrada (RF31).');
      }
      setModalOpen(false);
      loadStudents();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const deleteStudent = async (st) => {
    if (!window.confirm(`¿Eliminar el registro de ${st.full_name} y sus PDF asociados?`)) return;
    try {
      await api.del(`/api/students/${st.id}`);
      notify('Registro eliminado.');
      loadStudents();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const openUploadModal = (st) => {
    setFormError('');
    setUploadStudent(st);
    setPdfDocType('Vida Estudiantil');
    setPdfDocDate('');
    setPdfTitle(`Vida estudiantil – ${st.full_name}`);
    setPdfNotes('');
    setPdfFile(null);
  };

  const handleUploadPdf = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!pdfFile) {
      setFormError('Debe seleccionar un archivo PDF (.pdf).');
      return;
    }
    if (!pdfFile.name.toLowerCase().endsWith('.pdf')) {
      setFormError('Solo se admiten archivos con extensión .pdf.');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', pdfFile);
      fd.append('document_type', pdfDocType.trim() || 'Vida Estudiantil');
      fd.append('document_date', pdfDocDate || '');
      fd.append('title', pdfTitle.trim() || `Vida estudiantil – ${uploadStudent.full_name}`);
      fd.append('notes', pdfNotes.trim());
      if (uploadStudent.folder_id) fd.append('folder_id', String(uploadStudent.folder_id));
      await api.upload(`/api/students/${uploadStudent.id}/pdfs`, fd);
      notify('PDF de vida estudiantil cargado correctamente (RF34).');
      setUploadStudent(null);
      loadStudents();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const deletePdf = async (pdf) => {
    if (!window.confirm(`¿Eliminar el archivo PDF "${pdf.title}"?`)) return;
    try {
      await api.del(`/api/students/pdfs/${pdf.id}`);
      notify('PDF eliminado.');
      loadStudents();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge badge-brand" style={{ marginBottom: '6px' }}>
            {canManage ? 'Gestión Documental' : `Consulta Institucional • ${user?.role || 'Funcionario'}`}
          </span>
          <h1 className="page-title">
            {canManage ? 'Niños y Vida Estudiantil en PDF' : 'Consulta de Niños y Vida Estudiantil'}
          </h1>
          <p className="page-subtitle">
            {canManage
              ? 'Registro, actualización y consulta de estudiantes por grado (1A–11B), junto con la carga y consulta directa del PDF de vida estudiantil (RF31–RF35).'
              : 'Consulte la información de los niños y visualice su expediente de vida estudiantil en PDF según los permisos de su cargo (modo solo lectura).'}
          </p>
        </div>
        {canManage && (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Registrar niño / estudiante
          </button>
        )}
      </div>

      <div className="card card-filter">
        <div className="filter-bar compact">
          <div className="form-field" style={{ flex: '1 1 240px' }}>
            <label className="form-label">Consultar niños (RF33)</label>
            <input
              className="input"
              placeholder="Nombre completo, identificación o acudiente..."
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
          <div className="form-field" style={{ minWidth: '130px' }}>
            <label className="form-label">Grado</label>
            <select className="select" value={filters.grade} onChange={(e) => setFilters({ ...filters, grade: e.target.value })}>
              <option value="">Todos</option>
              {GRADES_RF07.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div className="form-field" style={{ minWidth: '130px' }}>
            <label className="form-label">Estado</label>
            <select className="select" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">Todos</option>
              <option value="Activo">Activo</option>
              <option value="Egresado">Egresado</option>
              <option value="Retirado">Retirado</option>
            </select>
          </div>
          <div className="form-field" style={{ minWidth: '145px' }}>
            <label className="form-label">PDF Vida Estudiantil</label>
            <select className="select" value={filters.has_pdf} onChange={(e) => setFilters({ ...filters, has_pdf: e.target.value })}>
              <option value="">Todos</option>
              <option value="1">Con PDF cargado</option>
              <option value="0">Sin PDF cargado</option>
            </select>
          </div>
          <div className="actions-row">
            <button type="button" className="btn btn-primary" onClick={() => loadStudents(filters)}>
              <Search size={14} /> Filtrar
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                const cleared = { q: '', grade: '', status: '', has_pdf: '' };
                setFilters(cleared);
                loadStudents(cleared);
              }}
            >
              Limpiar
            </button>
          </div>
        </div>
      </div>

      <div className="card card-flush">
        {loading ? (
          <LoadingState message="Cargando registros de estudiantes..." />
        ) : students.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="No hay registros de niños / estudiantes"
            description={
              canManage
                ? 'Registre la información de cada estudiante y cargue su PDF de vida estudiantil para consultarlo en cualquier momento.'
                : 'No se encontraron registros de estudiantes que coincidan con su búsqueda.'
            }
            action={
              canManage ? (
                <button type="button" className="btn btn-primary" onClick={openCreate}>
                  <Plus size={15} /> Registrar primer niño
                </button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Estudiante e Identificación</th>
                    <th>Grado / Estado</th>
                    <th>Ubicación Física</th>
                    <th>PDF Vida Estudiantil (RF34 / RF35)</th>
                    {canManage && <th>Acciones</th>}
                  </tr>
                </thead>
                <tbody>
                  {students.slice((page - 1) * 15, page * 15).map((st) => (
                    <tr key={st.id}>
                      <td>
                        <div className="text-strong">{st.full_name}</div>
                        <div className="mono text-xs text-muted">
                          {st.id_type}: {st.identification}
                        </div>
                        {st.guardian_name && (
                          <small className="text-muted">
                            Acudiente: {st.guardian_name} {st.guardian_phone ? `(${st.guardian_phone})` : ''}
                          </small>
                        )}
                      </td>
                      <td>
                        <span className="badge badge-brand">Grado {st.grade}</span>
                        <div className="mt-1">
                          <StatusBadge status={st.status} />
                        </div>
                        <small className="text-muted">Año {st.school_year}</small>
                      </td>
                      <td>
                        <LocationBadge shelf={st.shelf_code} box={st.box_code} folder={st.folder_code} />
                      </td>
                      <td>
                        {st.pdfs && st.pdfs.length > 0 ? (
                          <div className="stack-xs">
                            {st.pdfs.map((pdf) => (
                              <div key={pdf.id} className="pdf-row">
                                <div style={{ minWidth: 0 }}>
                                  <div className="text-sm text-strong" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                    <FileText size={13} color="var(--brand-800)" /> {pdf.title}
                                  </div>
                                  <small className="text-muted">{formatBytes(pdf.file_size)} • {pdf.uploaded_at}</small>
                                </div>
                                <div className="actions-row-nowrap">
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    title="Consultar PDF (RF35)"
                                    onClick={() => setViewingPdf({ pdf, studentName: st.full_name })}
                                  >
                                    <Eye size={13} /> Ver PDF
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    title="Descargar PDF"
                                    onClick={() => api.downloadPdf(pdf.id, pdf.original_filename).catch((err) => notify(err.message, 'error'))}
                                  >
                                    <Download size={13} />
                                  </button>
                                  {canManage && (
                                    <button
                                      type="button"
                                      className="btn btn-ghost-danger btn-sm"
                                      title="Eliminar PDF"
                                      onClick={() => deletePdf(pdf)}
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="badge badge-warning">Sin PDF cargado</span>
                        )}
                      </td>
                      {canManage && (
                        <td>
                          <div className="actions-row">
                            <button type="button" className="btn btn-accent btn-sm" title="Cargar PDF de vida estudiantil (RF34)" onClick={() => openUploadModal(st)}>
                              <Upload size={13} /> Cargar PDF
                            </button>
                            <button type="button" className="btn btn-ghost btn-sm" title="Actualizar información (RF32)" onClick={() => openEdit(st)}>
                              <Edit2 size={15} />
                            </button>
                            <button type="button" className="btn btn-ghost-danger btn-sm" title="Eliminar" onClick={() => deleteStudent(st)}>
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination totalItems={students.length} pageSize={15} currentPage={page} onPageChange={setPage} />
          </>
        )}
      </div>

      {/* Create/Edit Student Modal (RF31, RF32) */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        wide
        title={editing ? `Actualizar Estudiante – ${editing.full_name}` : 'Registrar Información de Niño / Estudiante'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancelar</button>
            <button type="submit" form="student-form" className="btn btn-primary">
              {editing ? 'Guardar actualización' : 'Registrar niño'}
            </button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="student-form" onSubmit={saveStudent} className="form-grid-3">
          <div className="form-field span-2">
            <label className="form-label">Nombre Completo del Niño <span className="req">*</span></label>
            <input className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required />
          </div>
          <div className="form-field">
            <label className="form-label">Estado</label>
            <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="Activo">Activo</option>
              <option value="Egresado">Egresado</option>
              <option value="Retirado">Retirado</option>
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Tipo Documento</label>
            <select className="select" value={form.id_type} onChange={(e) => setForm({ ...form, id_type: e.target.value })}>
              <option value="TI">TI – Tarjeta de Identidad</option>
              <option value="RC">RC – Registro Civil</option>
              <option value="NUIP">NUIP</option>
              <option value="CC">CC – Cédula</option>
              <option value="CE">CE – Cédula Extranjería</option>
              <option value="Otro">Otro</option>
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Número de Identificación <span className="req">*</span></label>
            <input className="input mono" value={form.identification} onChange={(e) => setForm({ ...form, identification: e.target.value })} required />
          </div>
          <div className="form-field">
            <label className="form-label">Grado (RF07: 1A a 11B)</label>
            <select className="select" value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })}>
              {GRADES_RF07.map((g) => <option key={g} value={g}>Grado {g}</option>)}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Fecha de Nacimiento</label>
            <input type="date" className="input" value={form.birth_date} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Año Lectivo</label>
            <input type="number" className="input" value={form.school_year} onChange={(e) => setForm({ ...form, school_year: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Acudiente (opcional)</label>
            <input className="input" value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Teléfono Acudiente</label>
            <input className="input" value={form.guardian_phone} onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })} />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Dirección (opcional)</label>
            <input className="input" placeholder="Ej. Calle / Carrera / Barrio" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>

          <div className="form-field span-3">
            <label className="form-label">Carpeta Física Asociada en Archivo (opcional)</label>
            <select className="select" value={form.folder_id} onChange={(e) => setForm({ ...form, folder_id: e.target.value })}>
              <option value="">Sin vincular a carpeta física</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} – {f.name} (Est. {f.shelf_code} / Caja {f.box_code})
                </option>
              ))}
            </select>
          </div>

          <div className="form-field span-3">
            <label className="form-label">Observaciones</label>
            <textarea className="textarea" value={form.observations} onChange={(e) => setForm({ ...form, observations: e.target.value })} />
          </div>
        </form>
      </Modal>

      {/* PDF Upload Modal (RF34) */}
      <Modal
        open={Boolean(uploadStudent)}
        onClose={() => setUploadStudent(null)}
        title={`Cargar PDF de Vida Estudiantil – ${uploadStudent?.full_name || ''}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setUploadStudent(null)}>Cancelar</button>
            <button type="submit" form="pdf-upload-form" className="btn btn-primary" disabled={uploading}>
              <Upload size={14} /> {uploading ? 'Subiendo PDF...' : 'Cargar PDF'}
            </button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="pdf-upload-form" onSubmit={handleUploadPdf} className="form-grid">
          <div className="form-field">
            <label className="form-label">Tipo de documento <span className="req">*</span></label>
            <input
              className="input"
              list="students-page-pdf-types"
              value={pdfDocType}
              onChange={(e) => setPdfDocType(e.target.value)}
              required
            />
            <datalist id="students-page-pdf-types">
              {STUDENT_PDF_TYPES.map((t) => <option key={t} value={t} />)}
            </datalist>
          </div>
          <div className="form-field">
            <label className="form-label">Fecha del documento</label>
            <input type="date" className="input" value={pdfDocDate} onChange={(e) => setPdfDocDate(e.target.value)} />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Título del documento PDF <span className="req">*</span></label>
            <input className="input" value={pdfTitle} onChange={(e) => setPdfTitle(e.target.value)} required />
          </div>
          <div className="form-field span-2">
            <label className="form-label">Seleccionar archivo PDF (máx. 25 MB) <span className="req">*</span></label>
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="input"
              onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
              required
            />
            <span className="form-hint">Se valida el formato PDF real (%PDF-) antes de almacenarlo en el sistema.</span>
          </div>
          <div className="form-field span-2">
            <label className="form-label">Observaciones</label>
            <textarea className="textarea" value={pdfNotes} onChange={(e) => setPdfNotes(e.target.value)} placeholder="Ej. Consolidado grados 1° a 5°, certificados y boletines..." />
          </div>
        </form>
      </Modal>

      {/* Inline PDF Viewer (RF35) */}
      <PdfViewerModal
        pdf={viewingPdf?.pdf || null}
        studentName={viewingPdf?.studentName || ''}
        onClose={() => setViewingPdf(null)}
      />
    </div>
  );
}
