import { createHash } from "node:crypto";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { packages } from "../.github/scripts/archive.ts";
import { confirmTags, publication } from "../.github/scripts/registry.ts";

vi.mock("node:timers/promises", () => ({
  setTimeout: async () => {}
}));

const version = "0.9.0";
const pkg = {
  ...packages[0],
  version,
  dependencies: { zod: "^4.0.0" },
  bytes: Buffer.from("archive")
};
const prior = "0.1.0";
const current = { latest: version };
const manifest = {
  name: pkg.name,
  version,
  repository: pkg.repository,
  dependencies: pkg.dependencies,
  dist: {
    integrity: `sha512-${createHash("sha512").update(pkg.bytes).digest("base64")}`,
    tarball: `https://registry.npmjs.org/@schema-stage/core/-/core-${version}.tgz`,
    attestations: {
      provenance: { predicateType: "https://slsa.dev/provenance/v1" },
      url: `https://registry.npmjs.org/-/npm/v1/attestations/@schema-stage%2fcore@${version}`
    }
  }
};
const attestations = {
  attestations: [
    {
      ...manifest.dist.attestations.provenance,
      bundle: { dsseEnvelope: { payload: "e30=" } }
    }
  ]
};
const listing = (tags: Record<string, string | undefined>, published = true) =>
  Response.json({
    name: pkg.name,
    "dist-tags": tags,
    versions: {
      [prior]: { name: pkg.name, version: prior },
      ...(published && { [version]: manifest })
    }
  });
const missing = () => new Response(null, { status: 404 });
const registry =
  vi.fn<(url: string, options?: RequestInit) => Response | Promise<Response>>();

beforeEach(() => {
  vi.stubGlobal("fetch", registry);
});

afterEach(() => {
  registry.mockReset();
  vi.unstubAllGlobals();
});

it("requires agreement on absence and a known lower latest", async () => {
  const tags = { latest: prior };
  registry
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(listing(tags, false))
    .mockResolvedValueOnce(listing(tags, false))
    .mockResolvedValueOnce(Response.json(tags));
  await expect(publication(pkg)).resolves.toBe(prior);
});

it("does not republish when evidence disappears during a preflight read", async () => {
  const tags = { latest: prior };
  for (const response of [Response.json(manifest), missing()]) {
    registry
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce(listing(tags, false))
      .mockResolvedValueOnce(listing(tags, false))
      .mockResolvedValueOnce(Response.json(tags));
  }
  await expect(publication(pkg)).rejects.toThrow("Inconsistent absence");
});

it("waits through stale 404s, staging metadata, missing bytes and tag propagation", async () => {
  const old = { latest: prior };
  registry
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(Response.json({ version: "0.0.0-stage" }))
    .mockResolvedValueOnce(listing(old, false))
    .mockResolvedValueOnce(listing(old, false))
    .mockResolvedValueOnce(Response.json(old))
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(listing(old, false))
    .mockResolvedValueOnce(listing(old, false))
    .mockResolvedValueOnce(Response.json(old))
    .mockResolvedValueOnce(Response.json(manifest))
    .mockResolvedValueOnce(listing(old, false))
    .mockResolvedValueOnce(listing(current))
    .mockResolvedValueOnce(Response.json(current));
  for (const bytes of [missing(), new Response(pkg.bytes)]) {
    registry
      .mockResolvedValueOnce(Response.json(manifest))
      .mockResolvedValueOnce(listing(current))
      .mockResolvedValueOnce(listing(current))
      .mockResolvedValueOnce(Response.json(current))
      .mockResolvedValueOnce(bytes);
  }
  registry.mockResolvedValueOnce(Response.json(attestations));
  await expect(publication(pkg, prior)).resolves.toBe(version);
});

const published = (readAttestations: () => Response) => {
  registry.mockImplementation((url) => {
    if (url === manifest.dist.attestations.url) {
      return readAttestations();
    }
    if (url === manifest.dist.tarball) {
      return new Response(pkg.bytes);
    }
    if (url.endsWith("/dist-tags")) {
      return Response.json(current);
    }
    return url.endsWith(`/${version}`)
      ? Response.json(manifest)
      : listing(current);
  });
};

