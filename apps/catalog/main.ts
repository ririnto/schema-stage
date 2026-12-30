import { parseStageDocument } from "@schema-stage/core";
import type { StageDocument, StageEvent } from "@schema-stage/core";
import { defineSchemaStage } from "@schema-stage/web";
import type {
  GridViewState,
  GridBlockSource,
  SchemaStageOptions,
  TopologyViewChange,
  TimelineRange,
  TimelineRangeChange,
  TimelineRangePolicy
} from "@schema-stage/web";

import {
  initialShipments,
  shipmentDocument
} from "../../examples/shipments.ts";
import type { Shipment } from "../../examples/shipments.ts";
import { composedForm, formGallery, formMessages } from "./form-specimens.ts";
import { selectHeatmap } from "./heatmap.ts";
import { locale, messages } from "./locale.ts";
import { componentReference } from "./reference.ts";
import { loadSpatialSlots, spatialDocument } from "./spatial.ts";
import {
  blockShipments,
  clipboardSpecimens,
  controlledTimeline,
  controlledCompactTimeline,
  prioritizedShipments,
  savedViewShipments,
  specimens
} from "./specimens.ts";
import type { ComponentFamily } from "./specimens.ts";
import { topologySlots } from "./topology.ts";

import "@schema-stage/web/style.css";
import "@schema-stage/spatial/style.css";
import "./style.css";

const element = (id: string) => {
  const found = document.querySelector(`#${id}`);
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`Missing catalog element: ${id}`);
  }
  return found;
};

const navigation = element("components");
const title = element("page-title");
const overview = element("overview");
const gallery = element("gallery");
const specimen = element("specimen");
const inspector = element("inspector");
const preview = element("preview");
const variants = document.querySelector("select");
const stage = document.querySelector("schema-stage");
const output = document.querySelector("output");
const source = element("source");
const eventPlaceholder = element("event-placeholder");
const componentQuery =
  document.querySelector<HTMLInputElement>("#component-query");
const componentResults = element("component-results");
const reference = element("component-reference");
if (!variants || !stage || !output || !componentQuery) {
  throw new Error("The catalog needs its specimen controls.");
}

document.documentElement.lang = locale;
document.title = `Schema Stage · ${messages.catalog}`;
element("catalog-title").textContent = messages.catalog;
element("introduction").textContent = messages.intro;
element("variant-label").textContent = messages.variant;
element("component-query-label").textContent = messages.componentQuery;
element("reference-label").textContent = messages.reference;
element("source-label").textContent = messages.document;
element("event-label").textContent = messages.event;
eventPlaceholder.textContent = messages.noEvent;
navigation.setAttribute("aria-label", messages.components);
defineSchemaStage();

const createLink = (hash: string, label: string) => {
  const link = document.createElement("a");
  link.href = hash;
  link.textContent = label;
  return link;
};

navigation.append(createLink("#overview", messages.overview));
const compactNavigation = window.matchMedia("(max-width: 42rem)");
const familyGroups = new Map<
  ComponentFamily,
  {
    disclosure: HTMLDetailsElement;
    section: HTMLElement;
  }
>();
const searchItems: { item: HTMLLIElement; text: string }[] = [];
const componentFamilies: readonly ComponentFamily[] = [
  "layout",
  "actions",
  "feedback",
  "data",
  "visualization",
  "integration"
];
for (const family of componentFamilies) {
  const name = messages.families[family];
  const disclosure = document.createElement("details");
  disclosure.open = !compactNavigation.matches;
  const heading = document.createElement("summary");
  heading.textContent = name;
  const links = document.createElement("ul");
  disclosure.append(heading, links);
  navigation.append(disclosure);

  const section = document.createElement("section");
  section.className = "catalog-family";
  const sectionHeading = document.createElement("h2");
  sectionHeading.id = `family-${family}`;
  sectionHeading.textContent = name;
  section.setAttribute("aria-labelledby", sectionHeading.id);
  const cards = document.createElement("ul");
  section.append(sectionHeading, cards);
  gallery.append(section);
  familyGroups.set(family, { disclosure, section });

  for (const { id, label, variants: previews } of specimens.filter(
    (item) => item.family === family
  )) {
    const navItem = document.createElement("li");
    navItem.append(createLink(`#${id}`, label));
    links.append(navItem);
    const item = document.createElement("li");
    const link = createLink(`#${id}`, label);
    const examples = document.createElement("span");
    examples.textContent = previews.map(([variant]) => variant).join(" · ");
    const summary = document.createElement("span");
    const details = componentReference(id);
    const [, purpose] = details;
    summary.textContent = purpose;
    link.append(summary, examples);
    item.append(link);
    searchItems.push({
      item,
      text: [
        id,
        label,
        name,
        ...previews.map(([variant]) => variant),
        ...details
      ]
        .join(" ")
        .toLocaleLowerCase(locale)
    });
    cards.append(item);
  }
}

