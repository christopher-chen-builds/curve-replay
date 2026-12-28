# Curve Replay

Two days, two very different ways for the 10-year minus 2-year Treasury spread to rise by 10 basis points. Reveal both dates, then step through 749 historical observations or hold one date fixed and replay the rest.

![January’s two-year yield fell 12 bp while August’s ten-year yield rose 12 bp. Both spreads increased by 10 bp.](docs/desktop.png)

## Run offline

With Python 3.10 or newer, run this from the repository root.

```sh
python3 scripts/build.py
```

Open `dist/index.html` directly in a browser. The single file contains the data, styles and scripts. It also works under a static project subdirectory. There are no runtime packages, live requests, accounts or telemetry.

**Try it.** Choose **Reveal both days** and **Explore A**. Press the right arrow on the date slider to step from Friday, January 12 to Tuesday, January 16, 2024. Unlock the start for adjacent observations. Home jumps to the first allowed date and End to the last. When typing dates, press Enter or leave the field to apply the change, or Escape to cancel. **Reset** restores example A. **Story** returns to the paired view. Copy link preserves the two dates, for example `#compare=2024-01-11,2024-01-12`. When opened from disk, it copies just that fragment to keep the local path private.

## Reproduce January 12

Find January 11 and 12 in [the 2024 CSV](data/raw/Treasury-2024.csv). Multiply percentages by 100 to get integer basis points. Subtract the 2-year yield from the 10-year yield on each day, then subtract the earlier spread from the later spread.

| Observations | 2Y, bp | 10Y, bp | Spread, bp | Change |
|---|---:|---:|---:|---:|
| Jan 11 → 12, 2024 | 426 → 414 | 398 → 396 | −28 → −18 | +10 bp |
| Aug 2 → 3, 2023 | 488 → 490 | 408 → 420 | −80 → −70 | +10 bp |
| Mar 10 → 13, 2023 | 460 → 403 | 370 → 355 | −90 → −48 | +42 bp |

The [January 2024 observations](data/raw/Treasury-2024.csv) show the two-year’s largest drop that month on January 12. In [August 2023](data/raw/Treasury-2023.csv), the ten-year posted its largest one-day gain of the month on August 3. Each move produced its month’s largest steepening. Both spreads stayed negative.

March 10 to 13 was a Friday-to-Monday step. Its 42 bp steepening was the largest of the 748 intervals in the [three Treasury snapshots](data/README.md). The build compares consecutive observations, grouping changes by their ending month. These rankings describe the size of each move and leave its cause open.

[Source ledger and data dictionary](data/README.md) · [Mobile view](docs/mobile.png) · [Share image](docs/share.png)

## Verify

Python builds and audits the three snapshots. Node.js 22 or 24 runs the independent check and tests. Browser tests use installed Chrome or the executable specified by `CHROME_PATH`. They serve only the built file on a temporary loopback port.

```sh
npm ci --ignore-scripts
npm run build
npm test
npm run browser
npm run capture
```

The final command repeats browser checks and refreshes the three PNGs. The check workflow runs without publishing. The independent audit compares every compiled yield and adjacent spread change with the CSV strings.

This independent experiment by Christopher Chen covers historical U.S. Treasury daily par yields through December 31, 2025. It cannot identify the cause of a move or predict a recession. See [rights and notices](NOTICES.md).
