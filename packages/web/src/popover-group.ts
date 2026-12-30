import type { StageEvent, StageNode } from "@schema-stage/core";
import { html, nothing } from "lit-html";
import type { TemplateResult } from "lit-html";
import { ref } from "lit-html/directives/ref.js";
import { styleMap } from "lit-html/directives/style-map.js";

type Group = Extract<StageNode, { type: "group" }>;
type FocusRoot = Document | ShadowRoot;

interface Session {
  trigger: HTMLButtonElement;
  root: FocusRoot;
  controller: AbortController;
  current: () => boolean;
  close: () => void;
  focused: boolean;
  restore: boolean;
}

const sessions = new WeakMap<HTMLElement, Session>();
const requested = (panel: HTMLElement) => panel.dataset.stageOpen === "true";
const native = (panel: HTMLElement) => typeof panel.showPopover === "function";

const closePanel = (panel: HTMLElement) => {
  const session = sessions.get(panel);
  const active = session?.root.activeElement;
  const restore =
    session?.restore === true &&
    ((active instanceof Node && panel.contains(active)) ||
      (session.focused &&
        (active === null || active === panel.ownerDocument.body)));
  session?.controller.abort();
  sessions.delete(panel);
  if (native(panel) && panel.matches(":popover-open")) {
    panel.hidePopover();
  }
  delete panel.dataset.inlineOpen;
  if (restore && session?.trigger.isConnected) {
    session.trigger.focus();
  }
};

const startSession = (
  panel: HTMLElement,
  trigger: HTMLButtonElement,
  current: () => boolean,
  close: () => void
) => {
  const root = panel.getRootNode();
  if (!(root instanceof Document || root instanceof ShadowRoot)) {
    return undefined;
  }
  const controller = new AbortController();
  const session: Session = {
    trigger,
    root,
    controller,
    current,
    close,
    focused: false,
    restore: true
  };
  const { signal } = controller;
  panel.ownerDocument.addEventListener(
    "click",
    (event) => {
      const path = event.composedPath();
      if (
        session.current() &&
        requested(panel) &&
        !path.includes(panel) &&
        !path.includes(trigger)
      ) {
        session.restore = false;
        session.close();
      }
    },
    { signal, capture: true }
  );
  panel.addEventListener(
    "focusin",
    () => {
      session.focused = true;
      session.restore = true;
    },
    { signal }
  );
  panel.addEventListener(
    "focusout",
    (event) => {
      if (
        event.relatedTarget instanceof Node &&
        !panel.contains(event.relatedTarget)
      ) {
        session.focused = false;
      }
    },
    { signal }
  );
  sessions.set(panel, session);
  return session;
};

const syncPanel = (
  panel: HTMLElement,
  current: () => boolean,
  close: () => void
) => {
  queueMicrotask(() => {
    if (!panel.isConnected || !current()) {
      return;
    }
    if (!requested(panel)) {
      closePanel(panel);
      return;
    }
    const trigger = panel.previousElementSibling;
    if (!(trigger instanceof HTMLButtonElement)) {
      return;
    }
    const session =
      sessions.get(panel) ?? startSession(panel, trigger, current, close);
    if (!session) {
      return;
    }
    session.current = current;
    session.close = close;
    // Existing overlays close in the first microtask before another opens.
    queueMicrotask(() => {
      if (!panel.isConnected || !current() || !requested(panel)) {
        return;
      }
      if (native(panel)) {
        if (!panel.matches(":popover-open")) {
          panel.showPopover({ source: trigger });
        }
      } else {
        panel.removeAttribute("popover");
        panel.dataset.inlineOpen = "";
      }
    });
  });
};

const panelRef = (current: () => boolean, close: () => void) => {
  let previous: HTMLElement | undefined;
  return (element?: Element) => {
    if (typeof HTMLElement !== "undefined" && element instanceof HTMLElement) {
      previous = element;
      syncPanel(element, current, close);
    } else if (previous) {
      const removed = previous;
      previous = undefined;
      queueMicrotask(() => {
        if (!removed.isConnected) {
          closePanel(removed);
        }
      });
    }
  };
};

const anchorName = (id: string) =>
  `--stage-popover-${Array.from(id, (char) => (char.codePointAt(0) ?? 0).toString(16)).join("-")}`;

export const popoverGroup = (
  node: Group,
  id: string,
  children: TemplateResult,
  current: () => boolean,
  emit: (event: StageEvent) => void
) => {
  const { popover } = node;
  if (!popover) {
    return nothing;
  }
  const panelId = `${id}:popover`;
  const title = `${id}:popover-title`;
  const description = `${id}:popover-description`;
  const anchor = anchorName(id);
  const request = (event: string) => {
    if (current()) {
      emit({ type: "action", event, source: node.id });
    }
  };
  const close = () => {
    request(popover.close.event);
  };
  const explicitClose = (event: Event) => {
    const panel =
      event.currentTarget instanceof Element
        ? (event.currentTarget.closest<HTMLElement>(".stage-popover-panel") ??
          event.currentTarget.nextElementSibling)
        : undefined;
    if (panel instanceof HTMLElement) {
      const session = sessions.get(panel);
      if (session) {
        session.restore = true;
      }
    }
    close();
  };
  const escape = (event: KeyboardEvent) => {
    if (
      popover.open &&
      event.key === "Escape" &&
      !event.repeat &&
      !event.defaultPrevented &&
      current()
    ) {
      event.preventDefault();
      event.stopPropagation();
      explicitClose(event);
    }
  };
  return html`<section class="stage-popover-group">
    <button
      type="button"
      class="stage-button stage-popover-trigger"
      aria-controls=${panelId}
      aria-expanded=${String(popover.open && current())}
      style=${styleMap({ "anchor-name": anchor })}
      @keydown=${escape}
      @click=${(event: Event) => {
        if (popover.open) {
          explicitClose(event);
        } else {
          request(popover.trigger.event);
        }
      }}
    >
      ${popover.trigger.label}
    </button>
    <section
      class="stage-popover-panel"
      popover="manual"
      id=${panelId}
      data-stage-open=${String(popover.open)}
      aria-labelledby=${title}
      aria-describedby=${node.description === undefined ? nothing : description}
      style=${styleMap({ "position-anchor": anchor })}
      ${ref(panelRef(current, close))}
      @keydown=${escape}
      @click=${(event: Event) => {
        if (!current() || !popover.open) {
          event.preventDefault();
        }
      }}
      @toggle=${(event: Event) => {
        if (event.currentTarget instanceof HTMLElement) {
          syncPanel(event.currentTarget, current, close);
        }
      }}
    >
      <header class="stage-popover-header">
        <h2 id=${title}>${node.title}</h2>
        <button type="button" class="stage-button" @click=${explicitClose}>
          ${popover.close.label}
        </button>
      </header>
      ${node.description === undefined ? nothing : html`<p id=${description}>${node.description}</p>`}
      ${children}
    </section>
  </section>`;
};
