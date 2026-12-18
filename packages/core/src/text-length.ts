import type { TextProperty } from "./contract.js";

type LengthBounds = Pick<TextProperty, "minLength" | "maxLength">;

interface LengthRange {
  readonly minimum: number;
  readonly maximum: number;
}

const asRange = ({
  minLength = 0,
  maxLength = Infinity
}: LengthBounds): LengthRange => ({ minimum: minLength, maximum: maxLength });

const intersect = (left: LengthRange, right: LengthRange): LengthRange => ({
  minimum: Math.max(left.minimum, right.minimum),
  maximum: Math.min(left.maximum, right.maximum)
});

const ordered = ({ minimum, maximum }: LengthRange) => minimum <= maximum;

export const textLengthRanges = (property: TextProperty): LengthRange[] => {
  let required = asRange(property);
  for (const branch of property.allOf ?? []) {
    required = intersect(required, asRange(branch));
  }
  if (!ordered(required)) {
    return [];
  }
  if (!property.anyOf) {
    return [required];
  }
  const alternatives = property.anyOf.map(asRange);
  if (!alternatives.every(ordered)) {
    return [];
  }
  return alternatives
    .map((range) => intersect(required, range))
    .filter(ordered);
};

const includesLength = (ranges: readonly LengthRange[], length: number) =>
  ranges.some(({ minimum, maximum }) => length >= minimum && length <= maximum);

export const matchesTextLength = (property: TextProperty, length: number) =>
  includesLength(textLengthRanges(property), length);

const rangeKeys = (property: TextProperty) =>
  new Set(
    textLengthRanges(property).map(
      ({ minimum, maximum }) => `${minimum}:${maximum}`
    )
  );

export const textLengthConstraintsChanged = (
  before: TextProperty,
  after: TextProperty
): boolean => {
  if (!(before.allOf || before.anyOf || after.allOf || after.anyOf)) {
    return (
      before.minLength !== after.minLength ||
      before.maxLength !== after.maxLength
    );
  }
  const previous = rangeKeys(before);
  const next = rangeKeys(after);
  if (previous.size !== next.size) {
    return true;
  }
  for (const key of previous) {
    if (!next.has(key)) {
      return true;
    }
  }
  return false;
};
