import {
  parseCivilDateTime,
  parseExactDateTime,
  localDateTimeWall,
  localDateTimeInstants,
  formatExactTime
} from "@schema-stage/core";
import { html, nothing } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { repeat } from "lit-html/directives/repeat.js";

import type { FieldView } from "./field.js";

const offsetLabel = (instant: number) => {
  const offset = -new Date(instant).getTimezoneOffset();
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0");
  const minutes = String(Math.abs(offset) % 60).padStart(2, "0");
  return `UTC${offset < 0 ? "-" : "+"}${hours}:${minutes}`;
};

const editTime = (target: HTMLInputElement, local: boolean) => {
  const edited = target.value;
  if (!edited) {
    return target.validity.badInput ? "" : undefined;
  }
  const civil = parseCivilDateTime(edited);
  if (!civil) {
    return edited;
  }
  if (!local) {
    return `${formatExactTime(civil.wall, civil.fraction, 0)}Z`;
  }
  const matches = localDateTimeInstants(civil.wall);
  return matches.length === 1
    ? `${formatExactTime(matches[0], civil.fraction)}Z`
    : edited;
};

const timeZone = (local: boolean) => {
  if (!local) {
    return "UTC";
  }
  return typeof window === "undefined"
    ? undefined
    : new Intl.DateTimeFormat().resolvedOptions().timeZone;
};

const dateTimeState = ({ field, preciseDraft }: FieldView) => {
  const local = field.timeZone === "local";
  const zone = timeZone(local);
  const value = typeof field.value === "string" ? field.value : "";
  const parsed = parseExactDateTime(value);
  const instant = parsed?.instant;
  const qualified = instant !== undefined;
  let wall = parsed?.civil.wall;
  if (instant !== undefined) {
    wall = local ? localDateTimeWall(instant) : instant;
  }
  const fraction = parsed?.civil.fraction ?? "";
  const usePrecise = preciseDraft !== undefined || fraction.length > 3;
  let time = value;
  if (zone === undefined) {
    time = "";
  } else if (wall !== undefined) {
    time = formatExactTime(wall, fraction);
  }
  const displayed =
    preciseDraft && preciseDraft.value === field.value
      ? preciseDraft.raw
      : time;
  const options =
    local && wall !== undefined ? localDateTimeInstants(wall) : [];
  return {
    local,
    zone,
    instant,
    qualified,
    wall,
    fraction,
    usePrecise,
    displayed,
    options
  };
};

const modeButton = (
  { locale, setPrecise, disabled }: FieldView,
  usePrecise: boolean,
  available: boolean
) =>
  html`<button
    class="stage-date-time-mode"
    type="button"
    ?disabled=${disabled || !available}
    @click=${() => {
      setPrecise(!usePrecise);
    }}
  >
    ${usePrecise ? locale.messages.calendarTimeInput : locale.messages.preciseTimeInput}
  </button>`;

export const dateTime = (view: FieldView) => {
  const { field, id, describe, errorId, disabled, locale, update } = view;
  const {
    local,
    zone,
    instant,
    qualified,
    wall,
    fraction,
    usePrecise,
    displayed,
    options
  } = dateTimeState(view);
  const ambiguous = options.length > 1;
  const gap = local && wall !== undefined && options.length === 0;
  const notice = `${id}-zone`;
  const description = [
    describe,
    local && zone !== undefined ? notice : undefined
  ]
    .filter(Boolean)
    .join(" ");
  const { messages } = locale;
  return html`
    <input
      id=${id}
      type=${usePrecise ? "text" : "datetime-local"}
      class=${usePrecise ? "stage-precise-time" : nothing}
      placeholder=${usePrecise ? "YYYY-MM-DDTHH:mm:ss.sssssssss" : nothing}
      step="any"
      ?disabled=${disabled || zone === undefined}
      aria-required=${field.required}
      aria-invalid=${errorId !== undefined}
      aria-describedby=${description || nothing}
      aria-errormessage=${errorId ?? nothing}
      data-invalid=${field.invalid}
      .value=${live(displayed)}
      @input=${(event: Event) => {
        if (event.currentTarget instanceof HTMLInputElement) {
          const { currentTarget } = event;
          update(
            editTime(currentTarget, local),
            usePrecise ? currentTarget.value : undefined
          );
        }
      }}
    />
    ${fraction.length <= 3 ? modeButton(view, usePrecise, zone !== undefined) : nothing}
    ${
      local && zone !== undefined
        ? html`<small id=${notice} aria-live="polite">
            ${zone}${gap ? `. ${messages.nonexistentTime}` : nothing}${ambiguous ? `. ${messages.ambiguousTime}` : nothing}
          </small>`
        : nothing
    }
    ${
      ambiguous
        ? html`<select
            aria-labelledby=${`${id}-label ${notice}`}
            ?disabled=${disabled}
            @change=${(event: Event) => {
              if (event.currentTarget instanceof HTMLSelectElement) {
                update(
                  `${formatExactTime(Number(event.currentTarget.value), fraction)}Z`
                );
              }
            }}
          >
            <option value="" disabled .selected=${live(!qualified)}>
              ${messages.chooseOffset}
            </option>
            ${repeat(
              options,
              (choice) => choice,
              (choice) => html`
                <option
                  value=${String(choice)}
                  .selected=${live(qualified && choice === instant)}
                >
                  ${offsetLabel(choice)}
                </option>
              `
            )}
          </select>`
        : nothing
    }
  `;
};
