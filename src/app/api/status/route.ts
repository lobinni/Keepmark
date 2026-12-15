import { getDeployment } from "@/lib/config";
import { readInfo } from "@/lib/chain";

export const dynamic = "force-dynamic";

export async function GET() {
  const deployment = getDeployment();
  if (!deployment.configured) {
    return Response.json({
      configured: false,
      reachable: false,
      network: deployment.network.name,
      address: "",
      reason: "no-address",
      message: "No contract address is configured for this network.",
    });
  }

  const info = await readInfo();
  return Response.json({
    configured: true,
    reachable: info.ok,
    network: deployment.network.name,
    chainId: deployment.network.chainId,
    address: deployment.address,
    source: deployment.source,
    explorer: deployment.network.explorer,
    reason: info.ok ? null : info.reason,
    message: info.ok ? null : info.message,
    contract: info.ok ? info.data : null,
  });
}
