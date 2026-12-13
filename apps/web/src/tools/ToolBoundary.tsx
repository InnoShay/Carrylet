import { Component, type ReactNode } from 'react';
import { strings } from '../strings.ts';

/** One tool failing to load or draw must not blank the others. */
export class ToolBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="note" role="alert">
        {strings.toolFailed}{' '}
        <button
          type="button"
          className="btn btn-glass btn-sm"
          onClick={() => location.reload()}
        >
          {strings.reload}
        </button>
      </div>
    );
  }
}
