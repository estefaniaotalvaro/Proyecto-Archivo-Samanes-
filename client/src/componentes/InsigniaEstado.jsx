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
  Egresado: 'badge-brand',
  Retirado: 'badge-neutral',
  Bueno: 'badge-success',
  Regular: 'badge-warning',
  Delicado: 'badge-danger',
  Restauración: 'badge-danger',
  Administrador: 'badge-leaf',
  Archivista: 'badge-brand'
};

export default function StatusBadge({ status, overdue = false }) {
  if (overdue) {
    return <span className="badge badge-danger">Vencido</span>;
  }
  const cls = STATUS_MAP[status] || 'badge-neutral';
  return <span className={`badge ${cls}`}>{status || '—'}</span>;
}
