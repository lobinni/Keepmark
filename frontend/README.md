# Web interface

The Keepmark interface is a Next.js application rooted at the repository top
level. It renders the overview, the live loan board, the loan detail page with
the actions each account can take, the offer builder, the account and
withdrawals view, and the documentation.

## Running it

    npm install
    npm run dev

The development server reads the contract address at request time, so editing
the deployment record does not require a restart of the whole toolchain beyond
a reload.

## Configuration

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | Overrides the recorded address for this build. |
| `NEXT_PUBLIC_DEPLOYMENT_NETWORK` | Selects the network key from the deployment record. |
| `NEXT_PUBLIC_RPC_URL` | Overrides the read endpoint of the selected network. |

When none of them is set, the address comes from the deployment registry file.
Nothing in the interface hardcodes an address.

## Data policy

The interface only ever shows state read from the contract. If the deployment is
not recorded, or the network does not answer, the page shows the reason instead
of falling back to sample loans. There is no demo mode and no cached fixture
data in the interface.

## Server routes

| Route | Purpose |
| --- | --- |
| status | Reports whether the configured deployment answers a read. |
| contract | Proxies a whitelisted read-only method to the deployment. |
| health | Reports database availability; without a database URL it answers `not-configured` and the build still succeeds. |

Writes are sent from the browser through the connected wallet to the same
deployment resolved by the configuration module.
