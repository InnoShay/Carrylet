import type { ToastMessage } from '@carrylet/ui';

import type { ToolName } from '../routes.ts';

export type { ToolName };

export interface ToolProps {
  active: boolean;
  /** Text sent over from another tool. It never goes into the address. */
  carried: { text: string; key: number } | undefined;
  onNotice: (message: ToastMessage | string) => void;
  onSend: (to: ToolName, text: string) => void;
}
