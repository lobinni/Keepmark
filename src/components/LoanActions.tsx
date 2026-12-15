"use client";

import { useCallback, useEffect, useState } from "react";
import { connectAccount, onWalletChange, sendContractCall, storedAccount } from "@/lib/wallet";
import { maskLabels } from "@/lib/format";

type Props = {
  owner: string;
  loanId: string;
  lender: string;
  borrower: string;
  status: string;
  inventoryHash: string;
  itemCount: number;
  claimedMask: number;
  acceptedMask: number;
};

type Message = { tone: "ok" | "error" | "info"; text: string };

export default function LoanActions(props: Props) {
  const [account, setAccount] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [reportUrl, setReportUrl] = useState("");
  const [reportHash, setReportHash] = useState("");
  const [acceptHash, setAcceptHash] = useState(props.inventoryHash);
  const [mask, setMask] = useState(0);

  useEffect(() => {
    setAccount(storedAccount());
    return onWalletChange(() => setAccount(storedAccount()));
  }, []);

  const isLender = Boolean(account && account.toLowerCase() === props.lender.toLowerCase());
  const isBorrower = Boolean(account && account.toLowerCase() === props.borrower.toLowerCase());

  const run = useCallback(
    async (functionName: string, args: unknown[], value?: bigint) => {
      setBusy(true);
      setMessage({ tone: "info", text: "Waiting for the wallet and the network…" });
      const result = await sendContractCall(functionName, args, value);
      setBusy(false);
      setMessage(
        result.ok
          ? { tone: "ok", text: `Confirmed. Transaction ${result.hash.slice(0, 18)}…` }
          : { tone: "error", text: result.error },
      );
    },
    [],
  );

  async function connect() {
    setBusy(true);
    const result = await connectAccount();
    setBusy(false);
    if ("error" in result) {
      setMessage({ tone: "error", text: result.error });
      return;
    }
    setAccount(result.address);
    setMessage({
      tone: "ok",
      text: `Connected ${result.address.slice(0, 10)}… on chain ${result.chainNumber}.`,
    });
  }

  function toggleItem(index: number) {
    setMask((current) => current ^ (1 << index));
  }

  const labels = maskLabels(mask, props.itemCount);
  const disputed = props.claimedMask & ~props.acceptedMask;

  return (
    <div className="km-notice" style={{ flexDirection: "column", alignItems: "stretch", gap: 18 }}>
      <div>
        <strong>Actions for this loan</strong>
        <p>
          {account
            ? isLender
              ? "This account is the lender of record, so the lender actions below are available."
              : isBorrower
                ? "This account is the borrower of record, so the borrower actions below are available."
                : "This account is neither party to this loan, so only public actions are available."
            : "Connect the account that opened or accepted this loan to see its actions."}
        </p>
      </div>

      <div className="km-actions">
        <button className="km-btn solid" type="button" onClick={connect} disabled={busy}>
          {account ? "Change account" : "Connect account"}
        </button>
        {account ? <span className="km-chip plain">{account.slice(0, 14)}…</span> : null}
      </div>

      {(isBorrower && props.status === "offered") || isLender || isBorrower ? (
        <div style={{ borderTop: "1px solid var(--km-line)", paddingTop: 18 }}>
          {isBorrower && props.status === "offered" ? (
            <div className="km-field">
              <label htmlFor="accept-hash">Inventory hash quoted at acceptance</label>
              <input
                id="accept-hash"
                value={acceptHash}
                onChange={(event) => setAcceptHash(event.target.value)}
              />
              <span className="km-hint">
                Accepting locks the deposit from your credit and freezes every term.
              </span>
            </div>
          ) : null}

          {(isLender && props.status === "active") ||
          (isBorrower && props.status === "active") ||
          (isLender && props.status === "claimed") ||
          (isBorrower && props.status === "claimed") ? (
            <div className="km-field">
              <label htmlFor="report-url">Condition report URL (HTTPS)</label>
              <input
                id="report-url"
                value={reportUrl}
                onChange={(event) => setReportUrl(event.target.value)}
                placeholder="https://"
              />
              <label htmlFor="report-hash">Report SHA-256</label>
              <input
                id="report-hash"
                value={reportHash}
                onChange={(event) => setReportHash(event.target.value)}
                placeholder="0x…"
              />
            </div>
          ) : null}

          {isLender && props.status === "active" ? (
            <div className="km-field">
              <label>Items to claim</label>
              <div className="km-actions">
                {Array.from({ length: props.itemCount }, (_, index) => (
                  <button
                    key={index}
                    type="button"
                    className={`km-filter${mask & (1 << index) ? " active" : ""}`}
                    onClick={() => toggleItem(index)}
                  >
                    I{index + 1}
                  </button>
                ))}
              </div>
              <span className="km-hint">
                {labels.length ? `Claiming ${labels.join(", ")}.` : "No item selected yet."}
              </span>
            </div>
          ) : null}

          {isBorrower && props.status === "claimed" ? (
            <div className="km-field">
              <label>Claimed items you accept now</label>
              <div className="km-actions">
                {maskLabels(disputed, props.itemCount).map((label) => {
                  const index = Number(label.slice(1)) - 1;
                  return (
                    <button
                      key={label}
                      type="button"
                      className={`km-filter${mask & (1 << index) ? " active" : ""}`}
                      onClick={() => toggleItem(index)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <span className="km-hint">
                Accepted caps move to the lender immediately; anything you leave stays disputed.
              </span>
            </div>
          ) : null}

          <div className="km-actions">
            {isBorrower && props.status === "offered" ? (
              <button
                className="km-btn solid"
                type="button"
                disabled={busy}
                onClick={() => run("accept_loan", [props.owner, props.loanId, acceptHash])}
              >
                Accept offer
              </button>
            ) : null}

            {isLender && props.status === "offered" ? (
              <button
                className="km-btn"
                type="button"
                disabled={busy}
                onClick={() => run("cancel_offer", [props.loanId])}
              >
                Cancel offer
              </button>
            ) : null}

            {props.status === "offered" ? (
              <button
                className="km-btn"
                type="button"
                disabled={busy}
                onClick={() => run("expire_offer", [props.owner, props.loanId])}
              >
                Expire offer
              </button>
            ) : null}

            {isBorrower && props.status === "active" ? (
              <button
                className="km-btn"
                type="button"
                disabled={busy}
                onClick={() => run("hand_back", [props.owner, props.loanId, reportUrl, reportHash])}
              >
                Hand back
              </button>
            ) : null}

            {isLender && props.status === "active" ? (
              <>
                <button
                  className="km-btn"
                  type="button"
                  disabled={busy}
                  onClick={() => run("release_loan", [props.loanId])}
                >
                  Release deposit
                </button>
                <button
                  className="km-btn solid"
                  type="button"
                  disabled={busy || mask === 0 || !reportUrl || !reportHash}
                  onClick={() => run("file_claim", [props.loanId, mask, reportUrl, reportHash])}
                >
                  File claim
                </button>
              </>
            ) : null}

            {isBorrower && props.status === "claimed" ? (
              <button
                className="km-btn solid"
                type="button"
                disabled={busy}
                onClick={() =>
                  run("respond_to_claim", [props.owner, props.loanId, mask, reportUrl, reportHash])
                }
              >
                Respond to claim
              </button>
            ) : null}

            {isLender && props.status === "claimed" ? (
              <button
                className="km-btn"
                type="button"
                disabled={busy}
                onClick={() => run("withdraw_claim", [props.loanId])}
              >
                Withdraw claim
              </button>
            ) : null}

            {(isLender || isBorrower) && props.status === "claimed" ? (
              <>
                <button
                  className="km-btn solid"
                  type="button"
                  disabled={busy}
                  onClick={() => run("review_claim", [props.owner, props.loanId])}
                >
                  Request review
                </button>
                <button
                  className="km-btn"
                  type="button"
                  disabled={busy}
                  onClick={() => run("settle_loan", [props.owner, props.loanId])}
                >
                  Settle claim
                </button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {message ? (
        <div
          className="km-notice"
          style={{
            background: message.tone === "error" ? "#fbe9e3" : undefined,
            borderColor: message.tone === "error" ? "#c45b3e" : undefined,
          }}
        >
          <div>
            <strong>
              {message.tone === "ok" ? "Confirmed" : message.tone === "error" ? "Not sent" : "Working"}
            </strong>
            <p>{message.text}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
