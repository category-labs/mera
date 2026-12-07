// @ts-check

import { dirname } from "node:path";
import ts from "typescript";

/** @param {string} searchDirectory */
function loadTwoslashConfig(searchDirectory) {
  const tsConfigPath = ts.findConfigFile(
    searchDirectory,
    ts.sys.fileExists,
    "tsconfig.twoslash.json"
  );
  if (tsConfigPath === undefined) {
    throw new Error(
      `Could not find tsconfig.twoslash.json from ${searchDirectory}`
    );
  }

  const docsDirectory = dirname(tsConfigPath);
  const configFile = ts.readConfigFile(tsConfigPath, ts.sys.readFile);
  if (configFile.error !== undefined) {
    throw new Error(formatDiagnostic(configFile.error));
  }

  const parsedConfig = ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    docsDirectory,
    undefined,
    tsConfigPath
  );
  if (parsedConfig.errors.length > 0) {
    throw new Error(parsedConfig.errors.map(formatDiagnostic).join("\n"));
  }

  return { compilerOptions: parsedConfig.options, docsDirectory };
}

/** @param {ts.Diagnostic} diagnostic */
function formatDiagnostic(diagnostic) {
  return ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n");
}

export { loadTwoslashConfig };
