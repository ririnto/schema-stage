import type { StageNode } from "@schema-stage/core";
import { useId, useMemo, useRef, useState } from "react";

import type { SchemaStageProps, TimelineCursor } from "./index.js";

type TimelineNode = Extract<StageNode, { type: "timeline" }>;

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
    const byPoint = new Map(samples.map(({ point, value }) => [point, value]));
    const resumes = new Set(
      samples
        .filter((sample) => sample.value !== null && sample.breakBefore)
        .map((sample) => sample.point)
    );
    const values = points.map((point) => byPoint.get(point.id) ?? null);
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
        const move = i === 0 || y[i - 1] === null || resumes.has(points[i].id);
        return `${move ? "M" : "L"}${x[i]},${v}${move ? "h0" : ""}`;
      })
      .join("");
    return { id, label, unit, values, resumes, path, y, zero: height(0) };
  });
  return { x, plots };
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
  const { points, event } = node;
  const [local, setLocal] = useState<TimelineCursor>(null);
  const hover = useRef<string | null>(null);
  const press = useRef<string | null | undefined>(undefined);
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
  const index = found < 0 ? last : found;
  const active = points[index];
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
  const clear = () => {
    if (press.current !== undefined) {
      press.current = null;
    }
    hover.current = null;
    setCursor(null);
  };
  const nearest = (element: HTMLElement, clientX: number) => {
    const bounds = element.getBoundingClientRect();
    const target = ((clientX - bounds.left) / bounds.width) * 100;
    let best = 0;
    for (const [i, position] of x.entries()) {
      if (Math.abs(position - target) < Math.abs(x[best] - target)) {
        best = i;
      }
    }
    return best;
  };
  const reading = plots.map((plot) => {
    const value = plot.values[index];
    if (value === null) {
      return `Missing (${plot.unit})`;
    }
    return `${value} ${plot.unit}${plot.resumes.has(active.id) ? " · Resumed" : ""}`;
  });
  const hasRange = last > 0;
  const sameDay = points[0].at.slice(0, 10) === points[last].at.slice(0, 10);
  const summary = [
    timestamp(active.at),
    ...plots.map((plot, i) => `${plot.label} ${reading[i]}`),
  ].join(", ");
  return (
    <section className="stage-chart stage-timeline" aria-labelledby={title}>
      <h2 id={title}>{node.title}</h2>
      <div className="stage-time-head">
        <time dateTime={active.at}>{timestamp(active.at)}</time>
        <button type="button" onClick={clear}>
          {cursor?.pinned ? "Unpin" : "Reset"}
        </button>
      </div>
      <button
        className="stage-time-plots"
        type="button"
        aria-label={`Pin reading, ${summary}`}
        aria-describedby={hint}
        aria-pressed={Boolean(cursor?.pinned)}
        onPointerDown={(e) => {
          press.current = points[nearest(e.currentTarget, e.clientX)].at;
        }}
        onPointerUp={(e) => {
          if (
            press.current !== points[nearest(e.currentTarget, e.clientX)].at
          ) {
            press.current = null;
          }
        }}
        onPointerCancel={() => {
          press.current = undefined;
        }}
        onPointerLeave={(e) => {
          if (
            e.pointerType === "mouse" &&
            !cursor?.pinned &&
            hover.current === cursor?.at
          ) {
            clear();
          }
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse" && !cursor?.pinned) {
            const { at } = points[nearest(e.currentTarget, e.clientX)];
            if (at !== cursor?.at) {
              hover.current = at;
              setCursor({ at, pinned: false });
            }
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.repeat) {
            e.preventDefault();
            return;
          }
          if (!e.repeat && (e.key === " " || e.key === "Enter")) {
            press.current = active.at;
          }
          if (e.key === "Escape") {
            clear();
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
            hover.current = null;
            setCursor({ at: points[keys[e.key]].at, pinned: false });
          }
        }}
        onClick={(e) => {
          const started = press.current;
          press.current = undefined;
          const point =
            e.detail === 0 ? active : points.find(({ at }) => at === started);
          if (!point || (started !== undefined && point.at !== started)) {
            return;
          }
          hover.current = null;
          setCursor({ at: point.at, pinned: true });
          if (event) {
            onEvent({ type: "point", source: node.id, event, point: point.id });
          }
        }}
      >
        {plots.map((plot, i) => {
          const y = plot.y[index];
          return (
            <span
              key={plot.id}
              className="stage-time-row"
              data-tone={i % 2 ? "positive" : "accent"}
            >
              <span className="stage-time-heading">
                <span>{plot.label}</span>
                <strong>{reading[i]}</strong>
              </span>
              {hasRange && (
                <svg width="100%" height="100" aria-hidden="true">
                  <line
                    x2="100%"
                    y1={plot.zero}
                    y2={plot.zero}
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
                      strokeWidth="3"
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
                          cy={cy}
                          r="3"
                          fill="currentColor"
                        />
                      )
                    )}
                  <line
                    x1={`${x[index]}%`}
                    x2={`${x[index]}%`}
                    y2="100%"
                    stroke="var(--stage-ink)"
                    strokeDasharray={cursor?.pinned ? undefined : "4 3"}
                  />
                  {y !== null && (
                    <circle
                      cx={`${x[index]}%`}
                      cy={y}
                      r="5"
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
        {hasRange && (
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
        {hasRange && "Use ← → to explore. "}Click, tap or press Enter to pin.
        Escape resets.
      </small>
    </section>
  );
};
