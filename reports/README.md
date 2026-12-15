# Verification reports

Every live run writes a Markdown and a JSON pair here, named with the UTC
timestamp of the run:

    live-e2e-<timestamp>.md
    live-e2e-<timestamp>.json

A report is only meaningful for the network and address printed in its header.
Copy the numbers into `templates/report.md` when a signed record is needed, and
attach the source hash from the deployment registry so a later reader can prove
which source produced the behaviour.

Do not record a withdrawal as delivered unless the report shows the recipient
balance increasing.
