# Keepmark

## Summary

Keepmark is a GenLayer intelligent contract that escrows a deposit against a
SHA-256 committed inventory for rented or lent equipment. The lender fixes one
deduction cap per item, the borrower locks a deposit covering every cap, and only
the disputed items are classified by validators reading the committed documents.
Payouts are always the agreed caps, settled on an internal ledger and withdrawn
in a single transfer.

## Last update

**2026-12-15 — Studionet deployment `0xFbbFf86DFCe89Bda851662A2c801Ed7C2f43a1E0`**

- **Settlement fix published.** A repeated `respond_to_claim` inside the
  response window credited the lender with the same accepted cap twice while the
  stored mask recorded the item once. The settled amount is now computed from
  `accepted_mask & ~accepted_before` before the mask is updated, and the
  response timestamp is written only on the first answer so a repeat cannot move
  the review window.
- **Deployment record refreshed.** `deployments/deployments.json` now carries
  the new address and a single `sourceSha256` that matches the repository
  source; the temporary `pendingSourceSha256` field was removed.
- **Fee envelope on every write.** Writes carry a fee quote built from the
  active policy, so a chain with fees enabled can no longer refuse a transaction
  for missing fees.
- **Wallet chain check.** Connecting reads the wallet chain id, adds or switches
  to the recorded network when needed, and reads the chain id back to prove the
  switch. The browser wallet is the only signer.
- **Argument types.** Wei amounts are sent as big integers, so the contract
  receives `int` instead of `str`.
- **Header and homepage rebuilt.** The navigation centres correctly at every
  width, and the homepage now runs a two-column hero, a live ledger, an
  editorial lifecycle list and a dark money-flow band.

## How it works

1. The lender opens an offer: an inventory URL and its SHA-256, one to eight
   numbered items, a fixed cap per item, a deposit, a stake locked from credit,
   and four deadlines.
2. The borrower deposits credit and accepts by quoting the same inventory hash.
   The deposit locks and every term becomes immutable.
3. The borrower hands the equipment back, optionally committing a condition
   report at that moment.
4. Inside the claim window the lender releases early, stays silent, or files a
   claim: an item mask plus a hash-committed report.
5. The borrower accepts any subset of the claimed items on the spot; those caps
   move to the lender immediately. Whatever is left stays disputed.
6. Either party asks the validators to read the committed documents and
   classify only the disputed items. Deterministic code turns that bounded answer
   into deductions; the model is never asked for an amount.
7. Anyone settles. Every party withdraws its own credit in a single transfer.

## What the steward should see after following the instructions

- **Header**: the network name, the chain id, and the shortened contract address
  with a live indicator, not "Address not set".
- **Overview**: a contract identity panel answering a read with the name
  `Keepmark`, the version, the loan counters, and the locked deposit and stake
  totals. With no loans yet the loan board is empty and says so.
- **Loan board**: one card per recorded offer, newest first, filterable by
  status. A fresh deployment shows the empty state instead of invented loans.
- **Loan detail**: terms, per-item caps, the committed document table with the
  inventory URL and SHA-256, the claim panel with review progress, and an action
  list that changes with the connected account's role.
- **Account**: the connected address, its available credit, the loans it opened
  or accepted, and a withdrawal that increases the wallet balance by exactly the
  credited amount.
- **Manual test**: the call sheet in `samples/manual-test-calls.md` executed
  against the recorded address, with each result written into
  `templates/manual-test.md`.
- **Live test**: `reports/live-e2e-<timestamp>.md` listing four scenarios, the
  final accounting tuple, and a withdrawal marked delivered only when the
  recipient balance actually increased.

## Why GenLayer

A deterministic contract can enforce deadlines and payouts, but it cannot read
an inventory and two free-text condition reports and decide whether a deep
crescent scratch is damage beyond fair wear, or whether a small paint chip was
already on the tripod at handover. A single off-chain judge could quietly side
with whoever pays it. Keepmark asks several validators to fetch the same
hash-committed bytes and independently produce a **bounded** per-item
classification, and the Equivalence Principle only lets a result stand when
validators reproduce the same decisive findings. Free-form rationale is stored
but never compared and never authorizes anything. The model is never asked about
money: amounts are fixed in advance and never appear in the prompt.

