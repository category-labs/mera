# Contributing to mera

Issues and pull requests are welcome. Focused fixes can go directly to a pull request. Open an issue before starting broad work or a public API change so the approach can be discussed first.

Participation in the project is governed by [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).

## Repository guidance

[AGENTS.md](./AGENTS.md) defines the repository's design, API, documentation, TypeScript, and review principles. Changes to the documentation website follow the additional structure and mechanics in [docs/AGENTS.md](./docs/AGENTS.md).

## Development

The repository requires Node.js 26 or newer and npm 12. Install every workspace from the root:

```sh
npm ci
npx playwright install chromium
```

`npx playwright install chromium` is needed once per machine for the browser tests in `npm test` and `npm run test:demos`.

Run the checks relevant to the change:

```sh
npm run check         # repository lint and format checks
npm test              # library tests
npm run test:demos    # web, Vue, extension, PRF, and shared demo code
npm run check:mobile  # mobile typecheck and Android export
npm run check:docs    # documentation snippets and site build
npm run check:pack    # package contents, exports, and public types
npm run check:all     # every check above
```

Run `npm run check` on every change. Biome checks formatting and lint across the repository (including CSS and SVG), and `npm run format` applies safe fixes. Biome's Astro formatter can need two passes; if `npm run check` still flags an `.astro` file, run `npm run format` again. Run `npm run check:pack` when packaged files, exports, types, or package metadata change; it also typechecks built public types without DOM libs for React Native.

Each demo's README covers running it on its own: [extension](./demos/extension/README.md), [mobile](./demos/mobile/README.md), and [PRF model](./demos/prf/README.md). The web and Vue demos build against the library, so build it first:

```sh
npm run build
npm run dev -w demos/web
npm run dev -w demos/vue
```

Build the production site, including the embedded web demo and the standalone PRF model:

```sh
npm run build:site
```

## Releases

A GitHub workflow publishes `@category-labs/mera` to npm. To release:

1. Bump `version` in `library/package.json` and merge to `main`.
2. Push a matching `v<version>` tag on the merge commit:

   ```sh
   git tag v0.2.0
   git push origin v0.2.0
   ```

3. Once published, create the GitHub release from that tag with release notes.

The workflow builds and publishes in one job so provenance covers the built artifact. Before writing to npm, it verifies that the tag matches `library/package.json` and that the version is not already published.

Publishing uses npm trusted publishing with no npm token stored in the repository. Renaming the repository or workflow file requires updating the trusted publisher settings on npmjs.com. Triggering the workflow manually from the Actions tab runs a dry run without publishing.
