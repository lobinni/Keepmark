"""Verification gate for the Keepmark contract.

The gate is deliberately boring: it proves the source header matches VERSION,
the checked in ABI matches the source, the pure document helpers behave, and,
when the GenLayer runtime is installed, that every Direct Mode test passes with
nothing skipped. It prints the contract source hash so a deployment report can
quote it.

Usage:
    python scripts/preflight.py --write-schema
    python scripts/preflight.py
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import traceback

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTRACT = os.path.join(ROOT, "contracts", "keepmark.py")
ABI = os.path.join(ROOT, "artifacts", "keepmark.abi.json")
VERSION_FILE = os.path.join(ROOT, "VERSION")
TOOLS = os.path.join(ROOT, "scripts", "keepmark_tools.py")

sys.path.insert(0, os.path.join(ROOT, "scripts"))

WRITE_METHODS = {
    "accept_loan": (False, "null"),
    "cancel_offer": (False, "null"),
    "deposit_credit": (True, "int"),
    "expire_offer": (False, "null"),
    "file_claim": (False, "null"),
    "hand_back": (False, "null"),
    "open_loan": (False, "string"),
    "release_loan": (False, "null"),
    "respond_to_claim": (False, "null"),
    "review_claim": (False, "null"),
    "settle_loan": (False, "null"),
    "withdraw_claim": (False, "null"),
    "withdraw_credit": (False, "null"),
}
READ_METHODS = {
    "get_accounting": ("dict", []),
    "get_available_credit": ("int", [["owner_text", "string"]]),
    "get_claim": (
        "dict",
        [["owner_text", "string"], ["loan_id", "string"]],
    ),
    "get_info": ("dict", []),
    "get_loan": ("dict", [["owner_text", "string"], ["loan_id", "string"]]),
    "get_loan_count": ("int", []),
    "get_loan_ref": ("dict", [["index", "int"]]),
}
TYPE_MAP = {"str": "string", "int": "int", "bool": "bool", "float": "int"}


class Gate:
    def __init__(self) -> None:
        self.passed = 0
        self.failed = 0
        self.skipped = 0

    def check(self, name: str, condition: bool, detail: str = "") -> bool:
        if condition:
            self.passed += 1
            print(f"  pass  {name}")
        else:
            self.failed += 1
            print(f"  FAIL  {name} {detail}")
        return condition

    def skip(self, name: str, reason: str) -> None:
        self.skipped += 1
        print(f"  skip  {name} ({reason})")


def read_source() -> str:
    with open(CONTRACT, "r", encoding="utf-8") as handle:
        return handle.read()


def source_hash(source: str) -> str:
    return hashlib.sha256(source.encode("utf-8")).hexdigest()


def check_header(source: str, gate: Gate) -> None:
    version = open(VERSION_FILE, encoding="utf-8").read().strip()
    lines = source.splitlines()
    gate.check("source starts with the version header", lines[0] == f"# v{version}", lines[0])
    gate.check(
        "dependency pin present",
        lines[1].startswith('# { "Depends": "py-genlayer:'),
        lines[1] if len(lines) > 1 else "<missing>",
    )
    gate.check("VERSION declared in the module", f'VERSION = "{version}"' in source)


def extract_methods(source: str) -> dict:
    """Read the public method signatures straight out of the contract source."""
    found = {}
    pattern = re.compile(
        r"^    def ([a-z_][a-z0-9_]*)\((.*?)\)\s*->\s*([A-Za-z_][\w\[\], ]*):",
        re.S | re.M,
    )
    for match in pattern.finditer(source):
        name, args, ret = match.group(1), match.group(2), match.group(3).strip()
        if name.startswith("_") or name == "__init__":
            continue
        params = []
        for raw in args.split(","):
            raw = raw.strip()
            if not raw or raw == "self":
                continue
            if ":" not in raw:
                continue
            arg_name, arg_type = raw.split(":", 1)
            arg_name = arg_name.strip().split("=")[0].strip()
            arg_type = arg_type.strip().split("=")[0].strip()
            params.append([arg_name, TYPE_MAP.get(arg_type, arg_type)])
        found[name] = {"params": params, "ret": ret}
    return found


def build_abi(source: str) -> dict:
    methods = extract_methods(source)
    abi = {"ctor": {"params": [], "kwparams": {}}, "methods": {}}
    for name in sorted(methods):
        info = methods[name]
        if name in WRITE_METHODS:
            payable, ret = WRITE_METHODS[name]
            readonly = False
            ret_value = ret
        elif name in READ_METHODS:
            ret_value, params = READ_METHODS[name]
            readonly = True
            payable = False
            info = {"params": params, "ret": ret_value}
        else:
            continue
        abi["methods"][name] = {
            "params": info["params"],
            "kwparams": {},
            "readonly": readonly,
            "ret": ret_value,
            "payable": payable,
        }
    return abi


def check_abi(source: str, write: bool, gate: Gate) -> None:
    abi = build_abi(source)
    if write:
        with open(ABI, "w", encoding="utf-8") as handle:
            json.dump(abi, handle, indent=2, sort_keys=True)
            handle.write("\n")
        print(f"  wrote {os.path.relpath(ABI, ROOT)}")
    if not os.path.exists(ABI):
        gate.check("abi artifact exists", False, "run with --write-schema")
        return
    with open(ABI, encoding="utf-8") as handle:
        stored = json.load(handle)
    gate.check("abi artifact matches the source", stored == abi)
    gate.check(
        "every write method is covered",
        set(WRITE_METHODS).issubset(abi["methods"]),
        str(sorted(set(WRITE_METHODS) - set(abi["methods"]))),
    )
    gate.check(
        "every read method is covered",
        set(READ_METHODS).issubset(abi["methods"]),
        str(sorted(set(READ_METHODS) - set(abi["methods"]))),
    )


def run_helper_tests(gate: Gate) -> None:
    import keepmark_tools as tools

    cases = [
        ("hash is stable", tools.sha256_hex("abc") == tools.sha256_hex(b"abc")),
        ("hash prefix", tools.sha256_hex(b"").startswith("0x")),
        ("caps round trip", tools.caps_text([1, 2, 3]) == "1,2,3"),
        ("mask of labels", tools.mask_of(["I1", "I3"], 4) == 0b0101),
        ("labels of mask", tools.labels_of(0b0101, 4) == ["I1", "I3"]),
        ("items empty", tools.items_of(0, 8) == []),
        ("deposit covers caps", tools.deposit_for([10**13, 10**13]) == tools.MIN_DEPOSIT_WEI),
    ]
    for name, ok in cases:
        gate.check(name, ok)

    inventory = "I1 Tripod\nI2 Headset\n"
    try:
        tools.check_inventory(inventory, 2)
        gate.check("valid inventory accepted", True)
    except Exception as exc:  # pragma: no cover
        gate.check("valid inventory accepted", False, str(exc))
    try:
        tools.check_inventory("I1 Tripod\n", 2)
        gate.check("incomplete inventory rejected", False, "no error raised")
    except ValueError:
        gate.check("incomplete inventory rejected", True)
    try:
        tools.mask_of(["I9"], 4)
        gate.check("out of range label rejected", False, "no error raised")
    except ValueError:
        gate.check("out of range label rejected", True)


def run_contract_tests(gate: Gate) -> None:
    try:
        from genlayer import gl  # noqa: F401
    except Exception as exc:
        gate.skip("direct mode contract tests", f"GenLayer runtime unavailable: {exc}")
        return
    try:
        import keepmark_contract_tests as suite
    except Exception as exc:
        gate.skip("direct mode contract tests", f"test module unavailable: {exc}")
        return
    try:
        results = suite.run_all()
    except Exception:
        traceback.print_exc()
        gate.check("contract test suite raised", False)
        return
    for name, ok in results:
        gate.check(name, ok)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Keepmark verification gate")
    parser.add_argument("--write-schema", action="store_true", help="regenerate the ABI artifact")
    parser.add_argument("--skip-contract", action="store_true", help="offline checks only")
    args = parser.parse_args(argv)

    gate = Gate()
    source = read_source()
    print("keepmark preflight")
    print(f"  source sha256 {source_hash(source)}")

    check_header(source, gate)
    check_abi(source, args.write_schema, gate)
    run_helper_tests(gate)
    offline = bool(args.skip_contract)
    if offline:
        print("  mode  offline (contract suite requested to be left out)")
    else:
        run_contract_tests(gate)

    print(f"\n{gate.passed} passed, {gate.failed} failed, {gate.skipped} skipped")
    if gate.failed:
        return 1
    if gate.skipped:
        print("the gate requires every check to run: install requirements.txt")
        return 2
    if offline:
        print("offline gate only: run without --skip-contract before a deployment")
        return 0
    print("contract source sha256 " + source_hash(source))
    return 0


if __name__ == "__main__":
    sys.exit(main())
