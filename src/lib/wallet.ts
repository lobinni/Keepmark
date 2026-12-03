import { getDeployment } from "./config";

/**
 * Browser-wallet access for write operations.
 *
 * Rules this module keeps:
 *   - only the wallet that already lives in the browser is used: the providers
 *     announce themselves through EIP-6963, falling back to the injected
 *     `window.ethereum`;
 *   - no wallet is created here — no key, no mnemonic, no local signer; the
 *     application only ever holds an address the wallet handed over;
 *   - no third-party wallet library is bundled;
 *   - the chain id, name, currency, RPC and explorer all come from the
 *     deployment record, so nothing about the network is hardcoded.
 *
 * Connecting is a three step handshake:
 *   1. ask the wallet for accounts (`eth_requestAccounts`)
 *   2. make sure it sits on the recorded chain: read `eth_chainId`, switch with
 *      `wallet_switchEthereChain`, and add the network with
 *      `wallet_addEthereumChain` when the wallet does not know it
 *   3. read `eth_chainId` again and refuse the connection unless it matches
 */

type Eip1193 = {
  request: (input: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
  isMetaMask?: boolean;
  isOkxWallet?: boolean;
  providers?: Eip1193[];
};

type AnnouncedProvider = {
  info: { uuid?: string; name?: string; icon?: string };
  provider: Eip1193;
};

declare global {
  interface Window {
    ethereum?: Eip1193;
    dispatchEvent?: (event: Event) => void;
  }
}

const ACCOUNT_KEY = "keepmark.account";

/**
 * Last-resort fee value in wei, used only when every quote builder fails.
 * It matches the magnitude the active Studionet policy quotes (about 0.1 GEN),
 * so it exists purely so fee plumbing can never be the reason a write is
 * refused. The quoted paths above always take precedence.
 */
const DEFAULT_FEE_VALUE = 10n ** 17n;
const PROVIDER_KEY = "keepmark.provider";

/** Wallet error code meaning "the user rejected the prompt". */
const USER_REJECTED = 4001;
/** Broadcast to every component that cares about the connected account. */
export const WALLET_EVENT = "keepmark:wallet";

const UNRECOGNIZED_CHAIN_HINTS = [
  "unrecognized chain",
  "unknown chain id",
  "chain has not been added",
  "unknown chain",
];

export function storedAccount(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACCOUNT_KEY);
}

export function storeAccount(address: string | null) {
  if (typeof window === "undefined") return;
  if (address) window.localStorage.setItem(ACCOUNT_KEY, address);
  else window.localStorage.removeItem(ACCOUNT_KEY);
}

export function storedProviderId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(PROVIDER_KEY);
}

function storeProviderId(id: string | null) {
  if (typeof window === "undefined") return;
  if (id) window.localStorage.setItem(PROVIDER_KEY, id);
  else window.localStorage.removeItem(PROVIDER_KEY);
}

/** Tell every mounted component that the connected account changed. */
export function notifyWalletChange() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(WALLET_EVENT));
}

export function onWalletChange(handler: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(WALLET_EVENT, handler);
  return () => window.removeEventListener(WALLET_EVENT, handler);
}

export type WalletProvider = {
  id: string;
  name: string;
  icon?: string;
  provider: Eip1193;
};

function injectedLabel(provider: Eip1193): string {
  if (provider.isOkxWallet) return "OKX Wallet";
  if (provider.isMetaMask) return "MetaMask";
  return "Browser wallet";
}

function injectedProvider(): Eip1193 | null {
  if (typeof window === "undefined") return null;
  const eth = window.ethereum;
  if (!eth) return null;
  // Legacy multi-provider pages expose every installed wallet side by side.
  if (Array.isArray(eth.providers) && eth.providers.length > 0) {
    return eth.providers.find((item) => item.isOkxWallet) ?? eth.providers[0];
  }
  return eth;
}

/**
 * Every wallet that announced itself in this browser. EIP-6963 is asked first so
 * MetaMask and OKX can both appear instead of whoever hijacked `window.ethereum`.
 */
export async function listProviders(): Promise<WalletProvider[]> {
  if (typeof window === "undefined") return [];

  const found: WalletProvider[] = [];
  const seen = new Set<Eip1193>();

  await new Promise<void>((resolve) => {
    const onAnnounce = (event: Event) => {
      const detail = (event as CustomEvent<AnnouncedProvider>).detail;
      if (!detail || !detail.provider || seen.has(detail.provider)) return;
      seen.add(detail.provider);
      found.push({
        id: detail.info?.uuid || detail.info?.name || `wallet-${found.length}`,
        name: detail.info?.name || injectedLabel(detail.provider),
        icon: detail.info?.icon,
        provider: detail.provider,
      });
    };
    window.addEventListener?.("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent?.(new Event("eip6963:requestProvider"));
    window.setTimeout(() => {
      window.removeEventListener?.("eip6963:announceProvider", onAnnounce);
      resolve();
    }, 320);
  });

  const injected = injectedProvider();
  if (injected && !seen.has(injected)) {
    found.push({ id: "injected", name: injectedLabel(injected), provider: injected });
  }

  return found;
}

/** The provider to talk to: a remembered choice, or the only one available. */
export async function discoverProvider(): Promise<Eip1193 | null> {
  const providers = await listProviders();
  if (providers.length === 0) return null;
  const wanted = storedProviderId();
  if (wanted) {
    const match = providers.find((item) => item.id === wanted);
    if (match) return match.provider;
  }
  return providers[0].provider;
}

export function chooseProvider(id: string | null) {
  storeProviderId(id);
}

function chainIdToHex(chainId: number): string {
  return "0x" + Number(chainId).toString(16);
}

function chainIdFromHex(value: unknown): string {
  const text = String(value ?? "").trim().toLowerCase();
  if (!text.startsWith("0x")) return "";
  try {
    return "0x" + BigInt(text).toString(16);
  } catch {
    return text;
  }
}

function errorCode(error: unknown): number {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "number") return code;
  }
  return 0;
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const text = (error as { message?: unknown }).message;
    if (typeof text === "string" && text) return text;
  }
  return fallback;
}

