import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  compact?: boolean;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  compact = false,
  action,
}) => {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      textAlign: 'center',
      padding: compact ? '24px 16px' : '36px 20px',
      background: 'var(--bg-subtle)',
      borderRadius: 'var(--radius-md)',
    }}>
      <div style={{
        width: compact ? 38 : 44,
        height: compact ? 38 : 44,
        borderRadius: '12px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--primary)',
        marginBottom: 12,
      }} aria-hidden="true">
        {icon}
      </div>

      <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
        {title}
      </h4>

      <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', maxWidth: 360, marginBottom: action ? 14 : 0 }}>
        {description}
      </p>

      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="vlt-btn vlt-btn-primary vlt-btn-sm"
        >
          {action.label}
        </button>
      )}
    </div>
  );
};
