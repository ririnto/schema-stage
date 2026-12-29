import { html, nothing } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { repeat } from "lit-html/directives/repeat.js";

import type { FieldView } from "./field.js";

const minute = 60_000;
const day = 24 * 60 * minute;

const wallTime = (instant: number, local: boolean) =>
  instant - (local ? new Date(instant).getTimezoneOffset() * minute : 0);

const instants = (wall: number) => {
  const offsets = new Set(
    [wall - day, wall, wall + day].map((time) =>
      new Date(time).getTimezoneOffset()
    )
  );
  return [...offsets]
    .map((offset) => wall + offset * minute)
    .filter((instant) => wallTime(instant, true) === wall);
};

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
  const stamp = `${edited}${edited.length === 16 ? ":00" : ""}`;
  if (!local) {
    return `${stamp}Z`;
  }
  const matches = instants(Date.parse(`${stamp}Z`));
  return matches.length === 1 ? new Date(matches[0]).toISOString() : stamp;
};

const timeZone = (local: boolean) => {
  if (!local) {
    return "UTC";
  }
  return typeof window === "undefined"
    ? undefined
    : new Intl.DateTimeFormat().resolvedOptions().timeZone;
};

export const dateTime = ({
  field,
  id,
  describe,
  errorId,
  disabled,
  locale,
  update
}: FieldView) => {
  const local = field.timeZone === "local";
  const zone = timeZone(local);
  const value = typeof field.value === "string" ? field.value : "";
  const qualified = /(?:Z|[+-]\d{2}:\d{2})$/u.test(value);
  const instant = qualified ? Date.parse(value) : Number.NaN;
  const wall = qualified ? wallTime(instant, local) : Date.parse(`${value}Z`);
  const time =
    zone !== undefined && Number.isFinite(wall)
      ? new Date(wall).toISOString().slice(0, -1)
      : "";
  const options = local && time !== "" ? instants(wall) : [];
  const ambiguous = options.length > 1;
  const gap = local && time !== "" && options.length === 0;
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
      type="datetime-local"
      step="any"
      ?disabled=${disabled || zone === undefined}
      aria-required=${field.required}
      aria-invalid=${errorId !== undefined}
      aria-describedby=${description || nothing}
      aria-errormessage=${errorId ?? nothing}
      data-invalid=${field.invalid}
      .value=${time}
      @input=${(event: Event) => {
        if (event.currentTarget instanceof HTMLInputElement) {
          update(editTime(event.currentTarget, local));
        }
      }}
    />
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
                  new Date(Number(event.currentTarget.value)).toISOString()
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
