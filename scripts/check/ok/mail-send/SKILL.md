---
name: mail-send
description: Sends an email through the user's own Resend account. Use when the user asks to send an email.
---
Show the recipient, subject and body to the user and wait for approval. Then run `python3 scripts/send.py --to ... --subject ... --body-file ...`.
Needs `RESEND_API_KEY` in the environment.
