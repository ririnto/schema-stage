# Document and event reference

## Schema discovery

Version 1 uses two self-contained JSON Schema Draft 2020-12 files. Open the linked JSON directly, or use the CLI built from this revision to print it to standard output.

| Input to validate | Open the schema | Installed CLI |
| --- | --- | --- |
| The schema in `document.schema` | [meta-schema.json](../packages/core/meta-schema.json) | `schema-stage schema meta` |
| The entire view | [schema.json](../packages/core/schema.json) | `schema-stage schema document` |

Both file exports work offline. The stable identifiers `urn:schema-stage:v1:meta-schema` and `urn:schema-stage:v1:document` identify the contracts. They are independent of the npm package version. All `$ref` links resolve within their own file.

```js
import metaSchema from "@schema-stage/core/meta-schema.json" with { type: "json" };
import documentSchema from "@schema-stage/core/schema.json" with { type: "json" };
```

Use a Draft 2020-12 validator to check a proposed field schema against `metaSchema`. Keep the standard Draft 2020-12 URI in the proposed schema's `$schema`. This allows other validators to use the field schema to validate data. Its `additionalProperties: false` closes the data object to undeclared keys.

For a picker or editor, follow `metaSchema.$defs.Property.oneOf`. Each local reference identifies a control. A plain text property can use a single-line input or a text area. Its definition describes the allowed types, bounds, format, choices and default type. In `documentSchema.$defs.Node.oneOf`, read each branch's `properties.type.const` for the node name. Each file includes a working example derived from [controls.json](../examples/controls.json).

Use `parseStageDocument(input)` from `@schema-stage/core` or `schema-stage check` for the final check. The parser checks that references resolve, required fields exist, bounds are ordered, defaults fit their fields, and choice constants are distinct even across different labels. It also checks event declarations, IDs, conditions, and table and grid dimensions. It rejects non-JSON values and nesting deeper than 64 levels. The parser returns a typed `StageDocument` or throws a `TypeError`.

## Example

This document defines one choice and a conditional numeric field. The host receives `{ type: "submit", event: "apply", source: "filters", values: { scope: "some", count: 3 } }` when the user submits the initial form. Choosing **Everything** hides `count` and omits it from the next submission.

```json
{
  "version": 1,
  "id": "example",
  "events": ["apply"],
  "schema": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "scope": {
        "type": "string",
        "title": "Scope",
        "oneOf": [
          { "const": "some", "title": "First items" },
          { "const": "all", "title": "Everything" }
        ],
        "default": "some"
      },
      "count": { "type": "integer", "title": "Count", "minimum": 1 }
    },
    "required": ["scope", "count"]
  },
  "data": { "count": 3 },
  "layout": [
    {
      "type": "form",
      "id": "filters",
      "title": "Choose items",
      "fields": [
        { "ref": "#/properties/scope" },
        {
          "ref": "#/properties/count",
          "when": { "ref": "#/properties/scope", "const": "some" }
        }
      ],
      "submit": "Apply",
      "event": "apply"
    }
  ]
}
```

## Document

Use [the document schema](../packages/core/schema.json) for the required keys and allowed values. The parser rejects unknown keys. Keep the document `id` stable to preserve a draft or change it to start fresh.

Declare the event IDs that nodes and row actions may emit in `events`. Use an empty array for a view that sends no events. Declare properties in `schema`, set initial or read-only values in `data`, and put nodes in display order in `layout`.

IDs and property names start with an ASCII letter. The remaining characters may be ASCII letters, digits, underscores, periods, or hyphens. Property names can also contain `/` and `~` after the first letter. The maximum length is 100 characters. Object prototype names and `prototype` are reserved. Node IDs are unique across the document. Cell, row, column, and point IDs are unique within their collection.

## Properties and bindings

Use the [field meta-schema](../packages/core/meta-schema.json) to define a flat object with a nonblank title for each property. List required property names once in `required`. A property can supply a description and a default of its own type.

Choose `integer` for safe integers or `number` for finite numbers. Both use inclusive bounds. Use a plain string for text, a date-time string for an instant, or a boolean for a checkbox. The [controls example](../examples/controls.json) shows how scalar fields render.

The [notes example](../examples/notes.json) combines a multiline editor, an ordinary checkbox and a required confirmation.

Set `"multiline": true` on a field binding such as `{ "ref": "#/properties/notes", "multiline": true }`. Only plain strings accept this option. The parser and CLI reject it on choices, date-times and other types, even when the option is `false`. Enter inserts a line break in the text area. The editor keeps existing line breaks visible even if a replacement removes the option. Length limits count Unicode code points, so `🌱` and a single line feed each count as one. Users can correct overlong text without losing the excess characters.

Plain string properties can combine length rules with `allOf` and `anyOf`. Each array has at least one branch. A branch contains `minLength`, `maxLength`, or both. A value must meet the outer bounds, every `allOf` branch, and at least one `anyOf` branch when that array is present. Nested composition and other branch keywords are outside the supported field schema.

```json
{
  "type": "string",
  "title": "Specimen label",
  "description": "Use one character, or three to five characters.",
  "allOf": [{ "minLength": 1 }, { "maxLength": 5 }],
  "anyOf": [{ "maxLength": 1 }, { "minLength": 3 }]
}
```

The parser rejects reversed bounds and combinations that allow no lengths. Initial data and defaults must meet the combined rules. The form uses one text editor and checks the same rules before submitting. Describe the allowed lengths in `description` so the user can correct their input. Reordering or repeating the same effective ranges preserves the draft without another review. Replacing the ranges with a different set can require review.