const search = () => {
  const query = componentQuery.value.trim().toLocaleLowerCase(locale);
  let count = 0;
  for (const { item, text } of searchItems) {
    item.hidden = !text.includes(query);
    if (!item.hidden) {
      count += 1;
    }
  }
  for (const { section } of familyGroups.values()) {
    section.hidden = !section.querySelector("li:not([hidden])");
  }
  componentResults.textContent = messages.componentResults(count);
};
componentQuery.addEventListener("input", search);
search();

const showReference = (id: string) => {
  const headings = [
    messages.contract,
    messages.purpose,
    messages.supported,
    messages.interaction,
    messages.host
  ];
  const details = componentReference(id);
  reference.replaceChildren(
    ...headings.flatMap((label, index) => {
      const term = document.createElement("dt");
      term.textContent = label;
      const description = document.createElement("dd");
      description.textContent = details[index];
      return [term, description];
    })
  );
};

const report = (
  event: StageEvent | TopologyViewChange | TimelineRangeChange
) => {
  element("event-label").textContent =
    "type" in event ? messages.event : messages.hostChange;
  eventPlaceholder.hidden = true;
  output.value = JSON.stringify(event, null, 2);
};

const showSpatial = async (options: SchemaStageOptions) => {
  const slots = await loadSpatialSlots(report).catch(() => ({
    documentId: spatialDocument.id,
    content: new Map([
      [
        "terrain-plot",
        (container: HTMLElement) => {
          container.textContent = messages.failedSpatial;
          return undefined;
        }
      ]
    ])
  }));
  if (stage.isConnected && stage.options === options) {
    stage.options = { ...options, slots };
  }
};

let pasteShipments: Shipment[] = initialShipments;

const shipmentWidths = new Map<string, number>();
const shipmentRows = shipmentDocument(locale).layout.flatMap((node) =>
  node.type === "table" ? node.rows : []
);
const shipmentBlocks: GridBlockSource = {
  version: "catalog-1",
  totalRows: shipmentRows.length,
  load: async ({ version, offset, limit, signal }) => {
    await Promise.resolve();
    signal.throwIfAborted();
    return {
      version,
      offset,
      rows: shipmentRows.slice(offset, offset + limit)
    };
  }
};
const timelineRanges = new Map<StageDocument, TimelineRange>([
  [
    controlledTimeline,
    { start: "2026-02-12T09:00:00Z", end: "2026-02-12T09:30:00Z" }
  ],
  [
    controlledCompactTimeline,
    { start: "2026-02-12T08:00:00Z", end: "2026-02-12T10:00:00Z" }
  ]
]);
let shipmentView: GridViewState = {
  query: "",
  sort: { column: "cartons", direction: "descending" },
  hidden: ["hub"]
};
const shipmentPins = new Map<StageDocument, Map<string, readonly string[]>>();
const shipmentOrders = new Map<StageDocument, Map<string, readonly string[]>>();

const showFormComposition = (active: boolean) => {
  inspector.querySelector("#form-composition")?.remove();
  specimen.toggleAttribute("data-form-gallery", active);
  if (!active) {
    return;
  }
  const section = document.createElement("section");
  section.id = "form-composition";
  section.setAttribute("aria-labelledby", "form-composition-title");
  const heading = document.createElement("h2");
  heading.id = "form-composition-title";
  heading.textContent = formMessages.composed;
  const description = document.createElement("p");
  description.textContent = formMessages.composedHint;
  const liveForm = document.createElement("schema-stage");
  liveForm.options = { document: composedForm, locale };
  liveForm.addEventListener("stage-event", ({ detail }) => {
    report(detail);
  });
  const schema = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = formMessages.composedSchema;
  const pre = document.createElement("pre");
  const code = document.createElement("code");
  code.textContent = JSON.stringify(composedForm, null, 2);
  pre.append(code);
  schema.append(summary, pre);
  section.append(heading, description, liveForm, schema);
  inspector.prepend(section);
};

