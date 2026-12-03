# Keepmark live test report

- Network:
- Contract address:
- Source sha256:
- Operator:
- Started (UTC):
- Finished (UTC):

## Preconditions

- Both accounts funded with native funds.
- Inventory document committed at an HTTPS URL.
- Lender report committed at an HTTPS URL.
- Contract address resolved from deployments/deployments.json.

## Scenarios

| Scenario | Loan | Status | Settlement | Deducted (wei) | Observed |
| --- | --- | --- | --- | --- | --- |
| Unclaimed loan | | | | | |
| Early release | | | | | |
| Mixed claim | | | | | |
| Disputed review | | | | | |

## Withdrawals

| Party | Credit (wei) | Balance before | Balance after | Delivered |
| --- | --- | --- | --- | --- |
| Lender | | | | |
| Borrower | | | | |

## Accounting

| Field | Value |
| --- | --- |
| total_credits | |
| total_locked_deposits | |
| total_locked_stakes | |
| contract_balance | |
| liability | |

Liability must equal the contract balance after every credit has been withdrawn.

## Verdict

State plainly whether every scenario reached the settlement the rules require
and whether each withdrawal was observed in the recipient balance. Do not record
a pass for a delivery that was not observed on this network.
