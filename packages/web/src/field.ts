import type { getFormState, StageValue } from "@schema-stage/core";
import { html, nothing } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { repeat } from "lit-html/directives/repeat.js";

import { dateTime } from "./date-time.js";
import type { stageLocale } from "./locale.js";

export type Field = ReturnType<typeof getFormState>["fields"][number];

type Locale = ReturnType<typeof stageLocale>;

const textBoundsError = (
  value: string,
  { messages, number }: Locale,
  minimum?: number,
  maximum?: number
) => {
  const { length } = value.match(/./gsu) ?? [];
  if (minimum !== undefined && length < minimum) {
    return messages.tooShort(minimum, number(minimum));
  }
  if (maximum !== undefined && length > maximum) {
    return messages.tooLong(maximum, number(maximum));
  }
  return null;
};

const selectionError = (
  value: StageValue | undefined,
  minimum: number,
  { messages, number }: Locale
) => {
  const count = typeof value === "object" ? value.length : 0;
  if (count < minimum) {
    return messages.tooFewChoices(minimum, number(minimum));
  }
  return value === undefined ? messages.required : messages.staleChoices;
};

export const fieldError = (
  { disabled, invalid, property, required, value }: Field,
  attempted: boolean,
  locale: Locale
) => {
  const { messages } = locale;
  const confirmation = property.type === "boolean" && property.const === true;
  const plainText =
    property.type === "string" &&
    !("format" in property || "oneOf" in property);
  if (
    disabled ||
    !invalid ||
    (!attempted && (confirmation || plainText || value === undefined))
  ) {
    return null;
  }
  if (confirmation) {
    return messages.confirm;
  }
  if (property.type === "array") {
    return selectionError(value, property.minItems ?? 0, locale);
  }
  if (required && (value === undefined || value === "")) {
    return messages.required;
  }
  if (plainText && typeof value === "string") {
    return (
      textBoundsError(value, locale, property.minLength, property.maxLength) ??
      messages.invalidValue
    );
  }
  return messages.invalidValue;
};

export interface PreciseDraft {
  raw: string;
  value: StageValue | undefined;
}

export interface FieldView {
  field: Field;
  id: string;
  describe?: string;
  errorId?: string;
  disabled: boolean;
  locale: Locale;
  update: (value: StageValue | undefined, preciseRaw?: string) => void;
  preciseDraft: PreciseDraft | null | undefined;
  setPrecise: (precise: boolean) => void;
}

const choices = (
  property: Extract<Field["property"], { type: "array" }>,
  { field, describe, errorId, disabled, update }: FieldView,
  feedback: ReturnType<typeof html>
) => {
  const options = property.items.oneOf;
  const available = new Set(options.map((option) => option.const));
  const selected = new Set(
    typeof field.value === "object" ? field.value : undefined
  );
  return html`<fieldset
    class="stage-field"
    data-kind="array"
    ?disabled=${disabled}
    aria-describedby=${describe ?? nothing}
  >
    <legend tabindex="-1">
      ${property.title}${field.required ? html`<span> *</span>` : nothing}
    </legend>
    ${repeat(
      options,
      (option) => option.const,
      (option) =>
        html`<label>
          <input
            type="checkbox"
            .checked=${live(selected.has(option.const))}
            aria-invalid=${errorId !== undefined}
            aria-errormessage=${errorId ?? nothing}
            data-invalid=${field.invalid}
            @change=${(event: Event) => {
              if (event.currentTarget instanceof HTMLInputElement) {
                const next = [...selected].filter(
                  (choice) => available.has(choice) && choice !== option.const
                );
                update(
                  event.currentTarget.checked ? [...next, option.const] : next
                );
              }
            }}
          />
          ${option.title}
        </label>`
    )}
    ${feedback}
  </fieldset>`;
};

const textInput = (
  examples: readonly string[] | undefined,
  value: string,
  { field, id, describe, errorId, disabled, update }: FieldView,
  active: Element | null
) => {
  const suggestions = [
    ...new Set(examples?.filter((example) => example !== ""))
  ];
  const placeholder = suggestions.length === 1 ? suggestions[0] : nothing;
  const list = suggestions.length > 1 ? `${id}-examples` : undefined;
  const onInput = (event: Event) => {
    const { currentTarget } = event;
    if (
      currentTarget instanceof HTMLInputElement ||
      currentTarget instanceof HTMLTextAreaElement
    ) {
      update(currentTarget.value);
    }
  };
  if (
    field.multiline === true ||
    /[\r\n]/u.test(value) ||
    (active?.tagName === "TEXTAREA" && active.id === id)
  ) {
    return html`<textarea
      id=${id}
      placeholder=${placeholder}
      rows="3"
      ?disabled=${disabled}
      aria-required=${field.required}
      aria-invalid=${errorId !== undefined}
      aria-describedby=${describe ?? nothing}
      aria-errormessage=${errorId ?? nothing}
      data-invalid=${field.invalid}
      data-stage-ssr-value=${typeof window === "undefined" ? value : nothing}
      .value=${live(value)}
      @input=${onInput}
    ></textarea>`;
  }
  return html`<input
      id=${id}
      type="text"
      placeholder=${placeholder}
      list=${list ?? nothing}
      ?disabled=${disabled}
      aria-required=${field.required}
      aria-invalid=${errorId !== undefined}
      aria-describedby=${describe ?? nothing}
      aria-errormessage=${errorId ?? nothing}
      data-invalid=${field.invalid}
      .value=${live(value)}
      @input=${onInput}
    />${
      list === undefined
        ? nothing
        : html`<datalist id=${list}>
            ${repeat(
              suggestions,
              (example) => example,
              (example) => html`<option value=${example}>${example}</option>`
            )}
          </datalist>`
    }`;
};

