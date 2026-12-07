# mera docs

The documentation website, built with [Astro Starlight](https://starlight.astro.build). TypeScript examples compile against the local library workspace.

```sh
npm ci
npm run build
npm run dev -w docs      # local dev server
npm run build -w docs    # static site in docs/dist/
npm run preview -w docs  # serve the built site
```

`npm run build:site` builds the library, the web and PRF demos, and the documentation site in deployment order.

Pages live in `src/content/docs/` as Markdown or MDX. Twoslash typechecks every TypeScript and TSX block and adds type and JSDoc hovers; hidden setup above `// ---cut---` keeps examples self-contained.

Styling lives in `src/styles/mera.css`. The landing page is `src/components/Hero.astro`, which embeds the web demo via `src/components/DemoEmbed.astro`.

Authoring guidance (page structure, voice, review checklist) lives in [AGENTS.md](./AGENTS.md).
