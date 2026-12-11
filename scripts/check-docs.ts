/** Check the documentation navigation, relative Markdown links and JSON syntax. */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { Glob } from "bun";

const FENCE = /^ {0,3}(`{3,}|~{3,})[^]*?^ {0,3}\1[`~]*[ \t]*$/gm;
const INLINE_CODE = /(?<!`)(`+)(?!`)[^]+?(?<!`)\1(?!`)/g;
const LINK = /\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

/** Link targets outside code that point at repository files. */
export function relativeLinks(markdown: string): string[] {
  const text = markdown.replace(FENCE, "").replace(INLINE_CODE, "");
  return [...text.matchAll(LINK)]
    .map(([, link]) => link ?? "")
    .filter((link) => !link.includes("://") && !link.startsWith("#") && !link.startsWith("mailto:"))
    .map((link) => link.split("#", 1)[0] ?? "")
    .filter(Boolean);
}

/** Files under root, skipping installed packages and hidden directories such as .git and .orca. */
function visibleFiles(root: string, pattern: string): string[] {
  return [...new Glob(pattern).scanSync({ cwd: root })]
    .filter((p) => !p.split("/").includes("node_modules"))
    .sort()
    .map((p) => join(root, p));
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export function checkDocs(root: string): void {
  const docs = join(root, "docs");
  const nav: { pages: string[] }[] = JSON.parse(readFileSync(join(docs, "navigation.json"), "utf8"));
  const pages = nav.flatMap((section) => section.pages);
  assert(pages.length === new Set(pages).size, "Duplicate navigation entry");
  const actual = new Set(
    visibleFiles(docs, "**/*.md").map((p) => relative(docs, p)).filter((p) => p !== "README.md"),
  );
  const mismatch = [...pages.filter((p) => !actual.has(p)), ...[...actual].filter((p) => !pages.includes(p))];
  assert(mismatch.length === 0, `Navigation mismatch: ${mismatch.join(", ")}`);
  for (const page of pages) {
    const front = readFileSync(join(docs, page), "utf8").split("---", 3);
    assert(front[0] === "" && front[1]?.includes("title:"), `${page}: missing title frontmatter`);
    assert(front[1]?.includes("description:"), `${page}: missing description frontmatter`);
  }
  for (const path of visibleFiles(root, "**/*.json")) {
    try {
      JSON.parse(readFileSync(path, "utf8"));
    } catch (error) {
      throw new Error(`${relative(root, path)}: invalid JSON (${(error as Error).message})`);
    }
  }
  const missing = visibleFiles(root, "**/*.md").flatMap((path) =>
    relativeLinks(readFileSync(path, "utf8"))
      .filter((target) => !existsSync(resolve(dirname(path), target)))
      .map((target) => `${relative(root, path)}: missing ${target}`),
  );
  assert(missing.length === 0, `Broken relative links:\n${missing.join("\n")}`);
}

if (import.meta.main) {
  try {
    checkDocs(resolve(import.meta.dir, ".."));
    console.log("Documentation navigation, relative links and JSON syntax OK");
  } catch (error) {
    console.error(`check-docs: ${(error as Error).message}`);
    process.exit(1);
  }
}
