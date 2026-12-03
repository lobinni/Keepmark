"use client";

import { useCallback, useEffect, useState } from "react";
import { getDeployment } from "@/lib/config";
import { shortenAddress } from "@/lib/format";
import {
  chooseProvider,
  connectAccount,
  discoverProvider,
  listProviders,
  onWalletChange,
  readChainId,
  storedAccount,
  storedProviderId,
  type WalletProvider,
} from "@/lib/wallet";

type Props = {
  /** "header" renders the compact two-line chip, "button" renders a normal button. */
  variant?: "header" | "button";
  className?: string;
  label?: string;
};

/**
 * The single place a wallet is connected from.
 *
 * It lists the wallets the browser actually has, lets the operator pick one
 * when more than one is installed, then connects and puts the wallet on the
 * recorded chain. It never creates an account and never holds a key.
 */
export default function ConnectButton({
  variant = "button",
  className = "km-btn solid",
  label = "Connect wallet",
}: Props) {
  const deployment = getDeployment();
  const [account, setAccount] = useState<string | null>(null);
  const [chainOk, setChainOk] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [choices, setChoices] = useState<WalletProvider[] | null>(null);

  const refresh = useCallback(async () => {
    const existing = storedAccount();
    setAccount(existing);
    if (!existing) {
      setChainOk(null);
      return;
    }
    const provider = await discoverProvider();
    if (!provider) {
      setChainOk(null);
      return;
    }
    const raw = await readChainId(provider);
    setChainOk(Boolean(raw) && parseInt(raw, 16) === deployment.network.chainId);
  }, [deployment.network.chainId]);

  useEffect(() => {
    void refresh();
    return onWalletChange(() => {
      void refresh();
    });
  }, [refresh]);

  async function pick(wallet: WalletProvider) {
    chooseProvider(wallet.id);
    setChoices(null);
    setBusy(true);
    setNote(null);
    const result = await connectAccount(wallet.provider);
    setBusy(false);
    if ("error" in result) {
      setNote(result.error);
      void refresh();
      return;
    }
    setNote(null);
    void refresh();
  }

  async function handle() {
    if (busy) return;
    setNote(null);

    // Already connected: report the state instead of prompting again.
    if (account) {
      const provider = await discoverProvider();
      const raw = provider ? await readChainId(provider) : "";
      if (raw && parseInt(raw, 16) !== deployment.network.chainId) {
        const result = await connectAccount(provider);
        setNote(
          "error" in result
            ? result.error
            : `Switched to chain ${result.chainNumber}.`,
        );
        void refresh();
        return;
      }
      setNote(
        `${shortenAddress(account, 4)} is connected on chain ${
          raw ? parseInt(raw, 16) : deployment.network.chainId
        }.`,
      );
      return;
    }

    setBusy(true);
    const providers = await listProviders();

    if (providers.length === 0) {
      setBusy(false);
      setNote(
        "No browser wallet was detected. Enable your wallet extension and reload this page.",
      );
      return;
    }

    const remembered = storedProviderId();
    if (providers.length > 1 && !remembered) {
      setBusy(false);
      setChoices(providers);
      setNote("More than one wallet is installed — choose the one to connect.");
      return;
    }

    const chosen = providers.find((item) => item.id === remembered) ?? providers[0];
    const result = await connectAccount(chosen.provider);
    setBusy(false);
    if ("error" in result) {
      setNote(result.error);
      void refresh();
      return;
    }
    setNote(null);
    void refresh();
  }

  const status = busy
    ? "connecting"
    : account
      ? chainOk === false
        ? "switch network"
        : `chain ${deployment.network.chainId}`
      : "not connected";

  const body = variant === "header" ? (
    <button
      className="km-account"
      type="button"
      onClick={() => void handle()}
      disabled={busy}
      aria-haspopup={choices ? "dialog" : undefined}
    >
      <i className={`km-led${chainOk === false ? " warn" : ""}`} aria-hidden="true" />
      <span>
        <strong>{account ? shortenAddress(account, 4) : busy ? "Connecting…" : label}</strong>
        <small>
          {deployment.network.name} · {status}
        </small>
      </span>
    </button>
  ) : (
    <button className={className} type="button" onClick={() => void handle()} disabled={busy}>
      {busy ? "Connecting…" : account ? shortenAddress(account, 4) : label}
    </button>
  );

  return (
    <span className="km-wallet">
      {body}
      {choices ? (
        <span className="km-wallet-chooser" role="dialog" aria-label="Choose a wallet">
          <span className="km-wallet-chooser-head">Choose a wallet</span>
          {choices.map((wallet) => (
            <button key={wallet.id} type="button" onClick={() => void pick(wallet)}>
              {wallet.name}
            </button>
          ))}
          <button type="button" className="km-wallet-cancel" onClick={() => setChoices(null)}>
            Cancel
          </button>
        </span>
      ) : null}
      {note ? (
        <span className={variant === "header" ? "km-wallet-note pop" : "km-wallet-note"}>
          {note}
        </span>
      ) : null}
    </span>
  );
}
