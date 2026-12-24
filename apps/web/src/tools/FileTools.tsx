import { reorder } from '@carrylet/engine/shelf';
import { formatOf, HEAD_BYTES, isLockedPdf, kindOf } from '@carrylet/files/kinds';
import { type Can, JOBS, type Job, offersFor } from '@carrylet/files/offers';
import { passwordProblem, strengthOf } from '@carrylet/files/password';
import { Icon } from '@carrylet/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { count } from '../counting.ts';
import { fileStrings as words } from '../strings.ts';
import { save } from './card/image.ts';
import type { Level, Outcome, Source } from './files/types.ts';
import { Head, Notes, QuietButton } from './parts.tsx';
import type { ToolProps } from './tool.ts';

const LARGE = 500 * 1024 * 1024;
// The jobs where Light, Balanced and Small give different results.
const LEVELLED = new Set([
  'shrink-picture',
  'shrink-audio',
  'shrink-video',
  'pdf-smallest',
  'pdf-png',
  'pdf-jpg',
]);
const NO_MEDIA: Can = { aac: false, mp4: false, webm: false };

interface Item extends Source {
  format: string;
  id: string;
  name: string;
}

async function itemFrom(file: File): Promise<Item> {
  const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
  const kind = kindOf(file.name, head);
  let locked = false;
  if (kind === 'zip') {
    const { hasPassword } = await import('@carrylet/files/zip');
    locked = await hasPassword(file);
  }
  if (kind === 'pdf' && file.size <= LARGE) {
    locked = isLockedPdf(new Uint8Array(await file.arrayBuffer()));
  }
  const format = formatOf(kind, file.name, head);
  return { id: crypto.randomUUID(), name: file.name, file, kind, format, locked };
}

const sizeOf = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  const [unit, divide] = bytes < 1024 ** 2 ? ['KB', 1024] : ['MB', 1024 ** 2];
  return `${(bytes / divide).toFixed(1)} ${unit}`;
};

/** Asks the offline worker to store every heavy part now. */
function storeAll(worker: ServiceWorker): Promise<boolean> {
  return new Promise((done) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = ({ data }) => done(data === true);
    worker.postMessage('offline', [channel.port2]);
  });
}

