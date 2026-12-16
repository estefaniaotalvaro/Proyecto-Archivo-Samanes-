import React, { useState } from 'react';
import { Archive, ChevronDown, ChevronRight, Plus } from 'lucide-react';
import StatusBadge from '../../../componentes/InsigniaEstado.jsx';
import EmptyState from '../../../componentes/EstadoVacio.jsx';

export default function HierarchyTreeTab({ tree, onOpenShelfForm, onOpenFolderDetail }) {
  const [collapsedShelves, setCollapsedShelves] = useState({});

  if (tree.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon={Archive}
          title="Inicie la organización física del archivo"
          description="Para ordenar documentos por estantes, cajas y carpetas (RF30), comience registrando su primer estante."
          action={
            <button type="button" className="btn btn-primary" onClick={() => onOpenShelfForm()}>
              <Plus size={15} /> Registrar primer estante
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div>
      {tree.map((shelf) => {
        const collapsed = Boolean(collapsedShelves[shelf.id]);
        return (
          <div key={shelf.id} className="tree-shelf">
            <div
              className="tree-shelf-head"
              onClick={() => setCollapsedShelves((p) => ({ ...p, [shelf.id]: !p[shelf.id] }))}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {collapsed ? <ChevronRight size={18} /> : <ChevronDown size={18} />}
                <span className="badge badge-brand mono">{shelf.code}</span>
                <strong>{shelf.name}</strong>
                <span className="text-sm text-muted">
                  • {shelf.location_area} ({shelf.levels} niveles)
                </span>
              </div>
              <span className="badge badge-neutral">{shelf.boxes.length} caja(s)</span>
            </div>

            {!collapsed && (
              <div className="tree-box-grid">
                {shelf.boxes.length === 0 ? (
                  <div className="text-sm text-muted">No hay cajas registradas en este estante.</div>
                ) : (
                  shelf.boxes.map((box) => {
                    const pct = Math.min(100, Math.round((box.folder_count / Math.max(1, box.max_folders)) * 100));
                    const fillCls = pct >= 100 ? 'full' : pct >= 80 ? 'warn' : '';
                    return (
                      <div key={box.id} className="tree-box">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span className="mono text-strong text-brand">Caja {box.code}</span>
                          <span className="badge badge-neutral">{box.level_label}</span>
                        </div>
                        {box.description && (
                          <div className="text-xs text-muted mb-3" style={{ marginBottom: '6px' }}>{box.description}</div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', marginBottom: '4px' }}>
                          <span>Ocupación (RF11)</span>
                          <strong>{box.folder_count} / {box.max_folders} carpetas</strong>
                        </div>
                        <div className="progress-track">
                          <div className={`progress-fill ${fillCls}`} style={{ width: `${pct}%` }} />
                        </div>

                        <div className="tree-folder-list">
                          {box.folders.length === 0 ? (
                            <small className="text-subtle">Sin carpetas en esta caja.</small>
                          ) : (
                            box.folders.map((f) => (
                              <div
                                key={f.id}
                                className="tree-folder-item"
                                onClick={() => onOpenFolderDetail(f.id)}
                                title="Clic para consultar detalle completo de la carpeta (RF13)"
                              >
                                <div style={{ minWidth: 0 }}>
                                  <div className="mono text-strong">{f.code}</div>
                                  <div className="text-xs text-muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {f.name}
                                  </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                                  {f.classification_group === 'Contabilidad' && (
                                    <span className="badge badge-leaf">Contab.</span>
                                  )}
                                  {f.accounting_category_code && (
                                    <span className="badge badge-leaf mono">{f.accounting_category_code}</span>
                                  )}
                                  <StatusBadge status={f.status} />
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
