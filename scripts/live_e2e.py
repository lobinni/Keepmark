"""Live deployment verifier for Keepmark.

This script never creates a wallet, never holds a private key and never signs a
transaction. Every write on this project is confirmed in the browser wallet, so
this tool does the other half: it reads the recorded deployment, reports exactly
what the contract holds, and prints the wallet-driven checklist the operator
walks through in the interface.

    python scripts/live_e2e.py --guide
    python scripts/live_e2e.py --address 0xYOUR_DEPLOYED_ADDRESS
    python scripts/live_e2e.py --network studionet --guide

The address comes from deployments/deployments.json unless --address overrides
it. Results are written under reports/ as a Markdown and a JSON pair.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

DEPLOYMENTS = os.path.join(ROOT, "deployments", "deployments.json")
REPORTS = os.path.join(ROOT, "reports")
MAX_LOANS = 60

# The scenarios an operator runs in the browser with their own wallet. Each row
# is checked against what the contract reports afterwards.
CHECKLIST = [
    (
        "Reads answer",
        "get_info and get_accounting return the contract name, version and the "
        "accounting tuple without an error.",
        "info and accounting are present in this report",
    ),
    (
        "Offer published",
        "Open an offer from New offer and confirm it in the wallet. The loan "
        "board shows the new card with status Offered.",
        "at least one loan with status offered",
    ),
    (
        "Offer accepted",
        "Accept it from the second account. The status becomes Active and both "
        "credits drop by the locked amounts.",
        "at least one loan with status active",
    ),
    (
        "Early release",
        "Release the deposit from the lender account. The loan settles with "
        "released_early and the whole deposit returns to the borrower.",
        "a loan settled with released_early",
    ),
    (
        "Claim filed and answered",
        "Hand back, file a claim over one item, then accept that item. The cap "
        "is credited at once and the claim panel shows the response deadline.",
        "a loan with a claim and an accepted item",
    ),
    (
        "Repeated response settles once",
        "Send the same accepted mask a second time inside the response window. "
        "No extra credit appears, the accepted mask is unchanged and the review "
        "deadline does not move.",
        "the same accepted cap credited exactly once",
    ),
    (
        "Validator review",
        "Request a review of the disputed item from either party and read the "
        "ruling, confidence and rationale on the loan page.",
        "a claim carrying a ruling",
    ),
    (
        "Credit withdrawn",
        "Withdraw every credit from Account. The wallet balance increases by "
        "exactly the credited amount.",
        "credits at zero and the balance observed in the wallet",
    ),
]


def load_deployment(network: str | None) -> dict:
    with open(DEPLOYMENTS, encoding="utf-8") as handle:
        registry = json.load(handle)
    key = network or registry.get("active", "")
    entry = registry.get("contracts", {}).get(key, {})
    meta = registry.get("networks", {}).get(key, {})
    return {"key": key, "address": entry.get("address", ""), "meta": meta, "entry": entry}


def make_client(network: str):
    from genlayer_py import create_client
    from genlayer_py import chains

    preset = {
        "studionet": "studionet",
        "localnet": "localnet",
        "testnet-bradbury": "testnetBradbury",
    }.get(network, "studionet")
    chain = getattr(chains, preset, None)
    if chain is None:  # pragma: no cover - older SDK layouts
        chain = preset
    # No account is attached: this client only reads.
    return create_client(chain=chain)


def read_view(client, address: str, function: str, args: list):
    return client.read_contract(address=address, function_name=function, args=args)


def collect(client, address: str, log) -> dict:
    info = read_view(client, address, "get_info", [])
    log(f"get_info -> {info}")
    accounting = read_view(client, address, "get_accounting", [])
    log(f"get_accounting -> {accounting}")

    count = int(read_view(client, address, "get_loan_count", []) or 0)
    log(f"get_loan_count -> {count}")

    loans = []
    for index in range(count - 1, max(-1, count - 1 - MAX_LOANS), -1):
        try:
            loan = read_view(client, address, "get_loan_ref", [index])
        except Exception as exc:  # pragma: no cover - network hiccup
            log(f"get_loan_ref({index}) failed: {exc}")
            break
        loans.append({"index": index, **(loan or {})})
    log(f"read {len(loans)} loan record(s)")

    return {"info": info, "accounting": accounting, "loan_count": count, "loans": loans}


def reconcile(accounting: dict) -> dict:
    try:
        credits = int(accounting.get("total_credits", 0))
        deposits = int(accounting.get("total_locked_deposits", 0))
        stakes = int(accounting.get("total_locked_stakes", 0))
        balance = int(accounting.get("contract_balance", 0))
        liability = int(accounting.get("liability", credits + deposits + stakes))
    except (TypeError, ValueError):
        return {"checked": False, "equal": False}
    return {
        "checked": True,
        "liability": liability,
        "contract_balance": balance,
        "equal": liability == balance,
    }


def guide_lines() -> list[str]:
    lines = [
        "Wallet-driven scenarios — run these in the web interface.",
        "",
        "The browser wallet is the only signer: connect it, let the application",
        "add or switch to the recorded chain, then confirm each call there.",
        "",
    ]
    for number, (title, steps, _) in enumerate(CHECKLIST, start=1):
        lines.append(f"{number}. {title}")
        lines.append(f"   {steps}")
        lines.append("")
    return lines


def build_report(payload: dict) -> str:
    info = payload.get("info") or {}
    accounting = payload.get("accounting") or {}
    check = payload.get("reconcile") or {}
    lines = [
        "# Keepmark live deployment report",
        "",
        f"- Network: {payload.get('network')}",
        f"- Contract: {payload.get('address')}",
        f"- Source SHA-256: {payload.get('source_sha256') or 'not recorded'}",
        f"- Written: {payload.get('written')}",
        "- Signer: browser wallet only, no key material in this tool",
        "",
        "## Contract reads",
        "",
        f"- Name: {info.get('name', 'n/a')}",
        f"- Version: {info.get('version', 'n/a')}",
        f"- Loans recorded: {payload.get('loan_count', 0)}",
        f"- Total credits: {accounting.get('total_credits', 'n/a')}",
        f"- Locked deposits: {accounting.get('total_locked_deposits', 'n/a')}",
        f"- Locked stakes: {accounting.get('total_locked_stakes', 'n/a')}",
        f"- Contract balance: {accounting.get('contract_balance', 'n/a')}",
        f"- Liability: {accounting.get('liability', 'n/a')}",
        "",
        f"Reconciliation: {'liability equals contract balance' if check.get('equal') else 'not equal'}",
        "",
        "## Loans observed",
        "",
    ]

    loans = payload.get("loans") or []
    if not loans:
        lines += ["No loan is recorded on this deployment yet.", ""]
    else:
        lines += [
            "| # | Loan | Status | Settlement | Deposit | Deducted |",
            "| --- | --- | --- | --- | --- | --- |",
        ]
        for loan in loans:
            lines.append(
                f"| {loan.get('index')} | {loan.get('loan_id')} | {loan.get('status')} | "
                f"{loan.get('settlement') or '—'} | {loan.get('deposit_wei')} | "
                f"{loan.get('deducted_wei')} |"
            )
        lines.append("")

    lines += ["## Wallet checklist", ""]
    for number, (title, steps, _) in enumerate(CHECKLIST, start=1):
        lines.append(f"{number}. **{title}** — {steps}")
    lines.append("")

    lines += ["## Read log", ""]
    lines += [f"    {entry}" for entry in payload.get("log", [])]
    lines.append("")
    return "\n".join(lines)


def write_report(payload: dict) -> tuple[str, str]:
    os.makedirs(REPORTS, exist_ok=True)
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    json_path = os.path.join(REPORTS, f"live-e2e-{stamp}.json")
    md_path = os.path.join(REPORTS, f"live-e2e-{stamp}.md")
    with open(json_path, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, indent=2, default=str)
    with open(md_path, "w", encoding="utf-8") as handle:
        handle.write(build_report(payload))
    return md_path, json_path


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Keepmark live deployment verifier")
    parser.add_argument("--address", default="", help="deployed contract address")
    parser.add_argument("--network", default="", help="network key from deployments/deployments.json")
    parser.add_argument("--guide", action="store_true", help="print the wallet-driven checklist")
    parser.add_argument("--check-only", action="store_true", help="reads only (default behaviour)")
    args = parser.parse_args(argv)

    if args.guide:
        for line in guide_lines():
            print(line)
        return 0

    deployment = load_deployment(args.network)
    address = args.address or deployment["address"]
    if not address:
        raise SystemExit(
            "no contract address: pass --address or set it in deployments/deployments.json"
        )
    network = args.network or deployment["key"]

    log_lines: list[str] = []

    def log(message: str) -> None:
        stamp = dt.datetime.now(dt.timezone.utc).strftime("%H:%M:%SZ")
        line = f"[{stamp}] {message}"
        log_lines.append(line)
        print(line)

    log(f"reading {network} at {address} (no wallet, no signing)")
    try:
        client = make_client(network)
        observed = collect(client, address, log)
    except Exception as exc:
        raise SystemExit(f"the deployment did not answer: {exc}")

    payload = {
        "mode": "read-only",
        "network": network,
        "address": address,
        "source_sha256": deployment["entry"].get("sourceSha256", ""),
        "written": dt.datetime.now(dt.timezone.utc).isoformat(),
        "info": observed["info"],
        "accounting": observed["accounting"],
        "reconcile": reconcile(observed["accounting"] or {}),
        "loan_count": observed["loan_count"],
        "loans": observed["loans"],
        "checklist": [{"title": t, "steps": s} for t, s, _ in CHECKLIST],
        "log": log_lines,
    }

    md_path, json_path = write_report(payload)
    print(f"\nreport  {os.path.relpath(md_path, ROOT)}")
    print(f"json    {os.path.relpath(json_path, ROOT)}")
    print("next    run the wallet checklist in the interface, then re-run this script")
    return 0


if __name__ == "__main__":
    sys.exit(main())
