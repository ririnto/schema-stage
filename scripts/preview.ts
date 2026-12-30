import { ok } from "node:assert";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { build } from "vite";

const root = new URL("../apps/viewer/", import.meta.url);
const result = await build({
  configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
  root: fileURLToPath(root),
  mode: "offline",
  build: {
    write: false,
    modulePreload: false,
    rolldownOptions: {
      input: fileURLToPath(new URL("main.tsx", root)),
      output: { codeSplitting: false }
    }
  }
});
ok(
  "output" in result && result.output.length === 2,
  "Expected a script and a stylesheet"
);
const script = result.output.find((file) => file.type === "chunk");
const style = result.output.find((file) => file.type === "asset");
ok(script?.isEntry === true && style?.fileName.endsWith(".css") === true);
ok(typeof style.source === "string" && !/<\/style/iu.test(style.source));
const code = script.code.replaceAll(/<\/script/giu, (tag) =>
  tag.replace("/", "\\/")
);
const hash = createHash("sha256").update(code).digest("base64");
const directory = new URL("../dist/", import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(
  new URL("preview.html", directory),
  `<!doctype html>
<html lang="en" class="stage-shell">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Schema Stage · Offline preview</title>
<style>${style.source}</style>
</head>
<body>
<div id="root"></div>
<script type="module">${code}</script>
</body>
</html>
`
);
