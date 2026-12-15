# Samples

Sample payloads that the interface can pour straight into the offer builder.
Loading a sample only fills the form: nothing is sent, nothing is tested, and no
transaction leaves the browser until you press publish and confirm it in your
wallet.

## Files

| File | What it fills |
| --- | --- |
| `weekend-kit.json` | A three-item offer: inventory document with `I1`–`I3`, caps, deposit, stake, both deadlines and both windows. |
| `single-tripod.json` | A one-item offer with longer claim and response windows, useful for walking a single item through claim and review. |

Both are plain JSON. Add another file with the same shape and it can be wired
into the loader the same way.

## Fields a sample cannot know

A sample fills every field that describes the deal. Two fields identify *you*
and stay empty on purpose:

1. **Borrower address** — the second account you will accept with.
2. **Inventory URL** — where you host the document.

The loader states this after it runs, and the publish button stays disabled
until both are set, so a half-filled sample can never be published by accident.

## Testing a sample against the live deployment

The recorded Studionet deployment is `0xFbbFf86DFCe89Bda851662A2c801Ed7C2f43a1E0`
and its source hash is
`67f5fe5ddac664f3c30d15681c78082e1fb0cb447a361c84529dcd408b79d49c`, which is the
hash of `contracts/keepmark.py` in this repository. Load a sample, fill the two
operator fields, publish, and confirm in the browser wallet.

The published source settles an accepted item from
`accepted_mask & ~accepted_before`, so after a claim you can send the same
accepted response twice and confirm that the lender's credit does not change.
`docs/MANUAL_TEST.md` pass 7 walks that check step by step.

## Using a sample

1. Open **New offer**.
2. Press **Load sample** next to the sample you want. The form, the inventory
   text and the inventory SHA-256 are filled together, so the hash always matches
   the text.
3. Paste the borrower address.
4. Press **Download document** and host the file at an HTTPS URL as raw UTF-8
   bytes — a commit-pinned raw file or an IPFS gateway, never a page that can be
   edited later. Any edit after commitment changes the hash.
5. Paste that URL. The hash is already correct because it was computed from the
   exact bytes you downloaded.
6. Press **Publish offer** and confirm in your wallet.

The wallet must be on the recorded network. If it is not, the application asks
to add or switch the chain before the account is accepted, and re-reads the chain
id afterwards to prove the switch happened.

## Checking the document before hosting

    python scripts/keepmark_tools.py hash <file>
    python scripts/keepmark_tools.py check <file> --items 3

The hash printed here must equal the hash shown in the form, byte for byte.
