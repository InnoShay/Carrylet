/** Saving is a convenience: a full or blocked store must never break a tool. */
export function read(store: () => Storage, key: string): unknown {
  try {
    return JSON.parse(store().getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function write(store: () => Storage, key: string, value: unknown): void {
  try {
    if (value === null) store().removeItem(key);
    else store().setItem(key, JSON.stringify(value));
  } catch {
    // Nothing to do: the page keeps working from memory.
  }
}

export const local = () => localStorage;
export const session = () => sessionStorage;
