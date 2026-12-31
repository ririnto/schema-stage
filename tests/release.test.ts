import { AssertionError, strictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { archivePath, packages, version } from "../.github/scripts/archive.ts";
import {
  confirmTags as importedConfirmTags,
  publication
} from "../.github/scripts/registry.ts";
import {
  checkPublisher,
  checkPublishedPackage,
  preflightRelease,
  publishPackage
} from "../.github/scripts/release.ts";

vi.mock("node:crypto", async (load) => ({
  ...(await load<typeof import("node:crypto")>()),
  X509Certificate: class {
    readonly subjectAltName: string;
    constructor(bytes: Buffer) {
      this.subjectAltName = bytes.toString("utf-8");
    }
  }
}));
vi.mock("node:child_process", () => ({
  execFileSync: vi.fn<typeof execFileSync>()
}));
vi.mock("../.github/scripts/registry.ts", () => ({
  confirmTags:
    vi.fn<typeof import("../.github/scripts/registry.ts").confirmTags>(),
  publication: vi.fn<typeof publication>()
}));

const archives = packages.map(({ name, repository }) => ({
  name,
  version,
  repository,
  dependencies: {},
  bytes: Buffer.from(name)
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
          digest: { sha512: createHash("sha512").update(bytes).digest("hex") }
        }
      ],
      predicate: {
        buildDefinition: {
          internalParameters: { github: { event_name: "push" } },
          externalParameters: {
            workflow: {
              repository,
              ref,
              path: ".github/workflows/publish.yaml"
            }
          },
          resolvedDependencies: [
            { uri: `git+${repository}@${ref}`, digest: { gitCommit: run.sha } }
          ]
        },
        runDetails: {
          builder: { id: "https://github.com/actions/runner/github-hosted" },
          metadata: {
            invocationId: `${repository}/actions/runs/${run.id}/attempts/1`
          }
        }
      }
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
                ).toString("base64")
              }
            },
            dsseEnvelope: {
              payload: Buffer.from(JSON.stringify(statement)).toString("base64")
            }
          }
        }
      ]
    };
  })
});

const audit = vi.fn<typeof report>(report);
const publish = vi.fn<() => string>(() => "");
const remoteTag = vi.fn<() => string>(() => run.sha);
const prior = "0.1.0";
const tags = new Map<string, string>();
const snapshot = (...values: string[]) => {
  for (const [index, pkg] of archives.entries()) {
    tags.set(pkg.name, values[index] ?? prior);
  }
};
const [core, web, react, vue, cli] = archives;

const writes = () =>
  vi
    .mocked(execFileSync)
    .mock.calls.filter(
      ([program, args]) => program === "npm" && args?.[0] === "publish"
    )
    .map(([, args]) => args);

beforeEach(() => {
  vi.resetAllMocks();
  audit.mockImplementation(report);
  vi.stubEnv("GITHUB_REF", ref);
  snapshot();
  vi.mocked(publication).mockImplementation(async (pkg) => {
    await Promise.resolve();
    return tags.get(pkg.name) ?? prior;
  });
  vi.mocked(importedConfirmTags).mockImplementation(async (pkg, latest) => {
    strictEqual(
      tags.get(pkg.name),
      latest,
      `Unexpected latest for ${pkg.name}`
    );
    await Promise.resolve();
  });
  vi.mocked(execFileSync).mockImplementation((program, args) => {
    if (program === "git") {
      return args?.[0] === "rev-parse"
        ? run.sha
        : `${run.sha}\trefs/heads/main\n${remoteTag()}\t${ref}`;
    }
    if (args?.[0] === "publish") {
      return publish();
    }
    return JSON.stringify(audit());
  });
});

it("preflights a fresh release without publishing", async () => {
  await expect(preflightRelease(archives, run)).resolves.toEqual(
    Object.fromEntries(tags)
  );
  expect(writes()).toHaveLength(0);
});

it.each([
  [version, version, version, prior, prior],
  [version, version, prior, version, prior],
  [version, version, version, version, prior]
])("accepts either parallel sibling on a retry", async (...values) => {
  snapshot(...values);
  await expect(preflightRelease(archives, retry)).resolves.toEqual(
    Object.fromEntries(tags)
  );
  expect(writes()).toHaveLength(0);
});

it("resumes a newer release after an earlier partial publication with exact per-package priors", async () => {
  snapshot("0.2.0", "0.2.0", "0.2.0", "0.2.0", prior);
  await expect(preflightRelease(archives, run)).resolves.toEqual(
    Object.fromEntries(tags)
  );
  await expect(publishPackage(archives, core.name, "0.2.0", run)).resolves.toBe(
    "0.2.0"
  );
  expect(writes()).toHaveLength(1);
});

it("rejects pre-existing versions before the tag or on the first attempt", async () => {
  snapshot(version);
  await expect(preflightRelease(archives)).rejects.toThrow("existing version");
  await expect(preflightRelease(archives, run)).rejects.toThrow(
    "existing version"
  );
  expect(writes()).toHaveLength(0);
});

it.each([
  [prior, version, prior],
  [version, prior, version],
  [version, version, prior, prior, version],
  [prior, prior, "0.2.0"]
])("rejects newer dependents than their prerequisites", async (...values) => {
  snapshot(...values);
  await expect(preflightRelease(archives, retry)).rejects.toThrow(/order/u);
  expect(writes()).toHaveLength(0);
});

