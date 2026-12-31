import { z } from "zod";

const key = (token: string) =>
  z
    .string()
    .regex(
      new RegExp(
        `^(?!(?:constructor|prototype|toString|toLocaleString|valueOf|hasOwnProperty|isPrototypeOf|propertyIsEnumerable)$)[a-zA-Z](?:${token}){0,99}$`,
        "u"
      )
    );
const identifier = key("[a-zA-Z0-9_.-]").meta({ id: "Identifier" });
const propertyKey = key("[a-zA-Z0-9_./~-]").meta({
  id: "PropertyKey",
  description:
    "A property name. Escape ~ as ~0 and / as ~1 only when writing a binding."
});
const reference = z
  .templateLiteral(["#/properties/", key("[a-zA-Z0-9_.-]|~[01]")])
  .meta({
    id: "PropertyReference",
    description: "A local JSON Pointer to one property."
  });
const nonblank = z.string().regex(/\S/u);
const label = nonblank.meta({ id: "Label" });
const maxReadingLength = 64;
const scalar = z
  .xor([z.string(), z.number(), z.boolean()])
  .meta({ id: "Value" });
const selection = z
  .array(label)
  .readonly()
  .meta({ id: "Selection", readOnly: undefined, uniqueItems: true });
const display = z
  .union([scalar, z.strictObject({ ref: reference })])
  .meta({ id: "DisplayValue" });
const tone = z
  .enum(["neutral", "accent", "positive", "warning", "negative"])
  .meta({ id: "Tone" });
const themeMode = z.enum(["system", "light", "dark"]).meta({ id: "ThemeMode" });
const when = z
  .strictObject({ ref: reference, const: scalar })
  .meta({ id: "Condition" });
const field = z
  .strictObject({
    ref: reference,
    when: when.optional(),
    timeZone: z
      .enum(["UTC", "local"])
      .optional()
      .describe(
        "Display and edit a date-time in UTC (default) or the user's local time zone."
      ),
    disabled: z
      .boolean()
      .optional()
      .describe("Exclude this field from editing and submission."),
    multiline: z
      .boolean()
      .optional()
      .describe("Use a multiline editor for a plain string field.")
  })
  .meta({ id: "Field" });

const propertyLabel = { title: label, description: label.optional() };
const bounds = {
  minimum: z.number().optional(),
  maximum: z.number().optional()
};
const choiceList = <T extends z.ZodType>(value: T) =>
  z
    .array(z.strictObject({ const: value, title: label }))
    .min(1)
    .meta({ uniqueItems: true });
const choices = <T extends z.ZodType>(value: T) => ({
  ...propertyLabel,
  default: value.optional(),
  oneOf: choiceList(value)
});
export const timestamp = z.string().regex(z.regexes.datetime({ offset: true }));
const lengthBounds = {
  minLength: z.int().nonnegative().optional(),
  maxLength: z.int().nonnegative().optional()
};
const lengthBranch = z
  .strictObject(lengthBounds)
  .refine(
    ({ minLength, maxLength }) =>
      minLength !== undefined || maxLength !== undefined
  )
  .meta({ id: "StringLengthBranch", minProperties: 1 });
const textProperty = z
  .strictObject({
    ...propertyLabel,
    ...lengthBounds,
    type: z.literal("string"),
    default: z.string().optional(),
    pattern: z
      .string()
      .optional()
      .describe("An ECMAScript regular expression matched in Unicode mode."),
    allOf: z.array(lengthBranch).min(1).optional(),
    anyOf: z.array(lengthBranch).min(1).optional(),
    examples: z.array(z.string()).optional()
  })
  .meta({
    id: "text",
    title: "Text input",
    description:
      "Text with length limits measured in Unicode code points. Match every allOf branch and at least one anyOf branch when supplied."
  });
export type TextProperty = z.infer<typeof textProperty>;

