import { createHash } from "node:crypto";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { publication } from "../scripts/registry.ts";

vi.mock("node:timers/promises", () => ({
  setTimeout: () => Promise.resolve(),
}));

const pkg = {
  name: "@schema-stage/core",
  version: "1.2.3",
  bytes: Buffer.from("archive"),
};
const manifest = {
  name: pkg.name,
  version: pkg.version,
  dist: {
    integrity: `sha512-${createHash("sha512").update(pkg.bytes).digest("base64")}`,
    tarball: "https://registry.npmjs.org/@schema-stage/core/-/core-1.2.3.tgz",
  },
};
const listing = (version: string) =>
  Response.json({
    "dist-tags": { latest: version },
    versions: { [version]: { ...manifest, version } },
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

it("plans a new version only when the existing package lists an earlier release", async () => {
  registry
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(listing("1.2.2"));
  await expect(publication(pkg, "plan")).resolves.toBe("publish");
});

it("skips an identical release on a partial retry", async () => {
  registry
    .mockResolvedValueOnce(Response.json(manifest))
    .mockResolvedValueOnce(listing(pkg.version))
    .mockResolvedValueOnce(new Response(pkg.bytes));
  await expect(publication(pkg, "plan")).resolves.toBe("skip");
});

it("waits for public metadata, the latest tag and the actual tarball to propagate", async () => {
  registry
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(listing("0.0.0-stage"))
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(listing("1.2.2"))
    .mockResolvedValueOnce(Response.json(manifest))
    .mockResolvedValueOnce(listing("1.2.2"))
    .mockResolvedValueOnce(Response.json(manifest))
    .mockResolvedValueOnce(listing(pkg.version))
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(Response.json(manifest))
    .mockResolvedValueOnce(listing(pkg.version))
    .mockResolvedValueOnce(new Response(pkg.bytes));
  await expect(publication(pkg, "verify")).resolves.toBe("skip");
});

it("rejects different bytes even if registry metadata claims the expected digest", async () => {
  registry
    .mockResolvedValueOnce(Response.json(manifest))
    .mockResolvedValueOnce(listing(pkg.version))
    .mockResolvedValueOnce(new Response("different"));
  await expect(publication(pkg, "plan")).rejects.toThrow(
    "Published bytes differ"
  );
});

it("rejects mismatched integrity before any partial release", async () => {
  registry
    .mockResolvedValueOnce(
      Response.json({
        ...manifest,
        dist: { ...manifest.dist, integrity: "different" },
      })
    )
    .mockResolvedValueOnce(listing(pkg.version));
  await expect(publication(pkg, "plan")).rejects.toThrow("Conflicting");
});

it("does not move latest backwards or treat a registry error as absence", async () => {
  registry
    .mockResolvedValueOnce(missing())
    .mockResolvedValueOnce(listing("1.2.10"));
  await expect(publication(pkg, "plan")).rejects.toThrow("Refusing");
  registry
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(listing("1.2.2"));
  await expect(publication(pkg, "plan")).rejects.toThrow("HTTP 503");
});
