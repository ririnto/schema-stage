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

export const confirmTags = async ({ name }: Archive, latest: string) => {
  deepStrictEqual(
    await readTags(name),
    { latest },
    `Dist-tags changed during verification of ${name}`
  );
};

const checkTags = (tags: Tags, { name, version }: Archive) => {
  deepStrictEqual(
    Object.keys(tags),
    ["latest"],
    `Unexpected dist-tag for ${name}`
  );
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
  if (item.dist.attestations === undefined) {
    return false;
  }
  strictEqual(item.dist.attestations.provenance.predicateType, provenance);
  strictEqual(
    item.dist.attestations.url,
    `${registry}/-/npm/v1/attestations/${pkg.name.replace("/", "%2f")}@${pkg.version}`
  );
  return true;
};

const consistent = (
  listing: Listing,
  metadata: Listing,
  tags: Tags,
  pkg: Archive
) => {
  const { name, version } = pkg;
  checkTags(tags, pkg);
  const { latest } = tags;
  for (const info of [listing, metadata]) {
    strictEqual(info.name, name);
    checkTags(info["dist-tags"], pkg);
    if (
      !isDeepStrictEqual(tags, info["dist-tags"]) ||
      latest === staged ||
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

const status = async (pkg: Archive, previous?: string) => {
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
    !consistent(listing, metadata, tags, pkg)
  ) {
    return;
  }
  const { latest } = tags;
  if (previous && latest !== version) {
    strictEqual(latest, previous, `Unexpected latest for ${name}`);
  }
  const entry = listing.versions[version];
  const details = metadata.versions[version];
  if (
    !manifest &&
    !Object.hasOwn(listing.versions, version) &&
    !Object.hasOwn(metadata.versions, version) &&
    latest !== version
  ) {
    return previous ? undefined : latest;
  }
  if (!(manifest && entry && details)) {
    return;
  }
  const tarball = `${registry}/${name}/-/${name.split("/").at(-1)}-${version}.tgz`;
  const integrity = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
  const ready = [manifest, entry, details].map((item) =>
    checkManifest(item, pkg, tarball, integrity)
  );
  deepStrictEqual(manifest.repository, pkg.repository);
  deepStrictEqual(details.repository, pkg.repository);
  if (
    latest !== version ||
    ready.includes(false) ||
    !(await artifactsReady(manifest, bytes))
  ) {
    return;
  }
  return latest;
};

export const publication = (pkg: Archive, previous?: string) => {
  const retries = 48;
  const poll = async (remaining: number): Promise<string> => {
    const latest = await status(pkg, previous);
    if (latest) {
      ok(
        remaining === retries || latest === pkg.version,
        `Inconsistent absence for ${pkg.name}@${pkg.version}`
      );
      console.error(`${pkg.name} on npm: latest=${latest}`);
      return latest;
    }
    if (!remaining) {
      throw new Error(
        `Timed out waiting for ${pkg.name}@${pkg.version} on npm`
      );
    }
    await setTimeout(10_000);
    return poll(remaining - 1);
  };
  return poll(retries);
};
