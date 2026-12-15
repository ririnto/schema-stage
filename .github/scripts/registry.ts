import { deepStrictEqual, ok, strictEqual } from "node:assert";
import { createHash } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";

import { stable } from "./archive.ts";
import type { Archive } from "./archive.ts";
import { provenance, registry } from "./provenance.ts";

interface Manifest extends Omit<Archive, "bytes"> {
  dist: {
    attestations: { provenance: { predicateType: string }; url: string };
    integrity: string;
    tarball: string;
  };
}

type Tags = Record<string, string>;

interface Listing {
  "dist-tags": Tags;
  name: string;
  versions: Record<string, Manifest>;
}

export type State = "missing" | "held" | "promoted" | "complete";

const install =
  "application/vnd.npm.install-v1+json, application/json; q=0.8, */*";
const staged = "0.0.0-stage";

const request = async (url: string, accept = "application/json") => {
  const response = await fetch(url, {
    headers: { accept, "cache-control": "no-cache" },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) {
    return;
  }
  if (response.status !== 200) {
    throw new Error(`Registry returned HTTP ${response.status} for ${url}`);
  }
  return response;
};

const readJSON = async <T>(
  url: string,
  accept?: string
): Promise<T | undefined> => {
  const response = await request(url, accept);
  if (!response) {
    return;
  }
  const data = await response.json();
  ok(
    data && typeof data === "object" && !Array.isArray(data),
    `Invalid metadata at ${url}`
  );
  return data;
};

const readTags = (name: string) =>
  readJSON<Tags>(`${registry}/-/package/${name.replace("/", "%2f")}/dist-tags`);

export const confirmTags = async (
  { name, version }: Archive,
  holding: string,
  { state, latest }: { state: State; latest: string }
) => {
  deepStrictEqual(
    await readTags(name),
    state === "promoted" || state === "held"
      ? { latest, [holding]: version }
      : { latest },
    `Dist-tags changed during verification of ${name}`
  );
};

const checkTags = (tags: Tags, holding: string, { name, version }: Archive) => {
  ok(
    Object.keys(tags).every((tag) => tag === "latest" || tag === holding),
    `Unexpected dist-tag for ${name}`
  );
  if (tags[holding] !== undefined && tags[holding] !== staged) {
    strictEqual(tags[holding], version, `Conflicting holding tag for ${name}`);
  }
  if (tags.latest !== staged) {
    ok(stable.test(tags.latest), `Unknown latest for ${name}`);
    ok(
      tags.latest.localeCompare(version, "en", { numeric: true }) <= 0,
      `Refusing to replace ${name}@${tags.latest} with ${version}`
    );
  }
};

const checkManifest = (
  item: Manifest,
  pkg: Archive,
  tarball: string,
  integrity: string
) => {
  strictEqual(item.name, pkg.name);
  strictEqual(item.version, pkg.version);
  strictEqual(item.dist.tarball, tarball);
  strictEqual(
    item.dist.integrity,
    integrity,
    `Conflicting ${pkg.name}@${pkg.version}`
  );
  deepStrictEqual(item.dependencies, pkg.dependencies);
  deepStrictEqual(item.peerDependencies, pkg.peerDependencies);
  strictEqual(item.dist.attestations?.provenance.predicateType, provenance);
  strictEqual(
    item.dist.attestations.url,
    `${registry}/-/npm/v1/attestations/${pkg.name.replace("/", "%2f")}@${pkg.version}`
  );
};

const consistent = (
  listing: Listing,
  metadata: Listing,
  tags: Tags,
  pkg: Archive,
  holding: string
) => {
  const { name, version } = pkg;
  checkTags(tags, holding, pkg);
  const { latest } = tags;
  for (const info of [listing, metadata]) {
    strictEqual(info.name, name);
    checkTags(info["dist-tags"], holding, pkg);
    if (
      !isDeepStrictEqual(tags, info["dist-tags"]) ||
      latest === staged ||
      tags[holding] === staged ||
      !info.versions[latest] ||
      info.versions[version]?.version === staged ||
      Object.hasOwn(info.versions, staged)
    ) {
      return false;
    }
    strictEqual(info.versions[latest].name, name);
    strictEqual(info.versions[latest].version, latest);
    for (const release of Object.keys(info.versions)) {
      ok(
        release === version ||
          (stable.test(release) &&
            release.localeCompare(latest, "en", { numeric: true }) <= 0),
        `Unexpected release ${name}@${release}`
      );
    }
  }
  return true;
};

const artifactsReady = async (
  { name, dist, version }: Manifest,
  bytes: Buffer
) => {
  const response = await request(dist.tarball, "application/octet-stream");
  if (!response) {
    return false;
  }
  ok(
    bytes.equals(new Uint8Array(await response.arrayBuffer())),
    `Published bytes differ for ${name}@${version}`
  );
  const evidence = await readJSON<{
    attestations: {
      predicateType: string;
      bundle: { dsseEnvelope: { payload: string } };
    }[];
  }>(dist.attestations.url);
  if (!evidence) {
    return false;
  }
  const { attestations } = evidence;
  ok(Array.isArray(attestations), `Invalid attestations for ${name}`);
  for (const item of attestations) {
    const payload = item?.bundle?.dsseEnvelope?.payload;
    ok(
      typeof item?.predicateType === "string" &&
        item.predicateType &&
        typeof payload === "string" &&
        payload,
      `Malformed attestation for ${name}`
    );
  }
  strictEqual(
    attestations.filter((item) => item.predicateType === provenance).length,
    1,
    `Expected one provenance bundle for ${name}`
  );
  return true;
};

const status = async (pkg: Archive, holding: string) => {
  const { name, version, bytes } = pkg;
  const url = `${registry}/${name.replace("/", "%2f")}`;
  const [manifest, listing, metadata, tags] = await Promise.all([
    readJSON<Manifest>(`${url}/${version}`),
    readJSON<Listing>(url, install),
    readJSON<Listing>(url),
    readTags(name),
  ]);
  if (!(tags && listing && metadata)) {
    return;
  }
  if (
    manifest?.version === staged ||
    !consistent(listing, metadata, tags, pkg, holding)
  ) {
    return;
  }
  const { latest } = tags;
  const entry = listing.versions[version];
  const details = metadata.versions[version];
  if (
    !manifest &&
    !Object.hasOwn(listing.versions, version) &&
    !Object.hasOwn(metadata.versions, version) &&
    !tags[holding] &&
    latest !== version
  ) {
    return { state: "missing", latest } as const;
  }
  if (!(manifest && entry && details)) {
    return;
  }
  const tarball = `${registry}/${name}/-/${name.split("/").at(-1)}-${version}.tgz`;
  const integrity = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
  for (const item of [manifest, entry, details]) {
    checkManifest(item, pkg, tarball, integrity);
  }
  deepStrictEqual(manifest.repository, pkg.repository);
  deepStrictEqual(details.repository, pkg.repository);
  ok(tags[holding] || latest === version, `Unowned version ${name}@${version}`);
  if (!(await artifactsReady(manifest, bytes))) {
    return;
  }
  if (latest !== version) {
    return { state: "held", latest } as const;
  }
  return { state: tags[holding] ? "promoted" : "complete", latest } as const;
};

export const publication = (
  pkg: Archive,
  holding: string,
  expected?: State
) => {
  const poll = async (
    remaining: number
  ): Promise<{ state: State; latest: string }> => {
    const result = await status(pkg, holding);
    if (result && (!expected || result.state === expected)) {
      console.error(`${pkg.name}@${pkg.version} on npm: ${result.state}`);
      return result;
    }
    if (!remaining) {
      throw new Error(
        `Timed out waiting for ${pkg.name}@${pkg.version} on npm`
      );
    }
    await setTimeout(10_000);
    return poll(remaining - 1);
  };
  return poll(48);
};
