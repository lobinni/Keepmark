# Live contract test

This walkthrough verifies a real deployment with real funds and real
validators. It uses no demo data: every loan is opened by your own browser
wallet against the address you supply, and every number in the report comes from
contract state.

**The browser wallet is the only signer.** No tool in this repository creates a
wallet, stores a private key or signs a transaction. `scripts/live_e2e.py`
reads; the interface confirms.

## Before you start

1. A deployed address recorded in `deployments/deployments.json`, or passed with
   `--address`. The Studionet address is already recorded, so the flag is
   optional: `0xFbbFf86DFCe89Bda851662A2c801Ed7C2f43a1E0`.
2. A browser wallet (MetaMask or any EIP-6963 wallet) holding native funds on
   that network, plus a second account for the other side of each loan.
   Connecting from the interface checks the chain id, adds the network if the
   wallet does not know it, switches to it if it is on another one, and reads the
   chain id back to prove the switch happened.
3. Two documents hosted at HTTPS URLs you control:
   - `fixtures/live/inventory.md` — the itemized inventory, labels `I1` .. `In`
     at the start of a line.
   - `fixtures/live/lender-report.md` — the lender's condition report.

   Host them as raw UTF-8 bytes with no HTML wrapper, then hash them:

       python scripts/keepmark_tools.py hash fixtures/live/inventory.md
       python scripts/keepmark_tools.py hash fixtures/live/lender-report.md

   The hash must match byte for byte what the contract is given. If the host
   re-encodes the file the contract records a hash mismatch, which is correct
   behaviour but not the run you intended.

   The **Load sample** control on the New offer page does the same job: it fills
   the form, pastes the inventory text and computes its hash, and **Download
   document** hands back the exact bytes whose hash is now in the form.

## Step 1 — read the deployment

    python scripts/live_e2e.py

Expected: the contract name, version, loan counters and the accounting tuple are
printed, and a report appears under `reports/`. If the read fails, the address or
the network key is wrong; nothing has been sent, because nothing can be.

## Step 2 — print the checklist

    python scripts/live_e2e.py --guide

This is the list of scenarios you run in the interface. Each one is confirmed in
the wallet, not in a script.

| # | Scenario | What it proves |
| --- | --- | --- |
| 1 | Reads answer | `get_info` and `get_accounting` return real state. |
| 2 | Offer published | An offer appears on the board with status Offered and the lender stake leaves credit. |
| 3 | Offer accepted | Status becomes Active, the deposit locks and both credits drop. |
| 4 | Early release | The loan settles with `released_early`; the deposit returns to the borrower and the stake to the lender. |
| 5 | Claim filed and answered | The claim panel shows deadlines, and an accepted item credits its cap at once. |
| 6 | Repeated response settles once | Sending the same accepted mask again adds no credit, leaves the mask unchanged and does not move the review deadline. |
| 7 | Validator review | A ruling, confidence, flags and rationale appear for the disputed item. |
| 8 | Credit withdrawn | The wallet balance increases by exactly the credited amount. |

Run them in the interface: connect the wallet, let it add or switch to the
recorded chain, then confirm each transaction where it asks. The loan board, the
loan page and the account page show the state each step produces.

The published source settles an accepted item from
`accepted_mask & ~accepted_before`, so scenario 6 is the regression guard: the
lender must end up with each accepted cap exactly once even if the response is
sent twice.

## Step 3 — re-run the verifier

    python scripts/live_e2e.py

The second run is the evidence: it lists every loan record with its status,
settlement reason, deposit and deducted amount, and reports whether liability
still equals the contract balance. A scenario you completed in the wallet shows
up here as stored state; a scenario that does not appear did not happen.

## Step 4 — read the report

`reports/live-e2e-<timestamp>.md` contains:

- network, address and source hash,
- the contract reads and the reconciliation verdict,
- a table of every loan observed,
- the wallet checklist,
- the read log.

Copy the result into `templates/report.md` when you need a signed record.

## Step 5 — check the invariant

After every credit has been withdrawn:

    total_credits + total_locked_deposits + total_locked_stakes == contract_balance

The report prints the reconciliation verdict directly. Compare it with the
contract balance on the explorer for your network.

## Interpreting a review outcome

| Settlement reason | Meaning |
| --- | --- |
| `ruled` | Validators reproduced the same damaged set; those caps moved to the lender. |
| `owner_evidence_fault` (ruling `owner_evidence_tampered`) | The lender's committed bytes could not be reproduced; disputed items void and the stake moved to the borrower. |
| `holder_evidence_tampered` | The borrower's committed bytes could not be reproduced or were unreachable four times; every disputed item was deducted. |
| `owner_evidence_unavailable` | The lender's evidence stayed unreachable four times; disputed items void and the stake returned. |
| `burden_unmet` | No decisive finding inside the budget or the review window; nothing was deducted. |
| `claim_withdrawn` | The lender withdrew before a ruling; nothing was deducted. |

A review that reports an inconclusive attempt is not a failure. It consumes one
of the three semantic assessments and doubles the cooldown; the claim either
becomes decisive later or settles under `burden_unmet`.

## Running it twice

Nothing in the verifier is stateful between runs, so the same command can be run
against the same address repeatedly. Loan identifiers are chosen when you publish
each offer, so a later run never collides with an earlier one.
