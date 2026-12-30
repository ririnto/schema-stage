import type { StageEvent, StageNode } from "@schema-stage/core";
import { html, nothing } from "lit-html";
import type { TemplateResult } from "lit-html";
import { ref } from "lit-html/directives/ref.js";

type Group = Extract<StageNode, { type: "group" }>;
type FocusRoot = Document | ShadowRoot;
const invokers = new WeakMap<
  HTMLDialogElement,
  { root: FocusRoot; element: HTMLElement }
>();

const requested = (dialog: HTMLDialogElement) =>
  dialog.dataset.stageOpen === "true";

const rememberInvoker = (dialog: HTMLDialogElement) => {
  const root = dialog.getRootNode();
  if (
    (root instanceof Document || root instanceof ShadowRoot) &&
    root.activeElement instanceof HTMLElement &&
    !invokers.has(dialog)
  ) {
    invokers.set(dialog, { root, element: root.activeElement });
  }
};

const closeDialog = (dialog: HTMLDialogElement) => {
  if (dialog.open) {
    dialog.close();
  }
  invokers.delete(dialog);
};

const syncVisibility = (dialog: HTMLDialogElement) => {
  queueMicrotask(() => {
    if (!dialog.isConnected) {
      return;
    }
    if (!requested(dialog)) {
      closeDialog(dialog);
      return;
    }
    // Let any previously open modal close before opening its replacement.
    queueMicrotask(() => {
      if (dialog.isConnected && requested(dialog) && !dialog.open) {
        rememberInvoker(dialog);
        dialog.showModal();
      }
    });
  });
};

const restoreRemovedDialog = (dialog: HTMLDialogElement) => {
  const invoker = invokers.get(dialog);
  closeDialog(dialog);
  // Connected dialogs restore focus natively. In a detached subtree the
  // browser may instead leave focus on the document or shadow host.
  if (
    invoker?.element.isConnected === true &&
    (invoker.root.activeElement === null ||
      invoker.root.activeElement === dialog.ownerDocument.body)
  ) {
    invoker.element.focus();
  }
};

const modalRef = () => {
  let previous: HTMLDialogElement | undefined;
  return (element?: Element) => {
    if (
      element &&
      typeof HTMLDialogElement !== "undefined" &&
      element instanceof HTMLDialogElement
    ) {
      previous = element;
      syncVisibility(element);
    } else if (previous) {
      const removed = previous;
      previous = undefined;
      queueMicrotask(() => {
        if (!removed.isConnected) {
          restoreRemovedDialog(removed);
        }
      });
    }
  };
};

export const modalGroup = (
  node: Group,
  id: string,
  children: TemplateResult,
  emit: (event: StageEvent) => void
) => {
  const { dialog } = node;
  if (!dialog) {
    return nothing;
  }
  const title = `${id}:dialog-title`;
  const description = `${id}:dialog-description`;
  const close = () => {
    emit({ type: "action", event: dialog.close.event, source: node.id });
  };
  return html`<dialog
    class="stage-modal"
    data-stage-open=${String(dialog.open)}
    aria-labelledby=${title}
    aria-describedby=${node.description === undefined ? nothing : description}
    ${ref(modalRef())}
    @cancel=${(event: Event) => {
      event.preventDefault();
      close();
    }}
    @close=${(event: Event) => {
      if (
        event.currentTarget instanceof HTMLDialogElement &&
        requested(event.currentTarget)
      ) {
        syncVisibility(event.currentTarget);
      }
    }}
  >
    <header class="stage-modal-header">
      <h2 id=${title}>${node.title}</h2>
      <button type="button" class="stage-button" autofocus @click=${close}>
        ${dialog.close.label}
      </button>
    </header>
    ${node.description === undefined ? nothing : html`<p id=${description}>${node.description}</p>`}
    ${children}
  </dialog>`;
};
