import Link from "next/link";
import DeploymentPanel from "@/components/DeploymentPanel";
import ConnectButton from "@/components/ConnectButton";
import { getDeployment } from "@/lib/config";
import { readAccounting, readInfo, readLoanCount } from "@/lib/chain";
import { fromWei, shortenAddress } from "@/lib/format";

export const dynamic = "force-dynamic";

const SPECS = [
  {
    k: "Items per offer",
    v: "1 – 8",
    note: "Every item labelled I1 to In at the start of a line.",
  },
  {
    k: "Review calls",
    v: "8",
    note: "The most validator requests one claim may spend.",
  },
  {
    k: "Assessments",
    v: "3",
    note: "Semantic passes before the review budget is gone.",
  },
  {
    k: "Confidence floor",
    v: "80",
    note: "Below it nothing is decisive, and nothing is deducted.",
  },
];

const STEPS = [
  {
    n: "01",
    stage: "Offered",
    title: "Commit the inventory",
    body: "The lender publishes a numbered list of items, pins it by SHA-256 and attaches one fixed deduction cap to each of them, then locks a stake from credit.",
  },
  {
    n: "02",
    stage: "Active",
    title: "Lock the deposit",
    body: "The borrower accepts by quoting the same hash. A deposit covering every cap is locked and every term stops changing, permanently.",
  },
  {
    n: "03",
    stage: "Claimed",
    title: "Return, release or claim",
    body: "The equipment comes back. The lender either releases the deposit early, stays silent inside the claim window, or claims with a committed report.",
  },
  {
    n: "04",
    stage: "Settled",
    title: "Settle only the dispute",
    body: "Accepted items settle at once. The rest is classified by validators reading the committed documents, then each party withdraws its own credit.",
  },
];

const MONEY = [
  {
    event: "Nothing claimed before the claim window ends, or the lender releases early",
    effect: "Whole deposit to the borrower, stake back to the lender",
  },
  {
    event: "Borrower accepts a claimed item",
    effect: "That item's cap is credited to the lender immediately",
  },
  {
    event: "Validators rule a disputed item damaged",
    effect: "That item's cap is credited to the lender",
  },
  {
    event: "Item ruled not damaged, claim withdrawn, or no decisive finding",
    effect: "Nothing deducted — the lender carries the burden of proof",
  },
  {
    event: "Lender's committed bytes cannot be reproduced",
    effect: "Disputed items void and the stake moves to the borrower",
  },
  {
    event: "Borrower's report cannot be reproduced or stays unreachable",
    effect: "Every disputed item is deducted",
  },
  {
    event: "Any settlement step",
    effect: "Internal credit only — each party withdraws its own balance once",
  },
];

