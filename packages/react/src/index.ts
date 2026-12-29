"use client";

import { createAdapter } from "./adapter.js";

export type {
  SchemaStageMessages,
  SchemaStageProps,
  TimelineCursor
} from "./adapter.js";

export const SchemaStage = createAdapter();
