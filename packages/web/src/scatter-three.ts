import {
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  MeshBasicMaterial,
  OrthographicCamera,
  RingGeometry,
  Scene,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer
} from "three";

import { planarColors, planarControls } from "./planar-visualization.js";
import type { ScatterInput } from "./scatter-accelerated.js";
import { bottom, left, right, top } from "./scatter.js";
import { visualizationDrawingBuffer } from "./visualization-buffer.js";

export interface ThreeScatter {
  update: (input: ScatterInput) => void;
  dispose: () => void;
  zoom: (ratio: number) => void;
  reset: () => void;
}

const instance = (
  mesh: InstancedMesh,
  index: number,
  x: number,
  y: number,
  radius: number,
  color: string
) => {
  const matrix = new Matrix4().makeScale(radius, radius, 1);
  matrix.setPosition(x, -y, 0);
  mesh.setMatrixAt(index, matrix);
  mesh.setColorAt(index, new Color(color));
};

const pointRadius = 5;
const markerRadius = 10;
const groupRadius = 15;
const hitRadius = 22;

export const mountThreeScatter = (
  host: HTMLElement,
  initial: ScatterInput,
  fallback: () => void
): ThreeScatter => {
  const media = matchMedia("(forced-colors: active)");
  if (media.matches) {
    throw new Error("Forced colors use the native scatter plot.");
  }
  const renderer = new WebGLRenderer({ antialias: true });
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  host.append(canvas);
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
  const controls = planarControls(camera, canvas);
  camera.position.set(240, -140, 10);
  controls.target.set(240, -140, 0);
  controls.maxZoom = 6;
  controls.update();
  controls.saveState();

  const events = new AbortController();
  let input = initial;
  let pendingFrame: number | undefined;
  let down: Vector2 | undefined;
  const resources: (() => void)[] = [];

  const render = () => {
    pendingFrame ??= requestAnimationFrame(() => {
      pendingFrame = undefined;
      renderer.render(scene, camera);
    });
  };
  const clear = () => {
    scene.clear();
    for (const dispose of resources.splice(0)) {
      dispose();
    }
  };
  const resize = () => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (width === 0 || height === 0) {
      return;
    }
    const scale = Math.max(540 / width, 340 / height);
    camera.left = (-width * scale) / 2;
    camera.right = (width * scale) / 2;
    camera.top = (height * scale) / 2;
    camera.bottom = (-height * scale) / 2;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(
      visualizationDrawingBuffer(width, height, devicePixelRatio).pixelRatio
    );
    renderer.setSize(width, height, false);
    render();
  };

  const lines = (vertices: number[], color: string) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
    const material = new LineBasicMaterial({ color });
    scene.add(new LineSegments(geometry, material));
    resources.push(() => {
      geometry.dispose();
      material.dispose();
    });
  };

  const label = (
    x: number,
    y: number,
    title: string,
    color: string,
    size: number
  ) => {
    const image = host.ownerDocument.createElement("canvas");
    const context = image.getContext("2d");
    if (!context) {
      throw new Error("Unable to draw scatter labels.");
    }
    context.font = "bold 28px system-ui";
    const width = Math.ceil(context.measureText(title).width) + 8;
    image.width = width;
    image.height = 40;
    context.font = "bold 28px system-ui";
    context.fillStyle = color;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(title, width / 2, 20);
    const texture = new CanvasTexture(image);
    texture.colorSpace = SRGBColorSpace;
    const material = new SpriteMaterial({ map: texture, transparent: true });
    const sprite = new Sprite(material);
    sprite.scale.set((size * width) / 28, (size * 40) / 28, 1);
    sprite.position.set(x, -y, 2);
    scene.add(sprite);
    resources.push(() => {
      material.dispose();
      texture.dispose();
    });
  };

  const batch = (geometry: CircleGeometry | RingGeometry, count: number) => {
    const material = new MeshBasicMaterial({ transparent: false });
    const mesh = new InstancedMesh(geometry, material, count);
    scene.add(mesh);
    resources.push(() => {
      mesh.dispose();
      geometry.dispose();
      material.dispose();
    });
    return mesh;
  };

  const populate = () => {
    clear();
    const palette = planarColors(host);
    renderer.setClearColor(palette.page, 1);
    const { node, groups, number } = input;
    const grid: number[] = [];
    for (const ratio of [0, 0.25, 0.5, 0.75, 1]) {
      const x = left + ratio * (right - left);
      const y = bottom - ratio * (bottom - top);
      grid.push(left, -y, -1, right, -y, -1, x, -top, -1, x, -bottom, -1);
      if (ratio === 0 || ratio === 1) {
        label(
          x,
          bottom + 16,
          number(
            node.xAxis.minimum +
              ratio * (node.xAxis.maximum - node.xAxis.minimum)
          ),
          palette.muted,
          12
        );
        label(
          left - 20,
          y,
          number(
            node.yAxis.minimum +
              ratio * (node.yAxis.maximum - node.yAxis.minimum)
          ),
          palette.muted,
          12
        );
      }
    }
    lines(grid, palette.line);
    lines(
      [
        left,
        -top,
        -0.5,
        left,
        -bottom,
        -0.5,
        left,
        -bottom,
        -0.5,
        right,
        -bottom,
        -0.5
      ],
      palette.border
    );

    const dots = batch(new CircleGeometry(1, 20), node.points.length);
    const rings = batch(new RingGeometry(0.85, 1, 32), groups.length);
    const active = groups.filter((group) =>
      group.some(({ point }) => point.selected === true)
    );
    const selections = batch(new RingGeometry(0.68, 1, 32), active.length);
    const overlapping = groups.filter((group) => group.length > 1);
    const centers = batch(new CircleGeometry(1, 32), overlapping.length);
    centers.position.z = 0.2;
    rings.position.z = 0.4;
    selections.position.z = 0.5;

    let index = 0;
    for (const [groupIndex, group] of groups.entries()) {
      const [first] = group;
      for (const { point, x, y } of group) {
        instance(
          dots,
          index,
          x,
          y,
          pointRadius,
          point.disabled === true ? palette.muted : palette.accent
        );
        index += 1;
      }
      const color = group.every(({ point }) => point.disabled === true)
        ? palette.muted
        : palette.accent;
      instance(
        rings,
        groupIndex,
        first.x,
        first.y,
        group.length > 1 ? groupRadius : markerRadius,
        color
      );
    }
    for (const [i, [first, ...rest]] of overlapping.entries()) {
      instance(centers, i, first.x, first.y, groupRadius - 2, palette.surface);
      label(first.x, first.y, number(rest.length + 1), palette.ink, 13);
    }
    for (const [i, group] of active.entries()) {
      const [first] = group;
      instance(
        selections,
        i,
        first.x,
        first.y,
        group.length > 1 ? groupRadius : markerRadius,
        palette.accent
      );
    }
    render();
  };

  canvas.addEventListener(
    "pointerdown",
    (event) => {
      down = new Vector2(event.clientX, event.clientY);
    },
    { signal: events.signal }
  );
  canvas.addEventListener(
    "pointercancel",
    () => {
      down = undefined;
    },
    { signal: events.signal }
  );
  canvas.addEventListener(
    "pointerup",
    (event) => {
      const start = down;
      down = undefined;
      if (
        !start ||
        start.distanceTo(new Vector2(event.clientX, event.clientY)) > 5
      ) {
        return;
      }
      const bounds = canvas.getBoundingClientRect();
      const pointer = new Vector3(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        (-(event.clientY - bounds.top) / bounds.height) * 2 + 1,
        0
      ).unproject(camera);
      const group = input.groups.find(
        ([first]) =>
          Math.hypot(first.x - pointer.x, first.y + pointer.y) <= hitRadius
      );
      if (group !== undefined) {
        input.inspect(group, host.closest("section"));
      }
    },
    { signal: events.signal }
  );
  canvas.addEventListener("webglcontextlost", fallback, {
    signal: events.signal
  });
  media.addEventListener("change", fallback, { signal: events.signal });
  controls.addEventListener("change", render);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  const theme = host.closest(".schema-stage");
  const themeObserver = new MutationObserver(populate);
  if (theme) {
    themeObserver.observe(theme, {
      attributes: true,
      attributeFilter: ["data-theme"]
    });
  }

  const dispose = () => {
    events.abort();
    if (pendingFrame !== undefined) {
      cancelAnimationFrame(pendingFrame);
    }
    observer.disconnect();
    themeObserver.disconnect();
    controls.removeEventListener("change", render);
    controls.dispose();
    clear();
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) {
      renderer.forceContextLoss();
    }
    canvas.remove();
  };
  try {
    populate();
    resize();
  } catch (error) {
    dispose();
    throw error;
  }

  return {
    dispose,
    update: (next) => {
      const changed = next.node !== input.node || next.number !== input.number;
      input = next;
      if (changed) {
        populate();
      }
    },
    reset: () => {
      controls.reset();
    },
    zoom: (ratio) => {
      camera.zoom = Math.min(
        controls.maxZoom,
        Math.max(controls.minZoom, camera.zoom * ratio)
      );
      camera.updateProjectionMatrix();
      controls.update();
      render();
    }
  };
};
