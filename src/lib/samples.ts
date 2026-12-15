import weekendKit from "../../samples/weekend-kit.json";
import singleTripod from "../../samples/single-tripod.json";

/**
 * Offer samples poured into the builder by the Load sample control.
 *
 * Loading only fills the form — it never submits anything. The borrower
 * address and the inventory URL are deliberately absent because they identify
 * the operator, not the deal.
 */

export type OfferSample = {
  id: string;
  label: string;
  loanId: string;
  title: string;
  summary: string;
  itemCount: number;
  caps: string[];
  deposit: string;
  stake: string;
  claimWindow: string;
  respondWindow: string;
  acceptInDays: number;
  returnInDays: number;
  inventory: string;
};

export const OFFER_SAMPLES: OfferSample[] = [weekendKit, singleTripod].map(
  (sample) => sample as unknown as OfferSample,
);

/** Every item label a document of `count` items must introduce. */
export function missingItemLabels(text: string, count: number): string[] {
  const seen = new Set<number>();
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(I[1-9])\b/.exec(line);
    if (!match) continue;
    const index = Number(match[1].slice(1)) - 1;
    if (index >= 0 && index < count) seen.add(index);
  }
  const missing: string[] = [];
  for (let index = 0; index < count; index += 1) {
    if (!seen.has(index)) missing.push(`I${index + 1}`);
  }
  return missing;
}
