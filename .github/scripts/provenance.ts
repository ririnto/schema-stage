import { deepStrictEqual, ok, strictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { createHash, X509Certificate } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { Archive } from "./archive.ts";
import { object, objects, text } from "./json.ts";

export const registry = "https://registry.npmjs.org";
export const provenance = "https://slsa.dev/provenance/v1";
const workflow = ".github/workflows/publish.yaml";
const repository = "https://github.com/ririnto/schema-stage";

export interface Run {
  attempt: number;
  id: string;
  sha: string;
}

const checkSource = (
  { name, version, bytes }: Archive,
  run: Run,
  verified: Record<string, unknown>[]
) => {
  const matches = verified.filter((entry) => entry.name === name);
  strictEqual(matches.length, 1, `Expected one verified ${name}`);
  const [entry] = matches;
  strictEqual(entry.version, version);
  strictEqual(entry.registry, `${registry}/`);
  strictEqual(entry.location, `node_modules/${name}`);
  const bundles = objects(entry.attestationBundles).filter(
    (item) => item.predicateType === provenance
  );
  strictEqual(bundles.length, 1, `Expected one provenance bundle for ${name}`);
  const { dsseEnvelope, verificationMaterial } = object(bundles[0].bundle);
  const certificate = object(object(verificationMaterial).certificate);
  const ref = `refs/tags/v${version}`;
  strictEqual(
    new X509Certificate(Buffer.from(text(certificate.rawBytes), "base64"))
      .subjectAltName,
    `URI:${repository}/${workflow}@${ref}`
  );
  const statement = object(
    JSON.parse(
      Buffer.from(text(object(dsseEnvelope).payload), "base64").toString(
        "utf-8"
      )
    )
  );
  strictEqual(statement._type, "https://in-toto.io/Statement/v1");
  strictEqual(statement.predicateType, provenance);
  deepStrictEqual(statement.subject, [
    {
      name: `pkg:npm/${name.replace("@", "%40")}@${version}`,
      digest: { sha512: createHash("sha512").update(bytes).digest("hex") }
    }
  ]);
  const predicate = object(statement.predicate);
  const buildDefinition = object(predicate.buildDefinition);
  const runDetails = object(predicate.runDetails);
  const internal = object(buildDefinition.internalParameters);
  strictEqual(object(internal.github).event_name, "push");
  deepStrictEqual(object(buildDefinition.externalParameters).workflow, {
    repository,
    ref,
    path: workflow
  });
  deepStrictEqual(buildDefinition.resolvedDependencies, [
    { uri: `git+${repository}@${ref}`, digest: { gitCommit: run.sha } }
  ]);
  strictEqual(
    object(runDetails.builder).id,
    "https://github.com/actions/runner/github-hosted"
  );
  const invocation = text(object(runDetails.metadata).invocationId);
  const attempt = Number(invocation.split("/").at(-1));
  ok(Number.isSafeInteger(attempt) && attempt > 0 && attempt <= run.attempt);
  strictEqual(
    invocation,
    `${repository}/actions/runs/${run.id}/attempts/${attempt}`
  );
  console.error(`Verified npm signatures and source for ${name}@${version}`);
};

export const verifyProvenance = (archives: Archive[], run: Run) => {
  const cwd = mkdtempSync(path.join(tmpdir(), "schema-stage-"));
  try {
    writeFileSync(path.join(cwd, "package.json"), '{"private":true}');
    execFileSync(
      "npm",
      [
        "install",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--prefer-online",
        "--save-exact",
        ...archives.map(({ name, version }) => `${name}@${version}`)
      ],
      { cwd }
    );
    const report = object(
      JSON.parse(
        execFileSync(
          "npm",
          [
            "audit",
            "signatures",
            "--json",
            "--include-attestations",
            "--prefer-online"
          ],
          { cwd, encoding: "utf-8" }
        )
      )
    );
    deepStrictEqual(report.invalid, []);
    deepStrictEqual(report.missing, []);
    const verified = objects(report.verified);
    for (const pkg of archives) {
      checkSource(pkg, run, verified);
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
};
