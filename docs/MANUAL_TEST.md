# Manual test on the live contract

This is a hands-on pass against the recorded deployment. It needs two funded
accounts, the committed fixture documents, and about twenty minutes. Nothing is
simulated: every call below is a real transaction or a real read, and every
observation is written into `templates/manual-test.md`.

Recorded deployment: see the "Deployment status" table in the repository root
README, or read `deployments/deployments.json`.

## Before you start

1. Two accounts holding native funds on GenLayer Studionet. Fund both credit
   ledgers first; the offer builder has a button for the lender stake.
2. The two documents in `fixtures/live/` hosted as raw UTF-8 bytes at HTTPS
   URLs you control.
3. Their hashes, computed locally so you can compare:

       python scripts/keepmark_tools.py hash fixtures/live/inventory.md
       python scripts/keepmark_tools.py hash fixtures/live/lender-report.md
       python scripts/keepmark_tools.py check fixtures/live/inventory.md --items 3

   If the host re-encodes a file the contract records a hash mismatch. That is
   correct behaviour, but it is not the test you intended, so fix the hosting
   first.
4. The interface open against the same deployment. The header must show the
   contract address and a live indicator.

## Pass 1 — reads only

| # | Call | Expected |
| --- | --- | --- |
| 1 | `get_info()` | `name` is `Keepmark`, `version` matches `VERSION`, `loan_count` is a number. |
| 2 | `get_accounting()` | `liability` equals `total_credits + total_locked_deposits + total_locked_stakes`, and equals `contract_balance` once nothing is locked. |
| 3 | `get_loan_count()` | Integer. Zero on a fresh deployment is a pass. |
| 4 | Overview page | Contract identity panel shows the same name, version and counters as `get_info()`. |
| 5 | Loan board | Either cards for real offers, or the empty state. Never a fabricated loan. |

## Pass 2 — offer and acceptance

| # | Call | Expected |
| --- | --- | --- |
| 6 | `deposit_credit()` from the lender with the stake as value | Returns the new credit balance. |
| 7 | `open_loan(...)` with the hosted inventory URL and hash, two or three items, caps below the deposit | Returns the loan id. Terms are visible on the loan detail page. |
| 8 | `deposit_credit()` from the borrower with the deposit as value | Returns the new credit balance. |
| 9 | `accept_loan(owner, loan_id, inventory_hash)` from the borrower | Acceptance succeeds; `status` becomes `active`; `accept_by` no longer applies. |
| 10 | `accept_loan` again | Rejected: the offer is no longer open. |
| 11 | `accept_loan` with a wrong hash | Rejected with an inventory hash mismatch. |
| 12 | `open_loan` with caps exceeding the deposit | Rejected before any state changes. |
| 13 | `get_available_credit` for both parties | Each balance dropped by exactly the amount it locked. |

## Pass 3 — return, release and claim

| # | Call | Expected |
| --- | --- | --- |
| 14 | `hand_back(owner, loan_id, "", "")` from the borrower | `returned_at` is set. |
| 15 | `release_loan(loan_id)` from the lender | Loan settles with `released_early`; the whole deposit returns to the borrower and the stake to the lender. |
| 16 | Repeat the offer and acceptance, then `file_claim(loan_id, mask, url, hash)` before the return | Rejected: the claim window has not started. |
| 17 | `file_claim` with a mask outside the item range, or without a committed report | Rejected. |
| 18 | `file_claim` after the return | `status` becomes `claimed`; the detail page shows the claim panel with the response and review deadlines. |

## Pass 4 — response and settlement

| # | Call | Expected |
| --- | --- | --- |
| 19 | `respond_to_claim(owner, loan_id, mask, "", "")` from the borrower accepting one claimed item | That cap is credited to the lender at once; the remaining items stay disputed. |
| 20 | `respond_to_claim` with an item that was never claimed | Rejected. |
| 21 | `settle_loan` while the response window is open | Rejected: the claim is still open. |
| 22 | Let the response window lapse, then `settle_loan` | The claim settles with no deduction for anything still disputed, unless the holder never responded, in which case the owner's committed claim stands. |
| 23 | `withdraw_claim(loan_id)` from the lender | Settles with `claim_withdrawn`; nothing is deducted. |

## Pass 5 — validator review

| # | Call | Expected |
| --- | --- | --- |
| 24 | `review_claim(owner, loan_id)` from an address that is neither party | Rejected: only the parties may spend the review budget. |
| 25 | `review_claim` from a party | One review call is consumed. The detail page shows the call count and, if a verdict came back, the confidence, the flags and the rationale. |
| 26 | Read the outcome | `ruled` moves only the damaged caps; `owner_evidence_fault` voids the disputed items and moves the stake; a holder evidence fault deducts every disputed item; `burden_unmet` deducts nothing. |
| 27 | Call `review_claim` again immediately | Rejected while the cooldown is active. |
| 28 | Exhaust the budget | The claim settles with no deduction once three assessments or eight calls are used. |

## Pass 6 — ledger

| # | Call | Expected |
| --- | --- | --- |
| 29 | `get_accounting()` after every settlement | Liability still equals credits plus both locked buckets. |
| 30 | `withdraw_credit()` from each party | One transfer each; the recipient balance increases by exactly the credited amount. |
| 31 | `withdraw_credit()` with an empty balance | Rejected: nothing to withdraw. |
| 32 | `get_available_credit` for both parties | Both read zero after withdrawal. |

## Pass 7 — repeated response regression

The published source settles an accepted item from
`accepted_mask & ~accepted_before`. These rows prove a cap can only be credited
once, no matter how often the response is sent.

| # | Call | Expected |
| --- | --- | --- |
| 33 | On a two-item claim, `respond_to_claim(owner, loan_id, mask_for_I1, "", "")` from the borrower | I1's cap is credited exactly once, `accepted_mask` holds I1, the loan stays `claimed` because I2 is still disputed. |
| 34 | Call `respond_to_claim` again with the same mask inside the response window | No additional credit, `accepted_mask` unchanged, `released_wei` unchanged, and the review deadline is still the one set by the first response. |
| 35 | Call `respond_to_claim` with I2 added | Only I2's cap is credited. The lender's total credit for accepted items equals both caps exactly, never more. |

## Recording the run

Copy `templates/manual-test.md` into `reports/manual-test-<date>.md` and fill in
every row: the call, the account, the observed value, and pass or fail. A run is
only complete when rows 1 to 35 are answered, and a withdrawal is only marked
delivered when the recipient balance was observed to increase.

## What a failure means

* **Rejection with an `[EXPECTED]` prefix** is the contract enforcing a rule.
  Check the row against the rule table before treating it as a defect.
* **A hash mismatch** means the hosted bytes differ from the committed bytes.
  Re-host the file and recompute the hash; do not change the committed value.
* **A read that does not answer** means the network endpoint is unreachable from
  your machine, not that the contract is wrong. Retry, then check the explorer.
* **An inconclusive review** is a legitimate outcome: it consumes one of the
  three assessments and doubles the cooldown.
