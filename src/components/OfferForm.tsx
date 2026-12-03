"use client";

import { useEffect, useMemo, useState } from "react";
import { connectAccount, onWalletChange, sendContractCall, storedAccount } from "@/lib/wallet";
import { toWei, fromWei } from "@/lib/format";
import { OFFER_SAMPLES, missingItemLabels, type OfferSample } from "@/lib/samples";

type Field = {
  loanId: string;
  borrower: string;
  title: string;
  summary: string;
  inventoryUrl: string;
  inventoryHash: string;
  itemCount: number;
  caps: string[];
  deposit: string;
  stake: string;
  acceptBy: string;
  returnBy: string;
  claimWindow: string;
  respondWindow: string;
};

function defaultState(): Field {
  const now = Date.now();
  const iso = (offsetDays: number) =>
    new Date(now + offsetDays * 86_400_000).toISOString().slice(0, 16);
  return {
    loanId: `offer-${Math.random().toString(36).slice(2, 8)}`,
    borrower: "",
    title: "",
    summary: "",
    inventoryUrl: "",
    inventoryHash: "",
    itemCount: 2,
    caps: ["0.001", "0.001"],
    deposit: "0.01",
    stake: "0.001",
    acceptBy: iso(3),
    returnBy: iso(7),
    claimWindow: "3",
    respondWindow: "2",
  };
}

