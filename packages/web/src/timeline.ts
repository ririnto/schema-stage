import type { StageEvent, StageNode } from "@schema-stage/core";
import { html, nothing, svg } from "lit-html";
import { repeat } from "lit-html/directives/repeat.js";
import { styleMap } from "lit-html/directives/style-map.js";

import type { SchemaStageOptions, TimelineCursor } from "./index.js";
import type { SchemaStageMessages, stageLocale } from "./locale.js";
import { timelineRangeView } from "./timeline-range.js";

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
    const reserve = Array.from(
      comparisons,
      (text) =>
        html`<span
          aria-hidden="true"
          data-reserve=${`${messages.preview} · ${text}`}
        ></span>`
    );
    return { id, label, reading, reserve, path, y, zero: height(0) };
  });
  return { x, plots };
};

interface Press {
  at: string;
  pin: string | undefined;
}

export class TimelineState {
  cursor: TimelineCursor = null;
  hover: string | null = null;
  preview: Preview | null = null;
  press: Press | null | undefined;

  #prepared?: {
    node: TimelineNode;
    locale: Locale;
    data: ReturnType<typeof prepare>;
  };

  plot(node: TimelineNode, locale: Locale) {
    if (this.#prepared?.node !== node || this.#prepared.locale !== locale) {
      this.#prepared = { node, locale, data: prepare(node, locale) };
    }
    return this.#prepared.data;
  }
}

