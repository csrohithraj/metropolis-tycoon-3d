import React from 'react';
import { AlertCircle, CheckCircle2, Info, Sparkles, X, AlertTriangle } from 'lucide-react';
import { useGame } from '../app/GameContext';

export const Notifications: React.FC = () => {
  const { state, dispatch } = useGame();

  if (state.notifications.length === 0) return null;

  const iconFor = (type: string) => {
    switch (type) {
      case 'success':
        return <CheckCircle2 size={18} className="toast-icon success" />;
      case 'warning':
        return <AlertTriangle size={18} className="toast-icon warning" />;
      case 'error':
        return <AlertCircle size={18} className="toast-icon error" />;
      case 'milestone':
        return <Sparkles size={18} className="toast-icon milestone" />;
      default:
        return <Info size={18} className="toast-icon info" />;
    }
  };

  return (
    <div className="toast-stack" aria-live="polite">
      {state.notifications.map((n) => (
        <div key={n.id} className={`toast toast-${n.type}`}>
          {iconFor(n.type)}
          <div className="toast-content">
            <div className="toast-title">{n.title}</div>
            <div className="toast-msg">{n.message}</div>
          </div>
          <button
            className="toast-close"
            onClick={() => dispatch({ type: 'DISMISS_NOTIFICATION', id: n.id })}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};
