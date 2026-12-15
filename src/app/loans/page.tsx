import Link from "next/link";
import StatusFilter from "@/components/StatusFilter";
import { readLoanBoard } from "@/lib/chain";
import { fromWei, formatTime, maskLabels, shortenId, statusLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

function tagClass(status: string): string {
  if (status === "claimed") return "km-card-tag warn";
  if (status === "settled" || status === "cancelled") return "km-card-tag mute";
  return "km-card-tag";
}

export default async function LoansPage() {
  const board = await readLoanBoard(60);

  return (
    <section className="km-zone">
      <div className="km-shell">
        <div className="km-zone-head">
          <div>
            <p className="km-kicker solo">Live contract state</p>
            <h1>
              Loan <span>Board</span>
            </h1>
            <p>
              Every offer recorded by the contract, newest first, read directly from the
              deployment for this network.
            </p>
          </div>
          <Link className="km-btn solid" href="/new">
            Open a new offer
          </Link>
        </div>

        {board.ok ? (
          <>
            <StatusFilter total={board.data.length} />
            {board.data.length === 0 ? (
              <div className="km-empty visible">
                <strong>No loans recorded yet</strong>
                The contract answered with an empty board. Open the first offer to populate it.
                <div style={{ marginTop: 22 }}>
                  <Link className="km-secondary" href="/new">
                    Open an offer
                  </Link>
                </div>
              </div>
            ) : (
              <div className="km-grid">
                {board.data.map((loan) => {
                  const labels = maskLabels(loan.claimed_mask, loan.item_count);
                  return (
                    <article
                      className={`km-card${loan.status === "settled" || loan.status === "cancelled" ? " done" : ""}`}
                      key={`${loan.index}-${loan.loan_id}`}
                      data-loan-status={loan.status}
                    >
                      <div className="km-card-head">
                        <span className="km-card-id">{shortenId(loan.loan_id)}</span>
                        <span className={tagClass(loan.status)}>{statusLabel(loan.status)}</span>
                      </div>
                      <h3>{loan.title}</h3>
                      <p>{loan.summary}</p>
                      <div className="km-card-meta">
                        <span className="km-chip">{loan.item_count} items</span>
                        <span className="km-chip">{fromWei(loan.deposit_wei)} deposit</span>
                        <span className="km-chip plain">
                          {labels.length ? `${labels.length} claimed` : "no claim"}
                        </span>
                        <span className="km-chip plain">
                          {loan.status === "offered"
                            ? `accept by ${formatTime(loan.accept_by)}`
                            : `return by ${formatTime(loan.return_by)}`}
                        </span>
                      </div>
                      <div className="km-card-foot">
                        <span className="km-points">
                          {loan.status === "settled"
                            ? `${fromWei(loan.deducted_wei)} deducted`
                            : `${fromWei(loan.stake_wei)} stake`}
                        </span>
                        <Link
                          className="km-primary"
                          href={`/loans/${encodeURIComponent(loan.loan_id)}?owner=${loan.lender}`}
                        >
                          Open
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <div className="km-empty visible">
            <strong>Board unavailable</strong>
            {board.message}
            <div style={{ marginTop: 22 }}>
              <Link className="km-secondary" href="/docs">
                Deployment guidance
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
