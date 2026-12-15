# Manual test call sheet

Concrete calls for the recorded Studionet deployment. Replace the bracketed
values with your own account addresses, loan identifier and hosted document
hashes; everything else is a valid literal.

Reads need no signature. Writes are sent from the account named in the row.
Amounts are in wei: `1000000000000000` is the minimum stake,
`10000000000000000` the minimum cap, `1000000000000000000` the minimum deposit.

## Reads

| Method | Arguments | Passes when |
| --- | --- | --- |
| `get_info` | none | returns `name = Keepmark`, a version and a loan counter |
| `get_accounting` | none | `liability` equals credits plus both locked buckets |
| `get_loan_count` | none | returns an integer |
| `get_loan_ref` | `[0]` | returns the first offer, or an out-of-range error on a fresh contract |
| `get_loan` | `["0xLENDER", "offer-1"]` | returns the stored terms and status |
| `get_claim` | `["0xLENDER", "offer-1"]` | returns masks, deadlines and review counters |
| `get_available_credit` | `["0xACCOUNT"]` | returns that account's withdrawable balance |

## Writes

| # | Method | Arguments | Account | Passes when |
| --- | --- | --- | --- | --- |
| 1 | `deposit_credit` | none, value `10000000000000000` | lender | returns the new credit balance |
| 2 | `open_loan` | `["offer-1", "0xBORROWER", "Survey tripod kit", "Weekend kit, two items.", "https://YOUR_HOST/inventory.md", "0xINVENTORY_HASH", 2, "10000000000000000,20000000000000000", 10000000000000000, 1000000000000000, ACCEPT_BY, RETURN_BY, 259200, 172800]` | lender | returns `offer-1`; the loan appears on the board |
| 3 | `deposit_credit` | none, value `10000000000000000` | borrower | returns the new credit balance |
| 4 | `accept_loan` | `["0xLENDER", "offer-1", "0xINVENTORY_HASH"]` | borrower | status becomes `active` |
| 5 | `hand_back` | `["0xLENDER", "offer-1", "", ""]` | borrower | `returned_at` is set |
| 6 | `release_loan` | `["offer-1"]` | lender | settles with `released_early` |
| 7 | `file_claim` | `["offer-1", 1, "https://YOUR_HOST/lender-report.md", "0xREPORT_HASH"]` | lender | status becomes `claimed` |
| 8 | `respond_to_claim` | `["0xLENDER", "offer-1", 1, "", ""]` | borrower | the accepted cap is credited to the lender |
| 9 | `review_claim` | `["0xLENDER", "offer-1"]` | either party | one review call is consumed |
| 10 | `settle_loan` | `["0xLENDER", "offer-1"]` | either party | the claim settles and the loan leaves `claimed` |
| 11 | `withdraw_claim` | `["offer-1"]` | lender | settles with `claim_withdrawn` |
| 12 | `cancel_offer` | `["offer-2"]` | lender | the stake returns to the lender |
| 13 | `expire_offer` | `["0xLENDER", "offer-2"]` | anyone | only after `accept_by` has passed |
| 14 | `withdraw_credit` | none | either party | one transfer; the wallet balance increases by the credited amount |

`ACCEPT_BY` is now plus three days in seconds, `RETURN_BY` now plus seven days.
Both must be inside the contract bounds: acceptance within thirty days, the term
within ninety days, the claim window one day to fourteen days, the response
window one day to seven days.

## Repeated response

A response may be sent more than once inside the response window. Only the
difference against the stored mask is settled.

| # | Method | Arguments | Expected |
| --- | --- | --- | --- |
| 15 | `respond_to_claim` | `["0xLENDER", "offer-1", 1, "", ""]` | I1's cap credited once; `accepted_mask` becomes `1`. |
| 16 | `respond_to_claim` | `["0xLENDER", "offer-1", 1, "", ""]` | No new credit, mask still `1`, review deadline unchanged. |
| 17 | `respond_to_claim` | `["0xLENDER", "offer-1", 3, "", ""]` | Only I2's cap is added; the total equals both caps. |

## Negative calls

| Call | Expected rejection |
| --- | --- |
| `accept_loan` with a hash that is not the offered one | inventory hash mismatch |
| `open_loan` where caps sum above the deposit | caps exceed deposit |
| `open_loan` from the borrower's own address | owner and holder must differ |
| `file_claim` before the return date | claim window has not started |
| `file_claim` with mask `0` or a mask covering an item that does not exist | invalid claim mask |
| `respond_to_claim` with an unclaimed item | accepted items must be claimed items |
| `respond_to_claim` with the same mask twice | the second call credits nothing and moves no deadline |
| `review_claim` from a third address | only the parties may request a review |
| `review_claim` twice inside the cooldown | review is cooling down |
| `withdraw_credit` on a zero balance | nothing to withdraw |

## Document helpers

    python scripts/keepmark_tools.py hash fixtures/live/inventory.md
    python scripts/keepmark_tools.py check fixtures/live/inventory.md --items 3
    python scripts/keepmark_tools.py mask "I1 I3" --items 4

The hash printed here must equal the hash passed to `open_loan`, byte for byte.
