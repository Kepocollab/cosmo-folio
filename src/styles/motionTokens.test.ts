import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const STYLES_DIR = path.dirname(fileURLToPath(import.meta.url));

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function readStyleFiles(): Array<{ name: string; content: string }> {
  return readdirSync(STYLES_DIR)
    .filter((name) => name.endsWith(".css"))
    .sort()
    .map((name) => ({
      name,
      content: stripCssComments(readFileSync(path.join(STYLES_DIR, name), "utf8")),
    }));
}

function extractRootBlock(tokensCss: string): string {
  const match = /:root\s*\{([^}]*)\}/.exec(tokensCss);
  return match?.[1] ?? "";
}

function extractCssRulesForSelector(css: string, needle: string): string[] {
  const blocks: string[] = [];
  const blockPattern = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null = blockPattern.exec(css);
  while (match !== null) {
    const selector = match[1];
    const body = match[2];
    if (selector.includes(needle)) blocks.push(body);
    match = blockPattern.exec(css);
  }
  return blocks;
}

describe("motion tokens and focus hygiene", () => {
  it("declares every referenced --ease-* and --dur-* token inside :root in tokens.css", () => {
    const files = readStyleFiles();
    const tokensFile = files.find((f) => f.name === "tokens.css");
    expect(tokensFile).toBeDefined();

    const rootBlock = extractRootBlock(tokensFile?.content ?? "");
    const declared = new Set<string>();
    const declPattern = /(--(?:ease|dur)-[a-z0-9-]+)\s*:/gi;
    let declMatch: RegExpExecArray | null = declPattern.exec(rootBlock);
    while (declMatch !== null) {
      declared.add(declMatch[1]);
      declMatch = declPattern.exec(rootBlock);
    }

    const referenced = new Set<string>();
    const refPattern = /var\(\s*(--(?:ease|dur)-[a-z0-9-]+)/gi;
    for (const file of files) {
      let refMatch: RegExpExecArray | null = refPattern.exec(file.content);
      while (refMatch !== null) {
        referenced.add(refMatch[1]);
        refMatch = refPattern.exec(file.content);
      }
    }

    expect(declared.size).toBeGreaterThan(0);
    expect(referenced.size).toBeGreaterThan(0);

    const missing = [...referenced].filter((token) => !declared.has(token));
    expect(missing).toEqual([]);
  });

  it("avoids outline: auto across all stylesheets", () => {
    const files = readStyleFiles();
    const offenders = files
      .filter((f) => /outline\s*:\s*auto\b/i.test(f.content))
      .map((f) => f.name);

    expect(offenders).toEqual([]);
  });

  it("keeps .js-field:focus flat with zero hardcoded --accent-tint focus shadow", () => {
    const files = readStyleFiles();
    const focusBodies = files.flatMap((f) => extractCssRulesForSelector(f.content, ".js-field:focus"));

    expect(focusBodies.length).toBeGreaterThan(0);
    for (const body of focusBodies) {
      expect(body).not.toMatch(/--accent-tint/i);
      const shadows = [...body.matchAll(/box-shadow\s*:\s*([^;]+)/gi)].map((m) => m[1].trim().toLowerCase());
      for (const value of shadows) expect(value).toBe("none");
    }
    expect(focusBodies.some((body) => /box-shadow\s*:\s*none\b/i.test(body))).toBe(true);
  });

  it("avoids grid-template-rows transitions, transition: all, and box-shadow transitions", () => {
    const files = readStyleFiles();
    expect(
      files.filter((f) => /grid-template-rows\s*:/i.test(f.content) || /transition(?:-property)?\s*:[^;]*grid-template-rows/i.test(f.content)).map((f) => f.name),
    ).toEqual([]);
    expect(
      files.filter((f) => /transition(?:-property)?\s*:\s*all\b/i.test(f.content)).map((f) => f.name),
    ).toEqual([]);
    expect(
      files.filter((f) => /transition(?:-property)?\s*:[^;]*box-shadow/i.test(f.content)).map((f) => f.name),
    ).toEqual([]);
  });

  it("removes dead .js-segmented-active selector and provides .js-touch-visible", () => {
    const files = readStyleFiles();
    const glassCss = files.find((f) => f.name === "glass.css")?.content ?? "";
    const baseCss = files.find((f) => f.name === "base.css")?.content ?? "";
    expect(glassCss).not.toContain("js-segmented-active");
    expect(glassCss).not.toContain("--surface-active");
    expect(baseCss).toMatch(/\.js-touch-visible\s*\{/);
  });
});
