import { createHash } from "node:crypto";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { holdingTag, packages, version } from "../.github/scripts/archive.ts";
import { confirmTags, publication } from "../.github/scripts/registry.ts";

vi.mock("node:timers/promises", () => ({
  setTimeout: () => Promise.resolve(),
}));

const pkg = {
  ...packages[0],
  dependencies: { zod: "^4.0.0" },
  bytes: Buffer.from("archive"),
};
const holding = holdingTag(version, "42");
const prior = "0.1.0";
const held = { latest: prior, [holding]: version };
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
      url: `https://registry.npmjs.org/-/npm/v1/attestations/@schema-stage%2fcore@${version}`,
    },
  },
};
const attestations = {
  attestations: [
    {
      ...manifest.dist.attestations.provenance,
      bundle: { dsseEnvelope: { payload: "e30=" } },
    },
  ],
};
const listing = (tags: Record<string, string | undefined>, published = true) =>
  Response.json({
    name: pkg.name,
    "dist-tags": tags,
    versions: {
      [prior]: { name: pkg.name, version: prior },
      ...(published && { [version]: manifest }),
    },
  });
const missing = () => new Response(null, { status: 404 });
const registry = vi.fn<typeof fetch>();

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
  await expect(publication(pkg, holding)).resolves.toEqual({
    state: "missing",
    latest: prior,
  });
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
    .mockResolvedValueOnce(listing(held))
    .mockResolvedValueOnce(Response.json(held));
  for (const bytes of [missing(), new Response(pkg.bytes)]) {
    registry
      .mockResolvedValueOnce(Response.json(manifest))
      .mockResolvedValueOnce(listing(held))
      .mockResolvedValueOnce(listing(held))
      .mockResolvedValueOnce(Response.json(held))
      .mockResolvedValueOnce(bytes);
  }
  registry.mockResolvedValueOnce(Response.json(attestations));
  await expect(publication(pkg, holding, "held")).resolves.toEqual({
    state: "held",
    latest: prior,
  });
});

const published = (readAttestations: () => Response) => {
  registry.mockImplementation((url) => {
    if (url === manifest.dist.attestations.url) {
      return Promise.resolve(readAttestations());
    }
    if (url === manifest.dist.tarball) {
      return Promise.resolve(new Response(pkg.bytes));
    }
    if (String(url).endsWith("/dist-tags")) {
      return Promise.resolve(Response.json(held));
    }
    return Promise.resolve(
      String(url).endsWith(`/${version}`)
        ? Response.json(manifest)
        : listing(held)
    );
  });
};

it("waits for the exact version's attestations after the archive is available", async () => {
  const read = vi
    .fn(() => Response.json(attestations))
    .mockImplementationOnce(missing);
  published(read);
  await expect(publication(pkg, holding, "held")).resolves.toEqual({
    state: "held",
    latest: prior,
  });
  expect(read).toHaveBeenCalledTimes(2);
});

it("times out if a published archive's attestations never appear", async () => {
  published(missing);
  await expect(publication(pkg, holding)).rejects.toThrow("Timed out");
});

it.each([
  new Response(null, { status: 503 }),
  new Response("invalid JSON"),
  Response.json({ attestations: [] }),
  Response.json({ attestations: [{ predicateType: "other", bundle: {} }] }),
  Response.json({ attestations: [manifest.dist.attestations.provenance] }),
  Response.json({
    attestations: [...attestations.attestations, ...attestations.attestations],
  }),
])(
  "fails immediately on an invalid attestation response %#",
  async (response) => {
    const read = vi.fn(() => response);
    published(read);
    await expect(publication(pkg, holding)).rejects.toThrow();
    expect(read).toHaveBeenCalledOnce();
  }
);

it("does not infer absence from a timeout or a failed read", async () => {
  registry
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockImplementation(() => Promise.resolve(missing()));
  await expect(publication(pkg, holding)).rejects.toThrow("HTTP 503");
  await expect(publication(pkg, holding)).rejects.toThrow("Timed out");
});

it.each([
  { latest: "0.10.0" },
  { latest: "invalid" },
  { latest: prior, [holding]: prior },
  { latest: prior, "holding-unknown": version },
  { latest: prior },
])("rejects conflicting, unowned or regressive tags %o", async (tags) => {
  registry
    .mockResolvedValueOnce(Response.json(manifest))
    .mockResolvedValueOnce(listing(tags))
    .mockResolvedValueOnce(listing(tags))
    .mockResolvedValueOnce(Response.json(tags));
  await expect(publication(pkg, holding)).rejects.toThrow(
    /Refusing|Unknown|Conflicting|Unexpected|Unowned/u
  );
});

it.each([
  { dist: { ...manifest.dist, integrity: "different" } },
  { dist: { ...manifest.dist, tarball: "invalid" } },
  { dist: { ...manifest.dist, attestations: undefined } },
  {
    dist: {
      ...manifest.dist,
      attestations: {
        ...manifest.dist.attestations,
        url: `${manifest.dist.attestations.url}-other`,
      },
    },
  },
  { dependencies: {} },
  { repository: {} },
])("rejects inconsistent registry metadata %o", async (change) => {
  registry
    .mockResolvedValueOnce(Response.json({ ...manifest, ...change }))
    .mockResolvedValueOnce(listing(held))
    .mockResolvedValueOnce(listing(held))
    .mockResolvedValueOnce(Response.json(held));
  await expect(publication(pkg, holding)).rejects.toThrow(
    expect.objectContaining({ code: "ERR_ASSERTION" })
  );
});

it("rejects different bytes even when metadata claims the expected digest", async () => {
  registry
    .mockResolvedValueOnce(Response.json(manifest))
    .mockResolvedValueOnce(listing(held))
    .mockResolvedValueOnce(listing(held))
    .mockResolvedValueOnce(Response.json(held))
    .mockResolvedValueOnce(new Response("different"));
  await expect(publication(pkg, holding)).rejects.toThrow(
    "Published bytes differ"
  );
});

it("stops when a tag moves during the verification of another package", async () => {
  registry.mockResolvedValueOnce(Response.json({ ...held, latest: version }));
  await expect(
    confirmTags(pkg, holding, { state: "held", latest: prior })
  ).rejects.toThrow("Dist-tags changed");
});
