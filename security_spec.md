# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants

1. **System Admin Exclusivity**: Only `hwang2@opentext.com` with `request.auth.token.email_verified == true` holds `isAdmin()` privilege and may update another user's `role` (`read-only` or `editor`).
2. **Domain Verification**: All authenticated architect writes require `request.auth.token.email_verified == true` and either an `@opentext.com` email address or the explicit test account `harry720320@hotmail.com`.
3. **Self-Assigned Role Prevention**: On `users/{uid}` creation, non-admin users MUST set `role == 'read-only'`. Only `hwang2@opentext.com` may hold or assign `admin` or `editor` roles.
4. **PII Isolation**: Raw email addresses exist only in `/users/{uid}` (`allow get: if isOwner(uid) || isAdmin()`, `allow list: if isAdmin()`). `/architectProfiles/{uid}` contains zero PII. Anonymous attendee submissions (`isAnonymous == true`) MUST enforce `participantLabel == ""`.
5. **Template vs. Instance Isolation**: Only `editor` or `admin` users can create `workshopTemplates`; template updates require ownership, `writeUserIds` membership, or admin status. Any verified architect can create and manage their own `workshopInstances` (`hostId == request.auth.uid`).
6. **Master Gate & Active Session Guard**: Attendee `create` on `/liveSessions/{sessionId}/responses/{responseId}` requires parent `/liveSessions/{sessionId}` to exist with `isActive == true && acceptingResponses == true`, and `instanceId` / `exerciseId` / `stageId` matching the active session.
7. **Terminal Decision Locking**: On `/workshopInstances/{instanceId}/exercises/{exerciseId}`, once `isLocked == true`, updates are blocked unless explicitly performed by `isAdmin()`.
8. **Query Enforcement**: Every `allow list` validates `resource.data` directly—zero blanket `isSignedIn()` reads.
9. **Collaborative Board Item Governance**: `/liveSessions/{sessionId}/boardItems/{itemId}` enforces Master Gate checks against active parent sessions; attendees may create items only on the active stage with `upvotes == 0` and may update only by atomically incrementing `upvotes` by `+1` and appending a single token, while hosts/admins moderate coordinates, columns, status, owners, and due dates.
10. **Host-Only Drawing Canvas Governance**: `/liveSessions/{sessionId}/canvasBoards/{stageId}` allows active-session reads for live attendee viewing and host/admin reads for post-workshop summary synthesis, while restricting create, update, and delete strictly to the verified session host (`hostId == request.auth.uid`) or `isAdmin()` with bounded `elementsJson` (`<= 120000`) and `snapshotUrl` (`<= 60000`).

## 2. The "Dirty Dozen" Attack Payloads

1. **Self-Elevation to Admin on Registration**: `users/{uid}` create with `{ role: "admin", email: "attacker@opentext.com" }` -> `PERMISSION_DENIED`.
2. **Non-OpenText Email Registration**: `users/{uid}` create with `email: "outsider@gmail.com"` -> `PERMISSION_DENIED`.
3. **Unverified Admin Spoof**: `users/{targetUid}` update where `token.email == "hwang2@opentext.com"` but `email_verified == false` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Template**: `workshopTemplates/{id}` create with extra ghost key `{ isOfficial: true }` -> `PERMISSION_DENIED`.
5. **Read-Only Architect Creating Master Template**: `workshopTemplates/{id}` create by user with `role == "read-only"` -> `PERMISSION_DENIED`.
6. **Read-Only Collaborator Mutating Shared Template**: `workshopTemplates/{id}` update by user in `readUserIds` (not `writeUserIds`) -> `PERMISSION_DENIED`.
7. **PII Enumeration via Users List**: `users` collection `list` query by non-admin `editor` -> `PERMISSION_DENIED`.
8. **Cross-Owner Instance Tampering**: `workshopInstances/{id}` update by architect where `hostId != request.auth.uid` -> `PERMISSION_DENIED`.
9. **Path ID Poisoning (1.5KB ID)**: `workshopInstances/{2000-char-id}` create -> `PERMISSION_DENIED`.
10. **Closed Session Ballot Stuffing**: `liveSessions/{id}/responses/{respId}` create when `acceptingResponses == false` -> `PERMISSION_DENIED`.
11. **Deanonymization Injection**: `liveSessions/{id}/responses/{respId}` create with `isAnonymous: true` and `participantLabel: "Jane Doe"` -> `PERMISSION_DENIED`.
12. **Locked Exercise Modification**: `workshopInstances/{id}/exercises/{exId}` update after `isLocked == true` by non-admin -> `PERMISSION_DENIED`.
13. **Board Item Vote Manipulation**: Attendee update on `liveSessions/{id}/boardItems/{itemId}` attempting to set `upvotes: 999` or modify `text`/`status` -> `PERMISSION_DENIED`.
14. **Attendee Drawing Canvas Hijack**: Unauthenticated guest or non-host user attempting `create`/`update` on `liveSessions/{id}/canvasBoards/{stageId}` -> `PERMISSION_DENIED`.