const property = z
  .xor([
    textProperty,
    z
      .strictObject({
        ...propertyLabel,
        type: z.literal("string"),
        format: z.literal("date-time"),
        default: timestamp.optional()
      })
      .meta({
        id: "datetime-local",
        title: "Date and time input",
        description: "Supply seconds and a Z suffix or numeric UTC offset."
      }),
    z
      .discriminatedUnion("type", [
        z.strictObject({
          ...propertyLabel,
          ...bounds,
          type: z.literal("integer"),
          default: z.int().optional()
        }),
        z.strictObject({
          ...propertyLabel,
          ...bounds,
          type: z.literal("number"),
          default: z.number().optional()
        })
      ])
      .meta({
        id: "number",
        title: "Number input",
        description:
          "A number or safe integer with optional inclusive bounds. Integers use a step of one."
      }),
    z
      .union([
        z.strictObject({
          ...propertyLabel,
          type: z.literal("boolean"),
          const: z.never().optional(),
          default: z.boolean().optional()
        }),
        z.strictObject({
          ...propertyLabel,
          type: z.literal("boolean"),
          const: z.literal(true),
          default: z.literal(true).optional()
        })
      ])
      .meta({
        id: "checkbox",
        title: "Checkbox",
        description:
          "Use const: true to accept only an affirmative value. Const does not supply an initial value."
      }),
    z
      .discriminatedUnion("type", [
        z.strictObject({ type: z.literal("string"), ...choices(label) }),
        z.strictObject({ type: z.literal("integer"), ...choices(z.int()) }),
        z.strictObject({ type: z.literal("number"), ...choices(z.number()) })
      ])
      .meta({
        id: "select",
        title: "Single select",
        description:
          "Choose one labeled constant. Values must be distinct, and any default must match a choice."
      }),
    z
      .strictObject({
        ...propertyLabel,
        type: z.literal("array"),
        items: z.strictObject({ oneOf: choiceList(label) }),
        uniqueItems: z.literal(true),
        minItems: z.int().nonnegative().optional(),
        default: selection.optional()
      })
      .meta({
        id: "multi-select",
        title: "Multiple choices",
        description:
          "Choose distinct string constants from a labeled list. Use minItems to require a minimum number of selections."
      })
  ])
  .meta({ id: "Property", title: "Form control" });

export const stageSchema = z
  .strictObject({
    $schema: z.literal("https://json-schema.org/draft/2020-12/schema"),
    type: z.literal("object"),
    additionalProperties: z.literal(false),
    properties: z.record(propertyKey, property),
    required: z.array(propertyKey).meta({ uniqueItems: true }).optional()
  })
  .meta({
    title: "Schema Stage field schema",
    description:
      "The closed Draft 2020-12 object schema supported in document.schema. A form binds its controls to these properties."
  });

const common = { id: identifier, when: when.optional() };
const actionBehavior = {
  event: identifier,
  disabled: z.boolean().optional(),
  pressed: z
    .boolean()
    .optional()
    .describe("Expose host-supplied pressed state through aria-pressed."),
  tone: tone.optional()
};
const action = { label, ...actionBehavior };
const tableCell = z.union([
  z.strictObject({ value: display, tone: tone.optional() }),
  z.strictObject({
    value: label,
    dateTime: nonblank.describe("An HTML datetime value supplied by the host."),
    lang: nonblank
      .optional()
      .describe("Language tag of the host-formatted time text."),
    tone: tone.optional()
  }),
  z.strictObject({
    value: label,
    destination: identifier,
    tone: tone.optional()
  }),
  z.strictObject({
    value: z.union([label, z.number(), z.boolean()]),
    ...actionBehavior
  })
]);
const gridColumns = z
  .array(
    z.strictObject({
      id: identifier,
      minWidth: z.int().min(96).max(960).optional()
    })
  )
  .min(1);
const gridSummary = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("count") }),
  z.strictObject({ type: z.literal("sum"), column: identifier })
]);
const gridGrouping = z.strictObject({
  column: identifier,
  summaries: z.array(gridSummary).min(1)
});
const gridPivot = z.strictObject({
  row: identifier,
  column: identifier,
  summary: gridSummary
});

const gridTree = z.strictObject({
  column: identifier.describe("The visible column that presents the hierarchy.")
});

export type DataGridTree = z.infer<typeof gridTree>;
export type DataGridGrouping = z.infer<typeof gridGrouping>;
export type DataGridPivot = z.infer<typeof gridPivot>;
export type DataGridSummary = z.infer<typeof gridSummary>;

