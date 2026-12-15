import { useMemo } from 'react';
import { chunksOf } from './chunks.ts';

const LINES = 200;

/**
 * The whole of a long result. Blocks out of sight are not laid out or painted,
 * and selecting or searching the page still reaches all of it.
 */
export function LongText({ text }: { text: string }) {
  const chunks = useMemo(() => chunksOf(text, LINES), [text]);
  if (chunks.length < 2) return <div className="out">{text}</div>;
  return (
    <div className="out">
      {chunks.map((chunk) => (
        <div
          className="chunk"
          key={chunk.at}
          style={{ containIntrinsicBlockSize: `auto ${chunk.lines * 1.6}em` }}
        >
          {chunk.text}
        </div>
      ))}
    </div>
  );
}
