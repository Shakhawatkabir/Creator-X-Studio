import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class StudioErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Creator X Studio ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-full w-full bg-[#15161a] flex items-center justify-center p-6">
          <div className="max-w-md studio-panel rounded-lg p-6 text-center space-y-4">
            <AlertTriangle className="w-8 h-8 text-[#e5484d] mx-auto" />
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-zinc-100">Workspace Recovery</h2>
              <p className="text-xs text-zinc-400">{this.state.message}</p>
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="btn-studio btn-resolve-save px-5 py-1.5 text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Retry View
              </button>
              <button
                onClick={() => window.location.reload()}
                className="btn-studio btn-secondary btn-pill px-5 py-1.5 text-xs"
              >
                Reload Studio
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
