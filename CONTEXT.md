# Inventory Manager

A product inventory manager whose on-hand quantities come only from an attributed stock movement ledger. This glossary fixes the words used for identity and sign-in, where "session" otherwise means three different things.

## Identity

**Account**:
The single record for one person, anchored by exactly one email address. Password and Telegram both reach the same Account.
_Avoid_: User record, profile, login

**Credential**:
A way to sign in to an Account: a password or a linked Telegram account. Every Account holds at least one.
_Avoid_: Auth method, login method, provider

**Linked Telegram**:
A Telegram account attached to an Account as a Credential. It never identifies a person on its own; the email does.
_Avoid_: Telegram account (when meaning the attachment), Telegram user

## Sign-in

**Auth session**:
The short-lived Telegram sign-in handshake. It runs from the deep link through the OTP to the profile step, and ends either with a Device session or with a pending link confirmation.
_Avoid_: Session (unqualified), login session, Telegram session

**Device session**:
One signed-in browser or client for an Account, which lasts until it is signed out or revoked. "Active sessions" and "sign out everywhere" refer to these.
_Avoid_: Session (unqualified), login, token

**Link confirmation**:
The emailed step that proves control of an existing Account's inbox before a Telegram account is attached to it.
_Avoid_: Email verification (a separate step that marks the email verified)

**Email verification**:
Proving the Account's email address is real, which makes it approvable. Link confirmation does not count as Email verification.
_Avoid_: Confirmation, activation
