// Contexts: rule matching, remote normalization and the order of the chain.

import { fail, type Diagnostic } from "./types";

export interface Rule {
  kind: "project" | "remote" | "path";
  operator: "exact" | "prefix" | "glob";
  value: string;
  ignoreCase?: boolean;
}

export interface ContextDefinition {
  id: string;
  parent?: string;
  /** Rules of the shared definition: remote and project. */
  match?: Rule[];
  /** Rules of the personal definition: path and project. */
  personalMatch?: Rule[];
}

export interface Facts {
  projectId?: string;
  remotes?: string[];
  paths?: string[];
  /** Whether the checkout is approved for its project. */
  approvedCheckout?: boolean;
}

export interface Selection {
  explicit?: string;
  none?: boolean;
}

export interface ChainEntry {
  id: string;
  via: "remote" | "project" | "path" | "parent" | "explicit";
  /** The first rule of that kind that matched; absent for `explicit` and `parent`. */
  rule?: Rule;
  /** Whether the workspace is associated with the context, so that its personal layer applies. */
  personal: boolean;
}

export class PatternError extends Error {}

type Part = { kind: "any" } | { kind: "one" } | { kind: "literal"; char: string } | { kind: "set"; negate: boolean; ranges: [number, number][] };

const fold = (char: string, ignoreCase: boolean): string => (ignoreCase && char >= "A" && char <= "Z" ? char.toLowerCase() : char);

function parseSegment(segment: string, ignoreCase: boolean): Part[] {
  const chars = [...segment];
  const parts: Part[] = [];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;
    if (c === "*") {
      if (chars[i + 1] === "*") throw new PatternError("** must be a whole segment");
      parts.push({ kind: "any" });
    } else if (c === "?") {
      parts.push({ kind: "one" });
    } else if (c === "\\") {
      if (i + 1 >= chars.length) throw new PatternError("a pattern cannot end in a backslash");
      parts.push({ kind: "literal", char: fold(chars[++i]!, ignoreCase) });
    } else if (c === "[") {
      let j = i + 1;
      const negate = chars[j] === "!";
      if (negate) j++;
      const ranges: [number, number][] = [];
      let closed = false;
      for (; j < chars.length; j++) {
        if (chars[j] === "]") {
          closed = true;
          break;
        }
        const take = (): string => {
          if (chars[j] === "\\") {
            if (j + 1 >= chars.length) throw new PatternError("a pattern cannot end in a backslash");
            j++;
          }
          return chars[j]!;
        };
        const low = take();
        if (chars[j + 1] === "-" && chars[j + 2] !== undefined && chars[j + 2] !== "]") {
          j += 2;
          const high = take();
          if (high.codePointAt(0)! < low.codePointAt(0)!) throw new PatternError("a range must ascend");
          ranges.push([low.codePointAt(0)!, high.codePointAt(0)!]);
        } else {
          ranges.push([low.codePointAt(0)!, low.codePointAt(0)!]);
        }
      }
      if (!closed || ranges.length === 0) throw new PatternError("a character set must be closed and not empty");
      parts.push({ kind: "set", negate, ranges });
      i = j;
    } else {
      parts.push({ kind: "literal", char: fold(c, ignoreCase) });
    }
  }
  return parts;
}

/** Whether a set holds the character; with ignoreCase, an ASCII letter is tried in both cases. */
function inSet(ranges: [number, number][], char: string, ignoreCase: boolean): boolean {
  const variants = ignoreCase && /^[A-Za-z]$/.test(char) ? [char.toLowerCase(), char.toUpperCase()] : [char];
  return variants.some((one) => ranges.some(([low, high]) => one.codePointAt(0)! >= low && one.codePointAt(0)! <= high));
}

