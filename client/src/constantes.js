export const INSTITUTION = {
  name: 'Colegio Los Samanes',
  area: 'Área de Archivo',
  projectTitle: 'Modernización y Fortalecimiento del Sistema de Información del Área de Archivo',
  projectSubtitle: 'Proyecto de Trabajo 2027',
  period: 'Enero a julio de 2027',
  presentedBy: 'Kerly del Mar Rodríguez',
  presentedByRole: 'Encargada del Área de Archivo',
  directedTo: 'Luz Elena Castaño Mejía',
  directedToRole: 'Jefe – Administración, Colegio Los Samanes',
  techProposalBy: 'Estefanía Otalvaro',
  techProposalRole: 'Aprendiz – Propuesta de desarrollo tecnológico'
};

export const GRADES_RF07 = [
  '1A', '1B', '1C',
  '2A', '2B', '2C',
  '3A', '3B', '3C',
  '4A', '4B', '4C',
  '5A', '5B', '5C',
  '6A', '6B', '6C',
  '7A', '7B', '7C',
  '8A', '8B', '8C',
  '9A', '9B', '9C',
  '10A', '10B', '10C',
  '11A', '11B'
];

export const ACCOUNTING_SUBGROUPS_RF07 = ['Samanes', 'Inversiones', 'Jardines'];

export const CLASSIFICATION_GROUPS = ['Contabilidad', 'Históricos', 'Grados', 'General'];

export const STUDENT_PDF_TYPES = [
  'Registro civil',
  'Documento de identidad',
  'Ficha de matrícula',
  'Certificados',
  'Documentación académica',
  'Documento médico / seguimiento',
  'Vida Estudiantil',
  'Otro documento institucional'
];

export const SCHEDULE_2027 = [
  { mes: 'Enero', actividad: 'Revisión del sistema actual, diagnóstico y consolidación de las bases de datos existentes en Excel.' },
  { mes: 'Febrero', actividad: 'Identificación de necesidades, definición de requerimientos y estructura de la plataforma.' },
  { mes: 'Marzo', actividad: 'Diseño y desarrollo inicial de la plataforma.' },
  { mes: 'Abril', actividad: 'Desarrollo de módulos e integración de los diferentes procesos documentales.' },
  { mes: 'Mayo', actividad: 'Organización, depuración y migración de la información existente en Excel.' },
  { mes: 'Junio', actividad: 'Pruebas de funcionamiento, validación de información y ajustes técnicos.' },
  { mes: 'Julio', actividad: 'Implementación, puesta en funcionamiento y evaluación inicial de resultados.' }
];

export const SPECIFIC_OBJECTIVES = [
  'Revisar y evaluar las bases de datos y archivos de Excel que actualmente utiliza el Área de Archivo.',
  'Identificar las limitaciones del sistema actual y establecer las necesidades de mejoramiento.',
  'Diseñar una estructura de información que permita integrar los diferentes procesos documentales.',
  'Desarrollar una plataforma que facilite el registro y consulta de la información desde un mismo sistema.',
  'Migrar y organizar los registros existentes en Excel.',
  'Fortalecer el control de préstamos, entregas, inventarios y ubicación de documentos.',
  'Facilitar la búsqueda de información y la generación de reportes.',
  'Mejorar la trazabilidad y el seguimiento de los movimientos documentales.'
];

export const EXPECTED_RESULTS = [
  'Contar con una plataforma o base de datos centralizada para el Área de Archivo.',
  'Integrar la información que actualmente se encuentra distribuida en diferentes archivos de Excel.',
  'Mejorar los procesos de registro, consulta y actualización de información.',
  'Fortalecer el control de los préstamos y entregas documentales.',
  'Facilitar la consulta de la ubicación y seguimiento de carpetas y expedientes.',
  'Contar con información organizada para generar reportes y estadísticas.',
  'Disminuir la dispersión y duplicidad de registros.',
  'Optimizar los tiempos de búsqueda y recuperación de información.',
  'Disponer de una herramienta tecnológica que permita continuar fortaleciendo la gestión documental institucional.'
];

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