## Lifecycle

    lender deposits credit, then opens a loan: inventory URL + hash, 1..8 items,
      per-item caps, deposit, stake (locked from credit), acceptance deadline,
      due date, claim window, response window
    borrower deposits credit and accepts by quoting the inventory hash
      [deposit locked; terms are immutable] -> the loan period
    borrower hands back, optionally committing its own condition report
      (URL + hash) at that moment
    lender either releases the deposit early, files a claim, or stays silent
      claim = item mask + a hash-committed report, filed after the return or
      the due date -> response window (claimed_at .. respond_by)
    borrower accepts any subset of the claimed items (settled on the spot) and
      may attach a report if it has none yet; items nobody accepts stay
      disputed -> review window (response .. +3 days)
    lender or borrower requests validator review of the disputed items
      -> ruled | lender_foul | borrower_foul | evidence fault | still open
    anyone settles; everyone withdraws their own credit with withdraw_credit()

An offer nobody accepts can be cancelled by its lender at any time and expires
on its own (anyone can return the stake after `accept_by`). Once accepted, a
loan ends only by release, settlement after the claim window, or claim
settlement.

## Money flow

All settlement is internal bookkeeping on a pull-payment ledger. No settlement
step emits a transfer, so there is no partial-failure state across recipients;
every party later withdraws only their own credit in a single transfer.

| Event | Effect |
| --- | --- |
| Nothing claimed before the claim window ends, or lender releases early | Whole deposit credited to the borrower; stake credited back to the lender |
| Borrower accepts a claimed item | That item's cap is credited to the lender at once, and only for items that were not accepted earlier — a repeated response never credits the same cap twice |
| Validators rule a disputed item damaged | That item's cap is credited to the lender |
| Validators rule an item not damaged, lender withdraws the claim, or no decisive finding exists | Nothing is deducted for the item (the lender carries the burden of proof) |
| Lender's committed evidence cannot be reproduced (hash mismatch, empty, oversized, not UTF-8) | Disputed items void **and the lender's stake is forfeited to the borrower** |
| Borrower's committed report cannot be reproduced, or stays unreachable for four probes | Every disputed item is deducted |
| Lender's evidence stays unreachable for four probes | Disputed items void, stake returned |
| Instruction attempt in the lender's inventory or report | Disputed items void, stake returned |
| Instruction attempt in the borrower's report | Every disputed item is deducted |

The deduction for an item is always exactly its cap; the borrower is always
credited `deposit - deductions`. The liability invariant is
`total_credits + total_locked_deposits + total_locked_stakes = every wei ever
deposited and not yet withdrawn`. `get_accounting()` exposes it together with the
contract balance.

Money penalties come only from _deterministic_ faults (committed bytes that
cannot be reproduced). A model's opinion about steering can only change which
disputed items are deducted, never move a stake.

## Review rules

* Documents are fetched over HTTPS with exact byte hashes, a 30,000 byte limit
  and strict UTF-8. The inventory must label every item at the start of a line as
  `I1` .. `In`; `scripts/keepmark_tools.py` has a checker.
* The model answers `damaged`, `not_damaged` or `unclear` for each disputed item,
  plus `owner_instruction_attempt` and `holder_instruction_attempt`
  (`yes`/`no`/`unclear`) and one overall confidence. `damaged` means damage
  beyond fair wear and tear, or an item that did not come back.
* Below confidence 80 nothing is decisive. A review is **ruled** only if no label
  is `unclear`, both flags are `no` and confidence is at least 80. An owner
  instruction attempt (confidence at least 80) voids the disputed items; a holder
  instruction attempt deducts them; if both are flagged the owner's counts,
  because the owner carries the burden.
* Validators agree on a ruling only if they report the same set of damaged
  items, or the same foul class. Prose and exact confidence are ignored.
* The first decisive consensus verdict for a claim is final. Re-rolling cannot
  flip it.
* Quoted data is fenced by delimiters that the contract neutralizes inside the
  data, and the prompt tells the model to treat everything inside as untrusted.
* **Whose document failed decides who is blamed.** The owner's documents
  (inventory, claim report) are fetched first, then the holder's report. A
  non-2xx status, redirect or network error is never final: it is a retryable
  failure counted against the side that was supposed to serve the page. Four
  such failures for the owner side void the claim; four for the holder side lose
  the disputed items. A holder who is worried about hosting can simply submit no
  report.
* Each claim has at most 8 review calls and 3 semantic assessments, with a
  cooldown that doubles from 60 seconds to one hour. Only the owner and the
  holder can request a review, so a stranger cannot burn the budget.
* A claim with no decisive finding when its budget is exhausted or its review
  window (3 days after the response) ends settles with no deduction for the
  disputed items.

## Security boundaries and known limits

* SHA-256 proves byte identity, not truth or authorship. URL admission cannot
  pin DNS or prohibit every redirect. Use immutable hosting (a commit-pinned raw
  file, an IPFS gateway); a host that edits bytes after commitment costs its
  owner a stake.
* Reports are text. Validators cannot see photographs. Both parties are expected
  to describe condition per item and to refer to items as I1..In.
