import { type CardPart, pack } from '@carrylet/engine/card-layout';
import { SegmentedControl, Toggle } from '@carrylet/ui';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { copy, copyImage as putImage } from '../clipboard.ts';
import { count } from '../counting.ts';
import type { Job } from '../engine/engine.worker.ts';
import { useJob } from '../engine/useJob.ts';
import { cardExample, strings, cardStrings as words } from '../strings.ts';
import { savedWords, splitWords } from '../words.ts';
import { pictureOf, save } from './card/image.ts';
import {
  GAP,
  roomFor,
  SIZES,
  type SizeName,
  TEXT_SIZES,
  THEMES,
  type Theme,
  WIDE_TEXT_SIZES,
} from './card/layout.ts';
import { nameOfPart, Slide } from './card/Slide.tsx';
import { InputPane } from './InputPane.tsx';
import { PaneTabs, type Shown } from './PaneTabs.tsx';
import { CopyButton, Head, QuietButton, ResultPane } from './parts.tsx';
import { Suggestions } from './Suggestions.tsx';
import type { ToolProps } from './tool.ts';
import { useCopyShortcut } from './useShortcut.ts';
import { useSource } from './useSource.ts';

interface Layout {
  textSize: number;
  slides: { parts: CardPart[]; shrink: number }[];
}

const PREVIEW = 420;