export function FileTools({ active, onNotice }: ToolProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [job, setJob] = useState<Job>('convert');
  const [chosen, setChosen] = useState('');
  const [level, setLevel] = useState<Level>('balanced');
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [headings, setHeadings] = useState(false);
  const [contents, setContents] = useState(false);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [can, setCan] = useState(NO_MEDIA);
  const [progress, setProgress] = useState<number>();
  const [outcome, setOutcome] = useState<Outcome>();
  const [problem, setProblem] = useState<string>();
  const picker = useRef<HTMLInputElement>(null);
  const running = useRef<AbortController>(null);

  const media = items.some((item) => item.kind === 'audio' || item.kind === 'video');
  useEffect(() => {
    if (!media) return;
    let live = true;
    import('./files/media.ts')
      .then((module) => module.mediaSupport())
      .then((found) => live && setCan(found))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [media]);

  const jobs = JOBS.filter((each) => offersFor(each, items, can).length > 0);
  const current = jobs.includes(job) ? job : jobs[0];
  const offers = current ? offersFor(current, items, can) : [];
  const offer = offers.find((each) => each.id === chosen) ?? offers[0];
  const id = offer?.id ?? '';

  const locking = id === 'lock-zip' || id === 'lock-pdf';
  const unlocking = id === 'unlock-pdf' || (id === 'unlock-zip' && items[0]?.locked);
  const levelled = LEVELLED.has(id);
  const waiting = locking
    ? passwordProblem(first, second)
    : unlocking && first === '' && id !== 'unlock-pdf'
      ? words.password
      : undefined;

  // Results belong to what was chosen, so any change clears them.
  const fresh = useCallback(() => {
    running.current?.abort();
    setOutcome(undefined);
    setProblem(undefined);
  }, []);

  const change = useCallback(
    (edit: (now: Item[]) => Item[]) => {
      fresh();
      setPicks({});
      setItems(edit);
    },
    [fresh],
  );

  const add = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      try {
        const made = await Promise.all(files.map(itemFrom));
        change((now) => [...now, ...made]);
      } catch {
        onNotice(words.failed);
      }
    },
    [change, onNotice],
  );

  useEffect(() => {
    if (!active) return;
    const paste = (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.length === 0) return;
      event.preventDefault();
      void add(files);
    };
    addEventListener('paste', paste);
    return () => removeEventListener('paste', paste);
  }, [active, add]);

  useEffect(() => () => running.current?.abort(), []);

  const start = async () => {
    fresh();
    const control = new AbortController();
    running.current = control;
    setProgress(0);
    count('run', 'files');
    try {
      const { runJob } = await import('./files/run.ts');
      const made = await runJob(
        id,
        items,
        { level, password: first, headings, contents, picks },
        control.signal,
        (done) => setProgress(done),
      );
      // Cancelled, or the files changed while the last one was being done.
      control.signal.throwIfAborted();
      if (made.print) print(made.print);
      setOutcome(made);
      setFirst('');
      setSecond('');
    } catch (error) {
      if (control.signal.aborted) setProblem(words.cancelled);
      else {
        count('error', 'files');
        const known = error instanceof Error && error.name === 'FileProblem';
        setProblem(known ? error.message : words.failed);
      }
    } finally {
      if (running.current === control) setProgress(undefined);
    }
  };

  const download = (blob: Blob, name: string) => {
    save(blob, name);
    count('download', 'files');
  };

  const offline = async () => {
    const worker = navigator.serviceWorker?.controller;
    onNotice(
      worker && (await storeAll(worker)) ? words.offlineDone : words.offlineFailed,
    );
  };

  // On a narrow screen the results are below the fold, so they are brought up.
  const results = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!outcome && !problem) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    results.current?.scrollIntoView({
      block: 'nearest',
      behavior: calm ? 'auto' : 'smooth',
    });
  }, [outcome, problem]);

  const busy = progress !== undefined;
  const size = items.reduce((total, item) => total + item.file.size, 0);

  return (
    <>
      <Head title={words.title} line={words.line} />
      <div className="files">
        <section
          className="pane glass files-in"
          aria-label={words.files}
          onDragOver={(event) => {
            event.preventDefault();
            event.currentTarget.classList.add('over');
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null))
              event.currentTarget.classList.remove('over');
          }}
          onDrop={(event) => {
            event.preventDefault();
            event.currentTarget.classList.remove('over');
            void add([...event.dataTransfer.files]);
          }}
        >
          <div className="pane-h">
            <h2>{words.files}</h2>
            <QuietButton icon="files" onClick={() => picker.current?.click()}>
              {words.add}
            </QuietButton>
            {items.length > 0 && (
              <QuietButton icon="x" onClick={() => change(() => [])}>
                {words.clear}
              </QuietButton>
            )}
            <input
              ref={picker}
              type="file"
              multiple
              hidden
              onChange={(event) => {
                void add([...(event.target.files ?? [])]);
                event.target.value = '';
              }}
            />
          </div>
          {items.length === 0 ? (
            <button
              type="button"
              className="files-drop"
              onClick={() => picker.current?.click()}
            >
              <Icon name="files" />
              {words.hint}
            </button>
          ) : (
            <ol className="file-list">
              {items.map((item, i) => (
                <li key={item.id}>
                  <span className="file-name">{item.file.name}</span>
                  <span className="file-about">
                    {sizeOf(item.file.size)}
                    {item.locked && ` · ${words.locked}`}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={words.earlier(item.file.name)}
                    disabled={i === 0}
                    onClick={() => change((now) => reorder(now, i, i - 1))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={words.later(item.file.name)}
                    disabled={i === items.length - 1}
                    onClick={() => change((now) => reorder(now, i, i + 1))}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={words.remove(item.file.name)}
                    onClick={() =>
                      change((now) => now.filter((each) => each.id !== item.id))
                    }
                  >
                    <Icon name="x" />
                  </button>
                </li>
              ))}
            </ol>
          )}
          {size > LARGE && <Notes notes={[words.large]} />}
        </section>

        <section className="pane glass files-todo" aria-label={words.todo}>
          <div className="pane-h">
            <h2>{words.todo}</h2>
          </div>
          <div className="shelf-export">
            {!current || !offer ? (
              <p className="pane-f">
                {items.length === 0
                  ? words.nothing
                  : items.some((item) => item.kind === 'other')
                    ? words.unreadable
                    : words.noChoice}
              </p>
            ) : (
              <>
                <fieldset className="picks jobs">
                  <legend>{words.job}</legend>
                  {jobs.map((each) => (
                    <label key={each}>
                      <input
                        type="radio"
                        name="file-job"
                        checked={each === current}
                        onChange={() => {
                          fresh();
                          setJob(each);
                        }}
                      />
                      {words.jobs[each]}
                    </label>
                  ))}
                </fieldset>
                <fieldset className="picks">
                  <legend>{words.choice}</legend>
                  {offers.map((each) => (
                    <label key={each.id}>
                      <input
                        type="radio"
                        name="file-offer"
                        checked={each.id === id}
                        onChange={() => {
                          fresh();
                          setChosen(each.id);
                        }}
                      />
                      <span>
                        {each.name} <em className="tag">{each.label}</em>
                        {each.note && <small>{each.note}</small>}
                      </span>
                    </label>
                  ))}
                </fieldset>
                {levelled && (
                  <label className="field">
                    {words.level}
                    <select
                      value={level}
                      onChange={(event) => setLevel(event.target.value as Level)}
                    >
                      {Object.entries(words.levels).map(([value, name]) => (
                        <option key={value} value={value}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {id === 'merge-markdown' && (
                  <>
                    <label className="row">
                      <input
                        type="checkbox"
                        checked={headings}
                        onChange={(event) => setHeadings(event.target.checked)}
                      />
                      {words.headings}
                    </label>
                    <label className="row">
                      <input
                        type="checkbox"
                        checked={contents}
                        onChange={(event) => setContents(event.target.checked)}
                      />
                      {words.contents}
                    </label>
                  </>
                )}
                {locking && <p className="note">{words.rule}</p>}
                {id === 'unlock-pdf' && <p className="note">{words.emptyPassword}</p>}
                {(locking || unlocking) && (
                  <label className="field">
                    {words.password}
                    <input
                      type="password"
                      autoComplete={locking ? 'new-password' : 'off'}
                      value={first}
                      onChange={(event) => setFirst(event.target.value)}
                    />
                  </label>
                )}
                {locking && (
                  <>
                    <label className="field">
                      {words.again}
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={second}
                        onChange={(event) => setSecond(event.target.value)}
                      />
                    </label>
                    {first !== '' && (
                      <p className="note" aria-live="polite">
                        {words.strength(strengthOf(first))} {second !== '' && waiting}
                      </p>
                    )}
                    <p className="note">{words.forget}</p>
                  </>
                )}
                {busy ? (
                  <>
                    <progress value={progress} aria-label={words.working} />
                    <button
                      type="button"
                      className="btn btn-glass"
                      onClick={() => running.current?.abort()}
                    >
                      {words.cancel}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={waiting !== undefined}
                    onClick={start}
                  >
                    {words.jobs[current]}
                  </button>
                )}
              </>
            )}
            <QuietButton onClick={offline}>{words.offline}</QuietButton>
          </div>
        </section>

        <div aria-live="polite" className="files-out">
          {(problem || outcome) && (
            <section
              ref={results}
              className="pane glass outcome"
              aria-label={words.result}
            >
              <div className="pane-h">
                <h2>{words.result}</h2>
              </div>
              {problem && <p className="note">{problem}</p>}
              {outcome && (
                <>
                  {outcome.print && <p className="note">{words.printed}</p>}
                  <Notes notes={outcome.notes} />
                  {outcome.clashes.map((clash) => (
                    <label key={clash.key} className="field">
                      {words.keep} “{clash.key}”
                      <select
                        value={picks[clash.key] ?? clash.files.at(-1)}
                        onChange={(event) =>
                          setPicks({ ...picks, [clash.key]: event.target.value })
                        }
                      >
                        {clash.files.map((name) => (
                          <option key={name}>{name}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <ul className="file-list">
                    {outcome.outputs.map((output) => (
                      <li key={output.name}>
                        <span className="file-name">{output.name}</span>
                        <span className="file-about">{sizeOf(output.blob.size)}</span>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={words.download(output.name)}
                          onClick={() => download(output.blob, output.name)}
                        >
                          <Icon name="down" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  {outcome.outputs.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-glass"
                      onClick={async () => {
                        const { makeZip } = await import('@carrylet/files/zip');
                        download(await makeZip(outcome.outputs), 'results.zip');
                      }}
                    >
                      {words.all}
                    </button>
                  )}
                </>
              )}
            </section>
          )}
        </div>
      </div>
    </>
  );
}

/** A hidden frame holds only the page to be printed, and cannot run anything. */
function print(html: string) {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.className = 'print-frame';
  frame.srcdoc = html;
  frame.addEventListener('load', () => {
    const inside = frame.contentWindow;
    inside?.addEventListener('afterprint', () => frame.remove());
    inside?.print();
  });
  document.body.append(frame);
}
