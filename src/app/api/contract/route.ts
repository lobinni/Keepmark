import { getDeployment } from "@/lib/config";
import { readContractMethod } from "@/lib/chain";

export const dynamic = "force-dynamic";

/** Read only methods the browser is allowed to request. */
const READ_METHODS = new Set([
  "get_info",
  "get_accounting",
  "get_loan_count",
  "get_loan_ref",
  "get_loan",
  "get_claim",
  "get_available_credit",
]);

export async function POST(request: Request) {
  const deployment = getDeployment();
  if (!deployment.configured) {
    return Response.json(
      {
        ok: false,
        reason: "no-address",
        message: "No contract address is configured for this network.",
      },
      { status: 503 },
    );
  }

  let body: { method?: string; args?: unknown[] };
  try {
    body = (await request.json()) as { method?: string; args?: unknown[] };
  } catch {
    return Response.json({ ok: false, reason: "error", message: "Malformed request." }, { status: 400 });
  }

  const method = String(body.method ?? "");
  if (!READ_METHODS.has(method)) {
    return Response.json(
      { ok: false, reason: "error", message: "That method is not readable here." },
      { status: 400 },
    );
  }

  const args = Array.isArray(body.args) ? body.args : [];
  const result = await readContractMethod(method, args);
  return Response.json(result, { status: result.ok ? 200 : 502 });
}
