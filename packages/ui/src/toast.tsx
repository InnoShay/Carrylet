import { Icon } from './icons.tsx';

export interface ToastMessage {
  text: string;
  action?: { label: string; run: () => void };
}

export function Toast({
  message,
  dismissLabel,
  onDismiss,
}: {
  message: ToastMessage | undefined;
  dismissLabel: string;
  onDismiss: () => void;
}) {
  // The live region stays in the page so that screen readers hear each change.
  return (
    <output className="toasts" aria-live="polite">
      {message && (
        <div className="toast">
          <span>{message.text}</span>
          {message.action && (
            <button
              type="button"
              onClick={() => {
                message.action?.run();
                onDismiss();
              }}
            >
              {message.action.label}
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            aria-label={dismissLabel}
            onClick={onDismiss}
          >
            <Icon name="x" />
          </button>
        </div>
      )}
    </output>
  );
}
