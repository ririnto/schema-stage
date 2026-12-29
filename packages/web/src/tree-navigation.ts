import type { treeRows } from "./tree-rows.js";

type Tree = ReturnType<typeof treeRows>;

const rowSelector = (id: string) =>
  `tr[data-tree-row][data-row="${CSS.escape(id)}"]`;

const focusedIn = (viewport: HTMLElement) => {
  const root = viewport.getRootNode();
  return root instanceof ShadowRoot
    ? root.activeElement
    : viewport.ownerDocument.activeElement;
};

export class TreeNavigation {
  #tree?: Tree;
  #active?: string;
  #rowMode = true;
  #expanded: ReadonlySet<string> = new Set();
  #filterCollapsed: ReadonlySet<string> = new Set();
  #filter = "";
  readonly #refresh: () => void;
  readonly #reveal: (index: number) => void;

  constructor(refresh: () => void, reveal: (index: number) => void) {
    this.#refresh = refresh;
    this.#reveal = reveal;
  }

  toggles(query: string) {
    const filter = query.trim();
    if (filter !== this.#filter) {
      this.#filter = filter;
      this.#filterCollapsed = new Set();
    }
    return filter ? this.#filterCollapsed : this.#expanded;
  }

  toggle(id: string) {
    const toggles = new Set(this.toggles(this.#filter));
    if (toggles.has(id)) {
      toggles.delete(id);
    } else {
      toggles.add(id);
    }
    if (this.#filter) {
      this.#filterCollapsed = toggles;
    } else {
      this.#expanded = toggles;
    }
    this.#refresh();
  }

  update(tree?: Tree) {
    if (!tree && this.#tree) {
      this.#active = undefined;
      this.#rowMode = true;
      this.#expanded = new Set();
      this.#filterCollapsed = new Set();
    }
    this.#tree = tree;
  }

  tabStop(start: number, end: number) {
    const index =
      this.#active === undefined
        ? undefined
        : this.#tree?.indices.get(this.#active);
    return index !== undefined && index >= start && index < end
      ? this.#active
      : this.#tree?.entries[start]?.row.id;
  }

  readonly focusIn = (event: FocusEvent) => {
    if (!(event.target instanceof HTMLElement)) {
      return;
    }
    const row = event.target.closest<HTMLElement>("tr[data-tree-row]");
    const id = row?.dataset.row;
    if (id !== undefined) {
      this.#rowMode = !event.target.matches("td[data-range-column]");
      if (this.#active !== id) {
        this.#active = id;
        this.#refresh();
      }
    }
  };

  #focus(id: string, viewport: HTMLElement) {
    const index = this.#tree?.indices.get(id);
    if (index === undefined) {
      return;
    }
    this.#active = id;
    this.#reveal(index);
    this.#refresh();
    queueMicrotask(() => {
      const active = focusedIn(viewport);
      if (viewport.contains(active)) {
        viewport
          .querySelector<HTMLElement>(rowSelector(id))
          ?.focus({ preventScroll: true });
        viewport.scrollLeft = 0;
      }
    });
  }

  /** Capture the previous ancestry before rendering a replacement projection. */
  recovery(id: string) {
    const previous = this.#tree?.parents;
    return (viewport: HTMLElement) => {
      const tree = this.#tree;
      if (!tree || tree.indices.has(id)) {
        return;
      }
      const parents = tree.parents.has(id) ? tree.parents : previous;
      let parent = parents?.get(id);
      while (parent !== undefined) {
        if (tree.indices.has(parent)) {
          this.#focus(parent, viewport);
          return;
        }
        parent = parents?.get(parent);
      }
    };
  }

  readonly keyDown = (event: KeyboardEvent) => {
    const { target, currentTarget } = event;
    if (
      !(target instanceof HTMLElement) ||
      !(currentTarget instanceof HTMLElement) ||
      event.defaultPrevented ||
      event.shiftKey ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    ) {
      return;
    }
    const tree = this.#tree;
    if (!tree) {
      return;
    }
    const id = this.#navigationRow(target, currentTarget, tree);
    if (id !== undefined) {
      this.#navigate(event, currentTarget, tree, id);
    }
  };

  #navigationRow(target: HTMLElement, viewport: HTMLElement, tree: Tree) {
    if (target === viewport && this.#rowMode) {
      if (this.#active !== undefined && tree.indices.has(this.#active)) {
        return this.#active;
      }
      return tree.entries[0]?.row.id;
    }
    const row = target.closest<HTMLElement>("tr[data-tree-row]");
    return target === row || target.matches("[data-tree-toggle]")
      ? row?.dataset.row
      : undefined;
  }

  #navigate(
    event: KeyboardEvent,
    viewport: HTMLElement,
    tree: Tree,
    id: string
  ) {
    const index = tree.indices.get(id);
    if (index === undefined) {
      return;
    }
    const entry = tree.entries[index];
    const rtl = getComputedStyle(viewport).direction === "rtl";
    const expand = rtl ? "ArrowLeft" : "ArrowRight";
    const collapse = rtl ? "ArrowRight" : "ArrowLeft";
    let next: string | undefined;
    switch (event.key) {
      case expand: {
        if (entry.expanded === false) {
          this.toggle(id);
        } else if (entry.expanded === true) {
          next = tree.entries[index + 1]?.row.id;
        }
        break;
      }
      case collapse: {
        if (entry.expanded === true) {
          this.toggle(id);
        } else {
          next = entry.row.parent;
        }
        break;
      }
      case "ArrowDown": {
        next = tree.entries[index + 1]?.row.id;
        break;
      }
      case "ArrowUp": {
        next = index > 0 ? tree.entries[index - 1].row.id : undefined;
        break;
      }
      case "Home": {
        next = tree.entries[0]?.row.id;
        break;
      }
      case "End": {
        next = tree.entries.at(-1)?.row.id;
        break;
      }
      default: {
        return;
      }
    }
    event.preventDefault();
    if (next !== undefined) {
      this.#focus(next, viewport);
    }
  }
}
