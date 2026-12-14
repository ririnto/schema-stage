import { strictEqual } from "node:assert";
import { createHash } from "node:crypto";
import { setTimeout } from "node:timers/promises";

interface Package {
  bytes: Buffer;
  name: string;
  version: string;
}

interface Manifest {
  dist: { integrity: string; tarball: string };
  name: string;
  version: string;
}

interface Listing {
  "dist-tags": { latest: string };
  versions: Record<string, Manifest>;
}

const registry = "https://registry.npmjs.org";
const install =
  "application/vnd.npm.install-v1+json, application/json; q=0.8, */*";

const request = async (url: string, accept: string) => {
  const response = await fetch(url, {
    headers: { accept },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) {
    return;
  }
  if (!response.ok) {
    throw new Error(`Registry returned HTTP ${response.status} for ${url}`);
  }
  return response;
};

const status = async ({ name, version, bytes }: Package) => {
  const url = `${registry}/${name.replace("/", "%2f")}`;
  const [exact, index] = await Promise.all([
    request(`${url}/${version}`, "application/json"),
    request(url, install),
  ]);
  const manifest: Manifest | undefined = await exact?.json();
  const listing: Listing | undefined = await index?.json();
  const latest = listing?.["dist-tags"].latest;
  const entry = listing?.versions[version];
  const tarball = `${registry}/${name}/-/${name.split("/").at(-1)}-${version}.tgz`;
  const integrity = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
  const checkManifest = (item?: Manifest) => {
    if (item && item.version !== "0.0.0-stage") {
      strictEqual(item.name, name);
      strictEqual(item.version, version);
      strictEqual(item.dist.tarball, tarball);
      strictEqual(
        item.dist.integrity,
        integrity,
        `Conflicting ${name}@${version}`
      );
    }
  };
  checkManifest(manifest);
  checkManifest(entry);
  if (!latest || latest === "0.0.0-stage" || !listing?.versions[latest]) {
    return "pending";
  }
  if (latest.localeCompare(version, "en", { numeric: true }) > 0) {
    throw new Error(`Refusing to replace ${name}@${latest} with ${version}`);
  }
  if (!(manifest || entry) && latest !== version) {
    return "missing";
  }
  if (
    manifest?.version !== version ||
    entry?.version !== version ||
    latest !== version
  ) {
    return "pending";
  }
  const response = await request(tarball, "application/octet-stream");
  if (!response) {
    return "pending";
  }
  if (!bytes.equals(new Uint8Array(await response.arrayBuffer()))) {
    throw new Error(`Published bytes differ for ${name}@${version}`);
  }
  return "available";
};

export const publication = (pkg: Package, mode: "plan" | "verify") => {
  const poll = async (remaining: number): Promise<"skip" | "publish"> => {
    const state = await status(pkg);
    if (state === "available") {
      console.error(`Verified ${pkg.name}@${pkg.version} on npm`);
      return "skip";
    }
    if (state === "missing" && mode === "plan") {
      return "publish";
    }
    if (!remaining) {
      throw new Error(
        `Timed out waiting for ${pkg.name}@${pkg.version} on npm`
      );
    }
    await setTimeout(10_000);
    return poll(remaining - 1);
  };
  return poll(36);
};
