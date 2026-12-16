import React, { useState } from 'react';
import { BookOpenCheck, History } from 'lucide-react';
import HistoricalRecordsTab from './componentes/RegistrosHistoricosTab.jsx';
import MovementsHistoryTab from './componentes/HistorialMovimientosTab.jsx';

export default function HistoricalModulePage({ catalogs, initialTab = 'records', notify }) {
  const [tab, setTab] = useState(initialTab);
  const [recordsCount, setRecordsCount] = useState(null);
  const [movementsCount, setMovementsCount] = useState(null);

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge badge-brand" style={{ marginBottom: '6px' }}>Módulo Independiente</span>
          <h1 className="page-title">Históricos y Trazabilidad</h1>
          <p className="page-subtitle">
            Consulta y preservación del archivo histórico institucional (RF21–RF22) junto con el historial completo de movimientos y seguimiento de operaciones (RF19, RF23, RF26).
          </p>
        </div>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${tab === 'records' ? 'active' : ''}`}
          onClick={() => setTab('records')}
        >
          <BookOpenCheck size={15} /> Registros Históricos{recordsCount !== null ? ` (${recordsCount})` : ''}
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'movements' ? 'active' : ''}`}
          onClick={() => setTab('movements')}
        >
          <History size={15} /> Historial de Movimientos y Trazabilidad{movementsCount !== null ? ` (${movementsCount})` : ''}
        </button>
      </div>

      {tab === 'records' && (
        <HistoricalRecordsTab
          catalogs={catalogs}
          notify={notify}
          onCountChange={setRecordsCount}
        />
      )}

      {tab === 'movements' && (
        <MovementsHistoryTab
          catalogs={catalogs}
          notify={notify}
          onCountChange={setMovementsCount}
        />
      )}
    </div>
  );
}
