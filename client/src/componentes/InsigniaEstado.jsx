import React from 'react';

const STATUS_MAP = {
  Disponible: 'badge-success',
  Recibido: 'badge-info',
  Clasificado: 'badge-brand',
  Archivado: 'badge-neutral',
  Archivada: 'badge-neutral',
  'Con novedad': 'badge-warning',
  Solicitado: 'badge-info',
  'En préstamo': 'badge-warning',
  'En revisión': 'badge-warning',
  Devuelto: 'badge-success',
  Cancelado: 'badge-neutral',
  Vencido: 'badge-danger',
  Activo: 'badge-success',
  Aprobada: 'badge-success',
  Aprobación: 'badge-success',
  Activación: 'badge-success',
  Inactivación: 'badge-danger',
  Actualización: 'badge-info',
  Pendiente: 'badge-warning',
  Rechazada: 'badge-danger',
  Rechazado: 'badge-danger',
  Inactivo: 'badge-neutral',
  Egresado: 'badge-brand',
  Retirado: 'badge-neutral',
  Bueno: 'badge-success',
  Regular: 'badge-warning',
  Delicado: 'badge-danger',
  Restauración: 'badge-danger',
  Archivista: 'badge-brand',
  Docente: 'badge-info',
  Coordinador: 'badge-leaf',
  'Psicólogo': 'badge-brand',
  Rector: 'badge-leaf',
  Administrativo: 'badge-neutral'
};

export default function StatusBadge({ status, overdue = false }) {
  if (overdue) {
    return <span className="badge badge-danger">Vencido</span>;
  }
  const cls = STATUS_MAP[status] || 'badge-neutral';
  return <span className={`badge ${cls}`}>{status || '—'}</span>;
}
