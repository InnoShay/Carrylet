import { SegmentedControl } from '@carrylet/ui';
import { strings } from '../strings.ts';

export type Shown = 'input' | 'result';

/** On a phone the two panes take turns. */
export function PaneTabs({
  shown,
  onShow,
}: {
  shown: Shown;
  onShow: (shown: Shown) => void;
}) {
  return (
    <div className="pane-tabs">
      <SegmentedControl
        label={strings.paneTabs}
        options={[
          { id: 'input', name: strings.input },
          { id: 'result', name: strings.result },
        ]}
        value={shown}
        onChange={onShow}
      />
    </div>
  );
}