const show = (selected: (typeof specimens)[number]) => {
  const [, document] =
    selected.variants[variants.selectedIndex] ?? selected.variants[0];
  const options: SchemaStageOptions = { document, locale };
  showFormComposition(document === formGallery);
  if (selected.id === "data-grid") {
    options.canExportGrid = (documentId, tableId) =>
      documentId === document.id && tableId === "outbound";
  }
  const topology = topologySlots(document, report);
  if (topology) {
    options.slots = topology;
  }
  element("event-label").textContent = topology
    ? messages.hostChange
    : messages.event;
  eventPlaceholder.textContent = topology
    ? messages.noHostChange
    : messages.noEvent;
  if (timelineRanges.has(document)) {
    const timelineId = document === controlledTimeline ? "harbor" : "weather";
    const policy = (): TimelineRangePolicy => ({
      documentId: document.id,
      ranges: new Map([[timelineId, timelineRanges.get(document) ?? null]]),
      onChange: (change) => {
        timelineRanges.set(document, change.range);
        stage.options = { ...stage.options, timelineRange: policy() };
        report(change);
      }
    });
    options.timelineRange = policy();
  }
  if (document === blockShipments) {
    options.gridBlocks = {
      documentId: document.id,
      tables: new Map([["outbound", shipmentBlocks]])
    };
  }
  if (document === savedViewShipments) {
    const policy = () => ({
      documentId: document.id,
      tables: new Map([["outbound", shipmentView]]),
      onChange: ({ view }: { view: GridViewState }) => {
        shipmentView = view;
        stage.options = { ...stage.options, gridView: policy() };
      }
    });
    options.gridView = policy();
  }
  if (document === prioritizedShipments) {
    options.columnSizing = {
      documentId: document.id,
      tables: new Map([["outbound", shipmentWidths]]),
      onChange: ({ columnId, width }) => {
        shipmentWidths.set(columnId, width);
        stage.options = { ...stage.options };
      }
    };
  }
  if (clipboardSpecimens.has(document)) {
    if (document.id === "shipments") {
      options.document = shipmentDocument(locale, {
        rows: pasteShipments,
        cellRange: true
      });
      options.gridPaste = {
        documentId: document.id,
        tables: new Map([["outbound", new Set(["cartons"])]]),
        onApply: ({ cells }) => {
          const byId = new Map(pasteShipments.map((row) => [row.id, row]));
          const updates = new Map<string, number>();
          for (const { rowId, columnId, text } of cells) {
            const value = Number(text);
            if (
              columnId !== "cartons" ||
              !byId.has(rowId) ||
              !/^\d+$/u.test(text) ||
              !Number.isSafeInteger(value)
            ) {
              return false;
            }
            updates.set(rowId, value);
          }
          pasteShipments = pasteShipments.map((row) => ({
            ...row,
            cartons: updates.get(row.id) ?? row.cartons
          }));
          const next = shipmentDocument(locale, {
            rows: pasteShipments,
            cellRange: true
          });
          stage.options = { ...stage.options, document: next };
          source.textContent = JSON.stringify(next, null, 2);
          return true;
        }
      };
    }
    options.canCopyGridRange = (documentId, tableId) =>
      documentId === document.id && tableId === "outbound";
  }
  if (document === prioritizedShipments || clipboardSpecimens.has(document)) {
    const tables =
      shipmentOrders.get(document) ??
      new Map<string, readonly string[]>([["outbound", []]]);
    shipmentOrders.set(document, tables);
    const pins =
      shipmentPins.get(document) ??
      new Map<string, readonly string[]>([["outbound", []]]);
    shipmentPins.set(document, pins);
    options.columnPinning = {
      documentId: document.id,
      tables: pins,
      onChange: ({ tableId, pinned }) => {
        pins.set(tableId, pinned);
        stage.options = { ...stage.options };
      }
    };
    options.columnOrdering = {
      documentId: document.id,
      tables,
      onChange: ({ tableId, order }) => {
        tables.set(tableId, order);
        stage.options = { ...stage.options };
      }
    };
  }
  if (document.id === "navigation") {
    options.links = new Map([
      [
        "guide",
        {
          href: "https://github.com/ririnto/schema-stage/blob/main/docs/contract.md"
        }
      ]
    ]);
  }
  output.value = "";
  eventPlaceholder.hidden = false;
  source.textContent = JSON.stringify(options.document, null, 2);
  stage.options = options;
  if (document === spatialDocument) {
    showSpatial(options).catch(reportError);
  }
};

