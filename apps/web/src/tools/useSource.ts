import { useEffect, useRef, useState } from 'react';
import { strings } from '../strings.ts';
import type { Source } from './InputPane.tsx';
import type { ToolProps } from './tool.ts';

/** The text a tool works on, with its ways back after a change or a clear. */
export function useSource(
  carried: ToolProps['carried'],
  onNotice: ToolProps['onNotice'],
) {
  const [source, setSource] = useState<Source>({ text: '' });
  const [before, setBefore] = useState<Source>();
  const latest = useRef(source);
  latest.current = source;

  useEffect(() => {
    if (!carried) return;
    const old = latest.current;
    if (old.text && old.text !== carried.text) setBefore(old);
    setSource({ text: carried.text });
  }, [carried]);

  /** A whole new text can be taken back; ordinary typing has the box's own undo. */
  const change = (next: Source) => {
    if (Math.abs(next.text.length - latest.current.text.length) > 1)
      setBefore(latest.current);
    setSource(next);
  };
  const clear = () => {
    const old = latest.current;
    setBefore(old);
    setSource({ text: '' });
    onNotice({
      text: strings.cleared,
      action: { label: strings.undo, run: () => setSource(old) },
    });
  };
  const undo = () => {
    if (before) setSource(before);
    setBefore(undefined);
  };

  /** Everything an input pane needs. */
  const pane = {
    source,
    onChange: change,
    onClear: clear,
    onNotice,
    canUndo: before !== undefined,
    onUndo: undo,
  };
  return { source, change, pane };
}
