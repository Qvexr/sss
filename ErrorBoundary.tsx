import { Component } from 'react';
import type { ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  override componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen flex items-center justify-center px-6">
          <div className="max-w-sm w-full bunny-shell p-2.5">
            <div className="bunny-inner p-7 text-center">
              <h1 className="font-display text-2xl font-semibold text-[#b45ec9]">something went wrong</h1>
              <p className="mt-2 text-sm font-semibold text-[#6a569e]">
                could not load the page. try reloading.
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-5 px-5 py-2 text-sm font-semibold bunny-pill-solid"
              >
                reload
              </button>
            </div>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
