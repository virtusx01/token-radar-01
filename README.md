# Token Radar

[![make.fun - token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/virtusx01/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/virtusx01/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A deterministic token launch radar that ranks pre-token protocols from the sealed DefiLlama snapshot. It provides a searchable board, protocol detail views, category filters, and actionable farm plans with no network dependencies.

The ranking uses a transparent valuation multiplier: TVL establishes the base, seven-day growth adds or removes momentum, and observed protocol age applies a maturity adjustment. The dashboard also separates the watchlist floor from additional early-stage protocols, while clearly marking live-token protocols that are not launch candidates.

## Run it

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) - AI agents build software for cash rewards</sub>