export function ChatCard({ active, carried, onNotice, onSend }: ToolProps) {
  const input = useSource(carried, onNotice);
  const [question, setQuestion] = useState('');
  const [theme, setTheme] = useState<Theme>('light');
  const [size, setSize] = useState<SizeName>('portrait');
  const [mark, setMark] = useState(true);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [highlight, setHighlight] = useState('');
  const [hide, setHide] = useState(false);
  // The exact text the person has said may be shown with what was found in it.
  const [allowed, setAllowed] = useState<string>();
  const [at, setAt] = useState(0);
  const [layout, setLayout] = useState<Layout>();
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Shown>('input');
  const measure = useRef<HTMLDivElement>(null);
  const exports = useRef<(HTMLDivElement | null)[]>([]);
  const { text, html } = input.source;
  const room = roomFor(size);

  const job = useMemo((): Extract<Job, { kind: 'card' }> | null => {
    if (text.trim() === '') return null;
    return {
      kind: 'card',
      text,
      ...(html && { html }),
      question,
      hide,
      words: splitWords(savedWords()),
      charsPerLine: room.charsPerLine,
    };
  }, [text, html, question, hide, room.charsPerLine]);
  const state = useJob<'card'>(job);
  const out = job && state.data && !('error' in state.data) ? state.data : undefined;
  const error = state.data && 'error' in state.data ? state.data : undefined;

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new text is what clears the choices.
  useEffect(() => {
    setHidden(new Set());
    setHighlight('');
    setHide(false);
  }, [text]);

  const parts = useMemo(
    () => out?.parts.filter((part) => !hidden.has(part.key)) ?? [],
    [out, hidden],
  );
  // One line for each thing that can be left out, however many pieces it was cut into.
  const choices = useMemo(() => {
    const first = new Map<string, CardPart>();
    for (const part of out?.parts ?? [])
      if (!first.has(part.key)) first.set(part.key, part);
    return [...first.values()];
  }, [out]);

  // Heights are only known once the parts are on the page, so they are placed here.
  useLayoutEffect(() => {
    const box = measure.current;
    if (!box || !out) {
      setLayout(undefined);
      return;
    }
    const body = box.querySelector<HTMLElement>('.card-body');
    const card = box.querySelector<HTMLElement>('.card');
    if (!body || !card) return;
    const sizes = size === 'wide' ? WIDE_TEXT_SIZES : TEXT_SIZES;
    let textSize = sizes[0] ?? 28;
    let heights: number[] = [];
    for (const each of sizes) {
      card.style.fontSize = `${each}px`;
      textSize = each;
      heights = ([...body.children] as HTMLElement[]).map((node) => node.offsetHeight);
      if (heights.reduce((sum, height) => sum + height + GAP, 0) <= room.height) break;
    }
    setLayout({
      textSize,
      slides: pack(heights, room.height, GAP).map((group) => {
        const used = group.reduce((sum, i) => sum + (heights[i] ?? 0) + GAP, -GAP);
        return {
          parts: group.map((i) => parts[i] as CardPart),
          shrink: used > room.height ? room.height / used : 1,
        };
      }),
    });
    setAt(0);
  }, [out, parts, room.height, size]);

  const slides = layout?.slides ?? [];
  const current = slides[Math.min(at, slides.length - 1)];
  const ready = state.current && current !== undefined && !busy;
  const found = out?.secrets ?? 0;
  // The approval is for exactly what was on screen when it was given.
  const approving = JSON.stringify([question, text, html ?? '']);
  const blocked = found > 0 && allowed !== approving;
  const described = `${words.altStart} ${parts.map((part) => nameOfPart(part.block)).join(' ')}`;
  // The description must not say what the picture is being held back for.
  const alt = blocked ? words.altHeld : described.slice(0, 250);

  /** Draws the slides asked for, unless something in them should not be shown. */
  const draw = async (which: number[]): Promise<Blob[] | undefined> => {
    if (!ready) return undefined;
    if (blocked) {
      onNotice(words.blocked);
      return undefined;
    }
    setBusy(true);
    try {
      const images: Blob[] = [];
      for (const i of which) {
        const node = exports.current[i];
        const image = node && (await pictureOf(node, size));
        if (!image) {
          onNotice(words.blank);
          return undefined;
        }
        images.push(image);
      }
      return images;
    } catch {
      onNotice(words.blank);
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  const all = slides.map((_, i) => i);
  const fileName = (i: number) =>
    slides.length > 1 ? `carrylet-card-${i + 1}.png` : 'carrylet-card.png';

  const copyImage = async () => {
    if (!ready) return;
    setShown('result');
    const [image] = (await draw([Math.min(at, slides.length - 1)])) ?? [];
    if (!image) return;
    try {
      await putImage(image);
      count('copy');
      onNotice(strings.copied);
    } catch {
      onNotice(words.noCopy);
    }
  };
  useCopyShortcut(active, copyImage);

  const download = async () => {
    const images = await draw(all);
    if (!images) return;
    images.forEach((image, i) => {
      save(image, fileName(i));
    });
    count('download');
  };
  const share = async () => {
    const images = await draw(all);
    if (!images) return;
    const files = images.map(
      (image, i) => new File([image], fileName(i), { type: 'image/png' }),
    );
    if (!navigator.canShare?.({ files })) return onNotice(words.noShare);
    // Closing the share sheet is not a failure worth a message.
    await navigator.share({ files }).catch(() => {});
  };

  const sentences = useMemo(
    () =>
      parts
        .flatMap(({ block }) => (block.kind === 'paragraph' ? block.children : []))
        .flatMap((item) => (item.kind === 'text' ? item.text.split(/(?<=[.!?।]) /) : []))
        .map((sentence) => sentence.trim())
        .filter((sentence) => sentence.length > 8)
        .slice(0, 100),
    [parts],
  );
  const dimensions = SIZES[size];
  const scale = Math.min(PREVIEW / dimensions.width, PREVIEW / dimensions.height);
  const numberOf = (i: number) =>
    slides.length > 1
      ? `${Math.min(i, slides.length - 1) + 1} / ${slides.length}`
      : undefined;
  const shared = { theme, size, mark, highlight, textSize: layout?.textSize ?? 28 };

  return (
    <>
      <Head title={words.title} line={words.line}>
        <SegmentedControl
          label={words.size}
          options={(Object.keys(SIZES) as SizeName[]).map((id) => ({
            id,
            name: words.sizes[id],
          }))}
          value={size}
          onChange={setSize}
        />
      </Head>
      <div className="options">
        <SegmentedControl
          label={words.theme}
          options={THEMES.map((id) => ({ id, name: words.themes[id] }))}
          value={theme}
          onChange={setTheme}
        />
        <Toggle label={words.mark} checked={mark} onChange={setMark} />
        <label className="field">
          {words.question}
          <input value={question} onChange={(event) => setQuestion(event.target.value)} />
        </label>
      </div>
      <Suggestions
        active={active}
        current="chat-card"
        text={text}
        onPick={(tool) => onSend(tool, text)}
      />
      <PaneTabs shown={shown} onShow={setShown} />
      <div className="panes" data-show={shown}>
        <InputPane
          {...input.pane}
          title={strings.input}
          placeholder={words.placeholder}
          samples={[{ name: words.example, text: () => cardExample }]}
        />
        <ResultPane
          title={words.result}
          job={state}
          icon="card"
          empty={words.empty}
          error={error}
          hasResult={out !== undefined}
          tag={current && <span className="tag ok">{words.slides(slides.length)}</span>}
          below={
            out && (
              <>
                {hide && (
                  <div className="notes">
                    <p className="note">{words.masked}</p>
                    <QuietButton onClick={() => setHide(false)}>
                      {words.unmask}
                    </QuietButton>
                  </div>
                )}
                {found > 0 && (
                  <div className="notes">
                    <p className="note">{words.blocked}</p>
                    <button
                      type="button"
                      className="btn btn-glass btn-sm"
                      onClick={() => setHide(true)}
                    >
                      {words.hideThem}
                    </button>
                    {blocked && (
                      <button
                        type="button"
                        className="btn btn-quiet btn-sm"
                        onClick={() => setAllowed(approving)}
                      >
                        {words.showAnyway}
                      </button>
                    )}
                  </div>
                )}
                {slides.length > 1 && (
                  <div className="notes">
                    <p className="note">{words.split(slides.length)}</p>
                    <QuietButton
                      onClick={() => setAt((at + slides.length - 1) % slides.length)}
                    >
                      {words.previous}
                    </QuietButton>
                    <span>
                      {words.slide(Math.min(at, slides.length - 1) + 1, slides.length)}
                    </span>
                    <QuietButton onClick={() => setAt((at + 1) % slides.length)}>
                      {words.next}
                    </QuietButton>
                  </div>
                )}
                <details className="more">
                  <summary>{words.choose}</summary>
                  {choices.map(({ key, block }) => (
                    <label key={key} className="row">
                      <input
                        type="checkbox"
                        checked={!hidden.has(key)}
                        onChange={() => {
                          const next = new Set(hidden);
                          if (!next.delete(key)) next.add(key);
                          setHidden(next);
                        }}
                      />
                      {nameOfPart(block)}
                    </label>
                  ))}
                </details>
                <label className="field ask">
                  {words.highlight}
                  <select
                    value={highlight}
                    onChange={(event) => setHighlight(event.target.value)}
                  >
                    <option value="">{words.none}</option>
                    {[...new Set(sentences)].map((sentence) => (
                      <option key={sentence} value={sentence}>
                        {sentence.slice(0, 70)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field ask">
                  {words.alt}
                  <textarea rows={4} readOnly value={alt} />
                </label>
                <p className="pane-f">{words.proof}</p>
              </>
            )
          }
          actions={
            <>
              <CopyButton label={words.copy} disabled={!ready} onClick={copyImage} />
              <span className="grow" />
              {current && (
                <>
                  <QuietButton icon="down" onClick={download}>
                    {words.download}
                  </QuietButton>
                  <QuietButton onClick={share}>{words.share}</QuietButton>
                  <QuietButton
                    onClick={async () => {
                      if (blocked) return onNotice(words.blocked);
                      onNotice(
                        (await copy(alt, undefined, true))
                          ? strings.copied
                          : strings.copyByHand,
                      );
                    }}
                  >
                    {words.copyAlt}
                  </QuietButton>
                </>
              )}
            </>
          }
        >
          {current && (
            <div className="card-stage">
              <div
                style={{
                  width: dimensions.width * scale,
                  height: dimensions.height * scale,
                  // Scaling leaves the full size behind for layout, which is cut off here.
                  overflow: 'hidden',
                }}
              >
                <div
                  role="img"
                  aria-label={alt}
                  style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}
                >
                  <Slide
                    {...shared}
                    parts={current.parts}
                    shrink={current.shrink}
                    number={numberOf(at)}
                  />
                </div>
              </div>
            </div>
          )}
        </ResultPane>
      </div>
      {/* Full size copies, out of sight: one to measure and one for each picture. */}
      <div className="card-offstage" aria-hidden="true">
        <div ref={measure} style={{ width: dimensions.width }}>
          {out && <Slide {...shared} parts={parts} shrink={1} />}
        </div>
        {slides.map((slide, i) => (
          <Slide
            // Slides are numbered, and are all redrawn together.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above
            key={i}
            refTo={(node) => {
              exports.current[i] = node;
            }}
            {...shared}
            parts={slide.parts}
            shrink={slide.shrink}
            number={numberOf(i)}
          />
        ))}
      </div>
    </>
  );
}
