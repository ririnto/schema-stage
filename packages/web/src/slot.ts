import { html } from "lit-html";
import { guard } from "lit-html/directives/guard.js";
import { ref } from "lit-html/directives/ref.js";

export type StageSlotMount = (
  container: HTMLElement
) => (() => void) | undefined;

export const slot = (mount: StageSlotMount) =>
  guard([mount], () => {
    let release: (() => void) | undefined;
    return html`<div
      style="display: contents"
      ${ref((container) => {
        if (container instanceof HTMLElement) {
          release = mount(container);
        } else {
          release?.();
          release = undefined;
        }
      })}
    ></div>`;
  });
