import { getFormState, updateDraft } from "@schema-stage/core";
import type {
  StageDraft,
  StageEvent,
  StageNode,
  StageValue,
} from "@schema-stage/core";
import { useId, useRef, useState } from "react";

import { DateTime } from "./date-time.js";

type Field = ReturnType<typeof getFormState>["fields"][number];

const fieldError = (field: Field) =>
  field.required && (field.value === undefined || field.value === "")
    ? "This field is required."
    : "Enter a valid value.";

const Control = ({
  field,
  update,
  showError,
  busy,
}: {
  field: Field;
  update: (value: StageValue | undefined) => void;
  showError: boolean;
  busy: boolean;
}) => {
  const id = useId();
  const { property, value, required } = field;
  const date = "format" in property;
  const inputProps = {
    id,
    disabled: busy || field.disabled,
    "aria-required": required,
    "aria-invalid": showError,
    "aria-describedby": property.description ? `${id}-description` : undefined,
    "aria-errormessage": showError ? `${id}-error` : undefined,
  };
  let input;
  if (property.type === "boolean") {
    input = (
      <input
        {...inputProps}
        type="checkbox"
        checked={value === true}
        onChange={(event) => update(event.currentTarget.checked)}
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
            {value === undefined ? "Select an option" : "Selection unavailable"}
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
      <input
        {...inputProps}
        type="text"
        value={String(value ?? "")}
        onChange={(event) => update(event.currentTarget.value)}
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
        {date && (field.timeZone === "local" ? " (local time)" : " (UTC)")}
        {required && " *"}
      </label>
      {input}
      {property.description && (
        <small id={`${id}-description`}>{property.description}</small>
      )}
      {showError && (
        <small className="stage-error" id={`${id}-error`} role="alert">
          {fieldError(field)}
        </small>
      )}
    </div>
  );
};

export const StageForm = ({
  node,
  draft,
  onChange,
  onEvent,
}: {
  node: Extract<StageNode, { type: "form" }>;
  draft: StageDraft;
  onChange: (draft: StageDraft) => void;
  onEvent: (event: StageEvent) => void;
}) => {
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = pending || Boolean(node.disabled);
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
        if (node.reset && !busy && !submitting.current) {
          setAttempted(false);
          setFailed(false);
          onChange(updateDraft(draft, { reset: node.id }));
        }
      }}
      onSubmit={async (submission) => {
        submission.preventDefault();
        if (submitting.current || busy || node.submitDisabled) {
          return;
        }
        setAttempted(true);
        setFailed(false);
        if (event && submission.currentTarget.checkValidity()) {
          submitting.current = true;
          setPending(true);
          try {
            await onEvent(event);
          } catch {
            setFailed(true);
          }
          submitting.current = false;
          setPending(false);
        }
      }}
    >
      <h2 id={title}>{node.title}</h2>
      {changed && (
        <div className="stage-review" role="alert">
          The fields changed. Review them before submitting.
          <button
            type="button"
            disabled={busy}
            onClick={() => onChange(updateDraft(draft, { accept: node.id }))}
          >
            Accept changes
          </button>
        </div>
      )}
      {fields.map((field) => (
        <Control
          key={field.name}
          field={field}
          busy={busy}
          showError={field.invalid && (attempted || field.value !== undefined)}
          update={(value) =>
            onChange(updateDraft(draft, { field: field.name, value }))
          }
        />
      ))}
      <button
        className="stage-submit"
        type="submit"
        disabled={changed || busy || node.submitDisabled}
      >
        {node.submit}
      </button>
      {node.reset && (
        <button className="stage-reset" type="reset" disabled={busy}>
          {node.reset}
        </button>
      )}
      {failed && (
        <small role="alert" className="stage-error">
          Submission failed. Try again.
        </small>
      )}
    </form>
  );
};
