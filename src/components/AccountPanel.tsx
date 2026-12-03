"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { connectAccount, onWalletChange, sendContractCall, storedAccount } from "@/lib/wallet";
import { fromWei, shortenAddress, statusLabel, toWei } from "@/lib/format";

type LoanRow = {
  loan_id: string;
  lender: string;
  title: string;
  status: string;
  deposit_wei: number | string;
  role: "lender" | "borrower";
};

export default function AccountPanel() {
  const [account, setAccount] = useState<string | null>(null);
  const [credit, setCredit] = useState<string | null>(null);
  const [amount, setAmount] = useState("0.01");
  const [loans, setLoans] = useState<LoanRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error" | "info"; text: string } | null>(
    null,
  );

  const refresh = useCallback(async (address: string) => {
    try {
      const creditResponse = await fetch("/api/contract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ method: "get_available_credit", args: [address] }),
      });
      const creditPayload = (await creditResponse.json()) as { ok: boolean; data?: unknown };
      setCredit(creditPayload.ok ? String(creditPayload.data) : null);

      const countResponse = await fetch("/api/contract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ method: "get_loan_count", args: [] }),
      });
      const countPayload = (await countResponse.json()) as { ok: boolean; data?: number };
      const total = countPayload.ok ? Number(countPayload.data ?? 0) : 0;
      const rows: LoanRow[] = [];
      for (let index = total - 1; index >= 0 && rows.length < 40; index -= 1) {
        const response = await fetch("/api/contract", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ method: "get_loan_ref", args: [index] }),
        });
        const payload = (await response.json()) as {
          ok: boolean;
          data?: {
            loan_id: string;
            lender: string;
            borrower: string;
            title: string;
            status: string;
            deposit_wei: number | string;
          };
        };
        if (!payload.ok || !payload.data) continue;
        const row = payload.data;
        if (row.lender.toLowerCase() === address.toLowerCase()) {
          rows.push({ ...row, role: "lender" });
        } else if (row.borrower.toLowerCase() === address.toLowerCase()) {
          rows.push({ ...row, role: "borrower" });
        }
      }
      setLoans(rows);
    } catch {
      setCredit(null);
      setLoans([]);
    }
  }, []);

  useEffect(() => {
    const existing = storedAccount();
    if (existing) {
      setAccount(existing);
      refresh(existing);
    }
    return onWalletChange(() => {
      const next = storedAccount();
      setAccount(next);
      if (next) refresh(next);
    });
  }, [refresh]);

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
      text: `Connected ${result.address.slice(0, 12)}… on chain ${result.chainNumber}.`,
    });
    refresh(result.address);
  }

  async function fund() {
    const value = toWei(amount);
    if (!value) {
      setMessage({ tone: "error", text: "Enter an amount to deposit." });
      return;
    }
    setBusy(true);
    const result = await sendContractCall("deposit_credit", [], value);
    setBusy(false);
    setMessage(
      result.ok
        ? { tone: "ok", text: "Credit funded." }
        : { tone: "error", text: result.error },
    );
    if (account) refresh(account);
  }

  async function withdraw() {
    setBusy(true);
    const result = await sendContractCall("withdraw_credit", []);
    setBusy(false);
    setMessage(
      result.ok
        ? { tone: "ok", text: "Withdrawal sent. Check your wallet balance to confirm delivery." }
        : { tone: "error", text: result.error },
    );
    if (account) refresh(account);
  }

  return (
    <div>
      <div className="km-actions" style={{ marginBottom: 26 }}>
        <button className="km-btn solid" type="button" onClick={connect} disabled={busy}>
          {account ? "Change account" : "Connect account"}
        </button>
        <span className="km-chip plain">
          {account ? shortenAddress(account, 6) : "no account connected"}
        </span>
        {account ? (
          <button
            className="km-btn"
            type="button"
            onClick={() => refresh(account)}
            disabled={busy}
          >
            Refresh
          </button>
        ) : null}
      </div>

      <div className="km-stats" style={{ marginTop: 0 }}>
        <div className="km-stat accent">
          <span className="km-stat-label">Available credit</span>
          <strong>{credit === null ? "—" : fromWei(credit)}</strong>
          <p>Withdrawn in a single transfer to this account.</p>
        </div>
        <div className="km-stat">
          <span className="km-stat-label">Loans involved</span>
          <strong>{account ? loans.length : "—"}</strong>
          <p>Offers this account opened or accepted.</p>
        </div>
        <div className="km-stat">
          <span className="km-stat-label">Network</span>
          <strong style={{ fontSize: 26 }}>{account ? "live" : "—"}</strong>
          <p>State read from the recorded deployment.</p>
        </div>
      </div>

      {account ? (
        <>
          <div className="km-subsection">
            <div className="km-subsection-head">
              <div>
                <h2>Credit</h2>
                <p>Fund the ledger before opening an offer, or pull everything back at once.</p>
              </div>
            </div>
            <div className="km-form-grid">
              <div className="km-field">
                <label htmlFor="credit-amount">Amount to deposit</label>
                <input
                  id="credit-amount"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                />
              </div>
              <div className="km-form-actions" style={{ alignItems: "end" }}>
                <button className="km-btn" type="button" onClick={fund} disabled={busy}>
                  Deposit credit
                </button>
                <button
                  className="km-btn solid"
                  type="button"
                  onClick={withdraw}
                  disabled={busy || !credit || credit === "0"}
                >
                  Withdraw all
                </button>
              </div>
            </div>
          </div>

          <div className="km-subsection">
            <div className="km-subsection-head">
              <div>
                <h2>Your loans</h2>
                <p>Filtered from the live board by the address above.</p>
              </div>
            </div>
            {loans.length === 0 ? (
              <div className="km-empty visible">
                <strong>No loans for this account</strong>
                The board has no offer opened or accepted by this address yet.
                <div style={{ marginTop: 22 }}>
                  <Link className="km-secondary" href="/new">
                    Open an offer
                  </Link>
                </div>
              </div>
            ) : (
              <div className="km-table-wrap">
                <table className="km-table">
                  <thead>
                    <tr>
                      <th scope="col">Offer</th>
                      <th scope="col">Title</th>
                      <th scope="col">Role</th>
                      <th scope="col">Status</th>
                      <th scope="col">Deposit</th>
                      <th scope="col" />
                    </tr>
                  </thead>
                  <tbody>
                    {loans.map((loan) => (
                      <tr key={loan.loan_id}>
                        <td className="num">{loan.loan_id}</td>
                        <td>{loan.title}</td>
                        <td>{loan.role}</td>
                        <td>{statusLabel(loan.status)}</td>
                        <td className="num">{fromWei(loan.deposit_wei)}</td>
                        <td>
                          <Link
                            className="km-secondary"
                            href={`/loans/${encodeURIComponent(loan.loan_id)}?owner=${loan.lender}`}
                          >
                            Open
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}

      {message ? (
        <div
          className="km-notice"
          style={{
            marginTop: 26,
            background: message.tone === "error" ? "#fbe9e3" : undefined,
            borderColor: message.tone === "error" ? "#c45b3e" : undefined,
          }}
        >
          <div>
            <strong>
              {message.tone === "ok" ? "Done" : message.tone === "error" ? "Not sent" : "Working"}
            </strong>
            <p>{message.text}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
