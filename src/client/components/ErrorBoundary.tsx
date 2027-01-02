import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, Home, RefreshCw } from 'lucide-react';
import { Card } from './ui';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred while rendering this page.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Route render error:', error.message, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-lg mx-auto py-12 px-4">
          <Card className="p-6 text-center space-y-4">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-[#FDECEA] text-[#B42318] flex items-center justify-center">
              <AlertCircle className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#05245F] dark:text-white">
                Something went wrong on this page
              </h2>
              <p className="text-xs text-[#5B6475] dark:text-slate-400">
                {this.state.message}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B2A5C] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reload
              </button>
              <a
                href="/"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE8FA] bg-[#E8EEF9] px-4 py-2 text-xs font-semibold text-[#05245F] hover:bg-[#DCE8FA]"
              >
                <Home className="h-3.5 w-3.5" />
                Back to Home
              </a>
            </div>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
