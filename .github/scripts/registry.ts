import { deepStrictEqual, ok, strictEqual } from "node:assert";
import { createHash } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";

import { stable } from "./archive.ts";
import type { Archive } from "./archive.ts";
import { object, objects, text } from "./json.ts";
import { provenance, registry } from "./provenance.ts";

type Metadata = Record<string, unknown>;

const install =
  "application/vnd.npm.install-v1+json, application/json; q=0.8, */*";
const staged = "0.0.0-stage";

const request = async (url: string, accept = "application/json") => {
  const response = await fetch(url, {
    headers: { accept, "cache-control": "no-cache" },
    redirect: "error",
    signal: AbortSignal.timeout(10_000)
  });
  if (response.status === 404) {
    return null;
  }
  if (response.status !== 200) {
    throw new Error(`Registry returned HTTP ${response.status} for ${url}`);
  }
  return response;
};

const readJSON = async (url: string, accept?: string) => {
  const response = await request(url, accept);
  return response ? object(await response.json()) : null;
};

const readTags = async (name: string) =>
  await readJSON(`${registry}/-/package/${name.replace("/", "%2f")}/dist-tags`);

export const confirmTags = async ({ name }: Archive, latest: string) => {
  deepStrictEqual(
    await readTags(name),
    { latest },
    `Dist-tags changed during verification of ${name}`
  );
};

const checkTags = (tags: Metadata, { name, version }: Archive) => {
  deepStrictEqual(
    Object.keys(tags),
    ["latest"],
    `Unexpected dist-tag for ${name}`
  );
  const latest = text(tags.latest);
  if (latest !== staged) {
    ok(stable.test(latest), `Unknown latest for ${name}`);
    ok(
      latest.localeCompare(version, "en", { numeric: true }) <= 0,
      `Refusing to replace ${name}@${latest} with ${version}`
    );
  }
};

const checkManifest = (
  item: Metadata,
  pkg: Archive,
  tarball: string,
  integrity: string
) => {
  strictEqual(item.name, pkg.name);
  strictEqual(item.version, pkg.version);
  const dist = object(item.dist);
  strictEqual(dist.tarball, tarball);
  strictEqual(
    dist.integrity,
    integrity,
    `Conflicting ${pkg.name}@${pkg.version}`
  );
  deepStrictEqual(item.dependencies, pkg.dependencies);
  deepStrictEqual(item.peerDependencies, pkg.peerDependencies);
  if (dist.attestations === undefined) {
    return false;
  }
  strictEqual(
    object(object(dist.attestations).provenance).predicateType,
    provenance
  );
  strictEqual(
    object(dist.attestations).url,
    `${registry}/-/npm/v1/attestations/${pkg.name.replace("/", "%2f")}@${pkg.version}`
  );
  return true;
};

const coherentStagingHistory = (
  listing: Metadata,
  metadata: Metadata,
  { name }: Archive
) => {
  const abbreviated = object(listing.versions)[staged];
  const full = object(metadata.versions)[staged];
  if (abbreviated === undefined || full === undefined) {
    return abbreviated === full;
  }
  const records = [object(abbreviated), object(full)];
  strictEqual(records[1].stub, true, `Unknown staging record for ${name}`);
  const tarball = `${registry}/${name}/-/${name.split("/").at(-1)}-${staged}.tgz`;
  const integrity = text(object(records[0].dist).integrity);
  ok(
    /^sha512-[A-Za-z0-9+/]{86}==$/u.test(integrity),
    `Invalid staging integrity for ${name}`
  );
  for (const record of records) {
    strictEqual(record.name, name, `Conflicting staging package for ${name}`);
    strictEqual(
      record.version,
      staged,
      `Conflicting staging version for ${name}`
    );
    const dist = object(record.dist);
    strictEqual(
      dist.tarball,
      tarball,
      `Conflicting staging tarball for ${name}`
    );
    strictEqual(
      dist.integrity,
      integrity,
      `Conflicting staging integrity for ${name}`
    );
  }
  return true;
};