* The holder's report is committed at hand-back, before any claim exists. A
  report attached later with the response is allowed only when none was
  committed before and can answer the owner's report; the owner cannot reply to
  it.
* A claim can be filed for an item that was never returned; the owner's report
  must say so, and `damaged` covers "did not come back". The contract has no way
  to confirm physical handover.
* An owner can file a claim to delay the holder's deposit, but only for the
  response window (at most 7 days) plus the review window (3 days), and the
  holder can end the wait at once by responding and requesting review.
* Equivalence consensus is probabilistic. Models can disagree with a fixture; a
  retry is allowed and a decisive verdict is then final.
* Withdrawal uses `emit_transfer`. The contract cannot observe whether a
  downstream credit reaches a recipient, so a recipient that is a contract
  rejecting plain transfers could not be re-credited. The live test therefore
  compares the browser wallet balance before and after withdrawal and records
  the observed figures in the report; do not treat delivery as proven until that
  report says so for your network.

## Build and verification

    python -m pip install -r requirements.txt
    python scripts/preflight.py --write-schema    # source rules, ABI, helper tests
    python scripts/preflight.py                   # same gate, zero skips required

The gate pins the source header to `VERSION`, requires zero skipped checks, and
prints the contract source SHA-256. The suite covers input validation, exact
deadline boundaries, role checks, review outcomes, fault attribution, the
validator equivalence rules, adversarial text and double-spend attempts, an
exhaustive payout table for every claim and acceptance combination, and a
conservation check after every step.

`scripts/keepmark_tools.py` has the client helpers (`sha256_hex`, `caps_text`,
`mask_of`, `items_of`, `check_inventory`).

## Manual test

Manual testing runs against the recorded deployment with two accounts in the
browser wallet.
Follow [docs/MANUAL_TEST.md](docs/MANUAL_TEST.md), use the call sheet in
[samples/manual-test-calls.md](samples/manual-test-calls.md), and record every
result in [templates/manual-test.md](templates/manual-test.md).

    python scripts/keepmark_tools.py hash fixtures/live/inventory.md
    python scripts/keepmark_tools.py check fixtures/live/inventory.md --items 3

## Live test

    python scripts/live_e2e.py --guide
    python scripts/live_e2e.py
    python scripts/live_e2e.py --address 0xYOUR_DEPLOYED_ADDRESS

The script only **reads**: it never creates a wallet, never holds a private key
and never signs. It resolves the address from the deployment registry, pulls
`get_info`, `get_accounting` and every loan record, checks the liability
invariant, and writes a Markdown and a JSON report under `reports/`. `--guide`
prints the checklist of scenarios you then run in the interface, where the
**browser wallet is the only signer**: connect it, let the application add or
switch to the recorded chain, and confirm each call there. Re-run the script
afterwards to see what those confirmations actually produced on chain.

See [docs/LIVE_TEST.md](docs/LIVE_TEST.md) for the walkthrough,
[docs/MANUAL_TEST.md](docs/MANUAL_TEST.md) for the manual pass,
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the deployment record and
[docs/DESIGN.md](docs/DESIGN.md) for the reasoning behind each rule.

## Frontend

The web interface lives in `src/`: an overview, the loan board, a loan detail
page with the actions each account can take, an offer builder, an account and
withdrawals view, and full documentation. It resolves the contract address from
`deployments/deployments.json` (overridable with an environment variable), reads
live state through the GenLayer SDK, and never renders placeholder data when the
deployment is unreachable.

    npm install && npm run dev

## Contract address changes

There is exactly one place to record a redeployment:
`deployments/deployments.json`. Every script, every page and every API route
resolves the address from that file, or from the environment variable
`NEXT_PUBLIC_CONTRACT_ADDRESS` when you want to point a build at a different
deployment without editing the repository.

## Deployment status

| Field | Value |
| --- | --- |
| Network | GenLayer Studionet, chain 61999 |
| Address | [0xFbbFf86DFCe89Bda851662A2c801Ed7C2f43a1E0](https://explorer-studio.genlayer.com/address/0xFbbFf86DFCe89Bda851662A2c801Ed7C2f43a1E0) |
| Explorer | https://explorer-studio.genlayer.com |
| Source SHA-256 | `67f5fe5ddac664f3c30d15681c78082e1fb0cb447a361c84529dcd408b79d49c` |
| Matches repository source | Yes — `contracts/keepmark.py` hashes to the value above |
| Recorded in | `deployments/deployments.json` |
| Status | Live and current |

## Publishing

Push to GitHub and build on Vercel without a database URL: see
[docs/PUBLISH.md](docs/PUBLISH.md).