it("waits for the exact version's attestations after the archive is available", async () => {
  const read = vi
    .fn<() => Response>(() => Response.json(attestations))
    .mockImplementationOnce(missing);
  published(read);
  await expect(publication(pkg, prior)).resolves.toBe(version);
  expect(read).toHaveBeenCalledTimes(2);
});

it("times out if a published archive's attestations never appear", async () => {
  published(missing);
  await expect(publication(pkg)).rejects.toThrow("Timed out");
});

it.each([
  new Response(null, { status: 503 }),
  new Response("invalid JSON"),
  Response.json({ attestations: [] }),
  Response.json({ attestations: [{ predicateType: "other", bundle: {} }] }),
  Response.json({ attestations: [manifest.dist.attestations.provenance] }),
  Response.json({
    attestations: [...attestations.attestations, ...attestations.attestations]
  })
])(
  "fails immediately on an invalid attestation response %#",
  async (response) => {
    const read = vi.fn<() => Response>(() => response);
    published(read);
    await expect(publication(pkg)).rejects.toThrow(Error);
    expect(read).toHaveBeenCalledOnce();
  }
);

it("does not infer absence from a timeout or a failed read", async () => {
  registry
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValue(missing());
  await expect(publication(pkg)).rejects.toThrow("HTTP 503");
  await expect(publication(pkg, prior)).rejects.toThrow("Timed out");
});

it.each([
  { latest: "0.10.0" },
  { latest: "invalid" },
  { latest: prior, beta: version },
  {}
])("rejects conflicting or regressive tags %o", async (tags) => {
  registry
    .mockResolvedValueOnce(Response.json(manifest))
    .mockResolvedValueOnce(listing(tags))
    .mockResolvedValueOnce(listing(tags))
    .mockResolvedValueOnce(Response.json(tags));
  await expect(publication(pkg)).rejects.toThrow(
    /Refusing|Unknown|Unexpected/u
  );
});

it.each([
  { dist: { ...manifest.dist, integrity: "different" } },
  { dist: { ...manifest.dist, tarball: "invalid" } },
  {
    dist: {
      ...manifest.dist,
      attestations: {
        ...manifest.dist.attestations,
        url: `${manifest.dist.attestations.url}-other`
      }
    }
  },
  { dependencies: {} },
  { repository: {} }
])("rejects inconsistent registry metadata %o", async (change) => {
  registry
    .mockResolvedValueOnce(Response.json({ ...manifest, ...change }))
    .mockResolvedValueOnce(listing(current))
    .mockResolvedValueOnce(listing(current))
    .mockResolvedValueOnce(Response.json(current));
  await expect(publication(pkg)).rejects.toThrow(
    expect.objectContaining({ code: "ERR_ASSERTION" })
  );
});

it("rejects different bytes even when metadata claims the expected digest", async () => {
  registry
    .mockResolvedValueOnce(Response.json(manifest))
    .mockResolvedValueOnce(listing(current))
    .mockResolvedValueOnce(listing(current))
    .mockResolvedValueOnce(Response.json(current))
    .mockResolvedValueOnce(new Response("different"));
  await expect(publication(pkg)).rejects.toThrow("Published bytes differ");
});

it("stops when a tag moves during verification", async () => {
  registry.mockResolvedValueOnce(Response.json(current));
  await expect(confirmTags(pkg, prior)).rejects.toThrow("Dist-tags changed");
});

it("does not infer a missing release when only the alias lags", async () => {
  const tags = { latest: prior };
  registry.mockImplementation((url) => {
    if (url.endsWith("/dist-tags")) {
      return Response.json(tags);
    }
    return url.endsWith(version) ? Response.json(manifest) : listing(tags);
  });
  await expect(publication(pkg)).rejects.toThrow("Timed out");
});

