# ArtCompute

Micro-grants for open-source AI art. Free GPU hours on Modal for artists and developers to train on top of open AI art models — LoRAs, finetunes, control vectors, dataset experiments, open model research.

Apply in Discord, get an AI-powered review in minutes, and receive a **Modal GPU Sandbox with raw SSH access** (L40S / A100-80GB / H100). Start, stop and kill machines conversationally; the bot DMs you a paste-ready agent connection string with a scoped key and pinned host keys.

## Treasury & Donations

ArtCompute is funded by a Solana treasury. SOL donated to the treasury is converted into Modal compute credits that fund the GPU pool.

```
FBXSuVueW9Z1U2RmgmYazAX1GGdzay75AKHD9ijJpszq
```

View on [Solscan](https://solscan.io/account/FBXSuVueW9Z1U2RmgmYazAX1GGdzay75AKHD9ijJpszq).

A [Banodoco](https://banodoco.ai) project.

## Development

```
npm install
npm run dev
```

## Build

```
npm run build
```

## Serve (production)

```
npm run start
```

Serves `dist/` with [`serve`](https://www.npmjs.com/package/serve) on `$PORT` (defaults to `3000`). Railway builds with `npm run build` and starts with `npm run start`.
