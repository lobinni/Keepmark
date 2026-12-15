# Design notes

This document records why each rule exists. It is the reference to check a
surprising result against before assuming the contract is wrong.

## One document, one commitment

The inventory is a plain UTF-8 file of at most 30,000 bytes addressed by an
HTTPS URL and pinned by its SHA-256. The hash proves byte identity and nothing
else: it does not prove authorship, truth, or that the file will still be there
tomorrow. That is why hosting advice in the README favours immutable hosts, and
why a host that edits bytes after commitment costs the party that committed them.

## Caps are fixed before anyone can dispute

Every item carries a deduction cap agreed at offer time, and acceptance locks a
deposit that covers the sum of all caps. Nothing after acceptance can change a
cap, the deposit or the stake. This removes money from the assessment entirely:
the model is never asked for an amount, only for a label, so a prompt injection
cannot resize a payout.

## The lender carries the burden of proof

A claim must be backed by a committed report, and every disputed item that is
not positively established as damaged is not deducted. A missing report, an
unreadable report, an unclear label and an inconclusive review all resolve to
"nothing deducted". The asymmetry is deliberate: the lender chose to claim, so
the lender pays for failing to establish the claim.

## Deterministic faults move money, opinions do not

Only bytes that cannot be reproduced are punished with a stake or a full
deduction. A model's opinion about who tried to steer it can only change which
disputed items are deducted, never move a stake, because a stake transfer driven
by a probabilistic judgement would make the ledger non-deterministic across
validators.

## Fault attribution follows the document owner

The lender's inventory and claim report are fetched first, then the borrower's
report. A non-2xx status, a redirect or a network error is retryable, never
final, and counts against the side that was supposed to serve the page. Four
failures on one side end the claim in that side's disfavour. A borrower who does
not want to host anything simply submits no report and cannot be blamed for
unreachable bytes.

## Equivalence compares findings, not prose

Validators must reproduce the same set of damaged items, or the same foul class.
Rationale text and the exact confidence number are stored for a human reading
the claim later, but they are never compared, so two validators cannot disagree
over wording.

## Confidence below 80 is not decisive

A model that hedges produces nothing usable. Rather than pick the least bad
answer, the contract treats a low-confidence or `unclear` result as no finding at
all and lets the claim settle under `burden_unmet` once the budget is gone.

## Budget and cooldown

Eight review calls and three semantic assessments, with a cooldown doubling from
60 seconds to an hour, bound how much a single claim can cost the network. Only
the two parties may call `review_claim`, so a third party cannot burn the budget.

## Pull payments

No settlement step emits a transfer. Everything is credited to an internal
ledger and each party withdraws its own balance in one call. That makes the
settlement step atomic: there is no state where one recipient was paid and
another was not, and no partial failure to repair. The trade-off is that the
contract cannot observe a downstream delivery, which is why the live test
compares real balances before and after withdrawal.

## Accepted items settle once

A response can be repeated inside the response window: the borrower may accept
one item now and another a block later, or simply send the same answer twice.
The settled amount is therefore computed from the items that were **not**
accepted before — `accepted_mask & ~accepted_before` — and only that difference
leaves the locked deposit. Deriving it from the requested mask would credit the
lender the same cap twice while the stored mask records the item once, and the
borrower would silently pay for an item twice.

For the same reason the response timestamp is written on the first answer only.
Later answers may add items, but they cannot move the review window, which starts
at the response.

## Liability invariant

    total_credits + total_locked_deposits + total_locked_stakes
        = every wei ever deposited and not yet withdrawn

`get_accounting()` exposes all four numbers. Any change to the money path must
preserve the invariant, and the payout table test walks every claim and
acceptance combination to prove it.

## Windows

| Window | Bound | Purpose |
| --- | --- | --- |
| Acceptance | now .. now + 30 days | An offer must expire; anyone can reclaim the stake after it does. |
| Loan term | accept .. now + 90 days | The due date cannot be pushed indefinitely. |
| Claim | return or due date .. +14 days | After it closes the deposit returns to the borrower. |
| Response | claim .. +7 days | The borrower can end the wait by responding. |
| Review | response .. +3 days | Long enough for a review request, short enough to release funds. |