it("waits for attestation metadata before accepting a published version", async () => {
  published(() => Response.json(attestations));
  registry.mockResolvedValueOnce(
    Response.json({
      ...manifest,
      dist: { ...manifest.dist, attestations: undefined }
    })
  );
  await expect(publication(pkg, prior)).resolves.toBe(version);
});

it("rejects a different prior tag while waiting for publication", async () => {
  const tags = { latest: prior };
  registry
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(listing(tags, false))
    .mockResolvedValueOnce(listing(tags, false))
    .mockResolvedValueOnce(Response.json(tags));
  await expect(publication(pkg, "0.2.0")).rejects.toThrow("Unexpected latest");
});

it.each(["@schema-stage/web", "@schema-stage/vue", "@schema-stage/core"])(
  "blocks direct publication with a clear diagnostic when %s has no public package",
  async (name) => {
    registry.mockImplementation((url) =>
      url.endsWith("/dist-tags")
        ? new Response(null, { status: 401 })
        : missing()
    );
    await expect(publication({ ...pkg, name })).rejects.toThrow(
      `No public npm package for ${name}`
    );
    expect(registry).toHaveBeenCalledTimes(3);
  }
);

it.each(["@schema-stage/web", "@schema-stage/vue", "@schema-stage/core"])(
  "blocks direct publication for %s when npm exposes only a staging placeholder",
  async (name) => {
    const tags = { latest: "0.0.0-stage" };
    const placeholder = () =>
      Response.json({ name, "dist-tags": tags, versions: {} });
    registry
      .mockResolvedValueOnce(missing())
      .mockResolvedValueOnce(placeholder())
      .mockResolvedValueOnce(placeholder())
      .mockResolvedValueOnce(Response.json(tags));
    await expect(publication({ ...pkg, name })).rejects.toThrow(
      "has a staging placeholder"
    );
  }
);

const placeholderVersion = "0.0.0-stage";
const placeholder = (name: string) => ({
  name,
  version: placeholderVersion,
  dist: {
    tarball: `https://registry.npmjs.org/${name}/-/${name.split("/").at(-1)}-${placeholderVersion}.tgz`,
    integrity: `sha512-${createHash("sha512").update("placeholder").digest("base64")}`
  }
});
const stagingListing = (
  name: string,
  tags: Record<string, string>,
  history: Record<string, unknown> | undefined,
  candidate?: Record<string, unknown>
) =>
  Response.json({
    name,
    "dist-tags": tags,
    versions: {
      [prior]: { name, version: prior },
      ...(history === undefined ? {} : { [placeholderVersion]: history }),
      ...(candidate === undefined ? {} : { [version]: candidate })
    }
  });

it.each(["@schema-stage/web", "@schema-stage/vue", "@schema-stage/core"])(
  "accepts coherent inactive staging history for %s before publishing a missing release",
  async (name) => {
    const stub = placeholder(name);
    const tags = { latest: prior };
    registry
      .mockResolvedValueOnce(missing())
      .mockResolvedValueOnce(stagingListing(name, tags, stub))
      .mockResolvedValueOnce(
        stagingListing(name, tags, {
          ...stub,
          stub: true,
          description: "Temporary package placeholder for staged publishing"
        })
      )
      .mockResolvedValueOnce(Response.json(tags));
    await expect(publication({ ...pkg, name })).resolves.toBe(prior);
    expect(registry).toHaveBeenCalledTimes(4);
  }
);

it("does not infer absence when only one packument exposes historical staging", async () => {
  const name = "@schema-stage/vue";
  const stub = placeholder(name);
  const tags = { latest: prior };
  for (const full of [undefined, { ...stub, stub: true }]) {
    registry
      .mockResolvedValueOnce(missing())
      .mockResolvedValueOnce(stagingListing(name, tags, stub))
      .mockResolvedValueOnce(stagingListing(name, tags, full))
      .mockResolvedValueOnce(Response.json(tags));
  }
  await expect(publication({ ...pkg, name })).rejects.toThrow(
    "Inconsistent absence"
  );
});

