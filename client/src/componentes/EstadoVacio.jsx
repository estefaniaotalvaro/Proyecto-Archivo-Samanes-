import React from 'react';

export default function EmptyState({ icon: Icon, title, description, action, compact = false }) {
  return (
    <div className={`empty-state ${compact ? 'compact' : ''}`}>
      {Icon && (
        <div className="empty-state-icon">
          <Icon size={compact ? 22 : 26} />
        </div>
      )}
      <h4>{title}</h4>
      <p>{description}</p>
      {action}
    </div>
  );
}