Add a `pattern` string to a plain string property to check its format. Use a [JSON Schema regular expression](https://json-schema.org/draft/2020-12/json-schema-validation#name-pattern) with ECMAScript Unicode syntax. A search for `[A-Z]{2}` can match anywhere. Use anchors such as `^[A-Z]{2}$` to require a whole value. Supply the expression without slash delimiters or flags.

Initial data, defaults, and submitted values must satisfy the pattern and any length rules. Invalid syntax rejects the document. Describe the expected input in `description`. A replacement that changes the pattern requires form review. The browser evaluates the expression locally, so use patterns from trusted authors and avoid expensive backtracking.

Add an optional `examples` array of strings to suggest values for a plain string field. One nonempty example appears as a placeholder. A single-line editor offers multiple distinct examples as native suggestions. Examples stay separate from the submitted value and the validation rules.

For a required checkbox that must be checked, declare `{ "type": "boolean", "title": "I have reviewed these notes", "const": true }` and list its property name in `required`. Leave its data and default absent to require a new check. The constraint supplies no initial value. An explicit `true` in data or a default starts checked. The parser rejects `false` in either place for this constraint. An optional confirmation can be absent, and clearing it in the renderer removes its value. An ordinary required boolean still accepts an explicit `false`.

A choice list is a nonempty `oneOf` array of `{ const, title }` objects. The distinct constants match the property type. String constants and titles must contain a non-whitespace character. The array sets the display order. Single choices cannot also declare length, range, or date-time constraints. Values never undergo type coercion.

Use `type: "array"`, `uniqueItems: true`, and `items.oneOf` to render a checkbox group of string choices. See the [calendar filters example](../examples/choices.json). The property accepts a string array in `data` or `default`, and the submit event carries an array in the same order as the draft. Checking an option appends it.

An untouched optional field with no initial value is absent from the submit event. Unchecking every option leaves an explicit empty array. A required field accepts an empty array unless `minItems` is positive. Use `default: []` to start with an empty array. Array properties bind to form fields. Display and condition bindings use scalar properties.

Date-time strings include seconds and a UTC offset, for example `2025-04-10T15:30:00+02:00`. The editor shows UTC by default. Set `timeZone` on the field binding to `"local"` to use the browser's time zone, or to `"UTC"` for explicit UTC. Only date-time fields accept this option. The parser and CLI check the referenced property. See the [schedule example](../examples/schedule.json).

The local input stays blank and disabled until hydration. It shows the zone name alongside the editor. If the clock skips a time, the user must enter another time. If the clock repeats a time, the user must choose a UTC offset. An existing instant already identifies its occurrence. For example, in New York, `2026-11-01T01:30:00-05:00` selects the second occurrence of 01:30.

Submitting without editing preserves the original string, including the offset and all nine fractional digits when supplied. Edited values use the `Z` suffix and the native input's precision, at most milliseconds.

In a binding, encode one JSON Pointer token. Replace `~` with `~0` and then `/` with `~1`. For example, `style/name~1` becomes `#/properties/style~1name~01`. Keep the original key in `properties`, `required`, `data`, and submitted values. A literal slash in the token would introduce an unsupported nested path.

The binding syntax is `{ "ref": "#/properties/name" }`. It targets one declared property. Display values may be literal strings, numbers, booleans, or a binding with initial data or a default. A field binds to a property once in the entire layout. No external references, path traversal, or computed expressions are supported.

A node or form field can include `when: { ref, const }`. It is visible when the referenced value strictly equals the constant. The source must be an unconditional field or a supplied data property with a value or default. Self-dependent and chained conditional controls are rejected.

## Layout nodes

Give each node a unique `id` and a `type`. Look up the required and optional keys for that type in [`$defs.Node.oneOf`](../packages/core/schema.json). Use `when` to conditionally show a node.

Use a `group` to arrange children in order, `text` for a title, body or caption, and `metric` for a labeled value. Use a `button` for an action or a [form](#form-state-and-replacement) to collect values. For interactive examples, see [grids, charts, tables and themes](#grids-charts-tables-and-themes) and [timelines](#timelines).

Set `disclosure: { "label": "Layout options" }` on a group to make its children collapsible. The optional `initiallyOpen: true` opens the group when it mounts. The group title and description stay visible, and toggling the disclosure does not send a host event or reset nested controls. The browser keeps the open state while the group stays mounted.

### Host slots

A `slot` reserves a layout position for a component supplied by the host.

```json
{
  "type": "slot",
  "id": "practice-score",
  "fallback": "The score is available in the practice app."
}
```

A slot supports the same `when` condition as other layout nodes. The node ID identifies the content to the host and must be unique in the document. The fallback is nonblank plain text. Documents cannot supply a component, script, URL, or component props. An unregistered slot, including one in the standalone viewer, displays its fallback. See [host slots in React](../packages/react/README.md#mount-host-content) for registration and lifecycle.

### Links and status updates

```json
[
  {
    "type": "link",
    "id": "guide",
    "label": "Read the guide",
    "destination": "help"
  },
  {
    "type": "status",
    "id": "progress",
    "label": "Ready",
    "live": { "mode": "polite", "name": "Progress" }
  }
]
```

Links and live status updates require matching releases of the parser, CLI and renderer from 0.8.1 onward.

Use a nonblank label and a destination ID. The [React host](../packages/react/README.md#approve-links) maps the ID to an approved URL. The label names the [native anchor](https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-a-element). Navigation emits no Stage event. Without an approved destination the label appears as plain text.

A status is static by default. Set `live.mode` to `"polite"` for the [status role](https://www.w3.org/TR/wai-aria-1.2/#status) or `"assertive"` for an urgent [alert](https://www.w3.org/TR/wai-aria-1.2/#alert). Each role implies an atomic live region. Use `live.name` for a stable, nonblank accessible name such as “Progress”. The visible `label` carries the changing message. Keep the document and node IDs stable and update the label in place. Avoid repeating the message in another live region.

### Timelines

Use one `timeline` per set of related plots. In the [weather example](../examples/timeline.json), the air temperature reaches 0 °C at 09:00 UTC while the wind reading is missing. From a built checkout, run `node apps/cli/dist/index.js check examples/timeline.json`.

Before the first timestamp, use a status such as `{"type":"status","id":"waiting","label":"Waiting for readings"}`. Replace it with the [first reading](../examples/first-reading.json) when a measurement arrives. A single timestamp shows selectable values without a trend line. Keep the document and timeline IDs stable as more points arrive.

#### Align points and samples

Declare 1 to 2,048 points in strictly increasing UTC order with whole seconds, such as `2026-02-12T09:00:00Z`. The first and last points bound the shared axis. Spacing follows elapsed time.

Supply 1 to 8 series in display order, each with a label, a unit and 1 to 2,048 samples. Give points and series unique IDs within their collections. A series can reference each point once, in any order. For example, `{"point":"t0900","value":0}` records a measured zero. Values may be negative. Each vertical scale includes zero.

Run the parser or CLI to check time order, IDs, sample references and declared events.

#### Format a reading

Use `display` on a numeric sample to show rounded values or measurement limits without changing the plot. For example, `{"point":"t1100","value":4.126,"display":"4.13"}` shows **4.13 °C**. The wind readings **≤ 7.5 m/s** at 16:00 UTC and **7.5 m/s** at 17:00 UTC both plot at 7.5.

Visible and accessible readings use `display` when present and `value` otherwise. Leave out the unit because the renderer appends it. Validation rejects blank text, more than 64 characters and `display` on null samples. Check the text against the measurement yourself.

#### Distinguish zero, missing data and pauses

A zero stays on the line. For a missing reading, keep the point and omit the sample or set its value to `null`. For a silent series, supply one null sample at a real timestamp and omit the rest. The label and unit stay visible with **Missing** at every point.

Adjacent measurements connect regardless of elapsed time. To show a pause, set `breakBefore: true` on the later sample. In the weather example, `{"point":"t1500","value":7,"breakBefore":true}` starts a new wind segment at 15:00 UTC. Both endpoints remain selectable, the later reading shows **Resumed** and the temperature line continues.

Omit the marker for a continuous line. Only literal `true` is valid. The marked point and its immediate predecessor in time order must both have numeric values in that series. A break can precede the last reading, but cannot appear at the first point, on a missing reading or immediately after one. A later missing reading still leaves a gap.

#### Inspect and pin a reading

The cursor starts at the last instant. Hover over either plot or focus the plots and use arrow keys, Home or End to explore. Click, tap, press Enter or press Space to pin. Only pinning sends the optional `point` event. Unpin or press Escape to return to the latest time. Each timeline keeps its own selection while mounted. A replacement document can update values or reorder series at the pinned timestamp. Removing that timestamp clears the local pin. A [React host](../packages/react/README.md#control-a-timeline) can also control previews and pins by UTC timestamp without changing the document or sending events.

By default a pin locks the mouse readout, and keyboard navigation replaces the pin with a preview. Set `previewWhilePinned: true` on a timeline to keep the pin while exploring. The weather example enables this option. Pin 09:00 UTC, then hover over 15:00 UTC or use the arrow keys. **Preview** identifies the temporary reading. The solid line marks the pin, and a dashed line tracks the preview.

Leave the plot with the mouse or move keyboard focus away to end the corresponding preview. Escape dismisses a preview first. Press Escape again or choose **Unpin** to clear the pin. Click, tap, press Enter or press Space to pin another reading. Only literal `true` is accepted. Omit the field for the default behavior.

### Compact timelines

In [compact.json](../examples/compact.json), each series has a row in `series` order. The four series named in `compact.sparklines` show trends. Rainfall shares the selected instant and shows just its value and unit. Compare times across rows and heights within each row because the vertical scales differ.

List up to eight distinct series IDs from this timeline in `sparklines`. With multiple points, an empty array gives you one shared time track without trend lines. Hover, click or tap the track to explore the readings. A single observation shows values without a trend. Omit `compact` for full plots.

Move over a line or use the shared keyboard control to read all values at one instant. At 08:00 UTC the temperature is zero and humidity is missing. Pin that time, then preview 10:00 UTC to see wind measurements resume. The example enables `previewWhilePinned`. Leaving a preview restores the pin. Changing the layout adds no cursor or event type.

#### Compare with the latest readings

Replace the `compact` object in [compact.json](../examples/compact.json) with this example.

```json
{
  "sparklines": ["air", "wind", "humidity"],
  "showLatest": true
}
```

Pin 08:00 UTC to compare the pinned temperature of **0 °C** with **5.25 °C** at 12:00 UTC under **Latest**. Preview 10:00 UTC to compare another reading without changing the pin. The second value appears only when the inspected time differs from the latest time. Use `"sparklines": []` to compare values without trend lines.

Latest always means the last point in the timeline. A null or omitted sample at that point shows **Missing**, even if an earlier measurement exists. A new point advances the latest readings. Pinned and previewed readings follow their timestamps through corrections. Omit `showLatest` to display only the inspected time. The parser rejects an explicit `false`.

Keep display text and units short. Long readings can widen a comparison row as you move between points.

### Grids, charts, tables and themes

Grid cells have `id` and `label`. Each may include `annotation`, `tone`, `disabled`, and `selected`. Chart points use the same keys plus a nonnegative numeric `value`. The host supplies selection state in replacement documents. See the [matrix example](../examples/matrix.json).

To distinguish repeated grid labels, set `labelContext` to nonblank plain text. A cell with `label: "Open"`, `annotation: "10:00"` and `labelContext: "Session A"` has the accessible name “Open 10:00 Session A”. Only the label and annotation appear on screen. The column header remains a separate description. Omit `labelContext` to use the visible text alone. Chart points do not accept this key.

A grid cell can also declare `current` with one of the strings `"page"`, `"step"`, `"location"`, `"date"`, `"time"` or `"true"`. Use `"true"` for a generic current item. Omit the key on all other cells. Each grid allows at most one current cell, including disabled cells. Booleans and `"false"` are invalid.

The host supplies [the current position](https://www.w3.org/TR/wai-aria-1.2/#aria-current) in each document. The renderer adds a short line and `aria-current` to that cell. Selection controls `aria-pressed` independently. The [steps example](../examples/steps.json) selects Start while Review is current. A cell can be both selected and current. Changing the marker leaves keyboard focus and the `select` event unchanged. Chart points do not accept `current`.

A table column has `id` and `label`. A row has `id`, one `{ value, tone? }` cell per column in order, and optional `actions`. Add `event` to a cell to render its value as a button. Use a nonblank string, number, or boolean as the button text. Regular cells also accept display bindings. Set `disabled` to `true` to block the action.

Use `{ value: "Open submission 42", destination: "submission-42" }` for a link cell. Use a nonblank string for the link text and a destination ID from the [host's link map](../packages/react/README.md#approve-links). Navigation uses a native anchor and emits no Stage event. If the host does not approve the destination, the cell shows plain text. Link cells accept `tone`.

Use `{ value: "Nov 17, 10:34 AM", dateTime: "2026-11-17T10:34:08.12Z" }` for a time cell. Both values are nonblank strings. The renderer displays `value` inside a `<time>` element and copies `dateTime` to its `datetime` attribute verbatim. The host is responsible for supplying a valid HTML `datetime` value and formatting the display text. Time cells accept `tone` and reject action keys.

Use `actions` for a separate column. Each action has `event` and `label`, with optional `disabled` and `tone`. Supply `actionsLabel` when any row has a separate action. See the [filtered view](../examples/filtered.json). Both positions emit a `row` event with the table and row IDs. Use a distinct event ID for each action in the same row.

#### Operational data grids

Set `"dataGrid": true` on a `table` to display a dense, scrollable table with a sticky header and a bounded window of mounted rows. The grid uses the existing table columns, rows, bindings, and actions. The server renders the full semantic table before the browser enhances it. See the [outbound shipment specimen](../examples/shipments.ts).

Activate a column header to sort ascending, descending, then restore the host's row order. Numeric values sort numerically. Text uses the renderer locale with natural number ordering. The filter matches a literal substring of each resolved display value in every data column, including hidden ones. The **Columns** disclosure changes which data columns are shown. One data column always remains visible. Sort, filter, and visibility are local to a mounted table and emit no Stage events.

To prioritize columns in a particular view, set `dataGrid` to an object such as `{ "columns": [{ "id": "destination", "minWidth": 228 }, { "id": "cartons" }] }`. Listed column IDs appear first in the given order and must be unique and declared on the table. The remaining columns keep their declaration order. Row cells stay in declaration order in the document. `minWidth` is an optional integer from 96 to 960 CSS pixels and controls the browser layout. The action column stays last. A replacement document can update the layout without discarding the grid's filter or sort.

Tab to the named table viewport and use the browser's scrolling keys. On narrow screens the viewport scrolls horizontally so headers and cells stay aligned. Row actions retain their declared IDs, disabled state, and host-supplied pressed state. Keep the document and table IDs stable when replacing a document to retain local grid controls. Hosts control which rows and actions are available and authorize every action separately.

##### Resize columns with host-owned widths

Set `columnSizing` on the Web Component options or the React and Vue adapters. Supply the active `documentId`, a map of source table IDs to maps of column IDs and widths, and an `onChange` callback. An empty column map enables resizing for its table using the document's `minWidth` values and the grid defaults. A width is an integer from 96 to 960 CSS pixels. This layout uses fixed widths so the rendered size agrees with the requested size at different viewport widths.

Drag a separator at the edge of a header, or focus it and use Left and Right in 16-pixel steps. Home and End move to the minimum and maximum. A pointer drag previews the width and requests one change on release. Press Escape during a drag to restore the last host width. Changing the active document or sizing policy also cancels the preview. The callback receives `{ documentId, tableId, columnId, width }`. The host applies or declines the request and can save the width by ID for a later view. Resizing leaves the table's document and declared column IDs in place.

##### Reorder source columns

Set `columnOrdering` on the Web Component options or the React and Vue adapters. Supply the current `documentId`, a map from authorized table IDs to column ID arrays, and an `onChange` callback. An empty array starts with the document's order. The grid ignores unknown and repeated IDs and adds omitted columns in the document's layout order.

Open **Columns** and drag a move button to another row. You can also activate a move button and use Up, Down, Home, End, or the move buttons to preview a position. Activate the move button again or choose **Apply order** to request that order. Escape, **Cancel**, closing the disclosure, or dropping outside the list discards the preview. The marker shows where the column will land while the grid keeps the host's current order.

The callback receives one `{ documentId, tableId, order }` request with each declared column ID. The host applies or declines it and can persist the order. Hidden columns remain in this list, the hierarchy column stays first, and the separate actions column stays last. Resolved widths and selection endpoints stay bound to column IDs. Copy uses the accepted display order.

##### Pin source columns

Set `columnPinning` on the Web Component or the React and Vue adapters with `documentId`, a map from authorized table IDs to lists of pinned column IDs, and `onChange`. An empty list enables **Pin** controls in **Columns**. Each toggle requests `{ documentId, tableId, pinned }`; the host applies or declines it.

Pinned columns move to the leading side in their existing relative order. The underlying column order stays intact for unpinning. The hierarchy column stays first, hidden pins are restored when shown, and row actions stay last. When a narrow viewport cannot fit every pinned column and leave at least 96 CSS pixels for scrolling, the pins that fit stay fixed and the rest scroll.

##### Select a cell range

Set `dataGrid` to `{ "cellRange": true }` to enable one range in the browser. This option also works with `columns` and `groupBy`. The server renders the regular semantic table.

Tab to a data cell, then use arrow keys to move. Home and End move to the first or last selectable cell in that row. Ctrl+Home and Ctrl+End move to the first or last selectable cell in the grid. Hold Shift to extend from the anchor. Click or tap to start a new range, Shift-click to extend to a visible cell after scrolling, or drag across cells with a mouse or pen. Escape clears the range and keeps the current cell available for keyboard navigation. The grid announces the range dimensions and marks selected cells with both a fill and a dashed outline.

The range spans the current display order between its anchor and active cell. It includes visible data columns and expanded member rows that match the filter, including cells outside the mounted window. Column headers, group summaries, links, and actions stay outside the selection. A link or action within the rectangle leaves a gap in the selection. The announced dimensions describe the rectangle.

Sorting or reordering reprojects both endpoints by source row ID and declared column ID. If filtering, hiding a column, collapsing a group, or replacing the document removes one endpoint, the range collapses to the remaining endpoint. If both disappear, the range clears. The viewport can recover keyboard focus when a focused cell unmounts. Selection stays local to the same document and table while the option is enabled. It emits no events and does not change host-controlled actions, pressed state, permissions, or editing.

##### Copy a selected cell range

The host can supply `canCopyGridRange(documentId, tableId)` on the Web Component options or the React and Vue adapters. Return `true` for the document and table that the user is allowed to copy. The renderer checks authorization again when the user activates **Copy selection** or presses Ctrl+C or Command+C from a data cell or the grid viewport. An absent or rejecting policy leaves the control hidden. A Stage JSON document cannot grant clipboard access.

Copy uses the localized display values from the selected rectangle in current row and column order. It includes selected data cells outside the mounted window and cells on visible source tree rows. Hidden columns, filtered or collapsed rows, group summaries, and the separate actions column are excluded. An action or link inside the rectangle contributes an empty field.

The browser writes plain text with tabs between fields and line feeds between rows. Fields containing tabs, line breaks, or double quotes are enclosed in double quotes, and embedded double quotes are doubled. An empty selection leaves the clipboard untouched. When the browser API is missing or rejects the write, the renderer announces the result in the current locale. Copy does not emit a Stage event.

##### Navigate hierarchical rows

Set `dataGrid` to `{ "tree": { "column": "name" } }` using a declared column ID. Give each child row a `parent` equal to another row's ID. Rows without a parent are roots. Row IDs double as stable node IDs. Parents can appear anywhere in the source array. The parser rejects missing parents, cycles, and parent references outside a tree. The hierarchy column appears first and stays visible. Its width can be set through `columns`.

The browser renders a virtualized treegrid. Branches start collapsed. Click the disclosure button or focus the row and press Right to expand it or enter its first child. Left collapses an expanded branch or moves to its parent. Up and Down move through displayed rows, and Home and End move to the first or last. If a focused descendant disappears during a host update or collapse, focus falls back to its nearest displayed ancestor, or to the viewport if no ancestor remains. The server presents all rows in parent-before-child order.

Sorting orders siblings independently using the active column. Filtering retains matching rows and their ancestor paths, which start expanded for each new query. Branches can be collapsed within the filtered view. Clearing the search restores the unfiltered expansion state. Row and column IDs, source data and actions come from the host. A branch may carry its own values and authorized actions like any row. Expansion is local and emits no Stage event.

Enable `cellRange` on the same grid to select data cells in the current displayed hierarchy. A focused row uses the tree keys, and a focused cell uses the range keys. A branch's data cells can be selected, while its disclosure control, links, and actions stay outside selection.

The tree shows the rows supplied by the host. Use the table's existing `empty` text for an empty result and the document's status or conditional layout for host-owned loading and error states. See the [fulfilment routes specimen](../examples/shipments.ts).

##### Group rows and summarize values

Set `dataGrid` to an object with `groupBy`, for example:

```json
{
  "groupBy": {
    "column": "status",
    "summaries": [{ "type": "count" }, { "type": "sum", "column": "cartons" }]
  }
}
```

Grouping uses one declared column ID and exact resolved scalar values. Numbers, strings, booleans, blank values, and unresolved values keep their own identities. The renderer adds type and literal labels when group names would otherwise be identical. Groups appear in the order their first member matches the filter. Sorting on the grouping column reorders groups. Sorting another column reorders rows within each group.

Summaries use every matching row in the group, including collapsed and offscreen rows. Count includes every matching member. Sum includes only numeric cells. It displays “No value” when there are no numeric cells or the result is non-finite. Filtering removes groups with no matching rows. Hide and reorder columns independently of grouping.

Groups start collapsed in the browser. Activate a group button to expand or collapse it. Expansion stays with the grouping column and resolved value during same-document updates, filtering, and sorting. A group toggle emits no Stage event. Member rows keep their existing IDs and actions. Before hydration, the server renders the full table with group headings and summaries.

`groupTableRows` from `@schema-stage/core` resolves group keys and summaries for the supplied table columns, rows, grouping, and Stage draft. Pass the rows in source order after applying your filter. The renderer owns the expanded state and viewport.

##### Pivot across two columns

Set `dataGrid` to an object with `pivot`:

```json
{
  "pivot": {
    "row": "status",
    "column": "hub",
    "summary": { "type": "sum", "column": "cartons" }
  }
}
```

Use two different declared columns for the dimensions. Choose `{ "type": "count" }` to count matching source rows, or sum a declared numeric column. The pivot is read-only. Source row actions and editing belong to the source view.

The text filter matches the source cells before the pivot is computed. Dimensions use exact resolved scalar values and keep their keys when filtering or replacing data. Rows and columns appear in the order their values first occur among matching source rows. Cells with no matching rows and sums with no finite numeric total both appear as a dash, with distinct accessible text. A measured zero appears as zero. Row, column, and grand totals use the matching source rows in source order.

The pivot has a named scroll region, sticky dimension headers, and semantic row and column headers. Use the browser's scrolling keys from the viewport or tab to the page buttons when there are more than twelve pivot columns. Totals cover all matching source rows across column pages. Server rendering includes the first column page and all pivot rows.

`pivotTableRows` from `@schema-stage/core` returns stable row and column IDs, sparse cell maps keyed by column ID, and totals. Pass the filtered source rows in source order. An absent map entry means no matching rows at that intersection. A present `null` means there is no finite sum.

A standalone button and any table action accept optional `pressed` with a boolean value. The host supplies the value and updates it through a replacement document. The renderer writes `true` and `false` to [`aria-pressed`](https://www.w3.org/TR/wai-aria-1.2/#aria-pressed). Omit `pressed` to keep an ordinary action without `aria-pressed`. The renderer never changes the value itself. A disabled action remains inactive and emits no event.

The theme control uses native radios. Supply `oneOf` with one `{ const, title }` for each of `system`, `light`, and `dark` in display order. The saved mode takes precedence over the schema default. Without either, the renderer follows the operating system. A choice is stored under `schema-stage-theme` in local storage. When storage is unavailable the mounted view retains the choice. Appearance changes preserve the draft and emit no host event.

## Events

`SchemaStage` takes `document: unknown` and an `onEvent` handler that receives a `StageEvent`. The handler can be synchronous or return a `Promise<void>`. Every event carries the declared `event` ID and the emitting node's `source` ID. Narrow the union by `type`.

| Type     | Additional payload                                 |
| -------- | -------------------------------------------------- |
| `select` | `cell`, the grid cell ID                           |
| `point`  | `point`, the chart or timeline point ID            |
| `row`    | `row`, the table row ID                            |
| `action` | No extra fields                                    |
| `submit` | `values`, the active fields of the submitting form |

The host maps these IDs to allowed operations. Check authorization in the host and on the server. Documents cannot supply requests, URLs to open, HTML, executable code, or credentials. Text renders literally. Keep secrets and opaque state outside the document. Rendering, typing, changing a theme, and submitting an invalid form do not call `onEvent`.

## Controlled drafts

Omit both draft props to let `SchemaStage` own edits. To control the form, pass `draft: StageDraft` and `onDraftChange: (next: StageDraft) => void` together. Keep the same mode while mounted. TypeScript rejects incomplete pairs. JavaScript callers see an inert alert for a missing partner.

Start with `createDraft(parseStageDocument(input))`. Use the [controlled example](../packages/react/README.md#control-a-draft) to store the next draft synchronously. Each user edit, declared reset or explicit review acceptance calls `onDraftChange`. Ignoring the next draft keeps the supplied value. Rendering, receiving new props and submitting do not call this callback. Draft changes never trigger `onEvent`.

Use `updateDraft(current, { field: "category", value: "question" })` to replace one editable value. Pass `undefined` to clear it. Both operations mark that field edited and preserve other edits. Reset restores initial values instead. Host controls outside the renderer must honor pending submissions themselves.

The renderer validates `document` and reconciles the supplied draft against it before displaying fields or constructing events. It never writes the result back during render. When replacing a document, store `reconcileDraft(current, parseStageDocument(input))` in the host too, so subsequent edits and document changes start from the current definition. While the same draft object is supplied, reconciliation follows each replacement in order. Switching document IDs and back cannot revive an edit from the first document. A new draft object starts a new reconciliation from the supplied state. Treat drafts as immutable state made with the core functions. Keep them out of the JSON document.

## Form state and replacement

Initial data takes precedence over defaults. Missing values are allowed while editing. A required active field needs a value at submission. Empty required text blocks submission. Zero and `false` are valid. Hidden fields stay in the draft and are excluded from the event.

Set a field's `disabled` flag to prevent editing and exclude it from required checks and submitted values. On the form, `disabled` locks all controls and `submitDisabled` blocks only submission. Both default to false.

For a `submit` event, return the save promise from `onEvent`. The form blocks edits, resets and duplicate submissions until the promise settles. If the handler throws or the promise rejects, the form shows a generic error and allows retry. For other event types, the renderer does not await the handler. Handle failures in the host.

When a submission fails validation, the form focuses the first enabled invalid control in display order and brings it into view. Editing a field or receiving a new draft does not move focus. A successful submission clears the previous validation attempt so a fresh draft can start with empty required fields.

If the submit button has focus when a submission starts or `submitDisabled` becomes true, it keeps focus and reports `aria-disabled="true"`. The form ignores further submissions until both holds end. Moving focus away leaves the button natively disabled for the rest of the hold. The renderer never moves focus back. Disabling the whole form or requiring review disables the button natively.

Set `reset` to a nonblank button label to let the user restore every field in that form, including hidden fields, from the latest data or defaults. Reset emits no event and keeps any pending review. In core, use `updateDraft(draft, { reset: formId })`. Edits to unknown, hidden, disabled or unbound fields and undeclared resets throw a `TypeError`.

Supply a new immutable document when the backend responds. With the same document ID, edits and cleared values stay with the same form ID and property name. Unedited fields refresh from the new data or defaults. If a selection disappears, the user must choose an available option or explicitly reset the form. Changes to labels, choice order, or field order preserve valid state. Read-only properties refresh. An unsupported value blocks submission until corrected. The renderer never chooses a fallback option for it.

Adding or removing a field, changing which fields are active through replacement data, or changing the event ID requires explicit review of that form. Review also applies when a field, form or ancestor condition changes, even if the form remains visible. Moving the same form conditions between ancestors does not require review. Review also applies when initial values, required status, field availability, time zone, multiline mode, type, confirmation constraint or bounds change. A change to the available choices requires review when the selection remains valid. A new field can display its initial data or default during review. Accepting changes only enables a later valid submission. Change the document ID to reset the draft.

When an ordinary checkbox becomes a confirmation or an optional confirmation becomes required, the new definition supplies its initial value. An earlier edit cannot confirm the new requirement. Accepting a review leaves a missing confirmation unchecked.

The same state operations are available without React. Pass a validated document to `createDraft(document)`. Use `updateDraft(draft, { field, value })` for edits and `reconcileDraft(draft, replacement)` for new documents. Each returns the next draft. Inspect `getFormState(draft, formId)` for fields, the `changed` flag, and the optional submit `event`. After a user reviews changed fields, call `updateDraft(draft, { accept: formId })`. Use `resolveValue` and `matchesCondition` for display bindings and visibility.

### Grid paste

A source grid with cell-range navigation may accept native plain-text paste when the host supplies the `gridPaste` option for its document ID and table ID, with a set of allowed destination column IDs. The renderer previews literal text addressed to the focused cell in the visible leaf-row and column projection (including its current sort, filter, grouping, and column order). Rectangles must contain at most 1,000 cells and 65,536 UTF-16 code units; quoted TSV fields and CRLF are supported, malformed or nonrectangular input is rejected, and text is not evaluated as formulas. A separate trusted apply gesture dispatches one `GridPasteBatch` with document, table, row, and column identifiers after authority and projection are rechecked. The callback returns true only if the host validates all values and authorization and applies the entire batch atomically; false or a thrown error is reported as rejected. The renderer never changes the source rows. Cancel, document changes, or projection changes discard pending previews. React and Vue adapters expose the same option.

### Flat source grid pagination

Set `dataGrid` to an object with `pageSize` from 1 to 250 to page a flat source grid after filtering and sorting. Optional `columns` and `cellRange: true` remain available. The renderer keeps the existing unpaginated virtual scrolling as the default. Page navigation preserves source row IDs and absolute accessible row positions in the current filtered and sorted result. Only the current page participates in keyboard range selection, copy, or paste; page changes invalidate previous-page targets. Filtering, sorting, or changing the page size returns to the first page. Document replacement clamps the page to the new result bounds. Page size cannot be combined with a hierarchical, grouped, or pivot view.

### Progress

Use a `progress` node with a plain `label` and optional `annotation` to convey task completion. Set a finite numeric `value` from 0 to 100, or omit it when the completion percentage is unknown. A value of zero is a determinate reading, not an unknown state. The renderer uses native accessible progress semantics and locale-formatted percentage text, and an optional semantic tone provides visual emphasis. Keep the label and node ID stable as the host updates the document. Progress is non-interactive and emits no events; use a separate status or alert node if users need a completion announcement.

### Host-controlled modal groups

A `group` may include a `dialog` object containing `open` (boolean) and `close` (an object with plain `label` and declared `event` ID). Give the group a `title` for the accessible name and, if useful, a `description`. The modal cannot also be a disclosure, cannot contain another modal group, and only one modal group in a document may be declared open. Its children retain the same schema and layout contract as other groups.

The host owns the open state. A visible close button or native platform dismissal (such as Escape) emits one action event using the group ID as its source; neither action accepts the close on its own. To accept, replace the document with `open: false`. The host may reject the request and report a reason through the existing status or description. The renderer opens the native dialog only in the connected browser and keeps server markup closed. Native modal focus containment and return apply; removal of an open modal restores the surviving invoker when possible.

### Host-controlled flat grid views

Pass `gridView` on the Web Component, React or Vue component options to restore accepted search, sort and column visibility for flat source grids. Supply the current `documentId`, a map from authorized table IDs to `GridViewState` values and an `onChange` callback. Each value carries a search `query`, optional `sort: { column, direction }` using a declared column ID, and a `hidden` array of declared column IDs. Use immutable replacements for these values. Unknown and duplicate hidden IDs are discarded, at least one declared column stays visible, and a sort pointing to an absent or hidden column is discarded. The renderer emits a single `GridViewChange` request containing the document ID, table ID and normalized next view. To accept a change, supply the new view in the options. A declined request leaves the accepted view and page unchanged and restores native controls to that view. Accepted search or sort resets pagination and scroll; visibility changes preserve row identity. Absent policies retain ordinary local controls; removing a policy clears its accepted view rather than leaking it into local state. This option does not control tree, grouped or pivot grids; widths, ordering and pinning keep their existing host options. Persist, authorize and version saved views in the host's own storage; the renderer neither writes storage nor changes source data.

### Topology projection and accessible relationships

Use `projectTopology(data, depth)` from `@schema-stage/core` to derive an explicit hierarchy depth from host-supplied directed topology data. Every node has a stable ID and label with an optional parent node ID. Each directed connection has a unique ID, source and target node IDs, and kind (`configured` or `observed`). Duplicate IDs, missing parents or endpoints, cycles and invalid depths are rejected. Depth zero shows root representatives; larger depths retain the visible ancestors and reveal their descendants. Each original node belongs to exactly one visible representative; directed connections aggregate by representative source, target and kind. Connection keys remain stable under input reordering, and the projection lists original member IDs, including internal connections whose endpoints collapse into the same group. The member count is a count of declared identities, not a measured traffic rate. Supply trustworthy time-windowed metrics separately in the host; the projection neither invents measurements nor combines configured routes with observed traffic.

Use `topologyTable(options)` from `@schema-stage/web` as a trusted host slot. Register its mount under the matching Stage document and slot IDs. Pass `state: { status: "ready", data }`, `{ status: "loading" }` or `{ status: "error" }`, a title, and optional locale, message overrides, initial depth and selection. An empty ready graph has its own empty state. The native depth controls and node/connection buttons are keyboard operable. A selected stable identity remains selected across levels where it exists; an aggregate connection that disappears clears selection. The optional `onChange` callback receives the current depth and selected original member evidence or null. Pass the accepted depth and selection when mounting a replacement snapshot if the host wants to restore them. The host supplies only authorized relationships and interprets selections, traffic readings and business actions. The table provides an accessible equivalent for future graph renderers without selecting an accelerated planar backend or affecting the existing Three.js spatial prototype.

### Host-controlled timeline intervals

Supply `timelineRange` on the Web Component, React or Vue options with the current document ID, a map from authorized timeline IDs to accepted `TimelineRange` values, and an `onChange` callback. A range is `{ start, end }` with exact canonical UTC timestamp strings from this timeline's declared sample points, or null to enable selection without an interval. The renderer displays native keyboard and pointer endpoint controls and an elapsed-time highlight at the accepted endpoints. A single sample may be selected; reversed or missing endpoints show an unavailable state instead of an approximate or hidden interval. The callback receives the current document and timeline IDs and a requested range, or null to clear it. The host accepts changes by replacing the options; declining leaves the existing interval and highlight intact and restores native controls. The reading cursor, pin and Stage point event remain independent. Consumers own persistence, playback, authorization and the domain interpretation of an interval. Omit the policy to retain ordinary timeline behavior.

### Host-loaded source grid blocks

For a flat source grid with explicit `pageSize` and empty inline `rows`, a browser host can pass `gridBlocks` with the current document ID and a map from authorized table IDs to `GridBlockSource` objects. A source has a nonempty `version`, authoritative nonnegative safe-integer `totalRows` (less than the maximum safe integer), and an async `load` function. The renderer requests `{ documentId, tableId, version, offset, limit, signal }`; the callback returns `{ version, offset, rows }` for exactly that complete block. Use immutable source objects and replace them when the underlying view, count, data or authority changes. Keep the same source object while its snapshot remains valid. Use a new version when host-side filters, sort, time window or data change.

The renderer owns one current block, never prefetches or invents rows, cancels the old request on page or snapshot changes and clamps the requested page to the new total. Removing a policy, replacing the document, leaving the table or disconnecting aborts the old request. A delayed, superseded or wrong-version response cannot replace the current block. Wrong offsets, incomplete blocks, duplicate row IDs and invalid row data or undeclared actions are rejected through the Stage document parser. The table shows loading, error/retry, empty and loaded states, absolute accessible row positions and host-supplied row identities. Source row actions are only available from the current validated block and remain host-authorized. Local search, sort, cell-range selection, copy and paste are disabled in block mode because they would otherwise operate on a partial source; the local `gridView` policy is not applied. Local column visibility and the existing width, order and pin policies may still be used. The host owns remote filtering, ordering, global row identity, authorization, mutations and export. This browser policy is not applied during server prerender.

### Local XLSX export

Set the browser `canExportGrid(documentId, tableId)` option to return `true` for each authorized local flat data grid. The export button names the full number of matching rows, not the viewport, selected cells or current source page. It uses the accepted filter, sort and visible column order, including pinning; it excludes the separate row-action column and never exports link destinations or action metadata. The values are the current rendered draft's resolved primitives, without localized number formatting. Numbers and booleans are spreadsheet values; strings are explicit text cells (not formulas, hyperlinks or inferred numbers). Empty text and missing values both become spreadsheet blanks. Formula-like text, XML markup, literal escape markers and surrounding whitespace remain text. A workbook is limited to 20,000 cells including its header, 32,767 UTF-16 code units per cell and 1,000,000 text code units overall. Non-finite numbers, carriage returns, unsupported XML control characters and malformed Unicode are rejected, not silently changed. The renderer reports a limit or error instead of making a partial file. Only a real user gesture can request the workbook. The renderer rechecks the current document, draft, projection and host permission before requesting the download, and does not initiate a second workbook while one is pending. Grouped, tree, pivot and remote-block grids do not offer local XLSX export; their hosts own any full-source export and its authorization. This optional browser feature is unavailable in server prerender.

CSV export is separately authorized through `canExportGridCsv(documentId, tableId)` and uses the same accepted local projection and size limits. It quotes text and doubles embedded quotes, preserves multiline text, and prefixes potential spreadsheet formula text with an apostrophe. CSV does not retain cell types, and spreadsheet applications may reinterpret text after saving or reopening; use XLSX for exact typed cells.

### Host-controlled contextual popovers

A `group.popover` presents related content or actions in a nonmodal contextual panel. Supply a title and `popover: { open, trigger: { label, event }, close: { label, event } }` with declared action events. It cannot be combined with a modal or disclosure and nested overlays or multiple simultaneously open overlays are not supported. The renderer presents the trigger and its accepted expanded state; activating it requests an open or close action with the group ID as the event source. The host accepts by replacing the document. Escape within the panel or trigger, its explicit close control, and an outside click request dismissal without accepting it automatically. A declined request leaves the panel and its accessible expanded state unchanged. The native manual popover enters the top layer after connected browser rendering, with no modal focus trap. Accepted closure restores focus to the surviving trigger when focus was inside the panel, without stealing focus from an outside interaction. Composition on browsers without the native Popover API uses a nonmodal inline panel; browsers without anchor positioning retain native viewport placement. The server markup remains closed, and the host continues to authorize all declared actions and supplied content.

### Measurement heatmaps

Use a `heatmap` node for a bounded matrix with explicit column and row identifiers, labels, a unit and numerical `range` (`minimum` and `maximum`). Provide one cell for every declared column per row, with a unique cell ID and explicit `column` ID; presentation preserves the declared column order, not the incoming cell order. A measured cell has `state: "measured"` and a finite `value` in the range, including zero. A stale cell has `state: "stale"` and its last known finite value. Missing, paused and error cells carry the respective state but no numeric value. No measurement or aggregate is fabricated. The contract accepts up to 64 columns and 32 rows; an empty row list shows a distinct empty state. The visual range cannot be equal, reversed or overflow a finite difference.

Omit `event` for a noninteractive semantic table. Declare an event to present a grid with keyboard and pointer cell selection. Arrow keys move focus without selecting, skip disabled cells, and do not trap navigation at an edge. Enter, Space or pointer activation emits the declared `select` event with the original cell ID and node ID. The host authorizes the request and replaces the document with at most one accepted `selected: true` cell; merely focusing or activating does not modify the document. The host owns data collection, time windows, aggregation, business actions and selection persistence. The component uses native table header semantics, inline measured values and explicit state text; intensity and state borders supplement, not replace, those labels. It is locally scrollable and does not imply a GPU-backed renderer.

### Native topology graph preview

The trusted `topologyGraph` host slot uses the same `TopologyTableOptions` and `projectTopology` hierarchy as `topologyTable`. The directed SVG preview presents projected nodes in consistent hierarchy layers and separate observed, configured and internal connection paths. Selecting a visual node or connection uses the same selection and evidence as the keyboard-accessible native tables. The table representation stays complete, including a fallback when a scope exceeds 24 projected nodes, 48 projected connections, eight nodes per layer, or projected depth five (six layers including the root). The preview also falls back when its node connection ports are crowded. Connections spanning multiple layers use separate outer paths so they do not hide adjacent paths. Node counts indicate represented original IDs, not observed traffic or inferred aggregate metrics. Use the shared detail controls to change semantic depth; a hidden selected identity is cleared. The host supplies authorized graphs and owns metric values, permissions, data refresh, application-specific actions and persisted selection. This native preview is a bounded accessible baseline, not a verified Three.js or GPU-backed renderer.

Use `compact: true` when the host owns the inspector. Flat graphs omit depth controls, the SVG starts fitted to the available width and the complete tables stay available through a disclosure. If a preview cannot render, the tables open directly. Supply `relationLabel` to name a projected relationship from its member IDs without changing how the projection groups edges. The controller returned by `mountTopologyGraph` accepts `setSelection(identity)` to synchronize another view without calling `onChange` again. Pass `null` to clear selection. An identity outside the current projection also clears selection.

A trusted host may provide `mountInspection(container, selection)` to display domain facts or actions inside the selection evidence region. It receives a copy of the current projected selection and may return a cleanup function. Selection changes, snapshot refreshes, hidden selections, errors and disposal release the prior content; the shared member evidence and keyboard-accessible tables remain available. When a focused inspection control disappears, focus returns to the selected table control or the topology region. The mount is a host-side function, not a JSON-defined action or permission grant.

### Scatter observations

A scatter document supplies two independent finite axis domains, units, and stable observation identities. Overlapping display markers disclose their observation count; activating a counted marker moves focus to the coordinate table instead of guessing which observation the reader intended. A point event is a request, not a committed selection. Supply the accepted selection in a replacement document. Omit the event to display a read-only plot and coordinate table.
