// Path settings, resolved lexically. Existence, kind and symlink checks need a filesystem and are
// left to a Filesystem-profile implementation; POSIX paths only.

import { fail, type Authority, type SettingMetadata } from "./types";

function normalize(path: string): string {
  const out: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") out.pop();
    else out.push(segment);
  }
  return `/${out.join("/")}`;
}

export interface PathSource {
  authority: Authority;
  /** The directory of the document that supplied the value; absent when there is no trusted base. */
  directory?: string;
}

export function resolvePathValue(
  value: unknown,
  metadata: SettingMetadata,
  source: PathSource,
  /** `directory` is the directory the request is resolved for, used when there is no checkout. */
  place: { home?: string; checkout?: string; directory?: string },
  pointer: string,
): string {
  if (typeof value !== "string" || value === "") return fail("invalid-value", `${pointer} must be a path`, { pointer });
  const denied = (why: string): never => fail("path-denied", `${pointer}: ${why}`, { pointer });

  if (value === "~" || value.startsWith("~/")) {
    if (source.authority !== "privileged") denied("a home-relative path is not allowed from a shared source");
    if (!place.home) denied("there is no home directory to resolve ~ against");
    return normalize(`${place.home}/${value.slice(1)}`);
  }
  if (value.startsWith("/")) {
    if (source.authority !== "privileged") denied("an absolute path is not allowed from a shared source");
    return normalize(value);
  }
  const base = metadata.pathBase === "workspace" ? (place.checkout ?? place.directory) : source.directory;
  if (!base) denied(metadata.pathBase === "workspace" ? "there is no workspace to resolve against" : "there is no trusted base to resolve against");
  const root = normalize(base!);
  const resolved = normalize(`${root}/${value}`);
  if (source.authority === "shared" && resolved !== root && !resolved.startsWith(root === "/" ? "/" : `${root}/`)) {
    denied("the path leaves the directory it resolves against");
  }
  return resolved;
}
