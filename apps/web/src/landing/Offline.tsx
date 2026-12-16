import { useEffect, useMemo, useRef, useState } from 'react';
import { useJob } from '../engine/useJob.ts';
import { strings } from '../strings.ts';
import { emptyVault, SAMPLE_PROOF } from './demo.ts';
import { REDUCED, useMedia } from './media.ts';
import { drawStars } from './stars.ts';
import { landing as words } from './strings.ts';

const STAND_IN = /(\[\[[A-Z_]+_\d+\]\])/;

/** Safe Paste for real, with a switch that stops the pretend world outside. */
export function Offline() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [text, setText] = useState(SAMPLE_PROOF);
  const [online, setOnline] = useState(true);
  const live = useRef(online);
  live.current = online;
  const reduced = useMedia(REDUCED);

  const job = useMemo(
    () => ({
      kind: 'mask' as const,
      input: { text, options: { tool: 'safePaste' as const } },
      vault: emptyVault(),
    }),
    [text],
  );
  const { data, failed } = useJob(job, false);
  const out = data && 'result' in data ? data.result.text : '';

  useEffect(() => {
    if (!canvas.current) return;
    return drawStars(canvas.current, () => live.current, reduced);
  }, [reduced]);

  return (
    <section className="offline" id="privacy" aria-label={words.privacy}>
      <canvas ref={canvas} />
      <div className="in">
        <div>
          <h2>
            {words.offlineTitle[0]}
            <br />
            {words.offlineTitle[1]}
          </h2>
          <p>{words.offlineLine}</p>
          <div className="wifi-toggle">
            <button
              type="button"
              role="switch"
              aria-checked={online}
              aria-label={words.internet}
              onClick={() => setOnline(!online)}
            />
            <span>{online ? words.on : words.off}</span>
          </div>
        </div>
        <div className="proof">
          <textarea
            spellCheck={false}
            aria-label={words.try}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <pre aria-live="polite">
            {failed && `${words.failed}. ${strings.failed}`}
            {out.split(STAND_IN).map((part, i) =>
              // Every other piece is a stand-in.
              i % 2 ? (
                // biome-ignore lint/suspicious/noArrayIndexKey: the pieces have no other name
                <mark key={i}>{part}</mark>
              ) : (
                part
              ),
            )}
          </pre>
          <div className="stat">
            <span>{online ? words.connected : words.offline}</span>
            <span>{words.notSent}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
