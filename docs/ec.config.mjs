// @ts-check

import { fileURLToPath } from "node:url";
import { defineEcConfig } from "@astrojs/starlight/expressive-code";
import ecTwoSlash from "expressive-code-twoslash";
import { loadTwoslashConfig } from "./scripts/twoslash-config.mjs";

const { compilerOptions, docsDirectory } = loadTwoslashConfig(
  fileURLToPath(new URL(".", import.meta.url))
);

export default defineEcConfig({
  plugins: [
    ecTwoSlash({
      cwd: docsDirectory,
      tsConfigPath: "tsconfig.twoslash.json",
      // expressive-code-twoslash reads tsConfigPath only to locate tsLibDirectory;
      // pass the parsed options so rendered hovers match check:snippets.
      twoslashOptions: { compilerOptions },
      includeJsDoc: true,
      instanceConfigs: {
        twoslash: {
          // expressive-code-twoslash ignores `false`; an always-matching
          // trigger applies Twoslash to every block in the configured languages.
          explicitTrigger: /^/u,
          languages: ["ts", "tsx"],
        },
      },
    }),
  ],
});
