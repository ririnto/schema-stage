import type { InputHTMLAttributes } from "react";
import { useContext, useSyncExternalStore } from "react";

import { StageLocale } from "./locale.js";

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

const subscribe = (refresh: () => void) => {
  document.addEventListener("visibilitychange", refresh);
  return () => {
    document.removeEventListener("visibilitychange", refresh);
  };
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

export const DateTime = ({
  input,
  local,
  value,
  update
}: {
  input: InputHTMLAttributes<HTMLInputElement>;
  local: boolean;
  value: string;
  update: (value: string | undefined) => void;
}) => {
  const { messages } = useContext(StageLocale);
  const zone = useSyncExternalStore(
    subscribe,
    () =>
      local ? new Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC",
    () => (local ? "" : "UTC")
  );
  const qualified = /(?:Z|[+-]\d{2}:\d{2})$/u.test(value);
  const instant = qualified ? Date.parse(value) : Number.NaN;
  const wall = qualified ? wallTime(instant, local) : Date.parse(`${value}Z`);
  const time = Number.isFinite(wall)
    ? new Date(wall).toISOString().slice(0, -1)
    : "";
  const options = local && time ? instants(wall) : [];
  const ambiguous = options.length > 1;
  const gap = local && time !== "" && options.length === 0;
  const notice = `${input.id}-zone`;
  return (
    <>
      <input
        {...input}
        type="datetime-local"
        step="any"
        disabled={input.disabled === true || !zone}
        aria-describedby={
          [input["aria-describedby"], local && notice]
            .filter(Boolean)
            .join(" ") || undefined
        }
        value={zone ? time : ""}
        onChange={({ currentTarget }) => {
          update(editTime(currentTarget, local));
        }}
      />
      {local && Boolean(zone) && (
        <small id={notice} aria-live="polite">
          {zone}
          {gap && `. ${messages.nonexistentTime}`}
          {ambiguous && `. ${messages.ambiguousTime}`}
        </small>
      )}
      {local && Boolean(zone) && ambiguous && (
        <select
          aria-labelledby={`${input.id}-label ${notice}`}
          disabled={input.disabled}
          value={qualified ? String(instant) : ""}
          onChange={({ currentTarget }) => {
            update(new Date(Number(currentTarget.value)).toISOString());
          }}
        >
          <option value="" disabled>
            {messages.chooseOffset}
          </option>
          {options.map((choice) => (
            <option key={choice} value={choice}>
              {offsetLabel(choice)}
            </option>
          ))}
        </select>
      )}
    </>
  );
};
