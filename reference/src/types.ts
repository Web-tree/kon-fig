import type { Json, JsonObject } from "./json";

export const SCOPES = [
  "declaration",
  "system",
  "global",
  "context-shared",
  "context-personal",
  "project-shared",
  "project-personal",
  "checkout",
  "environment",
  "invocation",
] as const;
export type Scope = (typeof SCOPES)[number];
export type Authority = "privileged" | "shared";

export type Severity = "error" | "warning" | "info";

export interface Diagnostic {
  code: string;
  severity: Severity;
  message: string;
  pointer?: string;
  secret?: string;
  context?: string;
  contexts?: string[];
  layer?: Source;
}

/** Thrown when resolution cannot continue; carries the diagnostics that say why. */
export class ResolutionError extends Error {
  constructor(public diagnostics: Diagnostic[]) {
    super(diagnostics.map((d) => `${d.code}: ${d.message}`).join("; "));
  }
}

export const fail = (code: string, message: string, extra: Partial<Diagnostic> = {}): never => {
  throw new ResolutionError([{ code, severity: "error", message, ...extra }]);
};

/** Where a value came from. */
export interface Source {
  scope: Scope;
  context?: string;
  profile?: string;
  /** For a value put back by a default restoration: the layer that asked for it. */
  restoredBy?: Source;
}

export interface SettingMetadata {
  description?: string;
  allowedScopes?: Scope[];
  recommendedScope?: Scope;
  atomic?: boolean;
  personal?: boolean;
  securitySensitive?: boolean;
  pathKind?: "file" | "folder";
  pathBase?: "document" | "workspace";
  pathMustExist?: boolean;
}

export interface SecretDeclaration {
  description?: string;
  required: boolean;
  requiredWhen?: JsonObject;
  audience?: string;
  allowEmpty?: boolean;
  recommendedScope?: Scope;
  /** A binding used when no layer binds the secret. */
  default?: Binding;
}

export interface EnvironmentBinding {
  pointer: string;
  encoding: "string" | "json";
}

export interface Declaration {
  formatVersion: 1;
  id: string;
  schemaVersion: number;
  name?: string;
  description?: string;
  schema: JsonObject;
  defaults?: JsonObject;
  settings?: Record<string, SettingMetadata>;
  secrets?: Record<string, SecretDeclaration>;
  environment?: Record<string, EnvironmentBinding>;
  profiles?: string[];
  extensions?: JsonObject;
  requiredExtensions?: string[];
}

export interface Binding {
  provider: string;
  parameters: JsonObject;
  audience?: string;
  cacheEnv?: string;
}

/** The operations of one layer, with or without its envelope. */
export interface Operations {
  values?: JsonObject;
  unset?: string[];
  useDefault?: string[];
  bindings?: Record<string, Binding | null>;
}

export interface LayerDocument extends Operations {
  formatVersion: 1;
  componentId: string;
  schemaVersion: number;
  values: JsonObject;
}

/** One layer handed to composition: its place in the order, its authority and what it does. */
export interface Layer extends Operations {
  scope: Scope;
  context?: string;
  profile?: string;
  authority: Authority;
}

export type { Json, JsonObject };
