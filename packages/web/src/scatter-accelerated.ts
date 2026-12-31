import { html } from "lit-html";
import type { TemplateResult } from "lit-html";
import { ref } from "lit-html/directives/ref.js";

import { acceleratedMount } from "./accelerated-mount.js";
import type { ThreeScatter } from "./scatter-three.js";
import { scatterAxisLabel } from "./scatter.js";
import type { Observation, Scatter } from "./scatter.js";
import { topologyMessages } from "./topology-locale.js";

export interface ScatterInput {
  node: Scatter;
  groups: Observation[][];
  inspect: (group: Observation[], section: Element | null) => void;
  number: (value: number) => string;
}

export type ScatterPreview = (
  input: ScatterInput,
  native: TemplateResult,
  lang: string
) => TemplateResult;

export const createScatterPreview = (): ScatterPreview => {
  const mount = acceleratedMount<ScatterInput, ThreeScatter>(async () => {
    const { mountThreeScatter } = await import("./scatter-three.js");
    return mountThreeScatter;
  });
  return (input, native, lang) => {
    mount.update(input);
    const messages = topologyMessages(lang);
    return html`<div class="stage-scatter-accelerated" ${ref(mount.bind)}>
      <small data-stage-fallback role="status" hidden
        >${messages.accelerationUnavailable}</small
      >
      <div data-stage-native>${native}</div>
      <div class="stage-scatter-gpu stage-scatter-figure" data-stage-gpu hidden>
        <p class="stage-scatter-axis-label">
          ${scatterAxisLabel(input.node.yAxis)}
        </p>
        <div class="stage-planar-zoom">
          <button type="button" @click=${() => mount.scene?.zoom(1.25)}>
            ${messages.zoomIn}
          </button>
          <button type="button" @click=${() => mount.scene?.zoom(0.8)}>
            ${messages.zoomOut}
          </button>
          <button type="button" @click=${() => mount.scene?.reset()}>
            ${messages.resetView}
          </button>
        </div>
        <div class="stage-scatter-canvas" data-stage-canvas></div>
        <p class="stage-scatter-axis-label">
          ${scatterAxisLabel(input.node.xAxis)}
        </p>
      </div>
    </div>`;
  };
};
