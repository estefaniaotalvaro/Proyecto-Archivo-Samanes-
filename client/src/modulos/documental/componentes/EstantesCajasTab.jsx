import React from 'react';
import { Archive, Box, Edit2, Plus, Trash2 } from 'lucide-react';

export default function ShelfBoxTab({
  shelves,
  boxes,
  onOpenShelfForm,
  onDeleteShelf,
  onOpenBoxForm,
  onDeleteBox
}) {
  return (
    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><Archive size={16} /> Estantes ({shelves.length})</h2>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenShelfForm()}>
            <Plus size={14} /> Nuevo estante
          </button>
        </div>
        {shelves.length === 0 ? (
          <p className="text-muted text-sm">No hay estantes registrados aún.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Estante</th>
                  <th>Ubicación</th>
                  <th>Cajas / Carp.</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {shelves.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="mono text-strong text-brand">{s.code}</div>
                      <div>{s.name}</div>
                      <span className="badge badge-brand" style={{ marginTop: '4px' }}>
                        {s.category || 'General'}
                      </span>
                    </td>
                    <td>
                      <div>{s.location_area}</div>
                      <small className="text-muted">{s.levels} niveles</small>
                    </td>
                    <td>{s.box_count} cajas / {s.folder_count} carp.</td>
                    <td>
                      <div className="actions-row">
                        <button type="button" className="btn btn-ghost btn-sm" title="Editar" onClick={() => onOpenShelfForm(s)}>
                          <Edit2 size={14} />
                        </button>
                        <button type="button" className="btn btn-ghost-danger btn-sm" title="Eliminar" onClick={() => onDeleteShelf(s)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><Box size={16} /> Cajas y Capacidad de Carpetas (RF11)</h2>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenBoxForm()} disabled={!shelves.length}>
            <Plus size={14} /> Nueva caja
          </button>
        </div>
        {boxes.length === 0 ? (
          <p className="text-muted text-sm">No hay cajas registradas aún.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Caja</th>
                  <th>Estante / Nivel</th>
                  <th>Ocupación</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {boxes.map((b) => {
                  const pct = Math.min(100, Math.round((b.folder_count / Math.max(1, b.max_folders)) * 100));
                  return (
                    <tr key={b.id}>
                      <td>
                        <div className="mono text-strong text-brand">{b.code}</div>
                        <small className="text-muted">{b.description || '—'}</small>
                      </td>
                      <td>
                        <span className="mono">{b.shelf_code}</span> • {b.level_label}
                      </td>
                      <td style={{ minWidth: '135px' }}>
                        <div className="text-xs" style={{ marginBottom: '4px' }}>
                          <strong>{b.folder_count}</strong> / {b.max_folders} ({pct}%)
                        </div>
                        <div className="progress-track">
                          <div className={`progress-fill ${pct >= 100 ? 'full' : pct >= 80 ? 'warn' : ''}`} style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                      <td>
                        <div className="actions-row">
                          <button type="button" className="btn btn-ghost btn-sm" title="Editar" onClick={() => onOpenBoxForm(b)}>
                            <Edit2 size={14} />
                          </button>
                          <button type="button" className="btn btn-ghost-danger btn-sm" title="Eliminar" onClick={() => onDeleteBox(b)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