it.each([
  { stub: false },
  { name: "@schema-stage/other" },
  { version: "0.1.0" },
  {
    dist: {
      ...placeholder("@schema-stage/vue").dist,
      integrity: "sha512-different"
    }
  },
  {
    dist: {
      ...placeholder("@schema-stage/vue").dist,
      tarball: "https://registry.npmjs.org/other.tgz"
    }
  }
])("blocks contradictory historical staging metadata %#", async (change) => {
  const name = "@schema-stage/vue";
  const stub = placeholder(name);
  const tags = { latest: prior };
  registry
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(stagingListing(name, tags, stub))
    .mockResolvedValueOnce(
      stagingListing(name, tags, { ...stub, stub: true, ...change })
    )
    .mockResolvedValueOnce(Response.json(tags));
  await expect(publication({ ...pkg, name })).rejects.toThrow(/staging/u);
  expect(registry).toHaveBeenCalledTimes(4);
});

it("still rejects unknown prerelease history rather than treating it as staging", async () => {
  const tags = { latest: prior };
  const { name } = pkg;
  const history = Response.json({
    name,
    "dist-tags": tags,
    versions: {
      [prior]: { name, version: prior },
      "0.0.0-other": { name, version: "0.0.0-other" }
    }
  });
  registry
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(history)
    .mockResolvedValueOnce(stagingListing(name, tags, undefined))
    .mockResolvedValueOnce(Response.json(tags));
  await expect(publication(pkg)).rejects.toThrow("Unexpected release");
});

const manifestFor = (name: string) => ({
  ...manifest,
  name,
  dist: {
    ...manifest.dist,
    tarball: `https://registry.npmjs.org/${name}/-/${name.split("/").at(-1)}-${version}.tgz`,
    attestations: {
      ...manifest.dist.attestations,
      url: `https://registry.npmjs.org/-/npm/v1/attestations/${name.replace("/", "%2f")}@${version}`
    }
  }
});

it.each(["@schema-stage/web", "@schema-stage/vue"])(
  "requires the exact published %s archive and attestation evidence despite inactive staging history",
  async (name) => {
    const stub = placeholder(name);
    const newManifest = manifestFor(name);
    registry
      .mockResolvedValueOnce(Response.json(newManifest))
      .mockResolvedValueOnce(stagingListing(name, current, stub, newManifest))
      .mockResolvedValueOnce(
        stagingListing(name, current, { ...stub, stub: true }, newManifest)
      )
      .mockResolvedValueOnce(Response.json(current))
      .mockResolvedValueOnce(new Response(pkg.bytes))
      .mockResolvedValueOnce(Response.json(attestations));
    await expect(publication({ ...pkg, name }, prior)).resolves.toBe(version);
    expect(registry).toHaveBeenCalledTimes(6);
  }
);

it.each([
  ["integrity", "Conflicting @schema-stage/vue"],
  ["bytes", "Published bytes differ"],
  ["attestation", "Timed out"]
] as const)(
  "retains the exact candidate %s gate with inactive staging history",
  async (failure, message) => {
    const name = "@schema-stage/vue";
    const stub = placeholder(name);
    const original = manifestFor(name);
    const candidate =
      failure === "integrity"
        ? {
            ...original,
            dist: { ...original.dist, integrity: "sha512-conflicting" }
          }
        : original;
    registry.mockImplementation((url, options) => {
      if (url === original.dist.tarball) {
        return new Response(failure === "bytes" ? "different" : pkg.bytes);
      }
      if (url === original.dist.attestations.url) {
        return failure === "attestation"
          ? missing()
          : Response.json(attestations);
      }
      if (url.endsWith("/dist-tags")) {
        return Response.json(current);
      }
      if (url.endsWith(`/${version}`)) {
        return Response.json(candidate);
      }
      const accept = new Headers(options?.headers).get("accept");
      return stagingListing(
        name,
        current,
        accept === "application/json" ? { ...stub, stub: true } : stub,
        candidate
      );
    });
    await expect(publication({ ...pkg, name }, prior)).rejects.toThrow(message);
  }
);
