import { deepStrictEqual, ok, strictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { createHash, X509Certificate } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { Archive } from "./archive.ts";

export const registry = "https://registry.npmjs.org";
export const provenance = "https://slsa.dev/provenance/v1";
const workflow = ".github/workflows/publish.yaml";
const repository = "https://github.com/ririnto/schema-stage";

export interface Run {
  attempt: number;
  id: string;
  sha: string;
}

interface Verified {
  attestationBundles: {
    bundle: {
      dsseEnvelope: { payload: string };
      verificationMaterial: { certificate: { rawBytes: string } };
    };
    predicateType: string;
  }[];
  location: string;
  name: string;
  registry: string;
  version: string;
}

const checkSource = (
  { name, version, bytes }: Archive,
  run: Run,
  verified: Verified[]
) => {
  const matches = verified.filter((entry) => entry.name === name);
  strictEqual(matches.length, 1, `Expected one verified ${name}`);
  const [entry] = matches;
  strictEqual(entry.version, version);
  strictEqual(entry.registry, `${registry}/`);
  strictEqual(entry.location, `node_modules/${name}`);
  const bundles = entry.attestationBundles.filter(
    (item) => item.predicateType === provenance
  );
  strictEqual(bundles.length, 1, `Expected one provenance bundle for ${name}`);
  const { dsseEnvelope, verificationMaterial } = bundles[0].bundle;
  const ref = `refs/tags/v${version}`;
  strictEqual(
    new X509Certificate(
      Buffer.from(verificationMaterial.certificate.rawBytes, "base64")
    ).subjectAltName,
    `URI:${repository}/${workflow}@${ref}`
  );
  const statement = JSON.parse(
    Buffer.from(dsseEnvelope.payload, "base64").toString("utf-8")
  );
  strictEqual(statement._type, "https://in-toto.io/Statement/v1");
  strictEqual(statement.predicateType, provenance);
  deepStrictEqual(statement.subject, [
    {
      name: `pkg:npm/${name.replace("@", "%40")}@${version}`,
      digest: { sha512: createHash("sha512").update(bytes).digest("hex") },
    },
  ]);
  const { buildDefinition, runDetails } = statement.predicate;
  strictEqual(buildDefinition.internalParameters.github.event_name, "push");
  deepStrictEqual(buildDefinition.externalParameters.workflow, {
    repository,
    ref,
    path: workflow,
  });
  deepStrictEqual(buildDefinition.resolvedDependencies, [
    { uri: `git+${repository}@${ref}`, digest: { gitCommit: run.sha } },
  ]);
  strictEqual(
    runDetails.builder.id,
    "https://github.com/actions/runner/github-hosted"
  );
  const invocation = runDetails.metadata.invocationId;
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
        ...archives.map(({ name, version }) => `${name}@${version}`),
      ],
      { cwd }
    );
    const report = JSON.parse(
      execFileSync(
        "npm",
        [
          "audit",
          "signatures",
          "--json",
          "--include-attestations",
          "--prefer-online",
        ],
        { cwd, encoding: "utf-8" }
      )
    );
    deepStrictEqual(report.invalid, []);
    deepStrictEqual(report.missing, []);
    for (const pkg of archives) {
      checkSource(pkg, run, report.verified);
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
};
