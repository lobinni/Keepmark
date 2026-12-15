import Link from "next/link";
import { getDeployment } from "@/lib/config";

export default function SiteFooter() {
  const deployment = getDeployment();

  return (
    <footer className="km-footer">
      <div className="km-shell km-footer-inner">
        <Link className="km-brand" href="/" aria-label="Keepmark home">
          <span className="km-brand-mark" aria-hidden="true">
            K
          </span>
          <span className="km-brand-name">
            Keep<span>mark</span>
          </span>
        </Link>

        <div className="km-footer-meta">
          <span>{deployment.network.name}</span>
          <span>Chain {deployment.network.chainId}</span>
          <span>{deployment.configured ? "Contract recorded" : "Contract pending"}</span>
          <Link href="/docs">Documentation</Link>
        </div>
      </div>
    </footer>
  );
}