export default function OfferForm() {
  const [field, setField] = useState<Field>(defaultState);
  const [account, setAccount] = useState<string | null>(null);
  const [sourceText, setSourceText] = useState("");
  const [sampleLoaded, setSampleLoaded] = useState<string | null>(null);

  useEffect(() => {
    setAccount(storedAccount());
    return onWalletChange(() => setAccount(storedAccount()));
  }, []);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error" | "info"; text: string } | null>(
    null,
  );

  const capsWei = useMemo(
    () => field.caps.slice(0, field.itemCount).map((value) => toWei(value)),
    [field.caps, field.itemCount],
  );
  const depositWei = toWei(field.deposit);
  const stakeWei = toWei(field.stake);
  const capsTotal = capsWei.every((value) => value !== null)
    ? capsWei.reduce<bigint>((sum, value) => sum + (value as bigint), BigInt(0))
    : null;

  const problems: string[] = [];
  if (!field.loanId.trim()) problems.push("An identifier is required.");
  if (!/^0x[0-9a-fA-F]{40}$/.test(field.borrower.trim())) problems.push("A borrower address is required.");
  if (!field.title.trim()) problems.push("A title is required.");
  if (!/^https:\/\//.test(field.inventoryUrl.trim())) problems.push("The inventory URL must be HTTPS.");
  if (!/^0x[0-9a-f]{64}$/i.test(field.inventoryHash.trim())) problems.push("A SHA-256 hash is required.");
  if (sourceText.trim()) {
    const missing = missingItemLabels(sourceText, field.itemCount);
    if (missing.length) {
      problems.push(`The inventory must introduce every item at the start of a line: ${missing.join(", ")}.`);
    }
  }
  if (!depositWei || depositWei < BigInt("1000000000000000")) problems.push("The deposit is below the minimum.");
  if (!stakeWei || stakeWei < BigInt("100000000000000")) problems.push("The stake is below the minimum.");
  if (capsTotal === null || capsWei.some((value) => value === null))
    problems.push("Every cap must be a valid amount.");
  else if (depositWei && capsTotal > depositWei) problems.push("The caps exceed the deposit.");
  if (capsWei.some((value) => value !== null && value < BigInt("10000000000000")))
    problems.push("A cap is below the minimum.");
  const acceptAt = Math.floor(new Date(field.acceptBy).getTime() / 1000);
  const returnAt = Math.floor(new Date(field.returnBy).getTime() / 1000);
  if (Number.isNaN(acceptAt) || acceptAt * 1000 <= Date.now())
    problems.push("The acceptance deadline must be in the future.");
  if (Number.isNaN(returnAt) || returnAt <= acceptAt) problems.push("The return date must follow the acceptance deadline.");

  function update<K extends keyof Field>(key: K, value: Field[K]) {
    setField((current) => ({ ...current, [key]: value }));
  }

  function setCount(count: number) {
    setField((current) => {
      const caps = [...current.caps];
      while (caps.length < count) caps.push("0.001");
      return { ...current, itemCount: count, caps };
    });
  }

  async function applyHash(text: string): Promise<boolean> {
    try {
      const bytes = new TextEncoder().encode(text);
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const hex = Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
      update("inventoryHash", `0x${hex}`);
      return true;
    } catch {
      return false;
    }
  }

  async function hashSource() {
    if (await applyHash(sourceText)) {
      const bytes = new TextEncoder().encode(sourceText).byteLength;
      setMessage({
        tone: "ok",
        text: `Hashed ${bytes} bytes. Host exactly these bytes, nothing more.`,
      });
    } else {
      setMessage({ tone: "error", text: "The browser could not hash that text." });
    }
  }

  /**
   * Pour a sample into the form. Nothing is submitted here: the offer only
   * reaches the contract when the operator presses publish and confirms in the
   * wallet.
   */
  function loadSample(sample: OfferSample) {
    const now = Date.now();
    const iso = (days: number) => new Date(now + days * 86_400_000).toISOString().slice(0, 16);
    setField({
      loanId: sample.loanId,
      borrower: "",
      title: sample.title,
      summary: sample.summary,
      inventoryUrl: "",
      inventoryHash: "",
      itemCount: sample.itemCount,
      caps: [...sample.caps],
      deposit: sample.deposit,
      stake: sample.stake,
      acceptBy: iso(sample.acceptInDays),
      returnBy: iso(sample.returnInDays),
      claimWindow: sample.claimWindow,
      respondWindow: sample.respondWindow,
    });
    setSourceText(sample.inventory);
    setSampleLoaded(sample.label);
    void applyHash(sample.inventory).then((ok) => {
      setMessage(
        ok
          ? {
              tone: "ok",
              text: `${sample.label} loaded. Inventory text and hash are filled; the borrower address and the inventory URL are yours to set.`,
            }
          : { tone: "error", text: "The inventory text could not be hashed." },
      );
    });
  }

  /** Hand back the exact bytes whose hash is now in the form. */
  function downloadDocument() {
    if (!sourceText) return;
    const blob = new Blob([sourceText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "inventory.md";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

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
  }

  async function fundStake() {
    if (!stakeWei) return;
    setBusy(true);
    setMessage({ tone: "info", text: "Funding your stake credit…" });
    const result = await sendContractCall("deposit_credit", [], stakeWei);
    setBusy(false);
    setMessage(
      result.ok
        ? { tone: "ok", text: "Stake credit funded." }
        : { tone: "error", text: result.error },
    );
  }

  async function publish() {
    if (problems.length) return;
    setBusy(true);
    setMessage({ tone: "info", text: "Sending the offer to the contract…" });
    const result = await sendContractCall("open_loan", [
      field.loanId.trim(),
      field.borrower.trim(),
      field.title.trim(),
      field.summary.trim(),
      field.inventoryUrl.trim(),
      field.inventoryHash.trim(),
      field.itemCount,
      capsWei.map((value) => (value as bigint).toString()).join(","),
      // Wei amounts are sent as big integers: the contract reads them as int,
      // and a string would reach GenVM as str. Values above 2^53 cannot be
      // represented safely as numbers either.
      depositWei as bigint,
      stakeWei as bigint,
      acceptAt,
      returnAt,
      Math.round(Number(field.claimWindow) * 86_400) || 259_200,
      Math.round(Number(field.respondWindow) * 86_400) || 172_800,
    ]);
    setBusy(false);
    setMessage(
      result.ok
        ? { tone: "ok", text: `Offer published as ${field.loanId}.` }
        : { tone: "error", text: result.error },
    );
  }

  return (
    <div>
      <div className="km-sample-bar">
        <span className="km-sample-label">Load sample</span>
        <div className="km-actions">
          {OFFER_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              className="km-secondary"
              type="button"
              onClick={() => loadSample(sample)}
            >
              {sample.label}
            </button>
          ))}
          <button
            className="km-secondary"
            type="button"
            onClick={downloadDocument}
            disabled={!sourceText}
          >
            Download document
          </button>
        </div>
      </div>

      {sampleLoaded ? (
        <div className="km-notice" style={{ marginBottom: 26 }}>
          <div>
            <strong>Sample loaded · {sampleLoaded}</strong>
            <p>
              The inventory text, its SHA-256, the caps, the deposit and both deadlines are
              filled. Two fields identify you and stay empty: the borrower address, and the HTTPS
              URL where you host the document. The publish button stays disabled until both are
              set, and nothing leaves this page until you confirm it in your wallet.
            </p>
          </div>
        </div>
      ) : null}

      <div className="km-actions" style={{ marginBottom: 26 }}>
        <button className="km-btn solid" type="button" onClick={connect} disabled={busy}>
          {account ? "Change account" : "Connect account"}
        </button>
        <span className="km-chip plain">
          {account ? `${account.slice(0, 14)}…` : "no account connected"}
        </span>
      </div>

      <div className="km-form-grid">
        <div className="km-field">
          <label htmlFor="offer-id">Offer identifier</label>
          <input id="offer-id" value={field.loanId} onChange={(e) => update("loanId", e.target.value)} />
          <span className="km-hint">Letters, digits, dots, dashes and underscores.</span>
        </div>
        <div className="km-field">
          <label htmlFor="offer-borrower">Borrower address</label>
          <input
            id="offer-borrower"
            value={field.borrower}
            onChange={(e) => update("borrower", e.target.value)}
            placeholder="0x…"
          />
        </div>
        <div className="km-field">
          <label htmlFor="offer-title">Title</label>
          <input id="offer-title" value={field.title} onChange={(e) => update("title", e.target.value)} />
        </div>
        <div className="km-field">
          <label htmlFor="offer-items">Items</label>
          <select
            id="offer-items"
            value={field.itemCount}
            onChange={(e) => setCount(Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((value) => (
              <option key={value} value={value}>
                {value} item{value > 1 ? "s" : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="km-field">
        <label htmlFor="offer-summary">Summary</label>
        <textarea
          id="offer-summary"
          value={field.summary}
          onChange={(e) => update("summary", e.target.value)}
        />
      </div>

      <div className="km-form-grid">
        <div className="km-field">
          <label htmlFor="offer-url">Inventory URL (HTTPS)</label>
          <input
            id="offer-url"
            value={field.inventoryUrl}
            onChange={(e) => update("inventoryUrl", e.target.value)}
            placeholder="https://"
          />
        </div>
        <div className="km-field">
          <label htmlFor="offer-hash">Inventory SHA-256</label>
          <input
            id="offer-hash"
            value={field.inventoryHash}
            onChange={(e) => update("inventoryHash", e.target.value)}
            placeholder="0x…"
          />
        </div>
      </div>

      <div className="km-notice" style={{ marginBottom: 26 }}>
        <div style={{ flex: 1 }}>
          <strong>Hash the inventory before hosting it</strong>
          <p>
            Paste the exact document you intend to publish. The contract pins these bytes, so any
            later edit by the host changes the hash and costs the lender stake.
          </p>
          <div className="km-field" style={{ marginTop: 14, marginBottom: 0 }}>
            <textarea
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="I1 …&#10;I2 …"
            />
          </div>
          <div className="km-actions" style={{ marginTop: 12 }}>
            <button className="km-secondary" type="button" onClick={hashSource} disabled={!sourceText}>
              Compute hash
            </button>
          </div>
        </div>
      </div>

      <div className="km-form-grid">
        <div className="km-field">
          <label htmlFor="offer-deposit">Deposit</label>
          <input id="offer-deposit" value={field.deposit} onChange={(e) => update("deposit", e.target.value)} />
          <span className="km-hint">Must cover the sum of every cap.</span>
        </div>
        <div className="km-field">
          <label htmlFor="offer-stake">Lender stake</label>
          <input id="offer-stake" value={field.stake} onChange={(e) => update("stake", e.target.value)} />
          <span className="km-hint">Locked from your credit while the offer is open.</span>
        </div>
        <div className="km-field">
          <label htmlFor="offer-accept">Accept by</label>
          <input
            id="offer-accept"
            type="datetime-local"
            value={field.acceptBy}
            onChange={(e) => update("acceptBy", e.target.value)}
          />
        </div>
        <div className="km-field">
          <label htmlFor="offer-return">Return by</label>
          <input
            id="offer-return"
            type="datetime-local"
            value={field.returnBy}
            onChange={(e) => update("returnBy", e.target.value)}
          />
        </div>
        <div className="km-field">
          <label htmlFor="offer-claim">Claim window (days)</label>
          <input
            id="offer-claim"
            value={field.claimWindow}
            onChange={(e) => update("claimWindow", e.target.value)}
          />
        </div>
        <div className="km-field">
          <label htmlFor="offer-respond">Response window (days)</label>
          <input
            id="offer-respond"
            value={field.respondWindow}
            onChange={(e) => update("respondWindow", e.target.value)}
          />
        </div>
      </div>

      <div className="km-field">
        <label>Deduction caps, one per item</label>
        <div className="km-form-grid">
          {Array.from({ length: field.itemCount }, (_, index) => (
            <div className="km-field" key={index}>
              <label htmlFor={`cap-${index}`}>I{index + 1}</label>
              <input
                id={`cap-${index}`}
                value={field.caps[index] ?? ""}
                onChange={(e) => {
                  const caps = [...field.caps];
                  caps[index] = e.target.value;
                  setField((current) => ({ ...current, caps }));
                }}
              />
            </div>
          ))}
        </div>
        <span className="km-hint">
          {capsTotal !== null ? `Caps total ${fromWei(capsTotal)} of a ${field.deposit} deposit.` : "Caps total pending."}
        </span>
      </div>

      {problems.length ? (
        <div className="km-notice warn" style={{ marginBottom: 22 }}>
          <div>
            <strong>Not ready to publish</strong>
            <p>{problems.join(" ")}</p>
          </div>
        </div>
      ) : null}

      <div className="km-form-actions">
        <button className="km-btn" type="button" onClick={fundStake} disabled={busy || !stakeWei}>
          Fund stake credit
        </button>
        <button
          className="km-btn solid"
          type="button"
          onClick={publish}
          disabled={busy || problems.length > 0}
        >
          Publish offer
        </button>
      </div>

      {message ? (
        <div
          className="km-notice"
          style={{
            marginTop: 22,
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