const selectable = {
  id: identifier,
  label,
  annotation: label.optional(),
  tone: tone.optional(),
  disabled: z.boolean().optional(),
  selected: z.boolean().optional()
};
const group = z.strictObject({
  ...common,
  type: z.literal("group"),
  title: label.optional(),
  description: label.optional(),
  columns: z.int().min(1).max(4).optional(),
  disclosure: z
    .strictObject({ label: nonblank, initiallyOpen: z.boolean().optional() })
    .optional()
    .describe("Let the reader reveal this group's children."),
  dialog: z
    .strictObject({
      open: z.boolean().describe("Host-owned modal open state."),
      close: z.strictObject({ label, event: identifier })
    })
    .optional()
    .describe("Present the group as a host-controlled modal dialog."),
  popover: z
    .strictObject({
      open: z.boolean().describe("Host-owned nonmodal open state."),
      trigger: z.strictObject({ label, event: identifier }),
      close: z.strictObject({ label, event: identifier })
    })
    .optional()
    .describe(
      "Present the group as a host-controlled contextual nonmodal popover."
    )
});
const heatmapIdentity = {
  id: identifier,
  column: identifier,
  selected: z.boolean().optional(),
  disabled: z.boolean().optional()
};
const heatmapCell = z.discriminatedUnion("state", [
  z.strictObject({
    ...heatmapIdentity,
    state: z.enum(["measured", "stale"]),
    value: z.number()
  }),
  z.strictObject({
    ...heatmapIdentity,
    state: z.enum(["missing", "paused", "error"])
  })
]);
const heatmap = z
  .strictObject({
    ...common,
    type: z.literal("heatmap"),
    title: label,
    event: identifier.optional(),
    unit: label,
    range: z.strictObject({ minimum: z.number(), maximum: z.number() }),
    columns: z
      .array(z.strictObject({ id: identifier, label }))
      .min(1)
      .max(64),
    rows: z
      .array(
        z.strictObject({
          id: identifier,
          label,
          cells: z.array(heatmapCell).min(1).max(64)
        })
      )
      .max(32)
  })
  .describe(
    "Show explicitly supplied measurements and unavailable states on a rectangular matrix."
  );

const scatterAxis = z.strictObject({
  label,
  unit: label.optional(),
  minimum: z.number(),
  maximum: z.number()
});
const scatter = z
  .strictObject({
    ...common,
    type: z.literal("scatter"),
    title: label,
    accelerated: z
      .boolean()
      .optional()
      .describe("Use the accelerated planar renderer when available."),
    event: identifier.optional(),
    xAxis: scatterAxis,
    yAxis: scatterAxis,
    points: z
      .array(
        z.strictObject({
          id: identifier,
          label,
          x: z.number(),
          y: z.number(),
          selected: z.boolean().optional(),
          disabled: z.boolean().optional()
        })
      )
      .max(256)
  })
  .describe("Plot explicit observations on two finite quantitative axes.");