function matchSegment(parts: Part[], subject: string, ignoreCase: boolean): boolean {
  const chars = [...subject];
  // Greedy matching with one backtrack point per `*` is linear in practice and bounded by n*m.
  let p = 0;
  let s = 0;
  let star = -1;
  let mark = 0;
  while (s < chars.length) {
    const part = parts[p];
    const char = chars[s]!;
    const hit =
      part !== undefined &&
      (part.kind === "one" ||
        (part.kind === "literal" && part.char === fold(char, ignoreCase)) ||
        (part.kind === "set" && inSet(part.ranges, char, ignoreCase) !== part.negate));
    if (hit) {
      p++;
      s++;
    } else if (part?.kind === "any") {
      star = p++;
      mark = s;
    } else if (star !== -1) {
      p = star + 1;
      s = ++mark;
    } else {
      return false;
    }
  }
  while (parts[p]?.kind === "any") p++;
  return p === parts.length;
}

/** Splits into segments. Only the leading segment of an absolute path may be empty. */
function segments(text: string, what: string): string[] {
  const parts = text.split("/");
  if (parts.some((part, i) => part === "" && i !== 0)) throw new PatternError(`${what} has an empty segment`);
  return parts;
}

function expandHome(value: string, home: string | undefined): string {
  if (value === "~" || value.startsWith("~/")) {
    if (!home) throw new PatternError("a ~ path needs a home directory");
    return `${home.replace(/\/+$/, "")}${value.slice(1)}`;
  }
  return value;
}

