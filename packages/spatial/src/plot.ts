import {
  AxesHelper,
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SphereGeometry,
  Vector2,
  WebGLRenderer
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import type { SpatialPoint } from "./index.js";

const coordinates = (points: readonly SpatialPoint[]) => {
  const values = points.flatMap(({ x, y, z }) => [x, y, z]);
  const magnitude = Math.max(1, ...values.map(Math.abs));
  const scaled = points.map(({ x, y, z }) => [
    x / magnitude,
    y / magnitude,
    z / magnitude
  ]);
  const bounds = [0, 1, 2].map((axis) => {
    const positions = scaled.map((point) => point[axis]);
    return [Math.min(...positions), Math.max(...positions)];
  });
  const span = Math.max(...bounds.map(([low, high]) => high - low)) || 1;
  return scaled.map((point) =>
    point.map((value, axis) => {
      const [low, high] = bounds[axis];
      return ((value - (low + high) / 2) / span) * 2.6;
    })
  );
};

export const drawPlot = (
  viewport: HTMLElement,
  points: readonly SpatialPoint[],
  select: (index: number) => void,
  unavailable: () => void
) => {
  const canvas = viewport.ownerDocument.createElement("canvas");
  const context = canvas.getContext("webgl2", { antialias: true });
  if (!context) {
    return null;
  }

  const renderer = new WebGLRenderer({ canvas, context });
  canvas.setAttribute("aria-hidden", "true");
  viewport.append(canvas);

  const scene = new Scene();
  scene.background = new Color("#101b2b");
  const camera = new PerspectiveCamera(42, 1, 0.1, 50);
  camera.position.set(4, 3, 5);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = 2;
  controls.maxDistance = 14;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.update();

  const axes = new AxesHelper(1.55);
  const geometry = new SphereGeometry(0.115, 12, 8);
  const material = new MeshBasicMaterial();
  const markers = new InstancedMesh(geometry, material, points.length);
  const normal = new Color("#67d9e9");
  const highlighted = new Color("#ffcc77");
  for (const [index, [x, y, z]] of coordinates(points).entries()) {
    markers.setMatrixAt(index, new Matrix4().makeTranslation(x, y, z));
    markers.setColorAt(index, normal);
  }
  markers.computeBoundingSphere();
  scene.add(axes, markers);

  const render = () => {
    renderer.render(scene, camera);
  };
  controls.addEventListener("change", render);
  const resize = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (width > 0 && height > 0) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height, false);
      render();
    }
  });
  resize.observe(viewport);

  const listeners = new AbortController();
  const { signal } = listeners;
  const ray = new Raycaster();
  const pointer = new Vector2();
  let down: { id: number; x: number; y: number } | undefined;
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (event.isPrimary && event.button === 0) {
        down = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }
    },
    { signal }
  );
  canvas.addEventListener(
    "pointercancel",
    () => {
      down = undefined;
    },
    { signal }
  );
  canvas.addEventListener(
    "pointerup",
    (event) => {
      const start = down;
      down = undefined;
      if (
        start?.id !== event.pointerId ||
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5
      ) {
        return;
      }
      const bounds = canvas.getBoundingClientRect();
      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        1 - ((event.clientY - bounds.top) / bounds.height) * 2
      );
      ray.setFromCamera(pointer, camera);
      const index = ray.intersectObject(markers, false).at(0)?.instanceId;
      if (index !== undefined) {
        select(index);
      }
    },
    { signal }
  );

  let selected: number | undefined;
  const dispose = (loseContext = true) => {
    listeners.abort();
    resize.disconnect();
    controls.removeEventListener("change", render);
    controls.dispose();
    markers.dispose();
    geometry.dispose();
    material.dispose();
    axes.dispose();
    renderer.dispose();
    if (loseContext) {
      renderer.forceContextLoss();
    }
    canvas.remove();
  };
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      dispose(false);
      unavailable();
    },
    { signal }
  );

  return {
    dispose,
    zoom: (factor: number) => {
      camera.zoom = Math.min(2.5, Math.max(0.75, camera.zoom * factor));
      camera.updateProjectionMatrix();
      render();
    },
    reset: () => {
      controls.reset();
    },
    highlight: (index: number) => {
      if (selected !== undefined) {
        markers.setColorAt(selected, normal);
      }
      markers.setColorAt(index, highlighted);
      if (markers.instanceColor) {
        markers.instanceColor.needsUpdate = true;
      }
      selected = index;
      render();
    }
  };
};
