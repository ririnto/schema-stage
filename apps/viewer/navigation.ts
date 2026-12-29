import type { StageView } from "./host";

export const guardHistory = (visit?: string) => {
  window.addEventListener("pagehide", (event) => {
    if (visit !== undefined && visit !== "") {
      fetch("./leave", {
        method: "POST",
        mode: "same-origin",
        redirect: "error",
        keepalive: true,
        body: visit
      }).catch(() => undefined);
    }
    if (event.persisted) {
      document.body.inert = true;
      document.body.hidden = true;
    }
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      location.reload();
    }
  });
};

export const bindReturnFocus = (stage: StageView) => {
  const targets = new Map<string, string>();
  for (const [anchor, destination] of Object.entries(stage.returnFocus ?? {})) {
    const link = stage.links?.get(destination);
    if (link) {
      targets.set(`#${anchor}`, new URL(link.href, location.origin).href);
    }
  }
  const page = location.pathname + location.search;
  const href = targets.get(location.hash);
  let active = true;
  if (href !== undefined) {
    queueMicrotask(() => {
      if (!active) {
        return;
      }
      const link = [
        ...document.querySelectorAll<HTMLAnchorElement>("main a[href]")
      ].find((entry) => entry.href === href);
      link?.focus({ preventScroll: true });
      link?.scrollIntoView({ block: "nearest" });
      history.replaceState(history.state, "", page);
    });
  }
  const remember = (event: MouseEvent) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey ||
      !(event.target instanceof Element)
    ) {
      return;
    }
    const link = event.target.closest("main a[href]");
    if (
      !(link instanceof HTMLAnchorElement) ||
      (link.target && link.target !== "_self")
    ) {
      return;
    }
    for (const [anchor, url] of targets) {
      if (link.href === url) {
        history.replaceState(history.state, "", page + anchor);
        return;
      }
    }
  };
  document.addEventListener("click", remember);
  return () => {
    active = false;
    document.removeEventListener("click", remember);
  };
};
