import { Component, type ReactNode } from 'react';
export class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? (
      <main className="public-content" style={{ paddingBlock: 80 }}>
        <div className="panel stack">
          <h1>We hit a snag.</h1>
          <p>Reload the page to try again. Your saved results remain available in your account.</p>
          <button type="button" className="button" onClick={() => window.location.reload()}>
            Reload page
          </button>
        </div>
      </main>
    ) : (
      this.props.children
    );
  }
}
