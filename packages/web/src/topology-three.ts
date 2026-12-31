import {
  Box3,
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Path,
  PlaneGeometry,
  Raycaster,
  Scene,
  SRGBColorSpace,
  TOUCH,
  Vector2,
  Vector3,
  WebGLRenderer
} from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";

import type { GraphLayout, GraphPath } from "./topology-geometry.js";
import { nodeHeight, nodeWidth } from "./topology-geometry.js";
import { shortLabel } from "./topology-graph.js";
import type { TopologyGraphContext } from "./topology-graph.js";
import type { TopologySelectionIdentity } from "./topology-table.js";
import { visualizationDrawingBuffer } from "./visualization-buffer.js";

export interface ThreeTopology {
  update: (layout: GraphLayout, context: TopologyGraphContext) => void;
  dispose: () => void;
  zoom: (ratio: number) => void;
  reset: () => void;
  focus: () => void;
}

const colors = (host: HTMLElement) => {
  const probe = host.ownerDocument.createElement("span");
  probe.hidden = true;
  host.append(probe);
  const color = (name: string) => {
    probe.style.color = `var(--stage-${name})`;
    return getComputedStyle(probe).color;
  };
  const palette = {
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

const curve = ({ from, segments }: GraphPath) => {
  const path = new Path();
  path.moveTo(from.x, -from.y);
  for (const segment of segments) {
    if (segment.type === "line") {
      path.lineTo(segment.to.x, -segment.to.y);
    } else {
      path.bezierCurveTo(
        segment.first.x,
        -segment.first.y,
        segment.second.x,
        -segment.second.y,
        segment.to.x,
        -segment.to.y
      );
    }
  }
  return path;
};

const arrowGeometry = (path: Path) => {
  const end = path.getPoint(1);
  const direction = path.getTangent(1);
  const base = end.clone().addScaledVector(direction, -9);
  const side = new Vector2(-direction.y, direction.x).multiplyScalar(4.5);
  const left = base.clone().add(side);
  const right = base.clone().sub(side);
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(
      [end.x, end.y, 0.1, left.x, left.y, 0.1, right.x, right.y, 0.1],
      3
    )
  );
  geometry.computeVertexNormals();
  return geometry;
};

export const mountThreeTopology = (
  host: HTMLElement,
  initialLayout: GraphLayout,
  initialContext: TopologyGraphContext,
  fallback: () => void
): ThreeTopology => {
  const media = matchMedia("(forced-colors: active)");
  if (media.matches) {
    throw new Error("Forced colors use the native graph.");
  }
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  host.append(canvas);
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
  const controls = new MapControls(camera, canvas);
  controls.enableRotate = false;
  controls.screenSpacePanning = true;
  controls.touches.TWO = TOUCH.DOLLY_PAN;
  controls.zoomToCursor = true;
  controls.minZoom = 0.5;
  controls.maxZoom = 4;
  const raycaster = new Raycaster();
  raycaster.params.Line2 = { threshold: 9 };
  const events = new AbortController();
  let layout = initialLayout;
  let context = initialContext;
  let palette = colors(host);
  const size = new Vector3();
  const center = new Vector3();
  const resources: (() => void)[] = [];
  const nodes: {
    id: string;
    mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
    paint: (selected: boolean, palette: ReturnType<typeof colors>) => void;
  }[] = [];
  const edges: {
    id: string;
    kind: "configured" | "observed";
    line: Line2;
    arrow: Mesh<BufferGeometry, MeshBasicMaterial>;
  }[] = [];
  let down: Vector2 | undefined;
  let pendingFrame: number | undefined;
  const render = () => {
    if (pendingFrame !== undefined) {
      return;
    }
    pendingFrame = requestAnimationFrame(() => {
      pendingFrame = undefined;
      renderer.render(scene, camera);
    });
  };

  const clear = () => {
    scene.clear();
    for (const dispose of resources.splice(0)) {
      dispose();
    }
    nodes.length = 0;
    edges.length = 0;
  };

  const resize = () => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (width === 0 || height === 0) {
      return;
    }
    const scale = Math.max((size.x + 32) / width, (size.y + 32) / height);
    controls.maxZoom = Math.max(4, scale * 1.25);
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

  const selected = (type: TopologySelectionIdentity["type"], id: string) =>
    context.identity?.type === type && context.identity.id === id;

  const repaint = () => {
    renderer.setClearColor(palette.page, 1);
    for (const node of nodes) {
      node.paint(selected("node", node.id), palette);
    }
    const strokeWidth =
      layout.nodes.length > 24 || layout.edges.length > 48 ? 1.25 : 2.5;
    for (const edge of edges) {
      const active = selected("edge", edge.id);
      const color =
        active || edge.kind === "observed" ? palette.accent : palette.muted;
      edge.line.material.color.set(color);
      edge.line.material.linewidth = active ? 4 : strokeWidth;
      edge.arrow.material.color.set(color);
    }
    render();
  };

  const populate = () => {
    clear();
    for (const { edge, path } of layout.edges) {
      const route = curve(path);
      const points = route.getPoints(16);
      const geometry = new LineGeometry();
      geometry.setPositions(points.flatMap(({ x, y }) => [x, y, 0]));
      const material = new LineMaterial({
        dashed: edge.kind === "configured",
        dashSize: 5,
        gapSize: 4,
        linewidth: 2.5
      });
      const line = new Line2(geometry, material);
      line.computeLineDistances();
      const tip = arrowGeometry(route);
      const arrowMaterial = new MeshBasicMaterial();
      const arrow = new Mesh(tip, arrowMaterial);
      scene.add(line, arrow);
      edges.push({ id: edge.id, kind: edge.kind, line, arrow });
      resources.push(() => {
        geometry.dispose();
        material.dispose();
        tip.dispose();
        arrowMaterial.dispose();
      });
    }
    for (const { node, x, y } of layout.nodes) {
      const label = shortLabel(context.label(node.id));
      const members = `${context.number(node.members.length)} · ${context.messages.members}`;
      const bitmap = host.ownerDocument.createElement("canvas");
      bitmap.width = nodeWidth * 2;
      bitmap.height = nodeHeight * 2;
      const drawing = bitmap.getContext("2d");
      if (!drawing) {
        throw new Error("Canvas 2D text rendering is unavailable.");
      }
      drawing.scale(2, 2);
      const texture = new CanvasTexture(bitmap);
      texture.colorSpace = SRGBColorSpace;
      const geometry = new PlaneGeometry(nodeWidth, nodeHeight);
      const material = new MeshBasicMaterial({
        map: texture,
        transparent: true
      });
      const mesh = new Mesh(geometry, material);
      mesh.position.set(x, -y, 1);
      scene.add(mesh);
      let painted:
        | { active: boolean; colors: ReturnType<typeof colors> }
        | undefined;
      nodes.push({
        id: node.id,
        mesh,
        paint: (active, themeColors) => {
          if (painted?.active === active && painted.colors === themeColors) {
            return;
          }
          painted = { active, colors: themeColors };
          drawing.clearRect(0, 0, nodeWidth, nodeHeight);
          drawing.beginPath();
          drawing.roundRect(2, 2, nodeWidth - 4, nodeHeight - 4, 8);
          drawing.fillStyle = active ? themeColors.fill : themeColors.surface;
          drawing.fill();
          drawing.strokeStyle = active
            ? themeColors.accent
            : themeColors.border;
          drawing.lineWidth = active ? 3 : 1.5;
          drawing.stroke();
          drawing.textAlign = "center";
          drawing.fillStyle = themeColors.ink;
          drawing.font = "650 15px system-ui, sans-serif";
          drawing.fillText(label, nodeWidth / 2, nodeHeight / 2 - 4);
          drawing.fillStyle = themeColors.muted;
          drawing.font = "400 12px system-ui, sans-serif";
          drawing.fillText(members, nodeWidth / 2, nodeHeight / 2 + 14);
          texture.needsUpdate = true;
        }
      });
      resources.push(() => {
        geometry.dispose();
        material.dispose();
        texture.dispose();
      });
    }
    const bounds = new Box3().setFromObject(scene);
    bounds.getSize(size);
    bounds.getCenter(center);
    camera.position.set(center.x, center.y, 10);
    camera.zoom = 1;
    controls.target.set(center.x, center.y, 0);
    controls.update();
    controls.saveState();
    resize();
    repaint();
  };

  media.addEventListener("change", fallback, { signal: events.signal });
  canvas.addEventListener("webglcontextlost", fallback, {
    signal: events.signal
  });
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
      const pointer = new Vector2(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        (-(event.clientY - bounds.top) / bounds.height) * 2 + 1
      );
      raycaster.setFromCamera(pointer, camera);
      const [nodeHit] = raycaster.intersectObjects(
        nodes.map(({ mesh }) => mesh)
      );
      const node = nodes.find(({ mesh }) => mesh === nodeHit?.object);
      if (node) {
        context.change({ type: "node", id: node.id });
        return;
      }
      const [edgeHit] = raycaster.intersectObjects(
        edges.map(({ line }) => line)
      );
      const edge = edges.find(({ line }) => line === edgeHit?.object);
      if (edge) {
        context.change({ type: "edge", id: edge.id });
      }
    },
    { signal: events.signal }
  );
  controls.addEventListener("change", render);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  const theme = host.closest(".schema-stage");
  const themeObserver = new MutationObserver(() => {
    palette = colors(host);
    repaint();
  });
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
  } catch (error) {
    dispose();
    throw error;
  }

  return {
    dispose,
    zoom: (ratio) => {
      camera.zoom = Math.min(
        controls.maxZoom,
        Math.max(controls.minZoom, camera.zoom * ratio)
      );
      camera.updateProjectionMatrix();
      controls.update();
      render();
    },
    reset: () => {
      controls.reset();
    },
    focus: () => {
      const { identity } = context;
      if (!identity) {
        return;
      }
      const object =
        identity.type === "node"
          ? nodes.find(({ id }) => id === identity.id)?.mesh
          : edges.find(({ id }) => id === identity.id)?.line;
      if (!object) {
        return;
      }
      const bounds = new Box3().setFromObject(object);
      const target = bounds.getCenter(new Vector3());
      const extent = bounds.getSize(new Vector3());
      camera.zoom = Math.min(
        controls.maxZoom,
        Math.max(
          controls.minZoom,
          Math.min(
            (camera.right - camera.left) / (extent.x + 64),
            (camera.top - camera.bottom) / (extent.y + 64)
          )
        )
      );
      camera.position.set(target.x, target.y, 10);
      controls.target.set(target.x, target.y, 0);
      camera.updateProjectionMatrix();
      controls.update();
      render();
    },
    update: (next, current) => {
      context = current;
      if (next === layout) {
        repaint();
      } else {
        layout = next;
        populate();
      }
    }
  };
};
