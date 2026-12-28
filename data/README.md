# Sources and data dictionary

The U.S. Department of the Treasury publishes Daily Treasury Par Yield Curve Rates. These three CSV snapshots were retrieved December 28, 2026. The links open the original annual Treasury tables. The local copies preserve the supplied bytes, including reverse chronological order. [SHA-256 manifest](raw/SHA256SUMS)

| Original table | Local snapshot | First and last observation | Rows |
|---|---|---|---:|
| [2023](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve&field_tdr_date_value=2023) | [CSV](raw/Treasury-2023.csv) | Jan 3 – Dec 29 | 250 |
| [2024](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve&field_tdr_date_value=2024) | [CSV](raw/Treasury-2024.csv) | Jan 2 – Dec 31 | 250 |
| [2025](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve&field_tdr_date_value=2025) | [CSV](raw/Treasury-2025.csv) | Jan 2 – Dec 31 | 249 |

## Build contract

[The Python builder](../scripts/build.py) checks the raw hashes and named schemas, rejects duplicates and sorts all 749 records by market date. The CSV columns are mapped by name. It leaves out 1 Mo, 2 Mo and 4 Mo, plus the 2025-only 1.5 Month field. Blanks in that extra field never shift later columns.

| Index in compiled row | CSV field | Representation |
|---|---|---|
| 0 | Date | MM/DD/YYYY becomes YYYY-MM-DD, a civil date with no time zone |
| 1–2 | 3 Mo, 6 Mo | 3M, 6M |
| 3–8 | 1 Yr, 2 Yr, 3 Yr, 5 Yr, 7 Yr, 10 Yr | 1Y, 2Y, 3Y, 5Y, 7Y, 10Y |
| 9–10 | 20 Yr, 30 Yr | 20Y, 30Y |

Indices 1–10 contain published par yields converted from percent into whole basis points using decimal arithmetic. A yield of 4.26% is 426 bp. A change of 0.10 percentage point is 10 bp. Unexpected sub-basis-point precision fails the build. A blank maps to null. No selected cell is missing in this edition.

**Calculated values.** Spread equals column 8 minus column 4. Change equals ending spread minus starting spread. Positive means steepening, negative means flattening and zero means unchanged. A negative level means inversion between those two maturities. Opposite signs on the two yield changes are identified separately. A missing input makes its difference unavailable. Matching dates are allowed, reversed dates are rejected.

**Reading the plots.** The curve places tenors according to the logarithm of years to maturity, so equal horizontal distances mean equal ratios. The explorer keeps the yield axis fixed during playback. The timeline assigns equal space to each published observation. Lines connect available points for visual comparison, break at missing values and supply no estimated rates. There are no calendar-day fills, live quotes, forecasts, random draws or user-edited rates. Date choices affect the comparison only. The record ends on December 31, 2025.

**Rights.** The source series consists of public federal data. [Rights and notices](../NOTICES.md) covers reuse and test packages. No Treasury endorsement is implied.
