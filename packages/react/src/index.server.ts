"use client";

import { renderStageMarkup } from "@schema-stage/web/server";

import { createAdapter } from "./adapter.js";

export type {
  SchemaStageMessages,
  SchemaStageProps,
  TimelineCursor
} from "./adapter.js";

export const SchemaStage = createAdapter(renderStageMarkup);
