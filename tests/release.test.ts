import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

import { beforeEach, expect, it, vi } from "vitest";

import { packages, version } from "../.github/scripts/archive.ts";
import { publication } from "../.github/scripts/registry.ts";
import type { State } from "../.github/scripts/registry.ts";
import { nextStep } from "../.github/scripts/release.ts";

vi.mock("node:crypto", async (load) => ({
  ...(await load<typeof import("node:crypto")>()),
  X509Certificate: class {
    readonly subjectAltName: string;
    constructor(bytes: Buffer) {
      this.subjectAltName = bytes.toString("utf-8");
    }
  },
}));
vi.mock("node:child_process", () => ({ execFileSync: vi.fn() }));
vi.mock("../.github/scripts/registry.ts", () => ({
  confirmTags: vi.fn(),
  publication: vi.fn(),
}));

const archives = packages.map(({ name, repository }) => ({
  name,
  version,
  repository,
  dependencies: {},
  bytes: Buffer.from(name),
}));
const run = { id: "42", sha: "a".repeat(40), attempt: 1 };
const retry = { ...run, attempt: 2 };
const repository = "https://github.com/ririnto/schema-stage";
const ref = `refs/tags/v${version}`;
const predicateType = "https://slsa.dev/provenance/v1";

const report = () => ({
  invalid: [],
  missing: [],
  verified: archives.map(({ name, bytes }) => {
    const statement = {
      _type: "https://in-toto.io/Statement/v1",
      predicateType,
      subject: [
        {
          name: `pkg:npm/${name.replace("@", "%40")}@${version}`,
          digest: { sha512: createHash("sha512").update(bytes).digest("hex") },
        },
      ],
      predicate: {
        buildDefinition: {
          internalParameters: { github: { event_name: "push" } },
          externalParameters: {
            workflow: {
              repository,
              ref,
              path: ".github/workflows/publish.yaml",
            },
          },
          resolvedDependencies: [
            { uri: `git+${repository}@${ref}`, digest: { gitCommit: run.sha } },
          ],
        },
        runDetails: {
          builder: { id: "https://github.com/actions/runner/github-hosted" },
          metadata: {
            invocationId: `${repository}/actions/runs/${run.id}/attempts/1`,
          },
        },
      },
    };
    return {
      name,
      version,
      location: `node_modules/${name}`,
      registry: "https://registry.npmjs.org/",
      attestationBundles: [
        {
          predicateType,
          bundle: {
            verificationMaterial: {
              certificate: {
                rawBytes: Buffer.from(
                  `URI:${repository}/.github/workflows/publish.yaml@${ref}`
                ).toString("base64"),
              },
            },
            dsseEnvelope: {
              payload: Buffer.from(JSON.stringify(statement)).toString(
                "base64"
              ),
            },
          },
        },
      ],
    };
  }),
});

const snapshot = (...states: State[]) => {
  for (const state of states) {
    vi.mocked(publication).mockResolvedValueOnce({
      state,
      latest: state === "held" || state === "missing" ? "0.1.0" : version,
    });
  }
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(execFileSync).mockReturnValue(JSON.stringify(report()));
});

it.each([
  ["missing", "missing", "missing", "publish @schema-stage/core"],
  ["held", "missing", "missing", "publish @schema-stage/react"],
  ["held", "held", "missing", "publish schema-stage"],
  ["held", "held", "held", "promote @schema-stage/core"],
  ["promoted", "held", "held", "promote @schema-stage/react"],
  ["promoted", "promoted", "held", "promote schema-stage"],
  ["promoted", "promoted", "promoted", "cleanup @schema-stage/core"],
  ["complete", "promoted", "promoted", "cleanup @schema-stage/react"],
  ["complete", "complete", "promoted", "cleanup schema-stage"],
  ["complete", "complete", "complete", "done"],
] as const)("resumes %s, %s, %s at %s", async (core, react, cli, command) => {
  snapshot(core, react, cli);
  const step = await nextStep(archives, retry, "start");
  expect(step.split(" ").slice(0, 2).join(" ")).toBe(command);
});

it("publishes only a tested relative archive under a per-run holding tag", async () => {
  snapshot("missing", "missing", "missing");
  await expect(nextStep(archives, run, "start")).resolves.toBe(
    `publish @schema-stage/core ${version} holding-${version}-42 ./artifacts/schema-stage-core-${version}.tgz`
  );
});

it("rejects pre-existing versions and out-of-order partial promotions", async () => {
  snapshot("held", "missing", "missing");
  await expect(nextStep(archives, run, "start")).rejects.toThrow(
    "existing version"
  );
  snapshot("held", "promoted", "held");
  await expect(nextStep(archives, retry, "start")).rejects.toThrow(
    "release order"
  );
  snapshot("promoted", "held", "missing");
  await expect(nextStep(archives, retry, "start")).rejects.toThrow(
    "release order"
  );
});

it("requires a verified source for every package before the first promotion", async () => {
  snapshot("held", "held", "held");
  const incomplete = report();
  incomplete.verified.pop();
  vi.mocked(execFileSync).mockReturnValue(JSON.stringify(incomplete));
  await expect(nextStep(archives, run, "publish:schema-stage")).rejects.toThrow(
    "Expected one verified schema-stage"
  );
});

it("preserves audit failures during recovery", async () => {
  snapshot("promoted", "held", "held");
  vi.mocked(execFileSync)
    .mockImplementationOnce(() => "")
    .mockImplementationOnce(() => {
      throw new Error("Invalid signature");
    });
  await expect(nextStep(archives, retry, "start")).rejects.toThrow(
    "Invalid signature"
  );
});

it.each([
  { ...retry, id: "43" },
  { ...retry, sha: "b".repeat(40) },
])("rejects provenance from another run or commit %o", async (source) => {
  snapshot("held", "missing", "missing");
  await expect(nextStep(archives, source, "start")).rejects.toThrow();
});

it("rejects provenance for another archive", async () => {
  snapshot("held", "held", "held");
  await expect(
    nextStep(
      archives.map((pkg) => ({ ...pkg, bytes: Buffer.from("changed") })),
      run,
      "publish:schema-stage"
    )
  ).rejects.toThrow();
});

it("requires a signing certificate for the tagged workflow", async () => {
  snapshot("held", "held", "held");
  const invalid = report();
  invalid.verified[1].attestationBundles[0].bundle.verificationMaterial.certificate.rawBytes =
    Buffer.from("unrecognized").toString("base64");
  vi.mocked(execFileSync).mockReturnValue(JSON.stringify(invalid));
  await expect(nextStep(archives, run, "publish:schema-stage")).rejects.toThrow(
    "unrecognized"
  );
});
