/** What the parts of the extension say to each other. */
export type Message =
  | { kind: 'mask'; text: string }
  | { kind: 'restore'; text: string }
  | { kind: 'status'; protected: boolean }
  | { kind: 'state' }
  | { kind: 'lastReply' }
  | { kind: 'page' };

export interface Masked {
  text: string;
}
export interface Restored {
  text: string;
  returned: number;
}
/** A chat page's own answer: whether it has a box that can be checked. */
export interface Page {
  box: boolean;
}
export interface State {
  masked: number;
}

export const send = <T>(message: Message): Promise<T> =>
  chrome.runtime.sendMessage(message);
