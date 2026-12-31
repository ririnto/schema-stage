import { html } from "lit-html";
import type { TemplateResult } from "lit-html";
import { ref } from "lit-html/directives/ref.js";

import type { GraphLayout } from "./topology-geometry.js";
import type { TopologyGraphContext } from "./topology-graph.js";
import type { ThreeTopology } from "./topology-three.js";

export type AcceleratedPreview = (
  layout: GraphLayout,
  context: TopologyGraphContext,
  native: TemplateResult
) => TemplateResult;

export const createAcceleratedPreview = (): AcceleratedPreview => {
  let scene: ThreeTopology | undefined;
  let showFallback: (() => void) | undefined;
  let generation = 0;
  let latest:
    | { layout: GraphLayout; context: TopologyGraphContext }
    | undefined;

  const bind = (element: Element | undefined) => {
    generation += 1;
    scene?.dispose();
    scene = undefined;
    showFallback = undefined;
    if (!(element instanceof HTMLElement)) {
      return;
    }
    const current = generation;
    const native = element.querySelector<HTMLElement>(".stage-topology-native");
    const gpu = element.querySelector<HTMLElement>(".stage-topology-gpu");
    const surface = element.querySelector<HTMLElement>(
      ".stage-topology-canvas"
    );
    const status = element.querySelector<HTMLElement>(
      ".stage-topology-fallback-status"
    );
    if (!native || !gpu || !surface || !status) {
      return;
    }

    const fallback = () => {
      if (generation === current) {
        scene?.dispose();
        scene = undefined;
        native.hidden = false;
        gpu.hidden = true;
        status.hidden = false;
      }
    };
    showFallback = fallback;

    const start = async () => {
      const { mountThreeTopology } = await import("./topology-three.js");
      if (generation !== current || !latest || !element.isConnected) {
        return;
      }
      gpu.hidden = false;
      scene = mountThreeTopology(
        surface,
        latest.layout,
        latest.context,
        fallback
      );
      native.hidden = true;
    };
    start().catch(fallback);
  };

  return (layout, context, native) => {
    latest = { layout, context };
    try {
      scene?.update(layout, context);
    } catch {
      showFallback?.();
    }
    return html`<div class="stage-topology-accelerated" ${ref(bind)}>
      <small class="stage-topology-fallback-status" role="status" hidden
        >${context.messages.accelerationUnavailable}</small
      >
      <div class="stage-topology-native">${native}</div>
      <div class="stage-topology-gpu" hidden>
        <div class="stage-topology-zoom">
          <button type="button" @click=${() => scene?.zoom(1.25)}>
            ${context.messages.zoomIn}
          </button>
          <button type="button" @click=${() => scene?.zoom(0.8)}>
            ${context.messages.zoomOut}
          </button>
          <button
            type="button"
            ?disabled=${context.identity === undefined}
            @click=${() => scene?.focus()}
          >
            ${context.messages.focusSelection}
          </button>
          <button type="button" @click=${() => scene?.reset()}>
            ${context.messages.resetView}
          </button>
        </div>
        <div class="stage-topology-canvas"></div>
      </div>
    </div>`;
  };
};
