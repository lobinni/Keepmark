import { getDeployment, type Deployment } from "./config";

/**
 * Live contract reads.
 *
 * Every call goes to the deployment resolved by src/lib/config.ts. When no
 * address is recorded, or the network does not answer, the caller receives a
 * typed reason instead of invented data — the interface never renders sample
 * loans in place of real state.
 */

export type ReadFailure = {
  ok: false;
  reason: "no-address" | "unreachable" | "timeout" | "not-found" | "error";
  message: string;
};

export type ReadSuccess<T> = { ok: true; data: T };
export type ReadResult<T> = ReadSuccess<T> | ReadFailure;

export type LoanView = {
  loan_id: string;
  lender: string;
  borrower: string;
  title: string;
  summary: string;
  inventory_url: string;
  inventory_hash: string;
  item_count: number;
  caps: number[];
  caps_total: number;
  deposit_wei: number | string;
  stake_wei: number | string;
  created_at: number;
  accept_by: number;
  return_by: number;
  claim_window: number;
  respond_window: number;
  status: string;
  settlement: string;
  accepted_at: number;
  returned_at: number;
  claimed_at: number;
  claimed_mask: number;
  accepted_mask: number;
  disputed_mask: number;
  responded_at: number;
  review_calls: number;
  attempts: number;
  ruling: string;
  ruled_mask: number;
  confidence: number;
  reason: string;
  deducted_mask: number;
  deducted_wei: number | string;
  returned_wei: number | string;
  stake_forfeited_wei: number | string;
  settled_at: number;
  claim_open: boolean;
  response_deadline: number;
  review_deadline: number;
  seconds_left: number;
  caps_by_index: number[];
};

export type AccountingView = {
  total_credits: number | string;
  total_locked_deposits: number | string;
  total_locked_stakes: number | string;
  contract_balance: number | string;
  liability: number | string;
};

export type InfoView = {
  name: string;
  version: string;
  loan_count: number;
  total_credits: number | string;
  total_locked_deposits: number | string;
  total_locked_stakes: number | string;
  balance: number | string;
};

export type ClaimView = {
  loan_id: string;
  status: string;
  claimed_at: number;
  claimed_mask: number;
  claimed_total: number | string;
  accepted_mask: number;
  accepted_total: number | string;
  disputed_mask: number;
  disputed_total: number | string;
  lender_report_url: string;
  lender_report_hash: string;
  borrower_report_url: string;
  borrower_report_hash: string;
  responded_at: number;
  review_calls: number;
  attempts: number;
  ruling: string;
  ruled_mask: number;
  ruled_total: number | string;
  confidence: number;
  lender_attempt: string;
  borrower_attempt: string;
  rationale: string;
  response_deadline: number;
  review_deadline: number;
};

const TIMEOUT_MS = 8_000;

type GenLayerModule = typeof import("genlayer-js");

let clientPromise: Promise<{ client: unknown; deployment: Deployment } | null> | null = null;

async function buildClient(): Promise<{ client: unknown; deployment: Deployment } | null> {
  const deployment = getDeployment();
  if (!deployment.configured) return null;
  try {
    const sdk: GenLayerModule = await import("genlayer-js");
    const chains = (await import("genlayer-js/chains")) as unknown as Record<string, unknown>;
    const chain = chains[deployment.network.sdkChain] ?? chains.studionet;
    const client = sdk.createClient({ chain: chain as never });
    return { client, deployment };
  } catch {
    return null;
  }
}

function withTimeout<T>(promise: Promise<T>, ms = TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

export async function readContractMethod<T>(
  functionName: string,
  args: unknown[],
): Promise<ReadResult<T>> {
  const deployment = getDeployment();
  if (!deployment.configured) {
    return {
      ok: false,
      reason: "no-address",
      message: "No contract address is configured for this network.",
    };
  }
  if (!clientPromise) clientPromise = buildClient();
  const built = await clientPromise;
  if (!built) {
    return {
      ok: false,
      reason: "unreachable",
      message: "The network client could not be created for this deployment.",
    };
  }
  try {
    const client = built.client as {
      readContract: (input: Record<string, unknown>) => Promise<T>;
    };
    const data = await withTimeout(
      client.readContract({
        address: built.deployment.address,
        functionName,
        args,
      }),
    );
    return { ok: true, data };
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    if (/timeout/i.test(text)) {
      return { ok: false, reason: "timeout", message: "The network did not answer in time." };
    }
    if (/not found|does not exist|unknown method/i.test(text)) {
      return { ok: false, reason: "not-found", message: text };
    }
    return { ok: false, reason: "unreachable", message: text || "The network did not answer." };
  }
}

export function readInfo(): Promise<ReadResult<InfoView>> {
  return readContractMethod<InfoView>("get_info", []);
}

export function readAccounting(): Promise<ReadResult<AccountingView>> {
  return readContractMethod<AccountingView>("get_accounting", []);
}

export function readLoanCount(): Promise<ReadResult<number>> {
  return readContractMethod<number>("get_loan_count", []);
}

export function readLoanRef(index: number): Promise<ReadResult<LoanView>> {
  return readContractMethod<LoanView>("get_loan_ref", [index]);
}

export function readLoan(owner: string, loanId: string): Promise<ReadResult<LoanView>> {
  return readContractMethod<LoanView>("get_loan", [owner, loanId]);
}

export function readClaim(owner: string, loanId: string): Promise<ReadResult<ClaimView>> {
  return readContractMethod<ClaimView>("get_claim", [owner, loanId]);
}

export function readCredit(account: string): Promise<ReadResult<number | string>> {
  return readContractMethod<number | string>("get_available_credit", [account]);
}

export type LoanSummary = LoanView & { index: number };

/** Read the whole board. Individual failures are reported, never invented. */
export async function readLoanBoard(limit = 60): Promise<ReadResult<LoanSummary[]>> {
  const count = await readLoanCount();
  if (!count.ok) return count;
  const total = Number(count.data ?? 0);
  const take = Math.min(total, limit);
  const loans: LoanSummary[] = [];
  for (let index = total - 1; index >= 0 && loans.length < take; index -= 1) {
    const entry = await readLoanRef(index);
    if (!entry.ok) return entry;
    loans.push({ ...entry.data, index });
  }
  return { ok: true, data: loans };
}

export function isAddress(value: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(value.trim());
}
