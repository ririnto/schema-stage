import { html } from "lit-html";
import type { TemplateResult } from "lit-html";
import { ref } from "lit-html/directives/ref.js";

import { acceleratedMount } from "./accelerated-mount.js";
import type { GraphLayout } from "./topology-geometry.js";
import type { TopologyGraphContext } from "./topology-graph.js";
import type { ThreeTopology } from "./topology-three.js";

export type AcceleratedPreview = (
  layout: GraphLayout,
  context: TopologyGraphContext,
  native: TemplateResult
) => TemplateResult;

export const createAcceleratedPreview = (): AcceleratedPreview => {
  interface Input {
    layout: GraphLayout;
    context: TopologyGraphContext;
  }
  const mount = acceleratedMount<
    Input,
    Omit<ThreeTopology, "update"> & {
      update: (input: Input) => void;
    }
  >(async () => {
    const { mountThreeTopology } = await import("./topology-three.js");
    return (surface, { layout, context }, fallback) => {
      const scene = mountThreeTopology(surface, layout, context, fallback);
      return {
        ...scene,
        update: (input) => {
          scene.update(input.layout, input.context);
        }
      };
    };
  });
  return (layout, context, native) => {
    mount.update({ layout, context });
    return html`<div class="stage-topology-accelerated" ${ref(mount.bind)}>
      <small
        class="stage-topology-fallback-status"
        data-stage-fallback
        role="status"
        hidden
        >${context.messages.accelerationUnavailable}</small
      >
      <div class="stage-topology-native" data-stage-native>${native}</div>
      <div class="stage-topology-gpu" data-stage-gpu hidden>
        <div class="stage-topology-zoom stage-planar-zoom">
          <button type="button" @click=${() => mount.scene?.zoom(1.25)}>
            ${context.messages.zoomIn}
          </button>
          <button type="button" @click=${() => mount.scene?.zoom(0.8)}>
            ${context.messages.zoomOut}
          </button>
          <button
            type="button"
            ?disabled=${context.identity === undefined}
            @click=${() => mount.scene?.focus()}
          >
            ${context.messages.focusSelection}
          </button>
          <button type="button" @click=${() => mount.scene?.reset()}>
            ${context.messages.resetView}
          </button>
        </div>
        <div class="stage-topology-canvas" data-stage-canvas></div>
      </div>
    </div>`;
  };
};
