import { Component, type ReactNode } from 'react';

interface Props {
  /** Shown as "<label> hit a problem". */
  label: string;
  children: ReactNode;
}

interface State {
  error: string | null;
}

/** A view that throws must not take the shell down with it. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(e: unknown): State {
    return { error: e instanceof Error ? e.message : String(e) };
  }

  override render() {
    if (this.state.error !== null) {
      return (
        <div className="max-w-lg mx-auto mt-16">
          <div
            className="panel px-6 py-5"
            role="alert"
            style={{ borderColor: 'color-mix(in srgb, var(--fail) 45%, transparent)' }}
          >
            <p className="font-semibold mb-1">{this.props.label} hit a problem</p>
            <p className="text-muted text-[13px] mb-3 break-words">{this.state.error}</p>
            <button type="button" className="btn" onClick={() => this.setState({ error: null })}>
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
