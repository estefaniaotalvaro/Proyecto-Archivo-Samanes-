import React from 'react';
import { Calendar, CheckCircle2, FileText, Target, Users } from 'lucide-react';
import {
  EXPECTED_RESULTS,
  INSTITUTION,
  SCHEDULE_2027,
  SPECIFIC_OBJECTIVES
} from '../../constantes.js';

export default function ProjectInfoPage() {
  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="badge badge-leaf" style={{ marginBottom: '8px' }}>{INSTITUTION.projectSubtitle}</span>
          <h1 className="page-title">{INSTITUTION.projectTitle}</h1>
          <p className="page-subtitle">
            {INSTITUTION.name} — {INSTITUTION.area} • Periodo de ejecución: {INSTITUTION.period}
          </p>
        </div>
      </div>

      {/* Institutional Metadata */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><Users size={17} /> Ficha Institucional del Proyecto</h2>
        </div>
        <div className="grid-3">
          <div className="info-panel">
            <div className="section-overline">Presentado por / Responsable</div>
            <div className="text-strong">{INSTITUTION.presentedBy}</div>
            <div className="text-sm text-muted">{INSTITUTION.presentedByRole}</div>
          </div>
          <div className="info-panel">
            <div className="section-overline">Dirigido a</div>
            <div className="text-strong">{INSTITUTION.directedTo}</div>
            <div className="text-sm text-muted">{INSTITUTION.directedToRole}</div>
          </div>
          <div className="info-panel">
            <div className="section-overline">Propuesta de Desarrollo Tecnológico</div>
            <div className="text-strong">{INSTITUTION.techProposalBy}</div>
            <div className="text-sm text-muted">{INSTITUTION.techProposalRole}</div>
          </div>
        </div>
      </div>

      {/* Objective & Justification */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><Target size={17} /> Objetivo General</h2>
          </div>
          <p style={{ margin: 0, lineHeight: 1.65, color: 'var(--text-700)' }}>
            Diseñar e implementar una plataforma o base de datos centralizada para el Área de Archivo del Colegio Los Samanes,
            mediante el mejoramiento del sistema actual y la integración de la información existente en Excel, con el propósito
            de fortalecer los procesos de registro, organización, consulta, control y seguimiento documental.
          </p>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><FileText size={17} /> Justificación</h2>
          </div>
          <p style={{ margin: 0, lineHeight: 1.65, color: 'var(--text-700)' }}>
            El Área de Archivo utilizaba diferentes archivos de Excel independientes para entregas, préstamos, inventarios y registros,
            dificultando la integración y consulta general. Esta plataforma reúne todos los procesos documentales en una sola base de datos
            para optimizar los tiempos de búsqueda, evitar duplicidades y fortalecer la trazabilidad institucional.
          </p>
        </div>
      </div>

      {/* Objectives & Expected Results */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><CheckCircle2 size={17} /> Objetivos Específicos</h2>
          </div>
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '7px', color: 'var(--text-700)' }}>
            {SPECIFIC_OBJECTIVES.map((obj, idx) => (
              <li key={idx}>{obj}</li>
            ))}
          </ul>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><CheckCircle2 size={17} /> Resultados Esperados</h2>
          </div>
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '7px', color: 'var(--text-700)' }}>
            {EXPECTED_RESULTS.map((res, idx) => (
              <li key={idx}>{res}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Schedule 2027 */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><Calendar size={17} /> Cronograma de Actividades 2027 ({INSTITUTION.period})</h2>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: '150px' }}>Mes</th>
                <th>Actividad Programada</th>
              </tr>
            </thead>
            <tbody>
              {SCHEDULE_2027.map((row) => (
                <tr key={row.mes}>
                  <td className="text-strong text-brand">{row.mes}</td>
                  <td>{row.actividad}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted mt-3" style={{ marginBottom: 0 }}>
          Nota: El cronograma podrá ajustarse de acuerdo con los avances del desarrollo, la disponibilidad de los responsables y las necesidades identificadas durante el proceso.
        </p>
      </div>
    </div>
  );
}
