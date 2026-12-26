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

const rangeKeys = (property: TextProperty) => {
  let merged: LengthRange[] = [];
  for (const range of textLengthRanges(property)) {
    let { minimum, maximum } = range;
    merged = merged.filter((other) => {
      if (other.minimum > maximum + 1 || minimum > other.maximum + 1) {
        return true;
      }
      minimum = Math.min(minimum, other.minimum);
      maximum = Math.max(maximum, other.maximum);
      return false;
    });
    merged.push({ minimum, maximum });
  }
  return new Set(merged.map(({ minimum, maximum }) => `${minimum}:${maximum}`));
};

export const textLengthConstraintsChanged = (
  before: TextProperty,
  after: TextProperty
): boolean => {
  const previous = rangeKeys(before);
  const next = rangeKeys(after);
  return (
    previous.size !== next.size || [...previous].some((key) => !next.has(key))
  );
};