const currentSpecimen = () =>
  specimens.find(({ id }) => `#${id}` === location.hash);

const navigate = () => {
  const selected = currentSpecimen();
  const active = selected?.id ?? "overview";
  title.textContent = selected?.label ?? messages.catalog;
  overview.hidden = selected !== undefined;
  specimen.hidden = selected === undefined;
  for (const link of navigation.querySelectorAll("a")) {
    if (link.hash === `#${active}`) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  }
  for (const [family, { disclosure }] of familyGroups) {
    if (compactNavigation.matches) {
      disclosure.open = selected?.family === family;
    } else if (selected?.family === family) {
      disclosure.open = true;
    }
  }
  if (selected) {
    showReference(selected.id);
    if (!stage.isConnected) {
      preview.append(stage);
    }
    variants.replaceChildren(
      ...selected.variants.map(([label]) => new Option(label))
    );
    show(selected);
  } else {
    showFormComposition(false);
    stage.remove();
  }
};

compactNavigation.addEventListener("change", ({ matches }) => {
  const activeFamily = currentSpecimen()?.family;
  for (const [family, { disclosure }] of familyGroups) {
    const focused = disclosure.contains(document.activeElement);
    disclosure.open = !matches || family === activeFamily || focused;
  }
});

variants.addEventListener("change", () => {
  const selected = currentSpecimen();
  if (selected) {
    show(selected);
  }
});
window.addEventListener("hashchange", () => {
  navigate();
  title.focus();
});
const handleModal = (detail: StageEvent) => {
  if (
    detail.type !== "action" ||
    (detail.event !== "open-details" && detail.event !== "close-details")
  ) {
    return false;
  }
  const document = parseStageDocument(stage.options.document);
  if (document.id !== "modal-group") {
    return false;
  }
  const next = {
    ...document,
    layout: document.layout.map((node) =>
      node.type === "group" && node.id === "details" && node.dialog
        ? {
            ...node,
            dialog: { ...node.dialog, open: detail.event === "open-details" }
          }
        : node
    )
  };
  stage.options = { ...stage.options, document: next };
  source.textContent = JSON.stringify(next, null, 2);
  return true;
};
const handlePopover = (detail: StageEvent) => {
  if (
    detail.type !== "action" ||
    (detail.event !== "open-popover" && detail.event !== "close-popover")
  ) {
    return false;
  }
  const document = parseStageDocument(stage.options.document);
  if (document.id !== "popover-group") {
    return false;
  }
  const next = {
    ...document,
    layout: document.layout.map((node) =>
      node.type === "group" && node.id === "popover-details" && node.popover
        ? {
            ...node,
            popover: { ...node.popover, open: detail.event === "open-popover" }
          }
        : node
    )
  };
  stage.options = { ...stage.options, document: next };
  source.textContent = JSON.stringify(next, null, 2);
  return true;
};

stage.addEventListener("stage-event", ({ detail }) => {
  report(detail);
  const heatmapUpdate = selectHeatmap(stage.options.document, detail);
  if (heatmapUpdate) {
    stage.options = { ...stage.options, document: heatmapUpdate };
    source.textContent = JSON.stringify(heatmapUpdate, null, 2);
    return;
  }
  if (handleModal(detail) || handlePopover(detail)) {
    return;
  }
  if (detail.type !== "row" || detail.event !== "inspect-shipment") {
    return;
  }
  if (!currentSpecimen()) {
    return;
  }
  const document = parseStageDocument(stage.options.document);
  if (document.id === blockShipments.id) {
    return;
  }
  const next = {
    ...document,
    layout: document.layout.map((node) =>
      node.type === "table" && node.id === detail.source
        ? {
            ...node,
            rows: node.rows.map((row) => ({
              ...row,
              actions: row.actions?.map((action) => ({
                ...action,
                pressed: row.id === detail.row
              }))
            }))
          }
        : node
    )
  };
  stage.options = { ...stage.options, document: next };
  source.textContent = JSON.stringify(next, null, 2);
});
navigate();