it("publishes either sibling independently before the CLI", async () => {
  snapshot(version, version, prior, prior, prior);
  await Promise.all([
    publishPackage(archives, react.name, prior, run),
    publishPackage(archives, vue.name, prior, run)
  ]);
  expect(new Set(writes().map((args) => args?.at(-1)))).toEqual(
    new Set([archivePath(react.name, version), archivePath(vue.name, version)])
  );
  tags.set(react.name, version);
  await expect(publishPackage(archives, cli.name, prior, run)).rejects.toThrow(
    "Unexpected latest for @schema-stage/vue"
  );
  expect(writes()).toHaveLength(2);
  tags.set(vue.name, version);
  await expect(publishPackage(archives, cli.name, prior, run)).resolves.toBe(
    prior
  );
  expect(writes().at(-1)?.at(-1)).toBe(archivePath(cli.name, version));
});

it("recovers a lost publish response without writing the version again", async () => {
  publish.mockImplementationOnce(() => {
    throw new Error("lost response");
  });
  await expect(publishPackage(archives, core.name, prior, run)).rejects.toThrow(
    "lost response"
  );
  tags.set(core.name, version);
  await expect(publishPackage(archives, core.name, prior, retry)).resolves.toBe(
    version
  );
  expect(writes()).toHaveLength(1);
});

it("a verification retry never publishes and preserves the previous attempt provenance", async () => {
  tags.set(core.name, version);
  audit.mockImplementationOnce(() => {
    throw new Error("temporary audit failure");
  });
  await expect(
    checkPublishedPackage(archives, core.name, prior, run)
  ).rejects.toThrow("temporary audit failure");
  await expect(
    checkPublishedPackage(archives, core.name, prior, retry)
  ).resolves.toBeUndefined();
  expect(writes()).toHaveLength(0);
});

it("rejects a changed prior latest tag before publishing", async () => {
  tags.set(core.name, "0.2.0");
  await expect(publishPackage(archives, core.name, prior, run)).rejects.toThrow(
    "Prior latest changed"
  );
  expect(writes()).toHaveLength(0);
});

it.each([
  { ...retry, id: "43" },
  { ...retry, sha: "b".repeat(40) }
])(
  "rejects existing package provenance from another run or commit %o",
  async (source) => {
    tags.set(core.name, version);
    await expect(
      publishPackage(archives, core.name, prior, source)
    ).rejects.toThrow(AssertionError);
    expect(writes()).toHaveLength(0);
  }
);

it("rejects incomplete provenance during check and never writes", async () => {
  tags.set(web.name, version);
  const incomplete = report();
  incomplete.verified = incomplete.verified.filter(
    ({ name }) => name !== web.name
  );
  audit.mockReturnValue(incomplete);
  await expect(
    checkPublishedPackage(archives, web.name, prior, run)
  ).rejects.toThrow("Expected one verified");
  expect(writes()).toHaveLength(0);
});

it("rejects provenance for a different archive", async () => {
  tags.set(core.name, version);
  await expect(
    checkPublishedPackage(
      archives.map((pkg) => ({ ...pkg, bytes: Buffer.from("changed") })),
      core.name,
      prior,
      run
    )
  ).rejects.toThrow(AssertionError);
});

it("requires a signing certificate from the tagged workflow", async () => {
  tags.set(web.name, version);
  const invalid = report();
  invalid.verified[1].attestationBundles[0].bundle.verificationMaterial.certificate.rawBytes =
    Buffer.from("unrecognized").toString("base64");
  audit.mockReturnValue(invalid);
  await expect(
    checkPublishedPackage(archives, web.name, prior, run)
  ).rejects.toThrow("unrecognized");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

it("requires a tag push, OIDC, supported npm and the default latest tag", () => {
  vi.stubEnv("GITHUB_EVENT_NAME", "push");
  vi.stubEnv(
    "GITHUB_WORKFLOW_REF",
    `ririnto/schema-stage/.github/workflows/publish.yaml@${ref}`
  );
  vi.stubEnv("ACTIONS_ID_TOKEN_REQUEST_URL", "https://example.invalid");
  vi.stubEnv("ACTIONS_ID_TOKEN_REQUEST_TOKEN", undefined);
  expect(checkPublisher).toThrow("Missing GitHub OIDC");
  vi.stubEnv("ACTIONS_ID_TOKEN_REQUEST_TOKEN", "present");
  const command = vi.mocked(execFileSync);
  command.mockReturnValueOnce("11.20.0");
  expect(checkPublisher).toThrow("Unsupported npm");
  command.mockReturnValueOnce("11.21.3").mockReturnValueOnce("other");
  expect(checkPublisher).toThrow(AssertionError);
  command.mockReturnValueOnce("11.21.3").mockReturnValueOnce("latest");
  expect(checkPublisher).not.toThrow(AssertionError);
  vi.stubEnv("GITHUB_EVENT_NAME", "workflow_dispatch");
  expect(checkPublisher).toThrow(AssertionError);
  expect(writes()).toHaveLength(0);
});

it("refuses a publish when the release tag moves", async () => {
  remoteTag.mockReturnValueOnce("changed");
  await expect(publishPackage(archives, core.name, prior, run)).rejects.toThrow(
    "Release tag does not match"
  );
  expect(writes()).toHaveLength(0);
});
