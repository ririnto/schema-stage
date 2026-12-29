import { getFormState, updateDraft } from "@schema-stage/core";
import type { StageDraft, StageNode, StageValue } from "@schema-stage/core";
import type { ChangeEvent, InputHTMLAttributes, ReactNode } from "react";
import {
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState
} from "react";

import { DateTime } from "./date-time.js";
import type { SchemaStageProps } from "./index.js";
import { StageLocale } from "./locale.js";
import type { stageLocale } from "./locale.js";

type Field = ReturnType<typeof getFormState>["fields"][number];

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

const fieldError = (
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

const fieldInputProps = (
  id: string,
  field: Field,
  error: string | null,
  busy: boolean
) => ({
  id,
  disabled: busy || field.disabled,
  "aria-required": field.required,
  "aria-invalid": error !== null,
  "aria-describedby":
    field.property.description === undefined ? undefined : `${id}-description`,
  "aria-errormessage": error === null ? undefined : `${id}-error`,
  "data-invalid": field.invalid
});

const ChoiceGroup = ({
  property,
  value,
  input,
  update,
  children
}: {
  property: Extract<Field["property"], { type: "array" }>;
  value: StageValue | undefined;
  input: ReturnType<typeof fieldInputProps>;
  update: (value: readonly string[]) => void;
  children: ReactNode;
}) => {
  const options = property.items.oneOf;
  const available = new Set(options.map((option) => option.const));
  const selected = new Set(typeof value === "object" ? value : undefined);
  const group = useRef<HTMLFieldSetElement>(null);
  const focusBeforeRemoval = useRef<Element | null>(null);
  const rememberFocusOnDetach = useCallback(
    (choice: HTMLInputElement | null) => {
      const fieldset = group.current;
      if (choice !== null || !fieldset) {
        return;
      }
      const { ownerDocument } = fieldset;
      const root = fieldset.getRootNode();
      const view = ownerDocument.defaultView;
      const active =
        view && root instanceof view.ShadowRoot
          ? root.activeElement
          : ownerDocument.activeElement;
      if (fieldset.contains(active)) {
        focusBeforeRemoval.current = active;
      }
    },
    []
  );
  useLayoutEffect(() => {
    const previous = focusBeforeRemoval.current;
    focusBeforeRemoval.current = null;
    const fieldset = group.current;
    if (!fieldset || previous?.isConnected !== false) {
      return;
    }
    const { activeElement, body } = fieldset.ownerDocument;
    if (activeElement === body) {
      const next = fieldset.querySelector<HTMLInputElement>("input:enabled");
      (next ?? fieldset.querySelector("legend"))?.focus();
    }
  });
  return (
    <fieldset
      ref={group}
      className="stage-field"
      data-kind="array"
      disabled={input.disabled}
      aria-describedby={input["aria-describedby"]}
    >
      <legend tabIndex={-1}>
        {property.title}
        {input["aria-required"] && <span> *</span>}
      </legend>
      {options.map((option) => (
        <label key={option.const}>
          <input
            ref={rememberFocusOnDetach}
            type="checkbox"
            checked={selected.has(option.const)}
            aria-invalid={input["aria-invalid"]}
            aria-errormessage={input["aria-errormessage"]}
            data-invalid={input["data-invalid"]}
            onChange={({ currentTarget: { checked } }) => {
              const next = [...selected].filter(
                (choice) => available.has(choice) && choice !== option.const
              );
              update(checked ? [...next, option.const] : next);
            }}
          />
          {option.title}
        </label>
      ))}
      {children}
    </fieldset>
  );
};

const TextInput = ({
  examples,
  input,
  multiline,
  update,
  value
}: {
  examples: readonly string[] | undefined;
  input: Pick<
    InputHTMLAttributes<HTMLInputElement>,
    | "id"
    | "disabled"
    | "aria-required"
    | "aria-invalid"
    | "aria-describedby"
    | "aria-errormessage"
  >;
  multiline: boolean | undefined;
  update: (value: string) => void;
  value: string;
}) => {
  const [textareaFocused, setTextareaFocused] = useState(false);
  const suggestions = [
    ...new Set(examples?.filter((example) => example !== ""))
  ];
  const placeholder = suggestions.length === 1 ? suggestions[0] : undefined;
  const list = suggestions.length > 1 ? `${input.id}-examples` : undefined;
  const onChange = ({
    currentTarget
  }: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    update(currentTarget.value);
  };
  return multiline === true || /[\r\n]/u.test(value) || textareaFocused ? (
    <textarea
      {...input}
      placeholder={placeholder}
      rows={3}
      value={value}
      onChange={onChange}
      onFocus={() => {
        setTextareaFocused(true);
      }}
      onBlur={() => {
        setTextareaFocused(false);
      }}
    />
  ) : (
    <>
      <input
        {...input}
        type="text"
        value={value}
        placeholder={placeholder}
        list={list}
        onChange={onChange}
      />
      {list !== undefined && (
        <datalist id={list}>
          {suggestions.map((example) => (
            <option key={example} value={example}>
              {example}
            </option>
          ))}
        </datalist>
      )}
    </>
  );
};

const Control = ({
  field,
  update,
  attempted,
  busy
}: {
  field: Field;
  update: (value: StageValue | undefined) => void;
  attempted: boolean;
  busy: boolean;
}) => {
  const id = useId();
  const { property, value, required } = field;
  const date = "format" in property;
  const locale = useContext(StageLocale);
  const { messages } = locale;
  const error = fieldError(field, attempted, locale);
  const inputProps = fieldInputProps(id, field, error, busy);
  const feedback = (
    <>
      {property.description !== undefined && (
        <small id={inputProps["aria-describedby"]}>
          {property.description}
        </small>
      )}
      {error !== null && (
        <small
          className="stage-error"
          id={inputProps["aria-errormessage"]}
          role="alert"
        >
          {error}
        </small>
      )}
    </>
  );
  if (property.type === "array") {
    return (
      <ChoiceGroup
        property={property}
        value={value}
        input={inputProps}
        update={update}
      >
        {feedback}
      </ChoiceGroup>
    );
  }
  let input;
  if (property.type === "boolean") {
    input = (
      <input
        {...inputProps}
        type="checkbox"
        checked={value === true}
        onChange={({ currentTarget: { checked } }) => {
          update(
            property.const === true && !required && !checked
              ? undefined
              : checked
          );
        }}
      />
    );
  } else if ("oneOf" in property) {
    const options = property.oneOf;
    const available = options.some((option) => option.const === value);
    input = (
      <select
        {...inputProps}
        value={available ? String(value) : ""}
        onChange={(event) => {
          const option = options.find(
            (item) => String(item.const) === event.currentTarget.value
          );
          if (option) {
            update(option.const);
          }
        }}
      >
        {!available && (
          <option value="" disabled hidden>
            {value === undefined
              ? messages.selectOption
              : messages.unavailableOption}
          </option>
        )}
        {options.map((option) => (
          <option key={option.const} value={String(option.const)}>
            {option.title}
          </option>
        ))}
      </select>
    );
  } else if (date) {
    input = (
      <DateTime
        input={inputProps}
        local={field.timeZone === "local"}
        value={typeof value === "string" ? value : ""}
        update={update}
      />
    );
  } else if (property.type === "string") {
    input = (
      <TextInput
        examples={property.examples}
        input={inputProps}
        multiline={field.multiline}
        update={update}
        value={String(value ?? "")}
      />
    );
  } else {
    input = (
      <input
        {...inputProps}
        type="number"
        step={property.type === "integer" ? 1 : "any"}
        min={property.minimum}
        max={property.maximum}
        value={Number.isFinite(value) ? String(value) : ""}
        onChange={(event) => {
          const target = event.currentTarget;
          update(
            target.value || target.validity.badInput
              ? target.valueAsNumber
              : undefined
          );
        }}
      />
    );
  }
  return (
    <div className="stage-field" data-kind={property.type}>
      <label id={`${id}-label`} htmlFor={id}>
        {property.title}
        {date &&
          (field.timeZone === "local" ? messages.localTime : messages.utcTime)}
        {required && <span> *</span>}
      </label>
      {input}
      {feedback}
    </div>
  );
};

export const StageForm = ({
  node,
  draft,
  onChange,
  onEvent
}: {
  node: Extract<StageNode, { type: "form" }>;
  draft: StageDraft;
  onChange: (draft: StageDraft) => void;
  onEvent: SchemaStageProps["onEvent"];
}) => {
  const { messages } = useContext(StageLocale);
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [submitFocused, setSubmitFocused] = useState(false);
  const busy = pending || Boolean(node.disabled);
  const submitHeld = pending || node.submitDisabled === true;
  const [attempted, setAttempted] = useState(false);
  const { fields, changed, event } = getFormState(draft, node.id);
  const title = useId();
  return (
    <form
      aria-labelledby={title}
      className="stage-form"
      aria-busy={busy}
      noValidate
      onReset={(reset) => {
        reset.preventDefault();
        if (node.reset !== undefined && !busy && !submitting.current) {
          setAttempted(false);
          setFailed(false);
          onChange(updateDraft(draft, { reset: node.id }));
        }
      }}
      onSubmit={(submission) => {
        submission.preventDefault();
        if (
          submitting.current ||
          node.disabled === true ||
          submitHeld ||
          changed
        ) {
          return;
        }
        setAttempted(true);
        setFailed(false);
        const form = submission.currentTarget;
        if (!event || !form.checkValidity()) {
          for (const control of form.querySelectorAll<HTMLElement>(
            ":enabled:is([data-invalid=true], :invalid)"
          )) {
            control.focus({ preventScroll: true });
            if (control.matches(":focus")) {
              control.scrollIntoView({ block: "nearest", inline: "nearest" });
              break;
            }
          }
          return;
        }
        submitting.current = true;
        setPending(true);
        const submit = async () => {
          try {
            await onEvent(event);
            setAttempted(false);
          } catch {
            setFailed(true);
          }
          submitting.current = false;
          setPending(false);
        };
        submit().catch(reportError);
      }}
    >
      <h2 id={title}>{node.title}</h2>
      {changed && (
        <div className="stage-review" role="alert">
          {messages.changedFields}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onChange(updateDraft(draft, { accept: node.id }));
            }}
          >
            {messages.acceptChanges}
          </button>
        </div>
      )}
      {fields.map((field) => (
        <Control
          key={field.name}
          field={field}
          busy={busy}
          attempted={attempted}
          update={(value) => {
            onChange(updateDraft(draft, { field: field.name, value }));
          }}
        />
      ))}
      <div className="stage-actions">
        <button
          className="stage-submit"
          type="submit"
          disabled={
            changed || node.disabled === true || (!submitFocused && submitHeld)
          }
          aria-disabled={submitFocused && submitHeld ? true : undefined}
          onFocus={() => {
            setSubmitFocused(true);
          }}
          onBlur={() => {
            setSubmitFocused(false);
          }}
        >
          {node.submit}
        </button>
        {node.reset !== undefined && (
          <button className="stage-reset" type="reset" disabled={busy}>
            {node.reset}
          </button>
        )}
      </div>
      {failed && (
        <small role="alert" className="stage-error">
          {messages.submissionFailed}
        </small>
      )}
    </form>
  );
};
