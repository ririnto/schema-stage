import { z } from "zod";

const identifier = z
  .string()
  .regex(
    /^(?!(?:constructor|prototype|toString|toLocaleString|valueOf|hasOwnProperty|isPrototypeOf|propertyIsEnumerable)$)[a-zA-Z][a-zA-Z0-9_.-]{0,99}$/u
  )
  .meta({ id: "Identifier" });
const reference = z
  .templateLiteral(["#/properties/", identifier])
  .meta({ id: "PropertyReference" });
const label = z.string().regex(/\S/u).meta({ id: "Label" });
const scalar = z
  .union([z.string(), z.number(), z.boolean()])
  .meta({ id: "Value" });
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
  .strictObject({ ref: reference, when: when.optional() })
  .meta({ id: "Field" });

const propertyLabel = { title: label, description: label.optional() };
const numeric = {
  ...propertyLabel,
  minimum: z.number().optional(),
  maximum: z.number().optional(),
  oneOf: z
    .array(z.strictObject({ const: z.number(), title: label }))
    .min(1)
    .optional(),
  default: z.number().optional(),
};
const property = z
  .discriminatedUnion("type", [
    z.strictObject({
      ...propertyLabel,
      type: z.literal("string"),
      default: z.string().optional(),
      format: z.literal("date-time").optional(),
      minLength: z.int().nonnegative().optional(),
      maxLength: z.int().nonnegative().optional(),
      oneOf: z
        .array(z.strictObject({ const: label, title: label }))
        .min(1)
        .optional(),
    }),
    z.strictObject({ ...numeric, type: z.enum(["number", "integer"]) }),
    z.strictObject({
      ...propertyLabel,
      type: z.literal("boolean"),
      default: z.boolean().optional(),
    }),
  ])
  .meta({ id: "Property" });

const common = { id: identifier, when: when.optional() };
const action = {
  label,
  event: identifier,
  disabled: z.boolean().optional(),
  tone: tone.optional(),
};
const selectable = {
  id: identifier,
  label,
  annotation: label.optional(),
  tone: tone.optional(),
  disabled: z.boolean().optional(),
  selected: z.boolean().optional(),
};
const group = z.strictObject({
  ...common,
  type: z.literal("group"),
  title: label.optional(),
  description: label.optional(),
  columns: z.int().min(1).max(4).optional(),
});
const leaf = z.discriminatedUnion("type", [
  z.strictObject({
    ...common,
    type: z.literal("text"),
    value: display,
    variant: z.enum(["title", "body", "caption"]).optional(),
    tone: tone.optional(),
  }),
  z.strictObject({
    ...common,
    type: z.literal("metric"),
    label,
    value: display,
    annotation: label.optional(),
    tone: tone.optional(),
  }),
  z.strictObject({
    ...common,
    type: z.literal("status"),
    label,
    tone: tone.optional(),
  }),
  z.strictObject({
    ...common,
    type: z.literal("theme"),
    label,
    oneOf: z
      .array(z.strictObject({ const: themeMode, title: label }))
      .length(3),
    default: themeMode,
  }),
  z.strictObject({
    ...common,
    type: z.literal("grid"),
    title: label,
    columns: z.int().min(1).max(24),
    headers: z.array(label).optional(),
    event: identifier,
    cells: z.array(z.strictObject(selectable)).min(1),
  }),
  z.strictObject({
    ...common,
    type: z.literal("table"),
    title: label,
    columns: z.array(z.strictObject({ id: identifier, label })).min(1),
    rows: z.array(
      z.strictObject({
        id: identifier,
        cells: z.array(
          z.strictObject({ value: display, tone: tone.optional() })
        ),
        actions: z.array(z.strictObject(action)).optional(),
      })
    ),
    actionsLabel: label.optional(),
    empty: label.optional(),
  }),
  z.strictObject({ ...common, type: z.literal("button"), ...action }),
  z.strictObject({
    ...common,
    type: z.literal("chart"),
    title: label,
    event: identifier.optional(),
    points: z
      .array(z.strictObject({ ...selectable, value: z.number().nonnegative() }))
      .min(1),
  }),
  z.strictObject({
    ...common,
    type: z.literal("form"),
    title: label,
    fields: z.array(field).min(1),
    submit: label,
    event: identifier,
  }),
]);
export type StageNode =
  | z.infer<typeof leaf>
  | (z.infer<typeof group> & { children: StageNode[] });
const node: z.ZodType<StageNode> = z
  .discriminatedUnion("type", [
    leaf,
    group.extend({ children: z.lazy(() => z.array(node).min(1)) }),
  ])
  .meta({ id: "Node" });

export const stageDocument = z.strictObject({
  version: z.literal(1),
  id: identifier,
  events: z.array(identifier),
  schema: z.strictObject({
    $schema: z.literal("https://json-schema.org/draft/2020-12/schema"),
    type: z.literal("object"),
    additionalProperties: z.literal(false),
    properties: z.record(identifier, property),
    required: z.array(identifier).optional(),
  }),
  data: z.record(identifier, scalar),
  layout: z.array(node).min(1),
});

export type StageDocument = z.infer<typeof stageDocument>;

export type StageField = z.infer<typeof field>;
export type StageProperty = z.infer<typeof property>;
export type StageValue = z.infer<typeof scalar>;
export type StageValues = StageDocument["data"];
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
