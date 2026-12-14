export const archivePath = (name: string, version: string) =>
  `./artifacts/${name.replace("@", "").replace("/", "-")}-${version}.tgz`;
