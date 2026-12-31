import { getFormState, updateDraft } from "@schema-stage/core";
import type { StageDraft, StageEvent, StageNode } from "@schema-stage/core";
import { html, nothing } from "lit-html";
import { repeat } from "lit-html/directives/repeat.js";

import { control, fieldError } from "./field.js";
import type { PreciseDraft } from "./field.js";
import type { stageLocale } from "./locale.js";

type FormNode = Extract<StageNode, { type: "form" }>;

export class FormState {
  attempted = false;
  failed = false;
  pending = false;
  submitFocused = false;
  preciseFields = new Map<string, PreciseDraft | null>();
}

interface FormView {
  active: Element | null;
  draft: StageDraft;
  locale: ReturnType<typeof stageLocale>;
  changeDraft: (draft: StageDraft) => void;
  emit: (event: StageEvent) => Promise<void>;
  refresh: () => void;
}

const focusInvalid = (form: HTMLFormElement) => {
  for (const input of form.querySelectorAll<HTMLElement>(
    ":enabled:is([data-invalid=true], :invalid)"
  )) {
    input.focus({ preventScroll: true });
    if (input.matches(":focus")) {
      input.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }
  }
};

const submitForm = async (
  event: Extract<StageEvent, { type: "submit" }>,
  state: FormState,
  { emit, refresh }: FormView
) => {
  state.pending = true;
  refresh();
  try {
    await emit(event);
    state.attempted = false;
  } catch {
    state.failed = true;
  } finally {
    state.pending = false;
    refresh();
  }
};

export const form = (
  node: FormNode,
  title: string,
  state: FormState,
  view: FormView
) => {
  const { active, draft, locale, changeDraft, refresh } = view;
  const { messages } = locale;
  const { fields, changed, event } = getFormState(draft, node.id);
  const locked = node.disabled === true;
  const busy = state.pending || locked;
  const submitHeld = state.pending || node.submitDisabled === true;
  const setSubmitFocus = (focused: boolean) => {
    state.submitFocused = focused;
    refresh();
  };
  return html`<form
    aria-labelledby=${title}
    class="stage-form"
    aria-busy=${busy}
    novalidate
    @reset=${(reset: Event) => {
      reset.preventDefault();
      if (node.reset !== undefined && !locked && !state.pending) {
        state.attempted = false;
        state.failed = false;
        state.preciseFields.clear();
        changeDraft(updateDraft(draft, { reset: node.id }));
      }
    }}
    @submit=${(submission: Event) => {
      submission.preventDefault();
      const target = submission.currentTarget;
      if (
        locked ||
        state.pending ||
        submitHeld ||
        changed ||
        !(target instanceof HTMLFormElement)
      ) {
        return;
      }
      state.attempted = true;
      state.failed = false;
      refresh();
      if (event && target.checkValidity()) {
        submitForm(event, state, view).catch(reportError);
      } else {
        focusInvalid(target);
      }
    }}
  >
    <h2 id=${title}>${node.title}</h2>
    ${
      changed
        ? html`<div class="stage-review" role="alert">
            ${messages.changedFields}
            <button
              type="button"
              ?disabled=${busy}
              @click=${() => {
                changeDraft(updateDraft(draft, { accept: node.id }));
              }}
            >
              ${messages.acceptChanges}
            </button>
          </div>`
        : nothing
    }
    ${repeat(
      fields,
      (field) => field.name,
      (field) => {
        const id = `${title}:field:${field.name}`;
        const error = fieldError(field, state.attempted, locale);
        return control(
          {
            field,
            id,
            describe:
              field.property.description === undefined
                ? undefined
                : `${id}-description`,
            errorId: error === null ? undefined : `${id}-error`,
            disabled: busy || field.disabled,
            locale,
            preciseDraft: state.preciseFields.get(field.name),
            setPrecise: (precise) => {
              if (precise) {
                state.preciseFields.set(field.name, null);
              } else {
                state.preciseFields.delete(field.name);
              }
              refresh();
            },
            update: (value, preciseRaw) => {
              if (preciseRaw !== undefined) {
                state.preciseFields.set(field.name, { raw: preciseRaw, value });
              }
              changeDraft(updateDraft(draft, { field: field.name, value }));
            }
          },
          error,
          active
        );
      }
    )}
    <div class="stage-actions">
      <button
        class="stage-submit"
        type="submit"
        ?disabled=${changed || locked || (!state.submitFocused && submitHeld)}
        aria-disabled=${state.submitFocused && submitHeld ? true : nothing}
        @focus=${() => {
          setSubmitFocus(true);
        }}
        @blur=${() => {
          setSubmitFocus(false);
        }}
      >
        ${node.submit}
      </button>
      ${
        node.reset === undefined
          ? nothing
          : html`
              <button class="stage-reset" type="reset" ?disabled=${busy}>
                ${node.reset}
              </button>
            `
      }
    </div>
    ${state.failed ? html`<small role="alert" class="stage-error">${messages.submissionFailed}</small>` : nothing}
  </form>`;
};
