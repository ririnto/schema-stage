const reveal = (grid: HTMLElement, target: Element | null) => {
  if (!target) {
    return;
  }
  const cell = target.getBoundingClientRect();
  const area = grid.getBoundingClientRect();
  if (cell.right > area.right || cell.left < area.left) {
    grid.scrollBy({
      left: cell.left - area.left + (cell.width - area.width) / 2
    });
  }
};

export const observeGrids = (
  root: HTMLDivElement | null
): (() => void) | undefined => {
  if (!root) {
    return undefined;
  }
  const grids = new Map<
    HTMLElement,
    { width: number; selected: Element | null; left: number | undefined }
  >();
  const update = (grid: HTMLElement) => {
    const previous = grids.get(grid);
    const width = grid.scrollWidth > grid.clientWidth ? grid.clientWidth : 0;
    const selected = grid.querySelector<HTMLButtonElement>(
      "button[aria-pressed=true]"
    );
    if (
      previous?.width === width &&
      previous.selected === selected &&
      previous.left === selected?.offsetLeft
    ) {
      return;
    }
    grids.set(grid, { width, selected, left: selected?.offsetLeft });
    if (!width) {
      grid.removeAttribute("tabindex");
      grid.removeAttribute("aria-description");
      return;
    }
    grid.tabIndex = 0;
    grid.setAttribute(
      "aria-description",
      "Scroll horizontally for more columns."
    );
    reveal(
      grid,
      grid.matches(":focus-within")
        ? grid.querySelector("button:focus")
        : selected
    );
  };
  const resize = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      if (target instanceof HTMLElement) {
        update(target);
      }
    }
  });
  const sync = (records: MutationRecord[] = []) => {
    for (const grid of grids.keys()) {
      if (!root.contains(grid)) {
        resize.unobserve(grid);
        grids.delete(grid);
      }
    }
    for (const grid of root.querySelectorAll<HTMLElement>(".stage-grid")) {
      if (!grids.has(grid)) {
        resize.observe(grid);
        update(grid);
      } else if (records.some(({ target }) => grid.contains(target))) {
        update(grid);
      }
    }
  };
  const changes = new MutationObserver(sync);
  changes.observe(root, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: ["aria-pressed"]
  });
  sync();
  return () => {
    changes.disconnect();
    resize.disconnect();
  };
};
