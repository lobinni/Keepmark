import Link from "next/link";
import AccountPanel from "@/components/AccountPanel";
import { getDeployment } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function AccountPage() {
  const deployment = getDeployment();

  return (
    <section className="km-zone">
      <div className="km-shell">
        <div className="km-zone-head">
          <div>
            <p className="km-kicker solo">Ledger</p>
            <h1>
              Account and <span>Credit</span>
            </h1>
            <p>
              Every settlement lands on an internal ledger first. A party withdraws its own balance
              in one transfer, and no other step ever moves funds.
            </p>
          </div>
          <Link className="km-btn" href="/loans">
            Loan board
          </Link>
        </div>

        {!deployment.configured ? (
          <div className="km-notice warn" style={{ marginBottom: 34 }}>
            <div>
              <strong>No contract address configured</strong>
              <p>
                Record the deployment in the deployment registry or set the environment override,
                then reload this page. Until then no balance can be shown, and none will be
                invented.
              </p>
            </div>
          </div>
        ) : null}

        <div className="km-table-wrap">
          <div style={{ padding: "34px 34px 10px", background: "var(--km-paper)" }}>
            <AccountPanel />
          </div>
        </div>

        <div className="km-subsection">
          <div className="km-subsection-head">
            <div>
              <h2>What a withdrawal proves</h2>
              <p>
                The contract emits the transfer and stops. It cannot observe whether a downstream
                credit reached the recipient, so the live test compares real balances before and
                after and records what it saw.
              </p>
            </div>
          </div>
          <div className="km-steps">
            <article className="km-step">
              <b>01</b>
              <h3>Credit first</h3>
              <p>Deductions, refunds and forfeited stakes all become internal credit.</p>
            </article>
            <article className="km-step">
              <b>02</b>
              <h3>One transfer</h3>
              <p>A party pulls its whole balance in a single call, never in pieces.</p>
            </article>
            <article className="km-step">
              <b>03</b>
              <h3>Balances compared</h3>
              <p>The live verification records the recipient balance before and after.</p>
            </article>
            <article className="km-step">
              <b>04</b>
              <h3>Invariant held</h3>
              <p>Credits plus locked deposits plus locked stakes equals the held balance.</p>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}