export default async function HomePage() {
  const deployment = getDeployment();
  const [info, accounting, count] = await Promise.all([
    readInfo(),
    readAccounting(),
    readLoanCount(),
  ]);

  const live = info.ok && accounting.ok && count.ok;
  const identity = info.ok
    ? `${info.data.name} ${info.data.version}`
    : deployment.configured
      ? "Contract not answering"
      : "Address pending";

  const balance = accounting.ok ? accounting.data?.contract_balance : null;
  const liability = accounting.ok ? accounting.data?.liability : null;
  const reconciled =
    live && balance !== null && liability !== null && String(balance) === String(liability);

  return (
    <>
      {/* ------------------------------------------------------- hero */}
      <section className="km-shell km-hero" aria-labelledby="hero-title">
        <div className="km-hero-copy km-rise">
          <p className="km-kicker">
            GenLayer {deployment.network.name} · Chain {deployment.network.chainId}
          </p>
          <h1 id="hero-title">
            Every Item <span>Accounted</span> For
          </h1>
          <p className="km-hero-lead">
            Keepmark escrows a deposit against a hash-committed inventory for rented and lent
            equipment. Caps are fixed before anyone can dispute, and validators classify only the
            items the two sides actually disagree about.
          </p>
          <div className="km-hero-actions">
            <ConnectButton />
            <Link className="km-btn" href="/loans">
              Open the loan board
            </Link>
            <Link className="km-btn" href="/new">
              Open a new offer
            </Link>
          </div>
          <div className="km-hero-proof" aria-label="Contract parameters">
            <span>
              <i /> Pull payment ledger
            </span>
            <span>
              <i /> Caps fixed at offer
            </span>
            <span>
              <i /> Bounded validator review
            </span>
          </div>
        </div>

        <div className="km-hero-visual">
          <div className="km-hero-frame">
            <img
              src="images/inventory.jpg"
              alt="Rented production equipment laid out flat as an inventory plate"
              width={1024}
              height={1536}
            />
            <div className="km-hero-tags" aria-hidden="true">
              <span className="km-hero-tag">
                <i /> I1 · labelled at line start
              </span>
              <span className="km-hero-tag">
                <i /> I2 · cap fixed at offer
              </span>
              <span className="km-hero-tag">
                <i /> I3 · hash committed
              </span>
            </div>
            <div className="km-hero-caption">
              <span>Inventory · 30,000 byte limit · strict UTF-8</span>
              <span>
                <b>{identity}</b>
              </span>
            </div>
          </div>
        </div>

        <div className="km-corner-meta">
          <span>{deployment.network.name}</span>
          <span>UTC</span>
          <span>{deployment.configured ? "Live network" : "Address pending"}</span>
        </div>
      </section>

      {/* -------------------------------------------------- spec strip */}
      <div className="km-shell km-specs" aria-label="Contract parameters">
        {SPECS.map((spec) => (
          <div className="km-spec" key={spec.k}>
            <span className="k">{spec.k}</span>
            <span className="v">{spec.v}</span>
            <small>{spec.note}</small>
          </div>
        ))}
      </div>

      {/* ------------------------------------------------------- ledger */}
      <section className="km-zone" aria-labelledby="ledger-title">
        <div className="km-shell">
          <div className="km-zone-head">
            <div>
              <p className="km-kicker solo">Read live from the deployment</p>
              <h2 id="ledger-title">
                The <span>Ledger</span>
              </h2>
              <p>
                Every number below is a contract read taken while this page rendered. Nothing here
                is a sample: when the deployment cannot be reached, the page says so instead of
                showing invented figures.
              </p>
            </div>
            <Link className="km-btn solid" href="/loans">
              Open the board
            </Link>
          </div>

          {live ? (
            <div className="km-ledger">
              <div className="km-ledger-head">
                <span className="km-ledger-title">
                  <i /> {info.data?.name} · accounting
                </span>
                <span className="km-ledger-addr">
                  {shortenAddress(deployment.address, 6)} · {deployment.network.name}
                </span>
              </div>

              <div className="km-ledger-grid">
                <div className="km-ledger-cell accent">
                  <span className="k">Loans recorded</span>
                  <strong>{Number(count.data ?? 0)}</strong>
                  <small>Every offer ever opened, from the first index to the latest.</small>
                </div>
                <div className="km-ledger-cell">
                  <span className="k">Locked deposits</span>
                  <strong>{fromWei(accounting.data?.total_locked_deposits)}</strong>
                  <small>Held against open loans, waiting to be split.</small>
                </div>
                <div className="km-ledger-cell">
                  <span className="k">Locked stakes</span>
                  <strong>{fromWei(accounting.data?.total_locked_stakes)}</strong>
                  <small>Lender stakes backing offers and open claims.</small>
                </div>
                <div className="km-ledger-cell">
                  <span className="k">Contract balance</span>
                  <strong>{fromWei(accounting.data?.contract_balance)}</strong>
                  <small>Native funds actually held by the contract.</small>
                </div>
                <div className="km-ledger-cell">
                  <span className="k">Liability</span>
                  <strong>{fromWei(accounting.data?.liability)}</strong>
                  <small>Credits plus both locked buckets.</small>
                </div>
              </div>

              <div className="km-ledger-foot">
                <span className={`km-ledger-check${reconciled ? "" : " mute"}`}>
                  <i />
                  {reconciled
                    ? "Liability equals contract balance"
                    : "Liability not reconciled against balance"}
                </span>
                <span className="km-ledger-addr">
                  {info.data?.version} · {Number(info.data?.loan_count ?? 0)} loans ·{" "}
                  {fromWei(info.data?.balance)} held
                </span>
              </div>
            </div>
          ) : (
            <div className="km-empty visible">
              <strong>Live ledger unavailable</strong>
              {info.ok === false ? info.message : "The deployment did not answer this read."}
              <div style={{ marginTop: 22 }}>
                <Link className="km-secondary" href="/docs">
                  How to configure the deployment
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ----------------------------------------------------- process */}
      <section className="km-zone tight" aria-labelledby="process-title">
        <div className="km-shell km-process">
          <div className="km-process-head">
            <p className="km-kicker solo">Lifecycle</p>
            <h2 id="process-title">
              How a loan <span>runs</span>
            </h2>
            <p>
              Four stages, one direction. The contract only moves forward, and each stage fixes
              what the next one is allowed to do.
            </p>
            <div className="km-actions">
              <Link className="km-btn" href="/docs">
                Read the rules
              </Link>
            </div>
          </div>

          <div className="km-process-list">
            {STEPS.map((step) => (
              <article className="km-process-item" key={step.n}>
                <span className="n">{step.n}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </div>
                <span className="stage">{step.stage}</span>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ money flow band */}
      <section className="km-flow" aria-labelledby="flow-title">
        <div className="km-shell">
          <p className="km-kicker">Money flow</p>
          <h2 id="flow-title">
            Settlement is <span>internal</span>
          </h2>
          <p className="km-flow-lead">
            No settlement step ever emits a transfer, so there is no state where one party was paid
            and another was not. Every party later withdraws only its own credit, in a single
            transfer.
          </p>

          <table className="km-flow-table">
            <thead>
              <tr>
                <th scope="col">Event</th>
                <th scope="col">Effect on the ledger</th>
              </tr>
            </thead>
            <tbody>
              {MONEY.map((row) => (
                <tr key={row.event}>
                  <td>{row.event}</td>
                  <td>{row.effect}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="km-flow-note">
            <span>
              Invariant · <b>credits + locked deposits + locked stakes = contract balance</b>
            </span>
            <span>
              Deduction for an item · <b>exactly its cap</b>
            </span>
          </p>
        </div>
      </section>

      {/* --------------------------------------------------------- close */}
      <section className="km-zone" aria-labelledby="close-title">
        <div className="km-shell km-close">
          <div>
            <div className="km-subsection-head" style={{ marginBottom: 24 }}>
              <div>
                <p className="km-kicker solo">This deployment</p>
                <h2 id="close-title">One record, every page</h2>
                <p>
                  The address below decides which contract the whole application talks to. Change
                  it once and every page, route and script follows.
                </p>
              </div>
            </div>
            <DeploymentPanel />
          </div>

          <aside className="km-cta">
            <p className="km-kicker solo">Start</p>
            <h3>Put a real item under escrow</h3>
            <p>
              Host the inventory, commit its hash, set one cap per item, and let the borrower lock
              a deposit that covers all of them. The whole run takes one offer, one acceptance and
              one return.
            </p>
            <div className="km-actions">
              <Link className="km-btn solid" href="/new">
                Open an offer
              </Link>
              <Link className="km-btn" href="/account">
                Account and credit
              </Link>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
