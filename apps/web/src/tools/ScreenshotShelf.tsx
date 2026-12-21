import { captionList, reorder } from '@carrylet/engine/shelf';
import { Icon } from '@carrylet/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { copy, copyImage, download as downloadText } from '../clipboard.ts';
import { count } from '../counting.ts';
import { local, read, write } from '../storage.ts';
import { strings, shelfStrings as words } from '../strings.ts';
import { save } from './card/image.ts';
import { Head, QuietButton } from './parts.tsx';
import { grid, type Made, pdf, single, tall, zip } from './shelf/export.ts';
import { forget, type KeptSet, type KeptShot, keep, kept } from './shelf/store.ts';
import type { ToolProps } from './tool.ts';

const KEEP_KEY = 'carrylet.shelf.keep';
const LIMIT = 100;
const MAX_FILE = 50 * 1024 * 1024;

const newSet = (n: number): KeptSet => ({
  id: crypto.randomUUID(),
  name: `${words.set} ${n}`,
  shots: [],
});

async function shotFrom(image: Blob): Promise<KeptShot | undefined> {
  if (!image.type.startsWith('image/') || image.size > MAX_FILE) return undefined;
  try {
    const bitmap = await createImageBitmap(image);
    const { width, height } = bitmap;
    bitmap.close();
    return { id: crypto.randomUUID(), image, width, height, caption: '' };
  } catch {
    return undefined;
  }
}

/** One still frame of whatever the person picks, and the sharing stops at once. */
async function frame(): Promise<Blob | null> {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: false,
  });
  try {
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    return await new Promise((done) => canvas.toBlob(done, 'image/png'));
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}

function Thumbnail({ image, label }: { image: Blob; label: string }) {
  const [address, setAddress] = useState<string>();
  useEffect(() => {
    const made = URL.createObjectURL(image);
    setAddress(made);
    return () => URL.revokeObjectURL(made);
  }, [image]);
  return address ? <img src={address} alt={label} /> : null;
}

