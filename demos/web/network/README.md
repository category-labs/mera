# Demo network

A private, disposable network the demo runs against, one Railway service for
the `evm/` directory. The network holds no real value: state is wiped on
every restart, and the house stakes accounts with play money on demand.

`evm/` runs anvil from [Foundry](https://getfoundry.sh) with
`--network monad` behind a guard server (`evm/server.mts`). The guard
forwards an explicit allowlist of read-only JSON-RPC methods plus
`eth_sendRawTransaction`, refuses everything else (including anvil's cheat and
unlocked-account methods), and adds three behaviors of its own:

- `demo_fundAccount(address)` tops a balance below 100 DEMON up by 10,000
  and is a no-op otherwise.
- At boot it deploys the demo's stock contract
  (`evm/contracts/DemoStock.sol`) from the committed bytecode
  (`evm/demoStock.mts`) and reports its address through `demo_market`.
- It runs anvil with interval mining: one block a second holds every
  transaction sent since the last, which keeps the head block's timestamp,
  and with it the stock price, on the wall clock.

Run it locally with Docker. The image downloads an amd64 binary, so the
platform flag keeps it working on other hosts, such as Apple Silicon:

```sh
docker build --platform linux/amd64 -t demo-evm demos/web/network/evm \
  && docker run --rm --platform linux/amd64 -p 8545:8545 demo-evm
```

Then point the demo at it via `demos/web/.env` (see `demos/web/.env.example`).
