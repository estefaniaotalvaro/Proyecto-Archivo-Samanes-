import React from 'react';

export default function AccountingCategoryInput({
  label = 'Cat. Contable',
  value,
  onChange,
  placeholder = 'Escriba la categoría contable...',
  showExamples = true,
  className = ''
}) {
  return (
    <div className={`form-field ${className}`.trim()}>
      <label className="form-label">{label}</label>
      <input
        type="text"
        className="input mono"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
      />
      {showExamples && (
        <span className="form-hint">Ejemplos: RC1, RC2, FC1...</span>
      )}
    </div>
  );
}
