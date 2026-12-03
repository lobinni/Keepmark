const WEI = 10n ** 18n;

export function shortenAddress(value: string | null | undefined, size = 4): string {
  if (!value) return "";
  const text = String(value);
  if (text.length <= size * 2 + 3) return text;
  return `${text.slice(0, size + 2)}…${text.slice(-size)}`;
}

export function shortenId(value: string): string {
  if (value.length <= 22) return value;
  return `${value.slice(0, 12)}…${value.slice(-6)}`;
}

/** Format a wei amount as a compact native balance. */
export function fromWei(value: bigint | number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "0";
  let wei: bigint;
  try {
    wei = BigInt(value);
  } catch {
    return "0";
  }
  const negative = wei < 0n;
  if (negative) wei = -wei;
  const whole = wei / WEI;
  const fraction = wei % WEI;
  let out = whole.toString();
  if (fraction > 0n) {
    const decimals = (fraction.toString().padStart(18, "0").replace(/0+$/, "") || "0").slice(0, 4);
    out += `.${decimals}`;
  }
  return negative ? `-${out}` : out;
}

export function toWei(value: string): bigint | null {
  const text = String(value).trim();
  if (!text) return null;
  if (!/^\d+(\.\d{1,18})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const padded = (fraction + "0".repeat(18)).slice(0, 18);
  return BigInt(whole) * WEI + BigInt(padded);
}

export function formatTime(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return "—";
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    hour12: false,
  });
}

export function relative(seconds: number | null | undefined, now = Date.now() / 1000): string {
  if (!seconds || seconds <= 0) return "—";
  const delta = seconds - now;
  const abs = Math.abs(delta);
  const days = Math.floor(abs / 86400);
  const hours = Math.floor((abs % 86400) / 3600);
  const minutes = Math.floor((abs % 3600) / 60);
  let body = days > 0 ? `${days}d ${hours}h` : hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  return delta >= 0 ? `in ${body}` : `${body} ago`;
}

export function maskLabels(mask: number, count: number): string[] {
  const out: string[] = [];
  for (let index = 0; index < count; index += 1) {
    if (mask & (1 << index)) out.push(`I${index + 1}`);
  }
  return out;
}

export function maskFromLabels(labels: string[], count: number): number {
  let mask = 0;
  for (const label of labels) {
    const match = /^I([1-9])$/i.exec(label.trim());
    if (!match) continue;
    const index = Number(match[1]) - 1;
    if (index >= 0 && index < count) mask |= 1 << index;
  }
  return mask;
}

export function statusLabel(status: string): string {
  const map: Record<string, string> = {
    offered: "Offered",
    active: "Active",
    claimed: "Claimed",
    settled: "Settled",
    cancelled: "Cancelled",
  };
  return map[status] ?? status;
}

export function settlementLabel(settlement: string): string {
  if (!settlement) return "—";
  const map: Record<string, string> = {
    ruled: "Ruled by validators",
    owner_evidence_tampered: "Lender evidence fault",
    holder_evidence_tampered: "Borrower evidence fault",
    owner_evidence_unavailable: "Lender evidence unreachable",
    holder_evidence_unavailable: "Borrower evidence unreachable",
    burden_unmet: "No decisive finding",
    claim_withdrawn: "Claim withdrawn",
    released_early: "Released early",
    accepted_in_full: "Claim accepted in full",
    offer_cancelled: "Offer cancelled",
    offer_expired: "Offer expired",
    owner_evidence_fault: "Lender evidence fault",
    lender_evidence_fault: "Lender evidence fault",
  };
  return map[settlement] ?? settlement.replace(/_/g, " ");
}
