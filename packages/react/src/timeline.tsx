import type { StageEvent, StageNode } from "@schema-stage/core";
import { useContext, useId, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";

import type { SchemaStageProps, TimelineCursor } from "./index.js";
import { StageLocale } from "./locale.js";
import type { SchemaStageMessages, stageLocale } from "./locale.js";

type Locale = ReturnType<typeof stageLocale>;
type TimelineNode = Extract<StageNode, { type: "timeline" }>;

interface Preview {
  pin: string;
  at: string;
  source: "mouse" | "keyboard";
}

const timestamp = (at: string, locale: Locale) => {
  const instant = Date.parse(at);
  return [
    locale.date?.format(instant) ?? at.slice(0, 10),
    `${locale.clock?.format(instant) ?? at.slice(11, 19)} UTC`
  ];
};

const comparisonTextBudget = 4096;

const prepare = (
  { points, series, compact }: TimelineNode,
  { messages, number }: Locale
) => {
  const start = Date.parse(points[0].at);
  const last = points.length - 1;
  const duration = Date.parse(points[last].at) - start;
  const x =
    last === 0
      ? [50]
      : points.map(({ at }) => ((Date.parse(at) - start) / duration) * 100);
  const plots = series.map(({ id, label, unit, samples }) => {
    const byPoint = new Map(
      samples
        .filter((sample) => sample.value !== null)
        .map((sample) => [sample.point, sample])
    );
    const readings = points.map(({ id: point }) => byPoint.get(point));
    const values = readings.map((sample) => sample?.value ?? null);
    const measured = values.filter((value) => value !== null);
    const scale = Math.max(...measured.map(Math.abs)) || 1;
    const low = Math.min(0, ...measured) / scale;
    const high = Math.max(0, ...measured) / scale;
    const height = (value: number) =>
      92 - ((value - low) / (high - low || 1)) * 84;
    const y = values.map((value) =>
      value === null ? null : height(value / scale)
    );
    const path = y
      .map((v, i) => {
        if (v === null) {
          return "";
        }
        const move = i === 0 || y[i - 1] === null || readings[i]?.breakBefore;
        return `${move ? "M" : "L"}${x[i]},${v}${move ? "h0" : ""}`;
      })
      .join("");
    const reading = (index: number) => {
      const sample = readings[index];
      if (!sample) {
        return messages.missingReading(unit);
      }
      return `${sample.display ?? number(sample.value)} ${unit}${sample.breakBefore ? ` · ${messages.resumed}` : ""}`;
    };
    const comparisons = new Set<string>();
    if (compact?.showLatest) {
      let remaining = comparisonTextBudget;
      for (let i = 0; i < last && remaining > 0; i += 1) {
        const shape = reading(i).replaceAll(/\d/gu, "0");
        if (!comparisons.has(shape)) {
          comparisons.add(shape);
          remaining -= shape.length;
        }
      }
    }
    const reserve = Array.from(comparisons, (text) => (
      <span
        key={text}
        aria-hidden="true"
        data-reserve={`${messages.preview} · ${text}`}
      />
    ));
    return { id, label, reading, reserve, path, y, zero: height(0) };
  });
  return { x, plots };
};

const useCursor = (
  node: TimelineNode,
  timeline: SchemaStageProps["timeline"]
) => {
  const { points } = node;
  const [local, setLocal] = useState<TimelineCursor>(null);
  const supplied = timeline?.cursors.get(node.id);
  const selected = supplied === undefined ? local : supplied;
  const last = points.length - 1;
  const found = selected
    ? points.findIndex((point) => point.at === selected.at)
    : last;
  if (local && (supplied !== undefined || found < 0)) {
    setLocal(null);
  }
  const cursor = found < 0 ? null : selected;
  const pin = cursor?.pinned === true ? cursor.at : undefined;
  const selectedIndex = found < 0 ? last : found;
  const setCursor = (next: TimelineCursor) => {
    if (next?.at === selected?.at && next?.pinned === selected?.pinned) {
      return;
    }
    if (timeline && supplied !== undefined) {
      timeline.onChange(node.id, next);
    } else {
      setLocal(next);
    }
  };
  return { cursor, pin, selectedIndex, setCursor };
};

const readingState = (
  compact: TimelineNode["compact"],
  cursor: TimelineCursor,
  preview: Preview | null,
  messages: SchemaStageMessages
) => {
  if (preview) {
    return messages.preview;
  }
  if (!compact) {
    return null;
  }
  if (!cursor) {
    return messages.latest;
  }
  return cursor.pinned ? messages.pinned : messages.preview;
};

type Plot = ReturnType<typeof prepare>["plots"][number];

const TimeLabel = ({
  at,
  state,
  locale
}: {
  at: string;
  state: string | null;
  locale: Locale;
}) => {
  const [date, time] = timestamp(at, locale);
  return (
    <time dateTime={at}>
      {state !== null && (
        <>
          <strong>{state}</strong>
          <br />
        </>
      )}
      {date}
      <span className="stage-time-divider"> · </span>
      <span>{time}</span>
    </time>
  );
};

const readout = (
  node: TimelineNode,
  plots: Plot[],
  index: number,
  cursor: TimelineCursor,
  preview: Preview | null,
  locale: Locale
) => {
  const { messages } = locale;
  const describeTime = (at: string) => timestamp(at, locale).join(" · ");
  const last = node.points.length - 1;
  const active = node.points[index].at;
  const latest = node.points[last].at;
  const state = readingState(node.compact, cursor, preview, messages);
  const compare = node.compact?.showLatest === true && last > 0;
  const different = compare && index !== last;
  const values = plots.map((plot) => plot.reading(index));
  const primary = different ? plots.map((plot) => plot.reading(last)) : values;
  const describe = (entries: string[]) =>
    plots.map((plot, i) => `${plot.label} ${entries[i]}`);
  const summary = [
    state === null ? describeTime(active) : `${state} ${describeTime(active)}`,
    ...describe(values),
    ...(different
      ? [`${messages.latest} ${describeTime(latest)}`, ...describe(primary)]
      : []),
    ...(preview ? [`${messages.pinned} ${describeTime(preview.pin)}`] : [])
  ].join(", ");
  const header = compare ? (
    <span className="stage-time-pair">
      <TimeLabel at={latest} state={messages.latest} locale={locale} />
      <span data-idle={!cursor}>
        <TimeLabel at={active} state={state} locale={locale} />
      </span>
    </span>
  ) : (
    <TimeLabel at={active} state={state} locale={locale} />
  );
  const instructions = (
    <>
      {last > 0 && `${messages.timelineExplore} `}
      {messages.timelinePin}{" "}
    </>
  );
  const reset = preview
    ? messages.timelineEscapeToPin(describeTime(preview.pin))
    : messages.timelineEscape;
  const help = compare ? (
    <span className="stage-time-help">
      <span data-idle={Boolean(preview)}>
        {instructions}
        {messages.timelineEscape}
      </span>
      {preview && <span>{reset}</span>}
    </span>
  ) : (
    <>
      {instructions}
      {reset}
    </>
  );
  return {
    help,
    track: last > 0 && node.compact?.sparklines.length === 0,
    summary,
    header,
    compare,
    readings: primary.map((value, i) => ({
      primary: value,
      secondary: different ? values[i] : null,
      state
    }))
  };
};

export const Timeline = ({
  node,
  onEvent,
  timeline
}: {
  timeline: SchemaStageProps["timeline"];
  node: TimelineNode;
  onEvent: (event: StageEvent) => void;
}) => {
  const title = useId();
  const hint = useId();
  const locale = useContext(StageLocale);
  const { messages } = locale;
  const { x, plots } = useMemo(() => prepare(node, locale), [node, locale]);
  const { points, event, compact } = node;
  const last = points.length - 1;
  const { cursor, pin, selectedIndex, setCursor } = useCursor(node, timeline);
  const previewPin = node.previewWhilePinned ? pin : undefined;
  const hover = useRef<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [press, setPress] = useState<{
    at: string;
    pin: string | undefined;
  } | null>();
  const previewIndex =
    preview && preview.pin === previewPin
      ? points.findIndex((point) => point.at === preview.at)
      : -1;
  if (preview && previewIndex < 0) {
    setPreview(null);
  }
  if (
    press &&
    (press.pin !== pin || !points.some((point) => point.at === press.at))
  ) {
    setPress(null);
  }
  const pinned = pin !== undefined && !preview;
  const index = previewIndex < 0 ? selectedIndex : previewIndex;

  const active = points[index];
  const inspect = (at: string, source: Preview["source"]) => {
    if (previewPin === undefined) {
      hover.current = source === "mouse" ? at : null;
      setCursor({ at, pinned: false });
    } else {
      setPreview(at === previewPin ? null : { pin: previewPin, at, source });
    }
  };
  const dismiss = () => {
    if (press) {
      setPress(null);
    }
    setPreview(null);
  };
  const clear = () => {
    dismiss();
    hover.current = null;
    setCursor(null);
  };
  const leave = () => {
    if (preview?.source === "mouse") {
      dismiss();
    }
    if (cursor?.pinned !== true && hover.current === cursor?.at) {
      clear();
    }
  };
  const nearest = ({
    currentTarget,
    target: source,
    clientX
  }: PointerEvent<HTMLButtonElement>) => {
    const plot = compact
      ? source instanceof Element &&
        source.closest(".stage-time-row > svg, .stage-time-track")
      : currentTarget;
    if (!(plot instanceof Element)) {
      return null;
    }
    const bounds = plot.getBoundingClientRect();
    const target = ((clientX - bounds.left) / bounds.width) * 100;
    let best = 0;
    for (const [i, position] of x.entries()) {
      if (Math.abs(position - target) < Math.abs(x[best] - target)) {
        best = i;
      }
    }
    return points[best].at;
  };
  const hasRange = last > 0;
  const sameDay = points[0].at.slice(0, 10) === points[last].at.slice(0, 10);
  const { header, summary, compare, readings, track, help } = readout(
    node,
    plots,
    index,
    cursor,
    preview,
    locale
  );
  const markers = (
    <>
      {preview && (
        <line
          x1={`${x[selectedIndex]}%`}
          x2={`${x[selectedIndex]}%`}
          y2="100%"
          stroke="var(--stage-ink)"
          strokeWidth="1.5"
        />
      )}
      <line
        x1={`${x[index]}%`}
        x2={`${x[index]}%`}
        y2="100%"
        stroke={pinned ? "var(--stage-ink)" : "var(--stage-accent)"}
        strokeWidth="1.5"
        strokeDasharray={pinned ? undefined : "4 3"}
      />
    </>
  );
  return (
    <section
      className="stage-chart stage-timeline"
      data-compact={Boolean(compact)}
      aria-labelledby={title}
    >
      <h2 id={title}>{node.title}</h2>
      <div className="stage-time-head">
        {header}
        <button type="button" onClick={clear}>
          {pin === undefined ? messages.timelineReset : messages.timelineUnpin}
        </button>
      </div>
      <button
        className="stage-time-plots"
        type="button"
        aria-label={messages.timelineButton(summary)}
        aria-describedby={hint}
        aria-pressed={pinned}
        onBlur={() => {
          if (preview?.source === "keyboard") {
            dismiss();
          }
        }}
        onPointerDown={(e) => {
          setPress({ at: nearest(e) ?? active.at, pin });
        }}
        onPointerUp={(e) => {
          if (press?.at !== (nearest(e) ?? active.at)) {
            setPress(null);
          }
        }}
        onPointerCancel={() => {
          setPreview(null);
          setPress(undefined);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") {
            leave();
          }
        }}
        onPointerMove={(e) => {
          if (
            e.pointerType !== "mouse" ||
            (pin !== undefined && previewPin === undefined)
          ) {
            return;
          }
          const at = nearest(e);
          if (at === null) {
            leave();
          } else if (at !== (preview?.at ?? cursor?.at)) {
            inspect(at, "mouse");
          }
        }}
        onKeyDown={(e) => {
          if (e.repeat && (e.key === "Enter" || e.key === "Escape")) {
            e.preventDefault();
            return;
          }
          if (!e.repeat && (e.key === " " || e.key === "Enter")) {
            setPress({ at: active.at, pin });
          }
          if (e.key === "Escape") {
            if (preview) {
              dismiss();
            } else {
              clear();
            }
            return;
          }
          const keys: Record<string, number> = {
            ArrowLeft: Math.max(0, index - 1),
            ArrowRight: Math.min(last, index + 1),
            ArrowUp: Math.min(last, index + 1),
            ArrowDown: Math.max(0, index - 1),
            Home: 0,
            End: last
          };
          if (Object.hasOwn(keys, e.key)) {
            e.preventDefault();
            inspect(points[keys[e.key]].at, "keyboard");
          }
        }}
        onClick={(e) => {
          setPress(undefined);
          const point =
            e.detail === 0 ? active : points.find(({ at }) => at === press?.at);
          if (!point || (press !== undefined && point.at !== press?.at)) {
            return;
          }
          hover.current = null;
          setPreview(null);
          setCursor({ at: point.at, pinned: true });
          if (event !== undefined) {
            onEvent({ type: "point", source: node.id, event, point: point.id });
          }
        }}
      >
        {plots.map((plot, i) => {
          const y = plot.y[index];
          const labelClass =
            compact && /\p{Script=Hangul}/u.test(plot.label)
              ? "stage-time-hangul"
              : undefined;
          const draw =
            hasRange && (!compact || compact.sparklines.includes(plot.id));
          return (
            <span
              key={plot.id}
              className="stage-time-row"
              data-tone={i % 2 ? "positive" : "accent"}
            >
              <span className="stage-time-heading">
                <span className={labelClass}>{plot.label}</span>
                <strong>
                  {compare && (
                    <span className="stage-time-prefix">
                      {messages.latest}{" "}
                    </span>
                  )}
                  {readings[i].primary}
                </strong>
              </span>
              {draw && (
                <svg
                  width="100%"
                  height={compact ? 44 : 100}
                  aria-hidden="true"
                >
                  {[0, 25, 50, 75, 100].map((tick) => (
                    <line
                      key={tick}
                      x1={`${tick}%`}
                      x2={`${tick}%`}
                      y2="100%"
                      stroke="var(--stage-line)"
                      strokeDasharray="2 3"
                    />
                  ))}
                  <line
                    x2="100%"
                    y1={`${plot.zero}%`}
                    y2={`${plot.zero}%`}
                    stroke="var(--stage-line)"
                  />
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    overflow="visible"
                  >
                    <path
                      d={plot.path}
                      vectorEffect="non-scaling-stroke"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={compact ? 2 : 3}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {points.length <= 40 &&
                    plot.y.map((cy, j) =>
                      cy === null ? null : (
                        <circle
                          key={points[j].id}
                          cx={`${x[j]}%`}
                          cy={`${cy}%`}
                          r={compact ? 2 : 3}
                          fill="currentColor"
                        />
                      )
                    )}
                  {markers}
                  {preview && plot.y[selectedIndex] !== null && (
                    <circle
                      cx={`${x[selectedIndex]}%`}
                      cy={`${plot.y[selectedIndex]}%`}
                      r="4"
                      stroke="var(--stage-ink)"
                      fill="var(--stage-surface)"
                      strokeWidth="2"
                    />
                  )}
                  {y !== null && (
                    <circle
                      cx={`${x[index]}%`}
                      cy={`${y}%`}
                      r={compact ? 4 : 5}
                      fill="currentColor"
                      stroke="var(--stage-surface)"
                      strokeWidth="2"
                    />
                  )}
                </svg>
              )}
              {!draw && !track && hasRange && (
                <span className="stage-time-only">{messages.valueOnly}</span>
              )}
              {compare && (
                <span className="stage-time-comparison">
                  {plot.reserve}
                  {readings[i].secondary !== null && (
                    <span>
                      <span className="stage-time-state">
                        {readings[i].state} ·{" "}
                      </span>
                      {readings[i].secondary}
                    </span>
                  )}
                </span>
              )}
            </span>
          );
        })}
        {track && (
          <svg
            className="stage-time-track"
            width="100%"
            height="44"
            aria-hidden="true"
          >
            <line y1="50%" y2="50%" x2="100%" stroke="var(--stage-muted)" />
            {markers}
            <circle
              cx={`${x[index]}%`}
              cy="50%"
              r="5"
              fill="var(--stage-accent)"
            />
          </svg>
        )}
        {hasRange && (
          <span className="stage-time-axis">
            {pin !== undefined && (
              <span
                className="stage-time-pin"
                aria-hidden="true"
                style={{ left: `${x[selectedIndex]}%` }}
              />
            )}
            {[points[0], points[last]].map(({ id, at }) => (
              <time key={id} dateTime={at}>
                {locale.date
                  ? [
                      !sameDay && locale.date.format(Date.parse(at)),
                      (at.slice(16, 19) === ":00"
                        ? locale.shortClock
                        : locale.clock
                      )?.format(Date.parse(at))
                    ]
                      .filter(Boolean)
                      .join(" ")
                  : at
                      .slice(
                        sameDay ? 11 : 0,
                        at.slice(16, 19) === ":00" ? 16 : 19
                      )
                      .replace("T", " ")}
              </time>
            ))}
          </span>
        )}
      </button>
      <small id={hint}>{help}</small>
    </section>
  );
};
