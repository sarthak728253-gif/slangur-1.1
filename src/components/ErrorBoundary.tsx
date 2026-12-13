import React from 'react';
import { Button } from './Button';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Something unexpected went wrong while syncing with Slangur.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) {
        if (parsed.error.toLowerCase().includes('quota exceeded')) {
          friendly =
            'Daily database quota reached. Please try again tomorrow after midnight Pacific.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          friendly = 'You do not have permission to perform that action. Try signing in again.';
        }
      }
    } catch {
      if (error?.message) {
        friendly = error.message;
      }
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Slangur ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F1F56A] dark:bg-[#101010] px-4 py-16">
          <div className="max-w-lg w-full border-2 border-[#080808] dark:border-[#F1F56A] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-8 editorial-shadow space-y-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#E95B9C]">
              Sync Interrupted
            </p>
            <h1 className="font-display text-3xl sm:text-4xl text-[#080808] dark:text-[#F8F7EF]">
              WE HIT A SNAG.
            </h1>
            <p className="text-sm sm:text-base leading-relaxed text-[#080808]/80 dark:text-[#F8F7EF]/80">
              {this.state.message}
            </p>
            <div className="flex gap-3 pt-2">
              <Button
                variant="primary"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  window.location.href = '/';
                }}
              >
                Reload Slangur
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
