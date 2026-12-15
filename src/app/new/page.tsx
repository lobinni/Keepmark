import Link from "next/link";
import OfferForm from "@/components/OfferForm";

export const dynamic = "force-dynamic";

export default function NewOfferPage() {
  return (
    <section className="km-zone">
      <div className="km-shell">
        <div className="km-zone-head">
          <div>
            <p className="km-kicker solo">Stage one</p>
            <h1>
              Open an <span>Offer</span>
            </h1>
            <p>
              The lender commits an inventory, sets one fixed cap per item and locks a stake from
              credit. Acceptance freezes every term.
            </p>
          </div>
          <Link className="km-btn" href="/docs">
            Read the rules first
          </Link>
        </div>

        <div className="km-grid two" style={{ marginBottom: 44 }}>
          <article className="km-card">
            <div className="km-card-head">
              <span className="km-card-id">Before publishing</span>
              <span className="km-card-tag">Checklist</span>
            </div>
            <h3>Commit real bytes</h3>
            <p>
              Host the inventory as a plain UTF-8 file of at most 30,000 bytes, label every item at
              the start of a line as I1 through I8, and pin the exact bytes with the hash computed
              here.
            </p>
            <div className="km-card-meta">
              <span className="km-chip">https only</span>
              <span className="km-chip">1 to 8 items</span>
              <span className="km-chip plain">no local hosts</span>
            </div>
          </article>
          <article className="km-card">
            <div className="km-card-head">
              <span className="km-card-id">Funding</span>
              <span className="km-card-tag">Credit ledger</span>
            </div>
            <h3>Fund the stake first</h3>
            <p>
              Opening an offer locks the stake from your internal credit. Deposit the stake before
              publishing, then the borrower funds the deposit from their own credit when they
              accept.
            </p>
            <div className="km-card-meta">
              <span className="km-chip">pull payments</span>
              <span className="km-chip plain">withdraw any time</span>
            </div>
          </article>
        </div>

        <div className="km-table-wrap">
          <div style={{ padding: "34px 34px 10px", background: "var(--km-paper)" }}>
            <OfferForm />
          </div>
        </div>
      </div>
    </section>
  );
}
