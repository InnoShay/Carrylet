import { EmptyState, type IconName } from '@carrylet/ui';
import type { JobState } from '../engine/useJob.ts';
import { strings } from '../strings.ts';

/** The states shared by every result pane: empty, working and error. */
export function Status({
  job,
  icon,
  empty,
  errorDetail,
  hasResult,
}: {
  job: Pick<
    JobState<unknown>,
    'working' | 'slow' | 'cancellable' | 'failed' | 'cancelled' | 'cancel'
  >;
  icon: IconName;
  empty: string;
  errorDetail?: string | undefined;
  hasResult: boolean;
}) {
  if (job.slow) {
    return (
      <EmptyState icon={icon} title={strings.working}>
        {job.cancellable && (
          <button type="button" className="btn btn-glass btn-sm" onClick={job.cancel}>
            {strings.cancel}
          </button>
        )}
      </EmptyState>
    );
  }
  if (job.failed || errorDetail) {
    return (
      <EmptyState icon="x" title={strings.failedTitle}>
        <span>{errorDetail ?? strings.failed}</span>
      </EmptyState>
    );
  }
  if (job.cancelled) return <EmptyState icon={icon} title={strings.cancelled} />;
  if (hasResult || job.working) return null;
  return (
    <EmptyState icon={icon} title={strings.waiting}>
      <span>{empty}</span>
    </EmptyState>
  );
}