/** Compiles one rule into a predicate over a subject. Throws PatternError for an invalid rule. */
export function compileRule(rule: Rule, home?: string): (subject: string) => boolean {
  if (!["project", "remote", "path"].includes(rule.kind)) throw new PatternError(`unknown rule kind ${JSON.stringify(rule.kind)}`);
  if (!["exact", "prefix", "glob"].includes(rule.operator)) throw new PatternError(`unknown operator ${JSON.stringify(rule.operator)}`);
  if (typeof rule.value !== "string" || rule.value === "") throw new PatternError("a rule needs a value");
  if ([...rule.value].length > 1024) throw new PatternError("a rule value is at most 1024 characters");
  const ignoreCase = rule.ignoreCase === true;
  let value = rule.value;
  if (rule.kind === "path") {
    // In a glob the home directory is literal text, whatever characters it holds.
    value = expandHome(value, rule.operator === "glob" && home !== undefined ? home.replace(/[\\*?[]/g, "\\$&") : home);
    if (!/^(\/|[A-Za-z]:\/)/.test(value) && !/^[A-Za-z]:$/.test(value)) throw new PatternError("a path rule must be absolute or start with ~/");
    if (value.length > 1 && value.endsWith("/")) throw new PatternError("a path rule has no trailing separator");
  }
  const wanted = value === "/" ? [""] : segments(value, "the rule value");
  if (rule.kind !== "path" && wanted[0] === "") throw new PatternError("the rule value has an empty segment");
  if (rule.operator === "glob") {
    // Adjacent `**` segments mean the same as one.
    const compiled = wanted
      .filter((segment, i) => !(segment === "**" && wanted[i - 1] === "**"))
      .map((segment) => (segment === "**" ? null : parseSegment(segment, ignoreCase)));
    return (subject) => {
      const given = subject === "/" ? [""] : subject.split("/");
      // reach[s] says whether the pattern segments so far can consume exactly the first s subject segments.
      let reach = new Array<boolean>(given.length + 1).fill(false);
      reach[0] = true;
      for (const part of compiled) {
        const next = new Array<boolean>(given.length + 1).fill(false);
        if (part === null) {
          let any = false;
          for (let i = 0; i <= given.length; i++) {
            any ||= reach[i]!;
            next[i] = any;
          }
        } else {
          for (let i = 0; i < given.length; i++) if (reach[i] && matchSegment(part, given[i]!, ignoreCase)) next[i + 1] = true;
        }
        reach = next;
      }
      return reach[given.length]!;
    };
  }
  const same = (a: string, b: string) => [...a].map((c) => fold(c, ignoreCase)).join("") === [...b].map((c) => fold(c, ignoreCase)).join("");
  return (subject) => {
    const given = subject === "/" ? [""] : subject.split("/");
    if (rule.operator === "exact" ? given.length !== wanted.length : given.length < wanted.length) return false;
    return wanted.every((segment, i) => same(segment, given[i]!));
  };
}

const DEFAULT_PORTS: Record<string, string> = { ssh: "22", "git+ssh": "22", https: "443", http: "80", git: "9418" };

/** A remote URL as `host[:port]/path`, or null when it is not a usable network remote. */
export function normalizeRemote(url: string): string | null {
  if (url === "" || /[\s\u0000-\u001f\u007f-\u009f\\%?#]/.test(url)) return null;
  let host: string;
  let port: string | undefined;
  let path: string;
  const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):\/\/(?:[^@/]*@)?(\[[0-9A-Fa-f:.]+\]|[^/:@\[\]]+)(?::([0-9]+))?(\/.*)?$/.exec(url);
  if (scheme) {
    const name = scheme[1]!.toLowerCase();
    if (name === "file") return null;
    host = scheme[2]!;
    // A port is written without leading zeros, so that one port has one spelling.
    if (scheme[3] !== undefined && /^0/.test(scheme[3])) return null;
    port = scheme[3] !== undefined && scheme[3] !== DEFAULT_PORTS[name] ? scheme[3] : undefined;
    path = scheme[4] ?? "";
  } else {
    if (url.includes("://")) return null;
    const scp = /^(?:[^@/:]+@)?(\[[0-9A-Fa-f:.]+\]|[^/:@\[\]]+):(.*)$/.exec(url);
    if (!scp) return null;
    host = scp[1]!;
    path = scp[2]!;
    // A single letter before the colon is a drive, not a host: `C:/work/repo` is a local path.
    if (/^[A-Za-z]$/.test(host)) return null;
  }
  path = path.replace(/^\/+/, "").replace(/\/+$/, "").replace(/\.git$/, "");
  if (path === "" || path.split("/").some((segment) => segment === "" || segment === "." || segment === "..")) return null;
  return `${host.toLowerCase()}${port ? `:${port}` : ""}/${path}`;
}

/** The chain of contexts in effect, outermost first. */
export function resolveChain(
  definitions: ContextDefinition[],
  options: { order?: string[]; facts?: Facts; home?: string; selection?: Selection; remoteGrants?: string[] } = {},
): { chain: ChainEntry[]; diagnostics: Diagnostic[]; isAncestor: (a: string, b: string) => boolean } {
  const diagnostics: Diagnostic[] = [];
  const byId = new Map<string, ContextDefinition>();
  /** Contexts whose shared definition is unusable: left out, and an error only when something names them. */
  const unusable = new Map<string, string>();
  const compiled = new Map<string, { rule: Rule; personal: boolean; test: (subject: string) => boolean }[]>();

  for (const definition of definitions) {
    if (byId.has(definition.id) || unusable.has(definition.id)) fail("invalid-context", `context ${definition.id} is defined twice`, { context: definition.id });
    const rules: { rule: Rule; personal: boolean; test: (subject: string) => boolean }[] = [];
    const compile = (list: Rule[] | undefined, personal: boolean, allowed: Rule["kind"][]): string | null => {
      if (list !== undefined && !Array.isArray(list)) return "match is not a list of rules";
      for (const rule of list ?? []) {
        if (typeof rule !== "object" || rule === null || Array.isArray(rule)) return "a rule is not an object";
        if (!allowed.includes(rule.kind)) return `a ${rule.kind} rule does not belong in the ${personal ? "personal" : "shared"} definition`;
        try {
          rules.push({ rule, personal, test: compileRule(rule, options.home) });
        } catch (error) {
          if (error instanceof PatternError) return error.message;
          throw error;
        }
      }
      return null;
    };
    const shared = compile(definition.match, false, ["remote", "project"]);
    if (shared !== null) {
      unusable.set(definition.id, shared);
      diagnostics.push({ code: "invalid-context", severity: "warning", message: `context ${definition.id} is unavailable: ${shared}`, context: definition.id });
      continue;
    }
    const kept = rules.length;
    const personal = compile(definition.personalMatch, true, ["path", "project"]);
    if (personal !== null) {
      // An invalid personal definition keeps the context without its personal rules.
      rules.length = kept;
      diagnostics.push({ code: "invalid-context", severity: "warning", message: `the personal definition of context ${definition.id} is ignored: ${personal}`, context: definition.id });
    }
    byId.set(definition.id, definition);
    compiled.set(definition.id, rules);
  }

  const lookup = (id: string, namedBy: string): ContextDefinition => {
    const found = byId.get(id);
    if (found) return found;
    if (unusable.has(id)) return fail("invalid-context", `${namedBy} names context ${id}, which is unusable: ${unusable.get(id)}`, { context: id });
    return fail("unknown-context", `${namedBy} names context ${id}, which does not exist`, { context: id });
  };

  /** `id` and its ancestors, outermost first. */
  const lineage = (id: string): string[] => {
    const line: string[] = [];
    let current: string | undefined = id;
    while (current !== undefined) {
      if (line.includes(current)) fail("invalid-context", `context parent cycle through ${current}`, { context: current });
      line.push(current);
      const parent: string | undefined = byId.get(current)!.parent;
      if (parent !== undefined) lookup(parent, `context ${current}`);
      current = parent;
    }
    return line.reverse();
  };
  const lineages = new Map<string, string[]>();
  for (const id of byId.keys()) lineages.set(id, lineage(id));
  const order = options.order ?? [];
  for (const id of order) lookup(id, "the order list");
  const isAncestor = (a: string, b: string) => a !== b && (lineages.get(b)?.includes(a) ?? false);

  const facts = options.facts ?? {};
  const subjects: Record<Rule["kind"], string[]> = {
    project: facts.projectId !== undefined ? [facts.projectId] : [],
    remote: facts.remotes ?? [],
    path: facts.paths ?? [],
  };
  // The first matching rule of each kind, per context, and whether a personal rule associated it.
  const matched = new Map<string, Partial<Record<Rule["kind"], Rule>>>();
  const associated = new Set<string>();
  if (!options.selection?.none) {
    for (const [id, rules] of compiled) {
      // The personal definition's rules are tested first, so that `rule` reports the principal's own.
      for (const { rule, personal, test } of [...rules.filter((one) => one.personal), ...rules.filter((one) => !one.personal)]) {
        if (!subjects[rule.kind].some(test)) continue;
        if (!matched.has(id)) matched.set(id, {});
        matched.get(id)![rule.kind] ??= rule;
        // Only the context's own personal rules associate: a path, or a project in an approved checkout.
        if (personal && (rule.kind === "path" || facts.approvedCheckout === true)) associated.add(id);
      }
    }
  }
  for (const id of matched.keys()) {
    if (matched.get(id)!.remote && (options.remoteGrants ?? []).includes(id)) associated.add(id);
  }

  const members = new Set<string>();
  for (const id of matched.keys()) for (const ancestor of lineages.get(id)!) members.add(ancestor);
  const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  const ordered = (ids: string[]) => ids.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));

  const chain: string[] = [];
  const visit = (id: string): void => {
    chain.push(id);
    for (const child of ordered([...members].filter((member) => byId.get(member)!.parent === id))) visit(child);
  };
  for (const root of ordered([...members].filter((member) => byId.get(member)!.parent === undefined))) visit(root);

  const explicit = options.selection?.explicit;
  if (explicit !== undefined) {
    lookup(explicit, "the request");
    for (const ancestor of lineages.get(explicit)!.slice(0, -1)) if (!chain.includes(ancestor)) chain.push(ancestor);
    const at = chain.indexOf(explicit);
    if (at === -1) chain.push(explicit);
    else if (!chain.slice(at + 1).some((later) => isAncestor(explicit, later))) chain.push(...chain.splice(at, 1));
    // Selecting a context associates that context, and no other.
    associated.add(explicit);
  }

  return {
    chain: chain.map((id) => {
      const rules = matched.get(id) ?? {};
      const kind = (["path", "project", "remote"] as const).find((one) => rules[one]);
      return {
        id,
        via: kind ?? (id === explicit ? "explicit" : "parent"),
        ...(kind ? { rule: rules[kind]! } : {}),
        personal: associated.has(id),
      };
    }),
    diagnostics,
    isAncestor,
  };
}
