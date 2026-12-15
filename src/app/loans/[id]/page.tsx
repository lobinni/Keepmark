import Link from "next/link";
import { notFound } from "next/navigation";
import LoanActions from "@/components/LoanActions";
import { readClaim, readLoan } from "@/lib/chain";
import {
  formatTime,
  fromWei,
  maskLabels,
  relative,
  settlementLabel,
  shortenAddress,
  statusLabel,
} from "@/lib/format";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ owner?: string | string[] }>;

export default async function LoanDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const query = await searchParams;
  const ownerRaw = Array.isArray(query.owner) ? query.owner[0] : query.owner;
  const loanId = decodeURIComponent(id);

  if (!ownerRaw) {
    return (
      <section className="km-zone">
        <div className="km-shell">
          <div className="km-empty visible">
            <strong>Lender address required</strong>
            A loan is keyed by its lender and its identifier. Open it from the board so both
            values travel together.
            <div style={{ marginTop: 22 }}>
              <Link className="km-secondary" href="/loans">
                Back to the board
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const owner = String(ownerRaw);
  const loan = await readLoan(owner, loanId);
  if (!loan.ok) {
    if (loan.reason === "not-found") notFound();
    return (
      <section className="km-zone">
        <div className="km-shell">
          <div className="km-empty visible">
            <strong>Loan unavailable</strong>
            {loan.message}
            <div style={{ marginTop: 22 }}>
              <Link className="km-secondary" href="/loans">
                Back to the board
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const data = loan.data;
  const claim = data.status === "claimed" ? await readClaim(owner, loanId) : null;
  const claimed = maskLabels(data.claimed_mask, data.item_count);
  const accepted = maskLabels(data.accepted_mask, data.item_count);
  const disputed = maskLabels(data.disputed_mask, data.item_count);
  const ruled = maskLabels(data.ruled_mask, data.item_count);
  const caps = data.caps_by_index?.length ? data.caps_by_index : data.caps;

  return (
    <section className="km-zone">
      <div className="km-shell">
        <div className="km-detail-head">
          <div>
            <Link className="km-kicker solo" href="/loans">
              Loan board
            </Link>
            <h1>{data.title}</h1>
            <p>{data.summary}</p>
            <div className="km-card-meta">
              <span className={data.status === "claimed" ? "km-card-tag warn" : "km-card-tag"}>
                {statusLabel(data.status)}
              </span>
              {data.settlement ? (
                <span className="km-chip">{settlementLabel(data.settlement)}</span>
              ) : null}
              <span className="km-chip plain">{data.item_count} items</span>
              <span className="km-chip plain">{shortenAddress(data.lender, 6)} lent</span>
              <span className="km-chip plain">{shortenAddress(data.borrower, 6)} borrowed</span>
            </div>
          </div>
          <div className="km-actions">
            <span className="km-points">
              {data.status === "settled"
                ? `${fromWei(data.deducted_wei)} deducted`
                : `${fromWei(data.deposit_wei)} in deposit`}
            </span>
          </div>
        </div>

        <div className="km-kv" style={{ marginTop: 34 }}>
          <div>
            <span className="k">Deposit</span>
            <span className="v">{fromWei(data.deposit_wei)}</span>
          </div>
          <div>
            <span className="k">Lender stake</span>
            <span className="v">{fromWei(data.stake_wei)}</span>
          </div>
          <div>
            <span className="k">Caps total</span>
            <span className="v">{fromWei(data.caps_total)}</span>
          </div>
          <div>
            <span className="k">Returned to borrower</span>
            <span className="v">{fromWei(data.returned_wei)}</span>
          </div>
          <div>
            <span className="k">Opened</span>
            <span className="v" style={{ fontSize: 17 }}>
              {formatTime(data.created_at)}
            </span>
          </div>
          <div>
            <span className="k">Accept by</span>
            <span className="v" style={{ fontSize: 17 }}>
              {formatTime(data.accept_by)}
            </span>
          </div>
          <div>
            <span className="k">Return by</span>
            <span className="v" style={{ fontSize: 17 }}>
              {formatTime(data.return_by)}
            </span>
          </div>
          <div>
            <span className="k">Settled</span>
            <span className="v" style={{ fontSize: 17 }}>
              {formatTime(data.settled_at)}
            </span>
          </div>
        </div>

        <div className="km-subsection">
          <div className="km-subsection-head">
            <div>
              <h2>Items and caps</h2>
              <p>Each cap is fixed at offer time and can never change after acceptance.</p>
            </div>
          </div>
          <div className="km-table-wrap">
            <div>
              {(caps ?? []).map((cap: number, index: number) => {
                const label = `I${index + 1}`;
                const state = claimed.includes(label)
                  ? accepted.includes(label)
                    ? "Accepted by borrower"
                    : disputed.includes(label)
                      ? "Disputed"
                      : "Claimed"
                  : ruled.includes(label)
                    ? "Ruled damaged"
                    : "Not claimed";
                return (
                  <div className="km-item-row" key={label}>
                    <b>{label}</b>
                    <span>{state}</span>
                    <span>{fromWei(cap)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="km-subsection">
          <div className="km-subsection-head">
            <div>
              <h2>Committed documents</h2>
              <p>Byte identity only: the contract proves the file it read is the file committed.</p>
            </div>
          </div>
          <div className="km-table-wrap">
            <table className="km-table">
              <thead>
                <tr>
                  <th scope="col">Document</th>
                  <th scope="col">URL</th>
                  <th scope="col">SHA-256</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Inventory</td>
                  <td>{data.inventory_url}</td>
                  <td className="num">{data.inventory_hash}</td>
                </tr>
                {claim && claim.ok ? (
                  <>
                    <tr>
                      <td>Lender report</td>
                      <td>{claim.data.lender_report_url || "—"}</td>
                      <td className="num">{claim.data.lender_report_hash || "—"}</td>
                    </tr>
                    <tr>
                      <td>Borrower report</td>
                      <td>{claim.data.borrower_report_url || "—"}</td>
                      <td className="num">{claim.data.borrower_report_hash || "—"}</td>
                    </tr>
                  </>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>

        {claim && claim.ok ? (
          <div className="km-subsection">
            <div className="km-subsection-head">
              <div>
                <h2>Claim</h2>
                <p>
                  Response window closes {relative(claim.data.response_deadline)}; review window
                  closes {relative(claim.data.review_deadline)}.
                </p>
              </div>
            </div>
            <div className="km-stats">
              <div className="km-stat">
                <span className="km-stat-label">Claimed</span>
                <strong>{fromWei(claim.data.claimed_total)}</strong>
                <p>{claimed.length ? claimed.join(", ") : "nothing claimed"}</p>
              </div>
              <div className="km-stat accent">
                <span className="km-stat-label">Accepted already</span>
                <strong>{fromWei(claim.data.accepted_total)}</strong>
                <p>{accepted.length ? accepted.join(", ") : "nothing accepted yet"}</p>
              </div>
              <div className="km-stat">
                <span className="km-stat-label">Still disputed</span>
                <strong>{fromWei(claim.data.disputed_total)}</strong>
                <p>{disputed.length ? disputed.join(", ") : "nothing disputed"}</p>
              </div>
            </div>
            <div className="km-notice" style={{ marginTop: 26 }}>
              <div>
                <strong>Review progress</strong>
                <p>
                  {claim.data.review_calls} of 8 review calls used, {claim.data.attempts} of 3
                  semantic assessments used.
                  {claim.data.ruling ? ` Ruling: ${settlementLabel(claim.data.ruling)}.` : " No ruling yet."}
                  {claim.data.confidence
                    ? ` Last confidence ${claim.data.confidence}.`
                    : ""}
                  {claim.data.rationale ? ` ${claim.data.rationale}` : ""}
                </p>
              </div>
            </div>
          </div>
        ) : null}

        <div className="km-subsection">
          <div className="km-subsection-head">
            <div>
              <h2>Actions</h2>
              <p>Every action is sent from the connected account to this deployment.</p>
            </div>
          </div>
          <LoanActions
            owner={owner}
            loanId={data.loan_id}
            lender={data.lender}
            borrower={data.borrower}
            status={data.status}
            inventoryHash={data.inventory_hash}
            itemCount={data.item_count}
            claimedMask={data.claimed_mask}
            acceptedMask={data.accepted_mask}
          />
        </div>
      </div>
    </section>
  );
}
