import { getFormState, updateDraft } from "@schema-stage/core";
import type {
  StageDraft,
  StageEvent,
  StageNode,
  StageValue,
} from "@schema-stage/core";
import { useId, useState } from "react";

type Field = ReturnType<typeof getFormState>["fields"][number];

const dateInput = (value: StageValue | undefined) => {
  const instant = typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isFinite(instant)
    ? new Date(instant).toISOString().slice(0, -1)
    : "";
};

const Control = ({
  field,
  update,
  showError,
}: {
  field: Field;
  update: (value: StageValue | undefined) => void;
  showError: boolean;
}) => {
  const id = useId();
  const { property, value, required } = field;
  const date = property.type === "string" && property.format === "date-time";
  const inputProps = {
    id,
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
  } else if (property.oneOf) {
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
      <input
        {...inputProps}
        type="datetime-local"
        step="any"
        value={dateInput(value)}
        onChange={(event) => {
          const time = event.currentTarget.value;
          update(
            time ? `${time}${time.length === 16 ? ":00" : ""}Z` : undefined
          );
        }}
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
      <label htmlFor={id}>
        {property.title}
        {date && " (UTC)"}
        {required && " *"}
      </label>
      {input}
      {property.description && (
        <small id={`${id}-description`}>{property.description}</small>
      )}
      {showError && (
        <small className="stage-error" id={`${id}-error`} role="alert">
          {value === undefined || value === ""
            ? "This field is required."
            : "Enter a valid value."}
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
  const [attempted, setAttempted] = useState(false);
  const { fields, changed, event } = getFormState(draft, node.id);
  const title = useId();
  return (
    <form
      aria-labelledby={title}
      className="stage-form"
      noValidate
      onSubmit={(submission) => {
        submission.preventDefault();
        setAttempted(true);
        if (event && submission.currentTarget.checkValidity()) {
          onEvent(event);
        }
      }}
    >
      <h2 id={title}>{node.title}</h2>
      {changed && (
        <div className="stage-review" role="alert">
          The fields changed. Review them before submitting.
          <button
            type="button"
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
          showError={field.invalid && (attempted || field.value !== undefined)}
          update={(value) =>
            onChange(updateDraft(draft, { field: field.name, value }))
          }
        />
      ))}
      <button className="stage-submit" type="submit" disabled={changed}>
        {node.submit}
      </button>
    </form>
  );
};