const scalarInput = (view: FieldView, active: Element | null) => {
  const { field, id, describe, errorId, disabled, locale, update } = view;
  const { property, value, required } = field;
  if (property.type === "boolean") {
    return html`<input
      id=${id}
      type="checkbox"
      ?disabled=${disabled}
      aria-required=${required}
      aria-invalid=${errorId !== undefined}
      aria-describedby=${describe ?? nothing}
      aria-errormessage=${errorId ?? nothing}
      data-invalid=${field.invalid}
      .checked=${live(value === true)}
      @change=${(event: Event) => {
        if (event.currentTarget instanceof HTMLInputElement) {
          const { checked } = event.currentTarget;
          update(
            property.const === true && !required && !checked
              ? undefined
              : checked
          );
        }
      }}
    />`;
  }
  if ("oneOf" in property) {
    const oneOf: readonly { const: string | number; title: string }[] =
      property.oneOf;
    const available = oneOf.some((option) => option.const === value);
    return html`<select
      id=${id}
      ?disabled=${disabled}
      aria-required=${required}
      aria-invalid=${errorId !== undefined}
      aria-describedby=${describe ?? nothing}
      aria-errormessage=${errorId ?? nothing}
      data-invalid=${field.invalid}
      @change=${(event: Event) => {
        const { currentTarget } = event;
        if (currentTarget instanceof HTMLSelectElement) {
          const option = oneOf.find(
            (item) => String(item.const) === currentTarget.value
          );
          if (option) {
            update(option.const);
          }
        }
      }}
    >
      ${
        available
          ? nothing
          : html`<option value="" disabled hidden selected>
              ${value === undefined ? locale.messages.selectOption : locale.messages.unavailableOption}
            </option>`
      }
      ${repeat(
        oneOf,
        (option) => option.const,
        (option) => html`
          <option
            value=${String(option.const)}
            .selected=${live(option.const === value)}
          >
            ${option.title}
          </option>
        `
      )}
    </select>`;
  }
  if ("format" in property) {
    return dateTime(view);
  }
  if (property.type === "string") {
    return textInput(property.examples, String(value ?? ""), view, active);
  }
  if (property.type === "array") {
    throw new TypeError("Choice groups use a fieldset.");
  }
  return html`<input
    id=${id}
    type="number"
    step=${property.type === "integer" ? 1 : "any"}
    min=${property.minimum ?? nothing}
    max=${property.maximum ?? nothing}
    ?disabled=${disabled}
    aria-required=${required}
    aria-invalid=${errorId !== undefined}
    aria-describedby=${describe ?? nothing}
    aria-errormessage=${errorId ?? nothing}
    data-invalid=${field.invalid}
    .value=${live(Number.isFinite(value) ? String(value) : "")}
    @input=${(event: Event) => {
      if (event.currentTarget instanceof HTMLInputElement) {
        const target = event.currentTarget;
        update(
          target.value || target.validity.badInput
            ? target.valueAsNumber
            : undefined
        );
      }
    }}
  />`;
};

export const control = (
  view: FieldView,
  error: string | null,
  active: Element | null
) => {
  const { field, id, locale, describe, errorId } = view;
  const { property, required } = field;
  const feedback = html`
    ${describe === undefined ? nothing : html`<small id=${describe}>${property.description}</small>`}
    ${errorId === undefined ? nothing : html`<small class="stage-error" id=${errorId} role="alert">${error}</small>`}
  `;
  if (property.type === "array") {
    return choices(property, view, feedback);
  }
  const timeLabel =
    field.timeZone === "local"
      ? locale.messages.localTime
      : locale.messages.utcTime;
  return html`<div class="stage-field" data-kind=${property.type}>
    <label id=${`${id}-label`} for=${id}>
      ${property.title}${"format" in property ? timeLabel : nothing}
      ${required ? html`<span> *</span>` : nothing}
    </label>
    ${scalarInput(view, active)} ${feedback}
  </div>`;
};