/** Read the chain the wallet is currently on, as a normalised hex quantity. */
export async function readChainId(provider?: Eip1193 | null): Promise<string> {
  const target = provider ?? (await discoverProvider());
  if (!target) return "";
  try {
    const raw = await target.request({ method: "eth_chainId" });
    return chainIdFromHex(raw);
  } catch {
    return "";
  }
}

export type ChainResult =
  | { ok: true; chainId: string; chainNumber: number }
  | { ok: false; error: string; chainId: string };

function looksUnrecognized(error: unknown): boolean {
  const text = errorMessage(error, "").toLowerCase();
  return UNRECOGNIZED_CHAIN_HINTS.some((hint) => text.includes(hint));
}

/**
 * Put the wallet on the recorded network and prove it afterwards.
 *
 * The switch is attempted first. Wallets that do not know the chain answer with
 * 4902, -32603 or a message about an unrecognized chain, and those all fall
 * through to `wallet_addEthereumChain`. A rejection stops immediately; anything
 * else keeps going, because the final read of `eth_chainId` is the only thing
 * that decides success.
 */
export async function ensureChain(provider?: Eip1193 | null): Promise<ChainResult> {
  const deployment = getDeployment();
  const target = provider ?? (await discoverProvider());
  if (!target) {
    return { ok: false, error: "No browser wallet was detected in this page.", chainId: "" };
  }

  const expected = chainIdFromHex(chainIdToHex(deployment.network.chainId));
  const label = `${deployment.network.name} (chain ${deployment.network.chainId})`;

  let current = await readChainId(target);
  if (current === expected) {
    return { ok: true, chainId: current, chainNumber: deployment.network.chainId };
  }

  let switchError = "";
  try {
    await target.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: chainIdToHex(deployment.network.chainId) }],
    });
  } catch (error) {
    if (errorCode(error) === USER_REJECTED) {
      return {
        ok: false,
        error: `Switching to ${label} was rejected in the wallet.`,
        chainId: current,
      };
    }
    switchError = errorMessage(error, "");
  }

  current = await readChainId(target);
  if (current === expected) {
    return { ok: true, chainId: current, chainNumber: deployment.network.chainId };
  }

  // The wallet does not carry this chain yet: register it, then switch again.
  const explorer = deployment.network.explorer.replace(/\/$/, "");
  const params: Record<string, unknown> = {
    chainId: chainIdToHex(deployment.network.chainId),
    chainName: label,
    nativeCurrency: {
      name: deployment.network.currency,
      symbol: deployment.network.currency,
      decimals: 18,
    },
    rpcUrls: [deployment.network.rpcUrl],
  };
  if (explorer) params.blockExplorerUrls = [explorer];

  let addError = "";
  try {
    await target.request({ method: "wallet_addEthereumChain", params: [params] });
  } catch (error) {
    if (errorCode(error) === USER_REJECTED) {
      return {
        ok: false,
        error: `Adding ${label} was rejected in the wallet.`,
        chainId: current,
      };
    }
    addError = errorMessage(error, "");
  }

  try {
    await target.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: chainIdToHex(deployment.network.chainId) }],
    });
  } catch {
    // Some wallets switch on their own while adding; the read below decides.
  }

  current = await readChainId(target);
  if (current === expected) {
    return { ok: true, chainId: current, chainNumber: deployment.network.chainId };
  }

  const detail = addError || switchError;
  const shown = current ? String(parseInt(current, 16)) : "unreadable";
  return {
    ok: false,
    error:
      `The wallet is on chain ${shown}, but this deployment needs ${deployment.network.chainId}. ` +
      (detail ? `The wallet answered: ${detail}` : "Switch the network in the wallet and retry."),
    chainId: current,
  };
}

export type ConnectResult =
  | { address: string; chainId: string; chainNumber: number }
  | { error: string };

