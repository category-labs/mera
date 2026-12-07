// @ts-check

import { readdir, readFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createTwoslasher } from "@ec-ts/twoslash";
import ts from "typescript";
import { loadTwoslashConfig } from "./twoslash-config.mjs";

const { compilerOptions, docsDirectory } = loadTwoslashConfig(
  dirname(dirname(fileURLToPath(import.meta.url)))
);
const contentDirectory = join(docsDirectory, "src/content/docs");

const twoslasher = createTwoslasher({
  compilerOptions,
  shouldGetHoverInfo: () => false,
  tsModule: ts,
  vfsRoot: docsDirectory,
});

const contentFiles = await Promise.all(
  (await readdir(contentDirectory, { recursive: true }))
    .filter((entry) => [".md", ".mdx"].includes(extname(entry)))
    .sort()
    .map(async (entry) => {
      const path = join(contentDirectory, entry);
      return { path, source: await readFile(path, "utf8") };
    })
);

const failures = [];
for (const { path, source } of contentFiles) {
  const codeFence =
    /^```(?<language>tsx?)(?:[^\n]*)\r?\n(?<code>[\s\S]*?)^```\s*$/gmu;

  for (const match of source.matchAll(codeFence)) {
    const { language, code } = match.groups ?? {};
    if (language === undefined || code === undefined) {
      continue;
    }

    try {
      twoslasher(code, language, {
        handbookOptions: { noStaticSemanticInfo: true },
      });
    } catch (error) {
      const line = source.slice(0, match.index).split("\n").length;
      const relativePath = path.slice(docsDirectory.length + 1);
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${relativePath}:${line}\n${message}`);
    }
  }
}

if (failures.length > 0) {
  throw new Error(`TypeScript code blocks failed:\n\n${failures.join("\n\n")}`);
}
