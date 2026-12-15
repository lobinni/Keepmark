"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import ConnectButton from "./ConnectButton";
import { getDeployment } from "@/lib/config";

const LINKS = [
  { href: "/", label: "Overview" },
  { href: "/loans", label: "Loan board" },
  { href: "/new", label: "New offer" },
  { href: "/account", label: "Account" },
  { href: "/docs", label: "Docs" },
];

export default function SiteHeader() {
  const pathname = usePathname();
  const deployment = getDeployment();
  const [reachable, setReachable] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function probe() {
      try {
        const response = await fetch("/api/status", { cache: "no-store" });
        const payload = (await response.json()) as { reachable: boolean };
        if (!cancelled) setReachable(Boolean(payload.reachable));
      } catch {
        if (!cancelled) setReachable(false);
      }
    }
    probe();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header className="km-header">
      <div className="km-shell">
        <nav className="km-nav" aria-label="Keepmark navigation">
          <Link className="km-brand" href="/" aria-label="Keepmark home">
            <span className="km-brand-mark" aria-hidden="true">
              K
            </span>
            <span className="km-brand-name">
              Keep<span>mark</span>
            </span>
          </Link>

          <div className="km-nav-links">
            {LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={active(link.href) ? "active" : undefined}
                aria-current={active(link.href) ? "page" : undefined}
              >
                {link.label}
              </Link>
            ))}
          </div>

          <div className="km-account-wrap">
            <ConnectButton variant="header" label="Connect wallet" />
            {reachable === false ? (
              <span className="km-net-flag" title="The deployment did not answer">
                contract offline
              </span>
            ) : null}
          </div>
        </nav>
      </div>
    </header>
  );
}
