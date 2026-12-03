import Link from "next/link";
import { getDeployment } from "@/lib/config";

export const dynamic = "force-dynamic";

const LIFECYCLE = [
  ["Offer", "The lender commits the inventory, sets one cap per item and locks a stake from credit."],
  ["Acceptance", "The borrower quotes the same inventory hash and locks a deposit covering every cap. Terms stop changing."],
  ["Return", "The borrower hands the equipment back and may commit a condition report at that moment."],
  ["Claim", "Inside the claim window the lender releases, stays silent, or claims with a committed report."],
  ["Response", "The borrower accepts any subset of the claimed items at once; the rest stays disputed."],
  ["Review", "Both parties may ask the validators to classify only the disputed items."],
  ["Settlement", "Deterministic rules credit every party, then each withdraws its own balance."],
];

const RULES = [
  ["Documents", "Fetched over HTTPS, exact byte hashes, 30,000 byte limit, strict UTF-8. Every item must be labelled at the start of a line as I1 through I8."],
  ["Labels", "Each disputed item is answered damaged, not_damaged or unclear, plus one instruction flag per side and one confidence figure."],
  ["Confidence", "Below 80 nothing is decisive. A ruling needs no unclear label, both instruction flags at no, and confidence of at least 80."],
  ["Equivalence", "Validators must reproduce the same damaged set, or the same foul class. Rationale and exact confidence are stored but never compared."],
  ["Attribution", "A transport failure counts against the side that was supposed to serve the document. Four failures end the claim in that side's disfavour."],
  ["Budget", "Eight review calls and three semantic assessments per claim, with a cooldown doubling from one minute to one hour."],
  ["Burden", "When no decisive finding exists, nothing is deducted. The lender carries the burden of proof."],
];

const LIMITS = [
  ["Byte identity, not truth", "A hash proves the bytes are unchanged. It does not prove authorship, accuracy, or that the file will still exist tomorrow."],
  ["Text only", "Validators read documents. Photographs and physical handover cannot be confirmed by the contract."],
  ["Probabilistic consensus", "A review can be inconclusive. A retry is allowed, and the first decisive verdict is final."],
  ["Delivery is not observed", "A withdrawal emits a transfer. Whether the recipient received it is checked by comparing real balances."],
];

