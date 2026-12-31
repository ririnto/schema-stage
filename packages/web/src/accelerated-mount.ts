interface Surface<Input> {
  update: (input: Input) => void;
  dispose: () => void;
}

export const acceleratedMount = <Input, Scene extends Surface<Input>>(
  load: () => Promise<
    (host: HTMLElement, input: Input, fallback: () => void) => Scene
  >
) => {
  let scene: Scene | undefined;
  let showFallback: (() => void) | undefined;
  let generation = 0;
  let latest: Input | undefined;

  const bind = (element: Element | undefined) => {
    generation += 1;
    scene?.dispose();
    scene = undefined;
    showFallback = undefined;
    if (!(element instanceof HTMLElement)) {
      return;
    }
    const current = generation;
    const native = element.querySelector<HTMLElement>("[data-stage-native]");
    const gpu = element.querySelector<HTMLElement>("[data-stage-gpu]");
    const surface = element.querySelector<HTMLElement>("[data-stage-canvas]");
    const status = element.querySelector<HTMLElement>("[data-stage-fallback]");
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
      const mount = await load();
      if (
        generation !== current ||
        latest === undefined ||
        !element.isConnected
      ) {
        return;
      }
      gpu.hidden = false;
      scene = mount(surface, latest, fallback);
      native.hidden = true;
    };
    start().catch(fallback);
  };

  return {
    bind,
    get scene() {
      return scene;
    },
    update: (input: Input) => {
      latest = input;
      try {
        scene?.update(input);
      } catch {
        showFallback?.();
      }
    }
  };
};
