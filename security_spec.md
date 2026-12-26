# MAA TARA TRADER — Security Specification

## 1. Data Invariants
1. Every document lives strictly under `/users/{userId}/...` where `userId` matches `request.auth.uid` and `request.auth.token.email_verified == true`.
2. Every document contains an immutable `ownerId` equal to `userId`.
3. Every single-document operation (`get`, `create`, `update`, `delete`) enforces `isValidId(docId)` matching `^[a-zA-Z0-9_\-]+$` (max 128 chars).
4. Every `create` verifies required keys (`hasAll`) and disallows shadow keys (`hasOnly`).
5. Every `update` invokes `isValid[Entity](incoming())`, verifies `createdAt == existing().createdAt`, `updatedAt == request.time`, and restricts mutated keys with `affectedKeys().hasOnly(...)`.
6. Every `LedgerTransaction` create verifies the referenced `partyId` exists (`exists(...) || existsAfter(...)`).
7. `Bill.items` is bounded (`1 <= size <= 25`) with map check on `items[0]`.
8. Every `allow list` validates `resource.data.ownerId == request.auth.uid` inside the bound `{userId}` path wildcard.
9. `settings` documents cannot be deleted from client SDKs.

## 2. Dirty Dozen Attack Payloads (All Must Be Denied)
1. Cross-tenant `get` on `/users/otherUid/parties/p1` -> DENIED (`isVerifiedOwner`).
2. Unverified email write on `/users/{uid}/parties/p1` (`email_verified: false`) -> DENIED (`isVerifiedOwner`).
3. Shadow field injection on create: `{ ..., isAdmin: true }` -> DENIED (`hasOnly`).
4. Shadow field injection on update: `{ ..., ownerId: 'attacker' }` -> DENIED (`affectedKeys().hasOnly` + `ownerId == existing().ownerId`).
5. ID poisoning: creating `/users/{uid}/parties/bad$id!...` -> DENIED (`isValidId`).
6. Orphan ledger entry referencing nonexistent `partyId` -> DENIED (`exists || existsAfter`).
7. Client timestamp spoofing (`createdAt != request.time`) -> DENIED (`incoming().createdAt == request.time`).
8. Immutable `createdAt` tampering on update -> DENIED (`incoming().createdAt == existing().createdAt`).
9. Negative transaction amount (`amount: -500`) -> DENIED (`amount > 0`).
10. Unbounded bill items array (`items.length > 25`) -> DENIED (`items.size() <= 25`).
11. Value poisoning on party `name` (> 120 chars or non-string) -> DENIED (`isValidParty`).
12. Deleting `settings/profile` -> DENIED (`allow delete: if false`).