export default function DocsPage() {
  const deployment = getDeployment();

  return (
    <section className="km-zone">
      <div className="km-shell">
        <div className="km-zone-head">
          <div>
            <p className="km-kicker solo">Reference</p>
            <h1>
              The <span>Rules</span>
            </h1>
            <p>
              Keepmark escrows a deposit against a hash-committed inventory and settles only the
              items the two sides actually disagree about.
            </p>
          </div>
          <Link className="km-btn solid" href="/loans">
            Open the board
          </Link>
        </div>

        <div className="km-prose">
          <h2>What it is for</h2>
          <p>
            A lender publishes a numbered inventory and attaches a fixed deduction cap to every
            item. A borrower accepts by locking a deposit that covers all caps. When the equipment
            comes back the lender may claim that items were damaged or missing, but only with a
            hash-committed report behind the claim. The borrower can accept any subset of the
            claimed items immediately; whatever is left is disputed, and validators read the
            committed documents and classify only those items.
          </p>
          <p>
            The payout for an item is always exactly the cap both sides agreed before the loan
            began. Amounts never appear in a prompt, so no instruction inside a document can
            resize a payment.
          </p>

          <h2>Lifecycle</h2>
          <div className="km-table-wrap">
            <table className="km-table">
              <thead>
                <tr>
                  <th scope="col">Stage</th>
                  <th scope="col">What happens</th>
                </tr>
              </thead>
              <tbody>
                {LIFECYCLE.map(([stage, body]) => (
                  <tr key={stage}>
                    <td>{stage}</td>
                    <td>{body}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2>Money</h2>
          <p>
            All settlement is internal bookkeeping on a pull-payment ledger. No settlement step
            emits a transfer, so there is no state where one recipient was paid and another was
            not. A party later withdraws only its own credit, in one transfer.
          </p>
          <ul>
            <li>
              Nothing claimed before the claim window ends, or an early release: the whole deposit
              goes to the borrower and the stake returns to the lender.
            </li>
            <li>An accepted claimed item: that cap is credited to the lender on the spot.</li>
            <li>A disputed item ruled damaged: that cap is credited to the lender.</li>
            <li>
              Ruled not damaged, claim withdrawn, or no decisive finding: nothing is deducted.
            </li>
            <li>
              Lender bytes that cannot be reproduced: the disputed items are void and the stake
              moves to the borrower.
            </li>
            <li>
              Borrower report that cannot be reproduced or stays unreachable: every disputed item
              is deducted.
            </li>
          </ul>
          <p>
            The liability invariant is that credits plus locked deposits plus locked stakes always
            equal every unit deposited and not yet withdrawn. The accounting view exposes all four
            numbers so anyone can check it.
          </p>

          <h2>Review rules</h2>
          <div className="km-table-wrap">
            <table className="km-table">
              <thead>
                <tr>
                  <th scope="col">Rule</th>
                  <th scope="col">Detail</th>
                </tr>
              </thead>
              <tbody>
                {RULES.map(([rule, detail]) => (
                  <tr key={rule}>
                    <td>{rule}</td>
                    <td>{detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2>Security boundaries</h2>
          <div className="km-table-wrap">
            <table className="km-table">
              <thead>
                <tr>
                  <th scope="col">Limit</th>
                  <th scope="col">Consequence</th>
                </tr>
              </thead>
              <tbody>
                {LIMITS.map(([limit, consequence]) => (
                  <tr key={limit}>
                    <td>{limit}</td>
                    <td>{consequence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2>Configuring the deployment</h2>
          <p>
            One record decides which contract the whole application talks to: the deployment
            registry under the deployments folder holds the network, the address, the deployer and
            the source hash. An environment variable overrides it for a single build without
            editing the repository. Pages, routes, scripts and the verification gate all resolve
            the address from that one place, so a redeployment needs no code change.
          </p>
          <div className="km-kv" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
            <div>
              <span className="k">Active network</span>
              <span className="v">
                {deployment.network.name} · chain {deployment.network.chainId}
              </span>
            </div>
            <div>
              <span className="k">Address status</span>
              <span className="v">
                {deployment.configured ? "recorded" : "awaiting deployment"}
              </span>
            </div>
          </div>

          <h2>Testing against a live contract</h2>
          <p>
            Verification runs against a real deployment with real funds and real validators; there
            is no demo mode. Install the dependencies, run the preflight gate to confirm the source
            header, the generated interface and every offline check, then run the live end-to-end
            script against your address.
          </p>
          <ul>
            <li>
              The preflight gate regenerates the interface artifact from the source and refuses to
              pass with any skipped check.
            </li>
            <li>
              The live script only reads: it reports the contract identity, the accounting tuple
              and every loan record, and it never creates a wallet or signs anything.
            </li>
            <li>
              The scenarios themselves run in the interface, where the browser wallet is the only
              signer: it is checked against the recorded chain, added or switched if needed, and
              every call is confirmed there.
            </li>
            <li>
              Withdrawals are checked by comparing the wallet balance before and after, because an
              emitted transfer is not a delivered transfer.
            </li>
            <li>
              The inventory and report documents under the fixtures folder must be hosted at
              HTTPS addresses you control; their hashes must match byte for byte.
            </li>
            <li>
              Results are written as a Markdown and JSON pair under the reports folder, ready to be
              copied into the report template.
            </li>
          </ul>
          <p>
            The full walkthrough, including how to read each settlement reason, is in the live test
            document in the documentation folder; the reasoning behind every rule is in the design
            document beside it.
          </p>

          <div className="km-actions" style={{ marginTop: 34 }}>
            <Link className="km-btn solid" href="/new">
              Open an offer
            </Link>
            <Link className="km-btn" href="/account">
              Account and withdrawals
            </Link>
            <Link className="km-btn" href="/">
              Overview
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
