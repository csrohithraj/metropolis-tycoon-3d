import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'An unexpected rendering error occurred.' };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="webgl-fallback">
          <AlertTriangle size={40} color="#f59e0b" />
          <h2>Something went wrong</h2>
          <p>{this.state.message}</p>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>
            <RotateCcw size={16} /> Reload Game
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
