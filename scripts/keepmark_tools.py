"""Client helpers for Keepmark.

Everything here is pure standard library so the helpers can run in any Python
3 environment without the GenLayer runtime: hashing committed documents,
building the cap list, converting between item labels and masks, and validating
an inventory before it is committed.
"""

from __future__ import annotations

import argparse
import hashlib
import re
import sys

MAX_ITEMS = 8
MIN_CAP_WEI = 10**13
MIN_DEPOSIT_WEI = 10**15
MIN_STAKE_WEI = 10**14
LABEL_RE = re.compile(r"^\s*(I[1-9])\b", re.M)


def sha256_hex(data: bytes | str) -> str:
    """Return the 0x prefixed SHA-256 of the exact bytes that will be hosted."""
    if isinstance(data, str):
        data = data.encode("utf-8")
    return "0x" + hashlib.sha256(data).hexdigest()


def caps_text(values: list[int]) -> str:
    """Render per-item caps as the comma separated list open_loan expects."""
    return ",".join(str(int(value)) for value in values)


def parse_caps(text: str, count: int) -> list[int]:
    parts = [part.strip() for part in str(text).split(",")]
    if len(parts) != count:
        raise ValueError("the cap list must have one entry per item")
    caps = [int(part) for part in parts]
    if any(cap < MIN_CAP_WEI for cap in caps):
        raise ValueError("every cap must be at least the contract minimum")
    if sum(caps) > MAX_ITEMS * (2**255):
        raise ValueError("caps overflow")
    return caps


def deposit_for(caps: list[int], floor: int = MIN_DEPOSIT_WEI) -> int:
    """Smallest deposit that covers every cap and clears the contract minimum."""
    return max(floor, sum(caps))


def stake_for(floor: int = MIN_STAKE_WEI) -> int:
    return floor


def items_of(mask: int, count: int) -> list[int]:
    """Indices covered by a bitmask, in ascending order."""
    return [index for index in range(count) if mask & (1 << index)]


def labels_of(mask: int, count: int) -> list[str]:
    return [f"I{index + 1}" for index in items_of(mask, count)]


def mask_of(labels: list[str] | str, count: int) -> int:
    """Build a bitmask from item labels such as ['I1', 'I3'] or 'I1 I3'."""
    if isinstance(labels, str):
        tokens = re.split(r"[,\s]+", labels.strip())
    else:
        tokens = list(labels)
    mask = 0
    for token in tokens:
        if not token:
            continue
        match = re.fullmatch(r"I([1-9])", token.strip(), re.I)
        if not match:
            raise ValueError(f"unknown item label: {token}")
        index = int(match.group(1)) - 1
        if index >= count:
            raise ValueError(f"{token} is outside the item range")
        mask |= 1 << index
    return mask


def missing_labels(text: str, count: int) -> list[str]:
    """Item labels an inventory document fails to introduce at a line start."""
    seen = set()
    for match in LABEL_RE.finditer(text):
        index = int(match.group(1)[1:]) - 1
        if 0 <= index < count:
            seen.add(index)
    return [f"I{index + 1}" for index in range(count) if index not in seen]


def check_inventory(text: str, count: int) -> None:
    """Raise when the document does not label every item at the start of a line."""
    if count < 1 or count > MAX_ITEMS:
        raise ValueError("item count must be between 1 and 8")
    missing = missing_labels(text, count)
    if missing:
        raise ValueError("inventory is missing item labels: " + ", ".join(missing))
    if len(text.encode("utf-8")) > 30_000:
        raise ValueError("inventory exceeds the 30000 byte document limit")


def document_bytes(path: str) -> bytes:
    with open(path, "rb") as handle:
        return handle.read()


def commit_file(path: str) -> tuple[str, int]:
    """Return (sha256_hex, byte_length) for a file that is ready to be hosted."""
    raw = document_bytes(path)
    raw.decode("utf-8")
    return ("0x" + hashlib.sha256(raw).hexdigest(), len(raw))


def deadline_window(now: int) -> dict:
    """Reference windows used by the live test so every deadline is in range."""
    return {
        "accept_by": now + 3 * 24 * 60 * 60,
        "return_by": now + 7 * 24 * 60 * 60,
        "claim_window": 3 * 24 * 60 * 60,
        "respond_window": 2 * 24 * 60 * 60,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Keepmark document helpers")
    sub = parser.add_subparsers(dest="command", required=True)

    digest = sub.add_parser("hash", help="print the SHA-256 of a file")
    digest.add_argument("path")

    check = sub.add_parser("check", help="validate an inventory document")
    check.add_argument("path")
    check.add_argument("--items", type=int, required=True)

    mask_cmd = sub.add_parser("mask", help="convert item labels to a bitmask")
    mask_cmd.add_argument("labels")
    mask_cmd.add_argument("--items", type=int, required=True)

    args = parser.parse_args(argv)
    if args.command == "hash":
        digest_value, length = commit_file(args.path)
        print(f"sha256  {digest_value}")
        print(f"bytes   {length}")
        return 0
    if args.command == "check":
        text = document_bytes(args.path).decode("utf-8")
        check_inventory(text, args.items)
        print("inventory ok")
        return 0
    if args.command == "mask":
        print(mask_of(args.labels, args.items))
        return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())