/** Ask the wallet for an account and guarantee it sits on the recorded chain. */
export async function connectAccount(provider?: Eip1193 | null): Promise<ConnectResult> {
  const target = provider ?? (await discoverProvider());
  if (!target) {
    return {
      error:
        "No browser wallet was detected. Enable your wallet extension and reload this page.",
    };
  }

  let address: string;
  try {
    const accounts = (await target.request({ method: "eth_requestAccounts" })) as string[];
    address = accounts?.[0] ?? "";
  } catch (error) {
    if (errorCode(error) === USER_REJECTED) {
      return { error: "The wallet connection request was rejected." };
    }
    return { error: errorMessage(error, "The wallet connection request failed.") };
  }
  if (!address) return { error: "The wallet returned no account." };

  const chain = await ensureChain(target);
  if (!chain.ok) return { error: chain.error };

  storeAccount(address);
  notifyWalletChange();
  return { address, chainId: chain.chainId, chainNumber: chain.chainNumber };
}

export type SendResult =
  | { ok: true; hash: string; feeSource: string }
  | { ok: false; error: string };

export async function sendContractCall(
  functionName: string,
  args: unknown[],
  value?: bigint,
): Promise<SendResult> {
  const deployment = getDeployment();
  if (!deployment.configured) {
    return { ok: false, error: "No contract address is configured for this network." };
  }
  const account = storedAccount();
  if (!account) {
    return { ok: false, error: "Connect the browser wallet before sending a transaction." };
  }
  const provider = await discoverProvider();
  if (!provider) {
    return { ok: false, error: "No browser wallet was detected in this page." };
  }

  // Re-check the chain immediately before signing: the wallet may have been
  // switched to another network between connecting and acting.
  const chain = await ensureChain(provider);
  if (!chain.ok) {
    return { ok: false, error: chain.error };
  }

  // Declared outside the try so the catch below can report it.
  let estimateError = "";

  try {
    const sdk = await import("genlayer-js");
    const chains = (await import("genlayer-js/chains")) as unknown as Record<string, unknown>;
    const preset = chains[deployment.network.sdkChain] ?? chains.studionet;
    const client = sdk.createClient({
      chain: preset as never,
      provider: provider as never,
      account: account as `0x${string}`,
    });

    const call = {
      address: deployment.address as `0x${string}`,
      functionName,
      args,
      value: value ?? BigInt(0),
    };

    /*
     * Chains with an enabled fee policy refuse a write that carries no fee
     * envelope, so a quote is always attached. Four builders are tried in
     * order and the first one that answers wins:
     *
     *   1. a quote for this exact call (best, but it runs a simulation);
     *   2. a policy based quote — no simulation, this is the one the SDK
     *      itself recommends when a write is rejected for missing fees;
     *   3. the distribution only, letting the SDK derive the value from the
     *      active policy when the transaction is encoded;
     *   4. a fixed default value, so fee plumbing can never block a write.
     */
    let fees: Record<string, unknown> | undefined;
    let feeSource = "none";
    const feeErrors: string[] = [];

    try {
      const quote = (await client.estimateTransactionFeesForWrite({
        ...call,
        account: { address: account } as never,
      } as never)) as { distribution?: unknown; feeValue?: unknown; messageAllocations?: unknown };
      if (quote && quote.distribution !== undefined && quote.feeValue !== undefined) {
        fees = {
          distribution: quote.distribution,
          feeValue: quote.feeValue,
          ...(quote.messageAllocations ? { messageAllocations: quote.messageAllocations } : {}),
        };
        feeSource = "call-quote";
      }
    } catch (error) {
      feeErrors.push(`call-quote: ${errorMessage(error, "failed")}`);
    }

    if (!fees) {
      try {
        const quote = (await client.estimateTransactionFees()) as {
          distribution?: unknown;
          feeValue?: unknown;
        };
        if (quote && quote.distribution !== undefined && quote.feeValue !== undefined) {
          fees = { distribution: quote.distribution, feeValue: quote.feeValue };
          feeSource = "policy-quote";
        }
      } catch (error) {
        feeErrors.push(`policy-quote: ${errorMessage(error, "failed")}`);
      }
    }

    if (!fees) {
      try {
        const distribution = (await client.estimateFeesDistribution()) as unknown;
        if (distribution) {
          fees = { distribution };
          feeSource = "distribution-only";
        }
      } catch (error) {
        feeErrors.push(`distribution: ${errorMessage(error, "failed")}`);
      }
    }

    if (!fees) {
      fees = { feeValue: DEFAULT_FEE_VALUE };
      feeSource = "default";
      estimateError = feeErrors.join(" | ");
    }

    const hash = await client.writeContract({
      ...call,
      fees,
    } as never);

    const receipt = await client.waitForTransactionReceipt({
      hash: hash as `0x${string}`,
    } as never);

    const execution = String((receipt as { txExecutionResultName?: string })?.txExecutionResultName ?? "");
    if (execution && !/RETURN|OK|FINISHED/i.test(execution)) {
      return { ok: false, error: `The contract rejected the call (${execution}).` };
    }
    return { ok: true, hash: String(hash), feeSource };
  } catch (error) {
    const message = errorMessage(error, "The transaction failed.");
    if (estimateError && /fee/i.test(message)) {
      return {
        ok: false,
        error: `${message} (fee quote attempts: ${estimateError})`,
      };
    }
    return { ok: false, error: message };
  }
}
