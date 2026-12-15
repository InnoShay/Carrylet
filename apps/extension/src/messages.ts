/** What the parts of the extension say to each other. */
export type Message =
  | { kind: 'mask'; text: string }
  | { kind: 'restore'; text: string }
  | { kind: 'status'; protected: boolean }
  | { kind: 'state' }
  | { kind: 'lastReply' };

export interface Masked {
  text: string;
}
export interface Restored {
  text: string;
  returned: number;
}
export interface State {
  masked: number;
}

export const send = <T>(message: Message): Promise<T> =>
  chrome.runtime.sendMessage(message);
