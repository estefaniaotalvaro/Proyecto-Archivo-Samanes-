import React from 'react';
import { MapPin } from 'lucide-react';

export default function LocationBadge({ shelf, box, folder, level }) {
  const parts = [];
  if (shelf) parts.push(`Est. ${shelf}`);
  if (box) parts.push(`Caja ${box}`);
  if (level) parts.push(level);
  if (folder) parts.push(`Carp. ${folder}`);

  if (!parts.length) {
    return <span className="badge badge-neutral">Sin ubicación asignada</span>;
  }

  return (
    <span className="location-pill mono" title={parts.join(' / ')}>
      <MapPin size={12} />
      {parts.join(' › ')}
    </span>
  );
}
