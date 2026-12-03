import registry from "../../deployments/deployments.json";

/**
 * Single source of truth for the deployed contract.
 *
 * The address is resolved in this order:
 *   1. NEXT_PUBLIC_CONTRACT_ADDRESS  (one-off override, no repository edit)
 *   2. deployments/deployments.json  (the recorded deployment)
 *
 * Nothing else in the application is allowed to hardcode an address.
 */

export type NetworkKey = keyof typeof registry.networks;

export type NetworkInfo = {
  key: string;
  name: string;
  chainId: number;
  rpcUrl: string;
  explorer: string;
  currency: string;
  sdkChain: string;
};

export type Deployment = {
  address: string;
  network: NetworkInfo;
  deployedAt: string;
  deployer: string;
  sourceSha256: string;
  configured: boolean;
  source: "environment" | "registry" | "unset";
};

type RegistryFile = {
  active: string;
  networks: Record<string, NetworkInfo & { sdkChain: string }>;
  contracts: Record<
    string,
    { address: string; deployedAt: string; deployer: string; sourceSha256: string; notes?: string }
  >;
};

const data = registry as unknown as RegistryFile;

export function networkKeys(): string[] {
  return Object.keys(data.networks);
}

export function activeNetworkKey(): string {
  const requested = process.env.NEXT_PUBLIC_DEPLOYMENT_NETWORK;
  if (requested && data.networks[requested]) return requested;
  return data.active;
}

export function getNetwork(key = activeNetworkKey()): NetworkInfo {
  const entry = data.networks[key] ?? data.networks[data.active];
  return {
    key,
    name: key,
    chainId: entry.chainId,
    rpcUrl: process.env.NEXT_PUBLIC_RPC_URL || entry.rpcUrl,
    explorer: entry.explorer,
    currency: entry.currency,
    sdkChain: entry.sdkChain,
  };
}

export function getDeployment(): Deployment {
  const network = getNetwork();
  const recorded = data.contracts[network.key] ?? {
    address: "",
    deployedAt: "",
    deployer: "",
    sourceSha256: "",
  };

  const fromEnv = (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ?? "").trim();
  const address = fromEnv || recorded.address.trim();

  return {
    address,
    network,
    deployedAt: recorded.deployedAt ?? "",
    deployer: recorded.deployer ?? "",
    sourceSha256: recorded.sourceSha256 ?? "",
    configured: address.length > 0,
    source: fromEnv ? "environment" : address ? "registry" : "unset",
  };
}

/** Human readable explanation shown wherever live data is unavailable. */
export function deploymentNotice(deployment: Deployment): string {
  if (!deployment.configured) {
    return "No contract address is configured for this network yet.";
  }
  return "";
}
