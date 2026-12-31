import type { OrthographicCamera } from "three";
import { TOUCH } from "three";
import { MapControls } from "three/addons/controls/MapControls.js";

export const planarColors = (host: HTMLElement) => {
  const probe = host.ownerDocument.createElement("span");
  probe.hidden = true;
  host.append(probe);
  const color = (name: string) => {
    probe.style.color = `var(--stage-${name})`;
    return getComputedStyle(probe).color;
  };
  const palette = {
    line: color("line"),
    page: color("page"),
    surface: color("surface"),
    ink: color("ink"),
    muted: color("muted"),
    accent: color("accent"),
    border: color("control-line"),
    fill: color("fill")
  };
  probe.remove();
  return palette;
};

export const planarControls = (
  camera: OrthographicCamera,
  canvas: HTMLCanvasElement
) => {
  const controls = new MapControls(camera, canvas);
  controls.enableRotate = false;
  controls.screenSpacePanning = true;
  controls.touches.TWO = TOUCH.DOLLY_PAN;
  controls.zoomToCursor = true;
  controls.minZoom = 0.5;
  controls.maxZoom = 4;
  return controls;
};
