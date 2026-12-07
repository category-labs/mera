# mera PRF demo

Interactive standalone page showing how a passkey PRF output derives BIP-39,
EVM, and Solana account data.

## Development

Build the mera library before starting or building this app:

```sh
npm ci
npm run build
npm run dev -w demos/prf
```

The production build writes to `docs/public/prf-demo/`:

```sh
npm test -w demos/prf
npm run build -w demos/prf
```

## Embed

Hosted at `https://mera.category.xyz/prf-demo/`. This snippet resizes the iframe
to match content height (up to 1600px):

```html
<iframe
  data-mera-prf-demo
  src="https://mera.category.xyz/prf-demo/"
  title="mera passkey PRF model"
  style="display:block;width:100%;height:900px;border:0"
></iframe>
<script>
  const frame = document.querySelector("iframe[data-mera-prf-demo]");

  window.addEventListener("message", (event) => {
    if (
      event.origin !== "https://mera.category.xyz" ||
      event.source !== frame.contentWindow ||
      event.data?.type !== "mera:prf-demo:resize" ||
      !Number.isFinite(event.data.height) ||
      event.data.height <= 0
    ) {
      return;
    }

    frame.style.height = `${Math.min(1600, Math.ceil(event.data.height))}px`;
  });
</script>
```

Only content height crosses the frame boundary; inputs and derived values stay
inside the frame.