const leaf = z.discriminatedUnion("type", [
  heatmap,
  scatter,
  z
    .strictObject({
      ...common,
      type: z.literal("text"),
      value: display,
      variant: z.enum(["title", "body", "caption"]).optional(),
      tone: tone.optional()
    })
    .describe("Display text or a bound value."),
  z
    .strictObject({
      ...common,
      type: z.literal("metric"),
      label,
      value: display,
      annotation: label.optional(),
      tone: tone.optional()
    })
    .describe("Present a labeled reading and optional annotation."),
  z
    .strictObject({
      ...common,
      type: z.literal("status"),
      label,
      live: z
        .strictObject({
          mode: z.enum(["polite", "assertive"]),
          name: label
            .optional()
            .describe("A stable accessible name for the status.")
        })
        .optional(),
      tone: tone.optional()
    })
    .describe("Show a status label. Use polite updates or assertive alerts."),
  z
    .strictObject({
      ...common,
      type: z.literal("progress"),
      label,
      value: z
        .number()
        .min(0)
        .max(100)
        .optional()
        .describe("Completion percent; omit for indeterminate progress."),
      annotation: label.optional(),
      tone: tone.optional()
    })
    .describe("Represent determinate or indeterminate task progress."),
  z
    .strictObject({
      ...common,
      type: z.literal("link"),
      label,
      destination: identifier
    })
    .describe("Link to a destination the host resolves by identifier."),
  z
    .strictObject({ ...common, type: z.literal("slot"), fallback: label })
    .describe("Place host-provided content or display plain fallback text."),
  z
    .strictObject({
      ...common,
      type: z.literal("theme"),
      label,
      oneOf: z
        .array(z.strictObject({ const: themeMode, title: label }))
        .length(3),
      default: themeMode
    })
    .describe("Choose a system, light or dark appearance."),
  z
    .strictObject({
      ...common,
      type: z.literal("grid"),
      title: label,
      columns: z.int().min(1).max(24),
      headers: z.array(label).optional(),
      event: identifier,
      cells: z
        .array(
          z.strictObject({
            ...selectable,
            labelContext: label.optional(),
            current: z
              .enum(["page", "step", "location", "date", "time", "true"])
              .optional()
              .describe("Identify the current item independently of selection.")
          })
        )
        .min(1)
        .refine(
          (cells) => cells.filter((cell) => cell.current).length <= 1,
          "Only one cell per grid can be current."
        )
        .meta({
          contains: {
            type: "object",
            properties: { current: true },
            required: ["current"]
          },
          minContains: 0,
          maxContains: 1
        })
    })
    .describe("Select a cell in a grid."),
  z
    .strictObject({
      ...common,
      type: z.literal("table"),
      title: label,
      dataGrid: z
        .union([
          z.literal(true),
          z.strictObject({
            columns: gridColumns,
            groupBy: gridGrouping.optional(),
            cellRange: z.literal(true).optional()
          }),
          z.strictObject({
            groupBy: gridGrouping,
            cellRange: z.literal(true).optional()
          }),
          z.strictObject({ cellRange: z.literal(true) }),
          z.strictObject({
            pageSize: z
              .int()
              .min(1)
              .max(250)
              .describe("Rows per page for a flat source grid."),
            columns: gridColumns.optional(),
            cellRange: z.literal(true).optional()
          }),
          z.strictObject({
            tree: gridTree,
            columns: gridColumns.optional(),
            cellRange: z.literal(true).optional()
          }),
          z.strictObject({ pivot: gridPivot })
        ])
        .optional(),
      columns: z.array(z.strictObject({ id: identifier, label })).min(1),
      rows: z.array(
        z.strictObject({
          id: identifier,
          parent: identifier
            .optional()
            .describe("The ID of this row’s parent in a data grid tree."),
          cells: z.array(tableCell),
          actions: z.array(z.strictObject(action)).optional()
        })
      ),
      actionsLabel: label.optional(),
      empty: label.optional()
    })
    .meta({
      if: {
        type: "object",
        required: ["dataGrid"],
        properties: {
          dataGrid: {
            type: "object",
            required: ["tree"],
            properties: { tree: {} }
          }
        }
      },
      else: {
        type: "object",
        properties: {
          rows: {
            type: "array",
            items: {
              type: "object",
              not: { required: ["parent"], properties: { parent: {} } }
            }
          }
        }
      }
    })
    .describe("Display rows with optional cell actions and an actions column."),
  z
    .strictObject({ ...common, type: z.literal("button"), ...action })
    .describe("Emit a declared action when pressed."),
  z
    .strictObject({
      ...common,
      type: z.literal("chart"),
      title: label,
      event: identifier.optional(),
      points: z
        .array(
          z.strictObject({ ...selectable, value: z.number().nonnegative() })
        )
        .min(1)
    })
    .describe("Plot nonnegative values as bars with optional selection."),
  z
    .strictObject({
      ...common,
      type: z.literal("timeline"),
      compact: z
        .strictObject({
          sparklines: z
            .array(identifier)
            .max(8)
            .meta({ uniqueItems: true })
            .describe(
              "Draw trends for these series IDs. Use an empty list to explore readings on a shared time axis without trends."
            ),
          showLatest: z
            .literal(true)
            .optional()
            .describe(
              "Keep values at the latest timestamp visible while inspecting another time. Missing values stay missing."
            )
        })
        .optional()
        .describe("Show one compact row per series in document order."),
      previewWhilePinned: z
        .literal(true)
        .optional()
        .describe(
          "Preview other readings without replacing the pinned instant. Omit to keep the pointer locked after pinning."
        ),
      title: label,
      event: identifier.optional(),
      points: z
        .array(
          z.strictObject({
            id: identifier,
            at: z.string().regex(z.regexes.datetime({ precision: 0 }))
          })
        )
        .min(1)
        .max(2048)
        .describe(
          "Unique point IDs in strictly increasing UTC order, with whole seconds."
        ),
      series: z
        .array(
          z.strictObject({
            id: identifier,
            label,
            unit: label,
            samples: z
              .array(
                z.union([
                  z.strictObject({
                    point: identifier,
                    value: z.number(),
                    display: label
                      .refine(
                        (text) =>
                          (text.match(/./gsu)?.length ?? 0) <= maxReadingLength
                      )
                      .meta({ maxLength: maxReadingLength })
                      .optional()
                      .describe(
                        "Plain text for this reading without the series unit. The plot uses value."
                      ),
                    breakBefore: z
                      .literal(true)
                      .optional()
                      .describe(
                        "Start a new line here. The preceding timeline point must have a measurement in this series."
                      )
                  }),
                  z.strictObject({ point: identifier, value: z.null() })
                ])
              )
              .min(1)
              .max(2048)
              .describe(
                "Reference each timeline point at most once. Omitted points and null values leave gaps."
              )
          })
        )
        .min(1)
        .max(8)
    })
    .describe(
      "Compare series on one time axis and optionally emit a point event."
    ),
  z
    .strictObject({
      ...common,
      type: z.literal("form"),
      title: label,
      fields: z.array(field).min(1),
      submit: label,
      reset: label
        .optional()
        .describe("Show a button to restore this form's initial values."),
      disabled: z
        .boolean()
        .optional()
        .describe("Disable editing, reset and submission."),
      submitDisabled: z
        .boolean()
        .optional()
        .describe("Block submission while allowing edits."),
      event: identifier
    })
    .describe("Bind fields to properties and submit their active values.")
]);
export type StageNode =
  | z.infer<typeof leaf>
  | (z.infer<typeof group> & { children: StageNode[] });
