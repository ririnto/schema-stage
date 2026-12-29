import { AssertionError } from "node:assert";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { archivePath, packages, version } from "../.github/scripts/archive.ts";
import { publication } from "../.github/scripts/registry.ts";
import { checkPublisher, publishRelease } from "../.github/scripts/release.ts";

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
const snapshot = (...tags: string[]) => {
  for (const [index] of archives.entries()) {
    vi.mocked(publication).mockResolvedValueOnce(tags[index] ?? prior);
  }
};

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
  vi.mocked(publication).mockResolvedValue(version);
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

it.each(Array.from({ length: archives.length + 1 }, (_, index) => index))(
  "publishes only the missing suffix after %i verified packages",
  async (count) => {
    snapshot(...archives.map((_, i) => (i < count ? version : prior)));
    await publishRelease(archives, count ? retry : run);
    expect(writes()).toEqual(
      archives
        .slice(count)
        .map(({ name }) => [
          "publish",
          "--provenance",
          "--access",
          "public",
          "--ignore-scripts",
          "--fetch-retries=0",
          archivePath(name, version)
        ])
    );
  }
);

it("resumes after npm accepted a publish but the response was lost", async () => {
  snapshot(prior, prior, prior);
  publish.mockImplementationOnce(() => {
    throw new Error("lost response");
  });
  await expect(publishRelease(archives, run)).rejects.toThrow("lost response");
  expect(writes()).toHaveLength(1);
  snapshot(version, prior, prior);
  await publishRelease(archives, retry);
  expect(writes().map((args) => args?.at(-1))).toEqual(
    archives.map(({ name }) => archivePath(name, version))
  );
});

it("rejects pre-existing versions on the first attempt", async () => {
  snapshot(version, prior, prior);
  await expect(publishRelease(archives, run)).rejects.toThrow(
    "existing version"
  );
  expect(writes()).toHaveLength(0);
});

it.each([
  [prior, version, prior],
  [version, prior, version],
  [prior, prior, version],
  [prior, prior, "0.2.0"]
])("rejects conflicting or out-of-order groups %s %s %s", async (...tags) => {
  snapshot(...tags);
  await expect(publishRelease(archives, retry)).rejects.toThrow(
    /release order|Inconsistent/u
  );
  expect(writes()).toHaveLength(0);
});

it.each(archives.map((_, index) => index))(
  "stops after package %i if its signature report is incomplete",
  async (index) => {
    snapshot(prior, prior, prior);
    const incomplete = report();
    incomplete.verified.splice(index, 1);
    audit.mockReturnValue(incomplete);
    await expect(publishRelease(archives, run)).rejects.toThrow(
      "Expected one verified"
    );
    expect(writes()).toHaveLength(index + 1);
  }
);

it("preserves audit failures during recovery", async () => {
  snapshot(version, prior, prior);
  audit.mockImplementation(() => {
    throw new Error("Invalid signature");
  });
  await expect(publishRelease(archives, retry)).rejects.toThrow(
    "Invalid signature"
  );
  expect(writes()).toHaveLength(0);
});

it.each([
  { ...retry, id: "43" },
  { ...retry, sha: "b".repeat(40) }
])("rejects provenance from another run or commit %o", async (source) => {
  snapshot(version, prior, prior);
  await expect(publishRelease(archives, source)).rejects.toThrow(
    AssertionError
  );
  expect(writes()).toHaveLength(0);
});

it("rejects provenance for another archive", async () => {
  await expect(
    publishRelease(
      archives.map((pkg) => ({ ...pkg, bytes: Buffer.from("changed") })),
      retry
    )
  ).rejects.toThrow(AssertionError);
});

it("requires a signing certificate for the tagged workflow", async () => {
  const invalid = report();
  invalid.verified[1].attestationBundles[0].bundle.verificationMaterial.certificate.rawBytes =
    Buffer.from("unrecognized").toString("base64");
  audit.mockReturnValue(invalid);
  await expect(publishRelease(archives, retry)).rejects.toThrow("unrecognized");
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

it("stops when the release tag moves before a leaf publish", async () => {
  snapshot(prior, prior, prior);
  remoteTag.mockReturnValueOnce(run.sha).mockReturnValueOnce("changed");
  await expect(publishRelease(archives, run)).rejects.toThrow(
    "Release tag does not match"
  );
  expect(writes()).toHaveLength(1);
});
