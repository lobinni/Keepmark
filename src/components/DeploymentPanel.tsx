"use client";

import { useState } from "react";
import { getDeployment } from "@/lib/config";
import { shortenAddress } from "@/lib/format";

export default function DeploymentPanel() {
  const deployment = getDeployment();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(deployment.address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const explorerUrl = deployment.configured
    ? `${deployment.network.explorer.replace(/\/$/, "")}/address/${deployment.address}`
    : "";

  return (
    <div className="km-kv" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
      <div>
        <span className="k">Network</span>
        <span className="v">
          {deployment.network.name} · chain {deployment.network.chainId}
        </span>
      </div>
      <div>
        <span className="k">Recorded source</span>
        <span className="v mono">
          {deployment.sourceSha256 ? deployment.sourceSha256.slice(0, 18) + "…" : "not recorded"}
        </span>
      </div>
      <div>
        <span className="k">Contract address</span>
        <span className="v mono">
          {deployment.configured ? shortenAddress(deployment.address, 8) : "not configured"}
        </span>
        <div className="km-actions" style={{ marginTop: 14 }}>
          <button className="km-secondary" type="button" onClick={copy} disabled={!deployment.configured}>
            {copied ? "Copied" : "Copy address"}
          </button>
          {deployment.configured && deployment.network.explorer ? (
            <a className="km-secondary" href={explorerUrl} target="_blank" rel="noreferrer">
              Open explorer
            </a>
          ) : null}
        </div>
      </div>
      <div>
        <span className="k">Address source</span>
        <span className="v">
          {deployment.source === "environment"
            ? "Environment override"
            : deployment.source === "registry"
              ? "Deployment registry"
              : "Awaiting deployment"}
        </span>
        <p style={{ margin: "12px 0 0", color: "var(--km-muted)", fontSize: 13, lineHeight: 1.6 }}>
          Every page, route and script resolves the contract from this single record, so a
          redeployment needs no code change.
        </p>
      </div>
    </div>
  );
}