const consistent = (
  listing: Metadata,
  metadata: Metadata,
  tags: Metadata,
  pkg: Archive
) => {
  const { name, version } = pkg;
  checkTags(tags, pkg);
  const latest = text(tags.latest);
  for (const info of [listing, metadata]) {
    strictEqual(info.name, name);
    checkTags(object(info["dist-tags"]), pkg);
    const versions = object(info.versions);
    const current = versions[latest];
    const candidate = versions[version];
    if (
      !isDeepStrictEqual(tags, info["dist-tags"]) ||
      latest === staged ||
      current === undefined ||
      (candidate !== undefined && object(candidate).version === staged)
    ) {
      return false;
    }
    strictEqual(object(current).name, name);
    strictEqual(object(current).version, latest);
    for (const release of Object.keys(versions)) {
      ok(
        release === version ||
          release === staged ||
          (stable.test(release) &&
            release.localeCompare(latest, "en", { numeric: true }) <= 0),
        `Unexpected release ${name}@${release}`
      );
    }
  }
  return coherentStagingHistory(listing, metadata, pkg);
};

const artifactsReady = async (
  { name, version, bytes }: Archive,
  tarball: string,
  attestationUrl: string
) => {
  const response = await request(tarball, "application/octet-stream");
  if (!response) {
    return false;
  }
  ok(
    bytes.equals(new Uint8Array(await response.arrayBuffer())),
    `Published bytes differ for ${name}@${version}`
  );
  const evidence = await readJSON(attestationUrl);
  if (!evidence) {
    return false;
  }
  const attestations = objects(evidence.attestations);
  for (const item of attestations) {
    const { payload } = object(object(item.bundle).dsseEnvelope);
    ok(
      typeof item.predicateType === "string" &&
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

const readPublication = async (
  { name, version }: Archive,
  previous?: string
) => {
  const url = `${registry}/${name.replace("/", "%2f")}`;
  const [manifest, listing, metadata] = await Promise.all([
    readJSON(`${url}/${version}`),
    readJSON(url, install),
    readJSON(url)
  ]);
  const initial = previous === undefined;
  if (initial) {
    ok(
      manifest ?? listing ?? metadata,
      `No public npm package for ${name}. Complete first-publication setup before the direct release.`
    );
  }
  const tags = await readTags(name);
  if (
    initial &&
    tags?.latest === staged &&
    isDeepStrictEqual(tags, listing?.["dist-tags"]) &&
    isDeepStrictEqual(tags, metadata?.["dist-tags"])
  ) {
    throw new Error(
      `${name} has a staging placeholder. Complete first-publication setup before the direct release.`
    );
  }
  return { manifest, listing, metadata, tags };
};

const status = async (pkg: Archive, previous?: string) => {
  const { name, version } = pkg;
  const { manifest, listing, metadata, tags } = await readPublication(
    pkg,
    previous
  );
  if (!(tags && listing && metadata)) {
    return null;
  }
  if (
    manifest?.version === staged ||
    !consistent(listing, metadata, tags, pkg)
  ) {
    return null;
  }
  const latest = text(tags.latest);
  if (previous !== undefined && latest !== version) {
    strictEqual(latest, previous, `Unexpected latest for ${name}`);
  }
  const listed = object(listing.versions);
  const entry = listed[version];
  const all = object(metadata.versions);
  const details = all[version];
  if (
    !manifest &&
    !Object.hasOwn(listed, version) &&
    !Object.hasOwn(all, version) &&
    latest !== version
  ) {
    return previous === undefined ? latest : null;
  }
  if (!manifest || entry === undefined || details === undefined) {
    return null;
  }
  const tarball = `${registry}/${name}/-/${name.split("/").at(-1)}-${version}.tgz`;
  const integrity = `sha512-${createHash("sha512").update(pkg.bytes).digest("base64")}`;
  const ready = [manifest, object(entry), object(details)].map((item) =>
    checkManifest(item, pkg, tarball, integrity)
  );
  deepStrictEqual(manifest.repository, pkg.repository);
  deepStrictEqual(object(details).repository, pkg.repository);
  if (
    latest !== version ||
    ready.includes(false) ||
    !(await artifactsReady(
      pkg,
      tarball,
      text(object(object(manifest.dist).attestations).url)
    ))
  ) {
    return null;
  }
  return latest;
};

export const publication = async (pkg: Archive, previous?: string) => {
  const retries = 48;
  const poll = async (remaining: number): Promise<string> => {
    const latest = await status(pkg, previous);
    if (latest !== null) {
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
    return await poll(remaining - 1);
  };
  return await poll(retries);
};