const readCursor = (
  node: TimelineNode,
  state: TimelineState,
  timeline: SchemaStageOptions["timeline"],
  change: (timeline: string, cursor: TimelineCursor) => void,
  refresh: () => void
) => {
  const { points } = node;
  const supplied = timeline?.cursors.get(node.id);
  const selected = supplied === undefined ? state.cursor : supplied;
  const last = points.length - 1;
  const found = selected
    ? points.findIndex((point) => point.at === selected.at)
    : last;
  if (supplied !== undefined || found < 0) {
    state.cursor = null;
  }
  const cursor = found < 0 ? null : selected;
  const pin = cursor?.pinned === true ? cursor.at : undefined;
  const selectedIndex = found < 0 ? last : found;
  const setCursor = (next: TimelineCursor) => {
    if (next?.at === selected?.at && next?.pinned === selected?.pinned) {
      return;
    }
    if (supplied === undefined) {
      state.cursor = next;
      refresh();
    } else {
      change(node.id, next);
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

const timeLabel = ({
  at,
  state,
  locale
}: {
  at: string;
  state: string | null;
  locale: Locale;
}) => {
  const [date, time] = timestamp(at, locale);
  return html`<time datetime=${at}>
    ${
      state === null
        ? nothing
        : html`
          <strong>${state}</strong>
          <br></br>
        `
    }
    ${date}
    <span class="stage-time-divider"> · </span>
    <span>${time}</span>
  </time>`;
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
  const header = compare
    ? html`<span class="stage-time-pair">
        ${timeLabel({ at: latest, state: messages.latest, locale })}
        <span data-idle=${!cursor}>
          ${timeLabel({ at: active, state, locale })}
        </span>
      </span>`
    : html`${timeLabel({ at: active, state, locale })}`;
  const instructions = html`
    ${last > 0 ? `${messages.timelineExplore} ` : nothing}
    ${messages.timelinePin}${" "}
  `;
  const reset = preview
    ? messages.timelineEscapeToPin(describeTime(preview.pin))
    : messages.timelineEscape;
  const help = compare
    ? html`<span class="stage-time-help">
        <span data-idle=${Boolean(preview)}>
          ${instructions} ${messages.timelineEscape}
        </span>
        ${preview ? html`<span>${reset}</span>` : nothing}
      </span>`
    : html` ${instructions} ${reset} `;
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

interface TimelineView {
  locale: Locale;
  timeline: SchemaStageOptions["timeline"];
  timelineRange?: SchemaStageOptions["timelineRange"];
  changeTimeline: (timeline: string, cursor: TimelineCursor) => void;
  onEvent: (event: StageEvent) => void;
  refresh: () => void;
}

export const timelineView = (
  node: TimelineNode,
  title: string,
  state: TimelineState,
  {
    locale,
    timeline,
    timelineRange,
    changeTimeline,
    onEvent,
    refresh
  }: TimelineView
) => {
  const hint = `${title}:hint`;
  const { messages } = locale;
  const { x, plots } = state.plot(node, locale);
  const interval = timelineRangeView(node, timelineRange, locale, refresh);
  const { points, event, compact } = node;
  const last = points.length - 1;
  const { cursor, pin, selectedIndex, setCursor } = readCursor(
    node,
    state,
    timeline,
    changeTimeline,
    refresh
  );
  const previewPin = node.previewWhilePinned ? pin : undefined;
  const previewIndex =
    state.preview?.pin === previewPin && state.preview !== null
      ? points.findIndex((point) => point.at === state.preview?.at)
      : -1;
  if (previewIndex < 0) {
    state.preview = null;
  }
  const { preview, press } = state;
  if (
    press &&
    (press.pin !== pin || !points.some((point) => point.at === press.at))
  ) {
    state.press = null;
  }
  const setPreview = (next: Preview | null) => {
    state.preview = next;
    refresh();
  };
  const setPress = (next: TimelineState["press"]) => {
    state.press = next;
  };
  const pinned = pin !== undefined && !preview;
  const index = previewIndex < 0 ? selectedIndex : previewIndex;

  const active = points[index];
  const inspect = (at: string, source: Preview["source"]) => {
    if (previewPin === undefined) {
      state.hover = source === "mouse" ? at : null;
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
    state.hover = null;
    setCursor(null);
  };
  const leave = () => {
    if (preview?.source === "mouse") {
      dismiss();
    }
    if (cursor?.pinned !== true && state.hover === cursor?.at) {
      clear();
    }
  };
  const nearest = ({
    currentTarget,
    target: source,
    clientX
  }: PointerEvent) => {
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
  const draws = (id: string) =>
    hasRange && (!compact || compact.sparklines.includes(id));
  const sameDay = points[0].at.slice(0, 10) === points[last].at.slice(0, 10);
  const { header, summary, compare, readings, track, help } = readout(
    node,
    plots,
    index,
    cursor,
    preview,
    locale
  );
  const markers = svg`
      ${
        preview
          ? svg`<line x1=${`${x[selectedIndex]}%`} x2=${`${x[selectedIndex]}%`} y2="100%" stroke="var(--stage-ink)" stroke-width="1.5"></line>`
          : nothing
      }
      <line x1=${`${x[index]}%`} x2=${`${x[index]}%`} y2="100%" stroke=${pinned ? "var(--stage-ink)" : "var(--stage-accent)"} stroke-width="1.5" stroke-dasharray=${(pinned ? undefined : "4 3") ?? nothing}></line>
    `;
  return html`<section
    class="stage-chart stage-timeline"
    data-compact=${Boolean(compact)}
    aria-labelledby=${title}
  >
    <h2 id=${title}>${node.title}</h2>
    <div class="stage-time-head">
      ${header}
      <button type="button" @click=${clear}>
        ${pin === undefined ? messages.timelineReset : messages.timelineUnpin}
      </button>
    </div>
    ${interval.controls()}
    <button
      class="stage-time-plots"
      type="button"
      aria-label=${messages.timelineButton(summary)}
      aria-describedby=${hint}
      aria-pressed=${pinned}
      @blur=${() => {
        if (preview?.source === "keyboard") {
          dismiss();
        }
      }}
      @pointerdown=${(e: PointerEvent) => {
        setPress({ at: nearest(e) ?? active.at, pin });
      }}
      @pointerup=${(e: PointerEvent) => {
        if (state.press?.at !== (nearest(e) ?? active.at)) {
          setPress(null);
        }
      }}
      @pointercancel=${() => {
        setPreview(null);
        setPress(undefined);
      }}
      @pointerleave=${(e: PointerEvent) => {
        if (e.pointerType === "mouse") {
          leave();
        }
      }}
      @pointermove=${(e: PointerEvent) => {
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
      @keydown=${(e: KeyboardEvent) => {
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
      @click=${(e: MouseEvent) => {
        const pressed = state.press;
        setPress(undefined);
        const point =
          e.detail === 0 ? active : points.find(({ at }) => at === pressed?.at);
        if (!point || (pressed !== undefined && point.at !== pressed?.at)) {
          return;
        }
        state.hover = null;
        setPreview(null);
        setCursor({ at: point.at, pinned: true });
        if (event !== undefined) {
          onEvent({ type: "point", source: node.id, event, point: point.id });
        }
      }}
    >
      ${repeat(
        plots,
        (plot) => plot.id,
        (plot, i) => {
          const y = plot.y[index];
          const labelClass =
            compact && /\p{Script=Hangul}/u.test(plot.label)
              ? "stage-time-hangul"
              : "";
          const draw = draws(plot.id);
          return html`<span
            class="stage-time-row"
            data-tone=${i % 2 ? "positive" : "accent"}
          >
            <span class="stage-time-heading">
              <span class=${labelClass}>${plot.label}</span>
              <strong>
                ${
                  compare
                    ? html`<span class="stage-time-prefix">
                        ${messages.latest}${" "}
                      </span>`
                    : nothing
                }
                ${readings[i].primary}
              </strong>
            </span>
            ${
              draw
                ? html`<svg
                    width="100%"
                    height=${compact ? 44 : 100}
                    aria-hidden="true"
                  >
                    ${interval.band(x)}
                    ${[0, 25, 50, 75, 100].map(
                      (tick) =>
                        svg`<line x1=${`${tick}%`} x2=${`${tick}%`} y2="100%" stroke="var(--stage-line)" stroke-dasharray="2 3"/>`
                    )}
                    <line
                      x2="100%"
                      y1=${`${plot.zero}%`}
                      y2=${`${plot.zero}%`}
                      stroke="var(--stage-line)"
                    />
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      overflow="visible"
                    >
                      <path
                        d=${plot.path}
                        vector-effect="non-scaling-stroke"
                        fill="none"
                        stroke="currentColor"
                        stroke-width=${compact ? 2 : 3}
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                    </svg>
                    ${
                      points.length <= 40
                        ? plot.y.map((cy, j) =>
                            cy === null
                              ? null
                              : svg`<circle cx=${`${x[j]}%`} cy=${`${cy}%`} r=${compact ? 2 : 3} fill="currentColor"/>`
                          )
                        : nothing
                    }
                    ${markers}
                    ${
                      preview && plot.y[selectedIndex] !== null
                        ? svg`<circle cx=${`${x[selectedIndex]}%`} cy=${`${plot.y[selectedIndex]}%`} r="4" stroke="var(--stage-ink)" fill="var(--stage-surface)" stroke-width="2"/>`
                        : nothing
                    }
                    ${
                      y === null
                        ? nothing
                        : svg`<circle cx=${`${x[index]}%`} cy=${`${y}%`} r=${compact ? 4 : 5} fill="currentColor" stroke="var(--stage-surface)" stroke-width="2"/>`
                    }
                  </svg>`
                : nothing
            }
            ${
              !draw && !track && hasRange
                ? html`<span class="stage-time-only"
                    >${messages.valueOnly}</span
                  >`
                : nothing
            }
            ${
              compare
                ? html`<span class="stage-time-comparison">
                    ${plot.reserve}
                    ${
                      readings[i].secondary === null
                        ? nothing
                        : html`<span>
                            <span class="stage-time-state">
                              ${readings[i].state} ·${" "}
                            </span>
                            ${readings[i].secondary}
                          </span>`
                    }
                  </span>`
                : nothing
            }
          </span>`;
        }
      )}
      ${
        track
          ? html`<svg
              class="stage-time-track"
              width="100%"
              height="44"
              aria-hidden="true"
            >
              ${interval.band(x)}
              <line y1="50%" y2="50%" x2="100%" stroke="var(--stage-muted)" />
              ${markers}
              <circle
                cx=${`${x[index]}%`}
                cy="50%"
                r="5"
                fill="var(--stage-accent)"
              />
            </svg>`
          : nothing
      }
      ${
        hasRange
          ? html`<span class="stage-time-axis">
              ${
                pin === undefined
                  ? nothing
                  : html`<span
                      class="stage-time-pin"
                      aria-hidden="true"
                      style=${styleMap({ left: `${x[selectedIndex]}%` })}
                    ></span>`
              }
              ${[points[0], points[last]].map(
                ({ at }) =>
                  html`<time datetime=${at}>
                    ${
                      locale.date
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
                            .replace("T", " ")
                    }
                  </time>`
              )}
            </span>`
          : nothing
      }
    </button>
    <small id=${hint}>${help}</small>
  </section>`;
};
