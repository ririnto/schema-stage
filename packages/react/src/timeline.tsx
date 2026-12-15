import type { StageNode } from "@schema-stage/core";
import { useId, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";

import type { SchemaStageProps, TimelineCursor } from "./index.js";

type TimelineNode = Extract<StageNode, { type: "timeline" }>;

interface Preview {
  pin: string;
  at: string;
  source: "mouse" | "keyboard";
}

const timestamp = (at: string) =>
  `${at.slice(0, 10)} · ${at.slice(11, 19)} UTC`;

const prepare = ({ points, series }: TimelineNode) => {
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
    return { id, label, unit, readings, path, y, zero: height(0) };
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
  const pin = cursor?.pinned ? cursor.at : undefined;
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
  preview: Preview | null
) => {
  if (preview) {
    return "Preview";
  }
  if (!compact) {
    return;
  }
  if (!cursor) {
    return "Latest";
  }
  return cursor.pinned ? "Pinned" : "Preview";
};

export const Timeline = ({
  node,
  onEvent,
  timeline,
}: {
  timeline: SchemaStageProps["timeline"];
  node: TimelineNode;
  onEvent: SchemaStageProps["onEvent"];
}) => {
  const title = useId();
  const hint = useId();
  const { x, plots } = useMemo(() => prepare(node), [node]);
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
  const pinned = Boolean(pin && !preview);
  const index = previewIndex < 0 ? selectedIndex : previewIndex;

  const active = points[index];
  const inspect = (at: string, source: Preview["source"]) => {
    if (previewPin) {
      setPreview(at === previewPin ? null : { pin: previewPin, at, source });
    } else {
      hover.current = source === "mouse" ? at : null;
      setCursor({ at, pinned: false });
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
    if (!cursor?.pinned && hover.current === cursor?.at) {
      clear();
    }
  };
  const nearest = ({
    currentTarget,
    target: source,
    clientX,
  }: PointerEvent<HTMLButtonElement>) => {
    const plot = compact
      ? source instanceof Element && source.closest(".stage-time-row > svg")
      : currentTarget;
    if (!plot) {
      return;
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
  const reading = plots.map((plot) => {
    const sample = plot.readings[index];
    if (!sample) {
      return `Missing (${plot.unit})`;
    }
    return `${sample.display ?? sample.value} ${plot.unit}${sample.breakBefore ? " · Resumed" : ""}`;
  });
  const hasRange = last > 0;
  const sameDay = points[0].at.slice(0, 10) === points[last].at.slice(0, 10);
  const state = readingState(compact, cursor, preview);
  const summary = [
    state ? `${state} ${timestamp(active.at)}` : timestamp(active.at),
    ...plots.map((plot, i) => `${plot.label} ${reading[i]}`),
    ...(preview ? [`Pinned ${timestamp(preview.pin)}`] : []),
  ].join(", ");
  return (
    <section
      className="stage-chart stage-timeline"
      data-compact={Boolean(compact)}
      aria-labelledby={title}
    >
      <h2 id={title}>{node.title}</h2>
      <div className="stage-time-head">
        <time dateTime={active.at}>
          {state && (
            <>
              <strong>{state}</strong>
              <br />
            </>
          )}
          {timestamp(active.at)}
        </time>
        <button type="button" onClick={clear}>
          {pin ? "Unpin" : "Reset"}
        </button>
      </div>
      <button
        className="stage-time-plots"
        type="button"
        aria-label={`Pin reading, ${summary}`}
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
          if (e.pointerType !== "mouse" || (pin && !previewPin)) {
            return;
          }
          const at = nearest(e);
          if (!at) {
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
            End: last,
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
          if (event) {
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
                <strong>{reading[i]}</strong>
              </span>
              {draw && (
                <svg
                  width="100%"
                  height={compact ? 44 : 100}
                  aria-hidden="true"
                >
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
                  {!compact &&
                    points.length <= 40 &&
                    plot.y.map((cy, j) =>
                      cy === null ? null : (
                        <circle
                          key={points[j].id}
                          cx={`${x[j]}%`}
                          cy={cy}
                          r="3"
                          fill="currentColor"
                        />
                      )
                    )}
                  {preview && (
                    <line
                      x1={`${x[selectedIndex]}%`}
                      x2={`${x[selectedIndex]}%`}
                      y2="100%"
                      stroke="var(--stage-ink)"
                    />
                  )}
                  <line
                    x1={`${x[index]}%`}
                    x2={`${x[index]}%`}
                    y2="100%"
                    stroke="var(--stage-ink)"
                    strokeDasharray={pinned ? undefined : "4 3"}
                  />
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
            </span>
          );
        })}
        {hasRange && !compact && (
          <span className="stage-time-axis">
            {[points[0], points[last]].map(({ id, at }) => (
              <time key={id} dateTime={at}>
                {at.slice(sameDay ? 11 : 0, 19).replace("T", " ")}
              </time>
            ))}
          </span>
        )}
      </button>
      <small id={hint}>
        {hasRange && "Use ← → to explore. "}Click, tap or press Enter to pin.{" "}
        {preview
          ? `Pinned ${timestamp(preview.pin)}. Escape returns to the pin.`
          : "Escape resets."}
      </small>
    </section>
  );
};
