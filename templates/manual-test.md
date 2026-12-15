# Manual test record

Copy this file to `reports/manual-test-<YYYYMMDD>.md` and complete every row.
Leave no row blank: an untested row is a failed row.

- Network:
- Contract address:
- Source SHA-256:
- Lender account:
- Borrower account:
- Inventory URL:
- Inventory SHA-256:
- Report URL:
- Report SHA-256:
- Operator:
- Date (UTC):

## Passes

| Pass | Rows | Result | Notes |
| --- | --- | --- | --- |
| 1 — reads only | 1–5 | | |
| 2 — offer and acceptance | 6–13 | | |
| 3 — return, release and claim | 14–18 | | |
| 4 — response and settlement | 19–23 | | |
| 5 — validator review | 24–28 | | |
| 6 — ledger | 29–32 | | |
| 7 — repeated response | 33–35 | | |

## Observations

| Step | Call | Account | Observed value | Pass / Fail |
| --- | --- | --- | --- | --- |
| | | | | |
| | | | | |
| | | | | |

## Accounting before and after

| Reading | Before | After |
| --- | --- | --- |
| `total_credits` | | |
| `total_locked_deposits` | | |
| `total_locked_stakes` | | |
| `contract_balance` | | |
| `liability` | | |

Liability must equal credits plus both locked buckets at every reading.

## Repeated response

| Call | Accepted mask before | Accepted mask after | Lender credit before | Lender credit after | Review deadline |
| --- | --- | --- | --- | --- | --- |
| First response (I1) | | | | | |
| Second response (I1 again) | | | | | |
| Third response (I1 + I2) | | | | | |

The second row must show no change in credit and no change in the review
deadline.

## Withdrawals

| Party | Credit (wei) | Balance before | Balance after | Delivered |
| --- | --- | --- | --- | --- |
| Lender | | | | |
| Borrower | | | | |

A withdrawal is delivered only when the recipient balance increased by the
credited amount. Record `not observed` otherwise; do not assume delivery.

## Verdict

State plainly which passes completed, which rows failed, and whether every
failure is a rule being enforced or a defect. Attach this file to the pull
request that records the run.
