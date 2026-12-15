# Deployment

Keepmark runs on a GenLayer network. The address is recorded in exactly one
file, `deployments/deployments.json`, and every reader in this repository
resolves it from there.

## Current deployment

| Field | Value |
| --- | --- |
| Network | GenLayer Studionet, chain 61999 |
| Address | `0xFbbFf86DFCe89Bda851662A2c801Ed7C2f43a1E0` |
| Explorer | https://explorer-studio.genlayer.com/address/0xFbbFf86DFCe89Bda851662A2c801Ed7C2f43a1E0 |
| Source SHA-256 | `67f5fe5ddac664f3c30d15681c78082e1fb0cb447a361c84529dcd408b79d49c` |
| Read endpoint | https://studio.genlayer.com/api |
| Published | 2026-12-15 |

The published source is the repository source: `sha256sum contracts/keepmark.py`
reproduces the hash above, and the gate in step 2 prints the same value. This
deployment includes the settlement fix — a repeated `respond_to_claim` now
settles only `accepted_mask & ~accepted_before`, so a cap can never be credited
twice — together with the fee envelope on every write, the wallet chain check
and big-integer argument encoding.

This address is already recorded, so the interface, the API routes and the test
scripts resolve it without any override.

`deployments/deployments.json` has three parts:

- `networks` — chain id, read endpoint, explorer and the SDK chain name for each
  supported network.
- `active` — the network key used when no other selection is made.
- `contracts` — per network: `address`, `deployedAt`, `deployer`, `sourceSha256`.

## 1. Resolve the address

Set the address after deploying:

    {
      "contracts": {
        "studionet": {
          "address": "0xYOUR_DEPLOYED_ADDRESS",
          "deployedAt": "2026-12-15T00:00:00Z",
          "deployer": "0xYOUR_ACCOUNT",
          "sourceSha256": "THE_HASH_PRINTED_BY_PREFLIGHT"
        }
      }
    }

For a one-off override, set `NEXT_PUBLIC_CONTRACT_ADDRESS` in `.env` instead.
The environment variable wins over the file, so a preview build can be pointed
at a fresh deployment without touching the repository.

## 2. Install and verify the source

    python -m pip install -r requirements.txt
    python scripts/preflight.py --write-schema

The gate prints the contract source SHA-256. Record it in
`deployments/deployments.json` as `sourceSha256` so a later reader can prove
which source produced the deployed behaviour.

## 3. Deploy

Deploy `contracts/keepmark.py` with the GenLayer tooling you normally use for
Intelligent Contracts, from an account that holds native funds on the target
network. Note the address the network returns.

## 4. Confirm the deployment reads back

The address is already recorded, so the flag is optional:

    python scripts/live_e2e.py --check-only
    python scripts/live_e2e.py --address 0xYOUR_DEPLOYED_ADDRESS --check-only

A healthy deployment answers with the contract name, version, loan counters and
accounting. An empty `loan_count` of zero is the expected answer on a fresh
deployment; it is real state, not an error.

## 5. Record it

Write the address, deployer, timestamp and source hash back into
`deployments/deployments.json`, then run the full live test described in
[docs/LIVE_TEST.md](LIVE_TEST.md).

## Changing the address later

Redeploying is a three step operation:

1. Deploy the new source and read back its address.
2. Replace `address` (and `sourceSha256`) for that network in
   `deployments/deployments.json`.
3. Restart the web application. No code change is required: pages, API routes
   and scripts all resolve the address at call time.

If you keep both deployments alive for a comparison, point the second one at a
different network key and select it with `NEXT_PUBLIC_DEPLOYMENT_NETWORK`.
