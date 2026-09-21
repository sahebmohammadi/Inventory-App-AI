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
One sign-in on one browser or client for an Account, which lasts until it is signed out, revoked or expires. It survives token refreshes; signing in twice from the same browser makes two. "Active sessions" refers to these.
_Avoid_: Session (unqualified), login, token

**Sign out everywhere**:
Ending every Device session the Account holds, including the current one.
_Avoid_: Log out all devices, revoke sessions

**Link confirmation**:
The emailed step that proves control of an existing Account's inbox before a Telegram account is attached to it.
_Avoid_: Email verification (a separate step that marks the email verified)

**Email verification**:
Proving the Account's email address is real, which makes it approvable. Link confirmation does not count as Email verification.
_Avoid_: Confirmation, activation

## Access

**Guest**:
A browser with no Device session. A Guest can reach the sign-in pages and emailed links, nothing else.
_Avoid_: Logged out, anonymous, unauthorized

**Gate**:
A state of a signed-in Account that keeps it out of the app until resolved: unverified email, forced password change, pending approval, or rejected. An Account with a Gate still holds a Device session; being signed in is not being let in.
_Avoid_: Blocked, locked, unauthorized

**Gate screen**:
The page that explains one Gate and offers its way out. An Account with more than one Gate sees the screen for the first one in this order: unverified email, forced password change, rejected, pending.
_Avoid_: Error page, blocked page

## Roles and approval

**Role**:
What an Account may do once it's let in: Admin or Staff. A Role is a bundle of Permissions. A Rejected Account keeps its Role; it just can't use it.
_Avoid_: Permission level, user type

**Permission**:
One named thing a Role allows, like archiving a product or managing users. Roles grant Permissions, and screens and requests check Permissions, never the Role directly. Whether a Permission applies to a particular record (e.g. an admin rejecting themselves) is a separate rule, not a Permission.
_Avoid_: Right, privilege, access level

**Approval**:
An admin letting a pending Account into the app. Only an Account that has passed Email verification can be approved.
_Avoid_: Activation, acceptance

**Rejection**:
An admin shutting an Account out of the app, either refusing an applicant or revoking an active person. It ends every Device session the Account holds and records who did it, when and why. It can be undone.
_Avoid_: Ban, deletion, deactivation

**Reinstatement**:
Undoing a Rejection. The Account comes back with the Role it had before.
_Avoid_: Re-approval, restore

**Last active admin**:
The one remaining Account that is both Admin and active. It can't be demoted or rejected, so the app never ends up with nobody able to approve anyone.
_Avoid_: Owner, super admin

**Temporary password**:
A password an admin issues on someone's behalf. It is shown once, to the admin, at the moment it's issued — never again, and never in a log. Whoever receives it must change it before using the app, and every Device session the Account had is ended.
_Avoid_: Reset password, one-time password

**Manual verification**:
An admin vouching for an email address the Email verification pipeline couldn't confirm. It clears the Email verification Gate the same way a confirmed link would, and records which admin vouched.
_Avoid_: Force verify, override

## Catalog

**Category**:
The one group a product is filed under. Its title is unique, ignoring case and extra spaces.
_Avoid_: Type, group, tag

**Supplier**:
Who a product is bought from, with optional contact details. A product has at most one Supplier; one with none is **Unassigned**. Suppliers belong to products, not to individual movements.
_Avoid_: Vendor, distributor

**In use**:
A Category or Supplier that any product refers to, archived products included. It can't be deleted until those products move elsewhere.
_Avoid_: Linked, referenced, has products

## Stock

**Movement**:
One entry in the ledger: stock received, shipped or adjusted for one product, by one Account, at one moment. A Movement is never edited or removed; a mistake is corrected by another Movement.
_Avoid_: Transaction, stock change, update

**Ledger**:
Every Movement, in order. It is the only source of truth for how much of a product there is.
_Avoid_: History, log, audit trail

**On-hand**:
How many units of a product there are right now. It always equals the sum of that product's Movements, and is never set directly, not even by an Admin.
_Avoid_: Stock level, inventory count, balance

**Opening balance**:
The RECEIVE Movement that gives a new product its starting stock. A product never starts with a quantity of its own.
_Avoid_: Initial stock, starting quantity

**Reconcile**:
Comparing each product's On-hand with the sum of its Movements. When they differ, the Ledger is right and On-hand is corrected to match it.
_Avoid_: Recount, audit, sync

**Archived product**:
A product taken out of everyday use by an Admin. It keeps its history and its place as a Category and Supplier reference, disappears from the product list, and accepts no new Movements or edits until restored.
_Avoid_: Deleted product, inactive product

**Opening quantity**:
What a person types when adding a product to say how many units they already hold. It is not stored on the product: it becomes the product's Opening balance, a RECEIVE Movement in the creator's name.
_Avoid_: Initial quantity, starting stock

**Low-stock threshold**:
One number for the whole app, set by an Admin. A product is low on stock when its On-hand is above zero and no more than this number, and out of stock at zero. Changing it changes which products count as low straight away; nothing is stored per product.
_Avoid_: Reorder point, minimum stock, alert level

**Currency**:
The one currency every amount is shown in. Changing it relabels amounts; it never converts prices or history.
_Avoid_: Default currency, base currency