const node: z.ZodType<StageNode> = z
  .discriminatedUnion("type", [
    ...leaf.options,
    group
      .extend({ children: z.lazy(() => z.array(node).min(1)) })
      .describe("Arrange child nodes in order across one to four columns.")
      .meta({
        not: {
          anyOf: [
            {
              type: "object",
              properties: { dialog: {}, title: {} },
              required: ["dialog"],
              not: {
                type: "object",
                properties: { title: {} },
                required: ["title"]
              }
            },
            {
              type: "object",
              properties: { dialog: {}, disclosure: {} },
              required: ["dialog", "disclosure"]
            },
            {
              type: "object",
              properties: { popover: {}, title: {} },
              required: ["popover"],
              not: {
                type: "object",
                properties: { title: {} },
                required: ["title"]
              }
            },
            {
              type: "object",
              properties: { popover: {}, disclosure: {} },
              required: ["popover", "disclosure"]
            },
            {
              type: "object",
              properties: { popover: {}, dialog: {} },
              required: ["popover", "dialog"]
            }
          ]
        }
      })
  ])
  .meta({ id: "Node" });

export const stageDocument = z
  .strictObject({
    version: z.literal(1),
    id: identifier,
    events: z.array(identifier).meta({ uniqueItems: true }),
    schema: stageSchema,
    data: z.record(propertyKey, z.union([scalar, selection])),
    layout: z.array(node).min(1)
  })
  .meta({
    title: "Schema Stage document",
    description:
      "A complete interactive view with a field schema, data, declared events and an ordered layout. Validate bindings and event IDs with parseStageDocument."
  });

export type StageDocument = z.infer<typeof stageDocument>;

export type StageField = z.infer<typeof field>;
export type StageProperty = z.infer<typeof property>;
export type StageDisplayValue = z.infer<typeof display>;
export type StageValues = StageDocument["data"];
export type StageValue = StageValues[string];
export type StageCondition = z.infer<typeof when>;
export type Tone = z.infer<typeof tone>;
export type ThemeMode = z.infer<typeof themeMode>;

export type StageEvent = { event: string; source: string } & (
  | { type: "submit"; values: StageValues }
  | { type: "select"; cell: string }
  | { type: "row"; row: string }
  | { type: "point"; point: string }
  | { type: "action" }
);
