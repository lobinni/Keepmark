# Publishing: GitHub and Vercel (no database URL)

This project does not require a database to build or run. Every page reads live
contract state over the GenLayer network; the PostgreSQL connection that ships
with the starter is optional and is not used by any Keepmark route.

## 1. Push the repository to GitHub

Run these from the repository root.

```bash
git init
git add .
git commit -m "Keepmark: deposit escrow intelligent contract and interface"
git branch -M main
git remote add origin https://github.com/YOUR_ACCOUNT/keepmark.git
git push -u origin main
```

To update an existing remote:

```bash
git add .
git commit -m "Record the Studionet deployment"
git push
```

`.gitignore` already excludes `.env`, `node_modules`, `.next`, build reports and
Python caches, so no secret and no generated artifact is pushed.

## 2. Build on Vercel without a database URL

Vercel detects Next.js automatically. No `DATABASE_URL` is needed.

1. Open vercel.com and choose **Add New → Project**.
2. Import the GitHub repository above.
3. Leave **Environment Variables** empty, or set only the optional overrides:

   | Variable | Required | Purpose |
   | --- | --- | --- |
   | `NEXT_PUBLIC_CONTRACT_ADDRESS` | no | Overrides the recorded address for this build. |
   | `NEXT_PUBLIC_DEPLOYMENT_NETWORK` | no | Selects a network key, defaults to `studionet`. |
   | `NEXT_PUBLIC_RPC_URL` | no | Overrides the read endpoint. |

4. Keep the default **Build Command** (`next build`) and **Output Directory**
   (`.next`).
5. Press **Deploy**.

The contract address comes from `deployments/deployments.json`, which is
committed, so a deploy with an empty environment still talks to the recorded
Studionet contract.

### Why no database URL

The build must not import a module that throws when `DATABASE_URL` is missing,
otherwise Next.js fails while collecting page data for the health route with
`DATABASE_URL is required`. Two things prevent that:

- `src/db/index.ts` never throws at import time. It creates the pool only when
  `DATABASE_URL` is present and exports `null` otherwise, together with a
  `databaseConfigured` flag.
- `src/app/api/health` checks that flag first. Without a database it answers
  `200` with `{"ok": false, "database": "not-configured"}` instead of raising,
  so page data collection succeeds.

No Keepmark page queries the database: every page reads live contract state over
the GenLayer network. A build without `DATABASE_URL` therefore succeeds and the
site renders normally.

To confirm locally before pushing:

    DATABASE_URL= npm run build

The build must finish with no `Failed to collect page data` error. If you later
remove the health probe entirely, delete nothing else: the rest of the
application is already database free.

## 3. Verifying the deployment

After the first Vercel deploy:

- Open the site and confirm the header reports the network and a contract
  address rather than "Address not set".
- Visit the loan board. An empty board is the correct answer on a fresh
  contract; an error banner means the network did not answer.
- Call the status route on the deployed domain, for example
  `https://YOUR_PROJECT.vercel.app/api/status`, and confirm it returns
  `"reachable": true` with the contract name and version.
