import { ok } from "node:assert";

const isObject = (input: unknown): input is Record<string, unknown> =>
  typeof input === "object" && input !== null && !Array.isArray(input);

export const object = (input: unknown) => {
  ok(isObject(input), "Expected a JSON object");
  return input;
};

export const objects = (input: unknown) => {
  ok(Array.isArray(input), "Expected a JSON array");
  return input.map(object);
};

export const text = (input: unknown) => {
  ok(typeof input === "string", "Expected a string");
  return input;
};

export const integer = (input: unknown) => {
  ok(
    typeof input === "number" && Number.isSafeInteger(input),
    "Expected an integer"
  );
  return input;
};