export function ScreenshotShelf({ active, onNotice }: ToolProps) {
  const [sets, setSets] = useState<KeptSet[]>(() => [newSet(1)]);
  const [at, setAt] = useState(0);
  const [keeping, setKeeping] = useState(() => read(local, KEEP_KEY) === true);
  const [stamps, setStamps] = useState(false);
  const [busy, setBusy] = useState(false);
  // Nothing is written back until what was kept has been read.
  const [loaded, setLoaded] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const writing = useRef<Promise<void>>(Promise.resolve());
  const set = sets[Math.min(at, sets.length - 1)] as KeptSet;

  // Read once, when the tool opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    if (!keeping) {
      setLoaded(true);
      return;
    }
    let live = true;
    kept()
      .then((found) => {
        if (!live) return;
        // Anything added while reading stays, after what was kept.
        if (found.length > 0)
          setSets((now) => [...found, ...now.filter((each) => each.shots.length > 0)]);
        setLoaded(true);
      })
      .catch(() => live && onNotice(words.notKept));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    write(local, KEEP_KEY, keeping ? true : null);
    // One write at a time, so an older one can never land after a newer one.
    writing.current = writing.current
      .then(() => (keeping ? keep(sets) : forget()))
      .then(
        () => {},
        () => {
          if (keeping) onNotice(words.notKept);
        },
      );
  }, [sets, keeping, loaded, onNotice]);

  const change = useCallback(
    (edit: (shots: KeptShot[]) => KeptShot[]) => {
      setSets((all) =>
        all.map((each) =>
          each.id === set.id ? { ...each, shots: edit(each.shots) } : each,
        ),
      );
    },
    [set.id],
  );

  const add = useCallback(
    async (files: Blob[]) => {
      const made = (await Promise.all(files.map(shotFrom))).filter(
        (shot) => shot !== undefined,
      );
      if (made.length < files.length) onNotice(words.notPicture);
      if (made.length === 0) return;
      if (set.shots.length + made.length > LIMIT) onNotice(words.tooMany(LIMIT));
      if (set.shots.length === 0) count('run', 'shelf');
      change((shots) => [...shots, ...made].slice(0, LIMIT));
    },
    [change, onNotice, set.shots.length],
  );

  useEffect(() => {
    if (!active) return;
    const paste = (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])];
      // Text pasted into a caption is left to the box.
      if (files.length === 0) return;
      event.preventDefault();
      void add(files);
    };
    addEventListener('paste', paste);
    return () => removeEventListener('paste', paste);
  }, [active, add]);

  const capture = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) return onNotice(words.noCapture);
    try {
      const image = await frame();
      if (image) await add([image]);
    } catch (error) {
      // Closing the picker is a choice, not a fault.
      if ((error as Error).name !== 'NotAllowedError') onNotice(words.noCapture);
    }
  };

  const make = async (maker: (set: KeptSet, stamps: boolean) => Promise<Made[]>) => {
    setBusy(true);
    try {
      const made = await maker(set, stamps);
      for (const { file, name } of made) save(file, name);
      count('download', 'shelf');
      onNotice(words.made(made.length));
    } catch {
      onNotice(words.failed);
    } finally {
      setBusy(false);
    }
  };

  const copyShot = async (shot: KeptShot, number: number) => {
    try {
      await copyImage(await single(shot, stamps ? number : undefined));
      count('copy', 'shelf');
      onNotice(strings.copied);
    } catch {
      onNotice(words.noCopy);
    }
  };

  const captions = captionList(set.shots);
  const empty = set.shots.length === 0;

  return (
    <>
      <Head title={words.title} line={words.line} />
      <div className="shelf">
        <section
          className="pane glass"
          aria-label={words.shots}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            void add([...event.dataTransfer.files]);
          }}
        >
          <div className="pane-h">
            <h2>{words.shots}</h2>
            <QuietButton icon="shots" onClick={() => picker.current?.click()}>
              {words.add}
            </QuietButton>
            <QuietButton onClick={capture}>{words.capture}</QuietButton>
            <input
              ref={picker}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(event) => {
                void add([...(event.target.files ?? [])]);
                event.target.value = '';
              }}
            />
          </div>
          <div className="shelf-sets">
            <label>
              {words.set}
              <select value={at} onChange={(event) => setAt(Number(event.target.value))}>
                {sets.map((each, i) => (
                  <option key={each.id} value={i}>
                    {each.name} ({each.shots.length})
                  </option>
                ))}
              </select>
            </label>
            <label>
              {words.setName}
              <input
                type="text"
                maxLength={80}
                value={set.name}
                onChange={(event) =>
                  setSets(
                    sets.map((each) =>
                      each.id === set.id ? { ...each, name: event.target.value } : each,
                    ),
                  )
                }
              />
            </label>
            <QuietButton
              onClick={() => {
                setSets([...sets, newSet(sets.length + 1)]);
                setAt(sets.length);
              }}
            >
              {words.newSet}
            </QuietButton>
            {sets.length > 1 && (
              <QuietButton
                icon="x"
                onClick={() => {
                  setSets(sets.filter((each) => each.id !== set.id));
                  setAt(0);
                }}
              >
                {words.deleteSet}
              </QuietButton>
            )}
          </div>
          {empty ? (
            <p className="shelf-empty">{words.hint}</p>
          ) : (
            <ol className="shelf-list">
              {set.shots.map((shot, i) => (
                <li key={shot.id}>
                  <Thumbnail image={shot.image} label={words.picture(i + 1)} />
                  <input
                    type="text"
                    maxLength={200}
                    aria-label={words.caption(i + 1)}
                    placeholder={words.captionHint}
                    value={shot.caption}
                    onChange={(event) =>
                      change((shots) =>
                        shots.map((each) =>
                          each.id === shot.id
                            ? { ...each, caption: event.target.value }
                            : each,
                        ),
                      )
                    }
                  />
                  <div className="shelf-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={words.earlier(i + 1)}
                      disabled={i === 0}
                      onClick={() => change((shots) => reorder(shots, i, i - 1))}
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={words.later(i + 1)}
                      disabled={i === set.shots.length - 1}
                      onClick={() => change((shots) => reorder(shots, i, i + 1))}
                    >
                      →
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={words.copyOne(i + 1)}
                      onClick={() => copyShot(shot, i + 1)}
                    >
                      <Icon name="copy" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={words.remove(i + 1)}
                      onClick={() =>
                        change((shots) => shots.filter((each) => each.id !== shot.id))
                      }
                    >
                      <Icon name="x" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="pane glass" aria-label={words.export}>
          <div className="pane-h">
            <h2>{words.export}</h2>
          </div>
          <div className="shelf-export">
            <label className="row">
              <input
                type="checkbox"
                checked={stamps}
                onChange={(event) => setStamps(event.target.checked)}
              />
              {words.stamps}
            </label>
            <button
              type="button"
              className="btn btn-primary"
              disabled={empty || busy}
              onClick={() => make(tall)}
            >
              <Icon name="down" />
              {words.tall}
            </button>
            {(
              [
                [words.grid, grid],
                [words.pdf, pdf],
                [words.zip, zip],
              ] as const
            ).map(([label, maker]) => (
              <button
                key={label}
                type="button"
                className="btn btn-glass"
                disabled={empty || busy}
                onClick={() => make(maker)}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-glass"
              disabled={captions === ''}
              onClick={async () => {
                if (await copy(captions, undefined, true)) onNotice(strings.copied);
                else downloadText('captions.txt', captions, 'text/plain');
              }}
            >
              {words.captions}
            </button>
            <label className="row">
              <input
                type="checkbox"
                checked={keeping}
                onChange={(event) => setKeeping(event.target.checked)}
              />
              {words.keep}
            </label>
            <QuietButton
              icon="x"
              onClick={() => {
                if (!confirm(words.confirmAll)) return;
                setSets([newSet(1)]);
                setAt(0);
                setKeeping(false);
                setLoaded(true);
              }}
            >
              {words.deleteAll}
            </QuietButton>
            <p className="pane-f">{words.mac}</p>
          </div>
        </section>
      </div>
    </>
  );
}
