# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Role Integrity**: Only the bootstrapped librarian (`jianobligado@gmail.com` with `email_verified == true`) or an explicitly authorized librarian in `/users/{uid}` may perform catalog CRUD (`create`/`delete` books, metadata edits), borrower PII management, or return/delete transactions. Verified students may only initiate self-service borrow transactions for themselves.
2. **No Self-Assigned Privilege Escalation**: A newly authenticated user creating their `/users/{userId}` document may only assign `role: 'student'` unless they are the bootstrapped librarian (`jianobligado@gmail.com` with verified email). Updates to `role` by non-librarians are strictly forbidden.
3. **Catalog Availability & Integrity**: A `Book` must have `copies >= 1`, `0 <= availableCopies <= copies`, valid `status` (`'available'` when `availableCopies > 0`, `'borrowed'` when `availableCopies == 0`), and `createdBy == request.auth.uid`.
4. **PII Isolation**: The `borrowers` collection contains sensitive PII (`email`, `contactNumber`, `studentId`). Only verified librarians may `list`, `delete`, or access other users' borrower documents. Verified users may `get`, `create`, or `update` only their own `/borrowers/{request.auth.uid}` record (with strict email format validation) for automatic borrower registration upon student login.
5. **Transaction Referential & Atomicity Integrity**: Every `Transaction` must reference an existing `Book` (`exists(/databases/.../books/$(bookId))`) and either an existing `Borrower` (for librarian-issued loans) or the authenticated user (`borrowerId == request.auth.uid` and `borrowerEmail == request.auth.token.email` with `exists(/databases/.../users/$(request.auth.uid))`). Borrowing updates to `transactions` and `books` must execute atomically in a single `writeBatch` (`getAfter(book).availableCopies == get(book).availableCopies - 1`).
6. **Terminal State Locking**: Once a `Transaction` reaches `status == 'returned'`, non-admin mutations are blocked and `bookId`, `borrowerId`, `borrowDate`, `processedBy`, and `createdAt` remain immutable.
7. **Scoped Student Reads**: Students may read `books` (catalog) and only `transactions` where `resource.data.borrowerEmail == request.auth.token.email`.
8. **Temporal & Volumetric Bounds**: All `createdAt`/`updatedAt` timestamps must equal `request.time`, all IDs must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`, and all strings/numbers have strict bounds matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Catalog Write**: Unauthenticated request attempting `create` on `/books/book1` -> `PERMISSION_DENIED`.
2. **Student Book Creation (Chapter 4.4 Security Test)**: Authenticated student (`role: 'student'`) attempting `create` on `/books/book1` -> `PERMISSION_DENIED`.
3. **Role Self-Escalation**: Authenticated student attempting `create` or `update` on `/users/{uid}` with `role: 'librarian'` -> `PERMISSION_DENIED`.
4. **Unverified Email Spoof**: Request with `request.auth.token.email == 'jianobligado@gmail.com'` and `email_verified == false` attempting admin write -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Librarian attempting `create` on `/books/book1` with extra key `isFeatured: true` -> `PERMISSION_DENIED` (`hasOnly` rejects).
6. **ID Poisoning**: Request targeting `/books/${'a'.repeat(300)}` or `/books/bad$id` -> `PERMISSION_DENIED` (`isValidId` rejects).
7. **Orphaned Transaction**: Librarian attempting `create` on `/transactions/tx1` with non-existent `bookId: 'missing_book'` -> `PERMISSION_DENIED` (`exists()` fails).
8. **PII Blanket Read on Borrowers**: Authenticated student attempting `get` or `list` on `/borrowers` -> `PERMISSION_DENIED`.
9. **Cross-Student Transaction Scraping**: Student A attempting `list` on `/transactions` without filtering to `borrowerEmail == StudentA.email` -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Request passing `createdAt: '2020-01-01'` instead of server `request.time` -> `PERMISSION_DENIED`.
11. **Terminal State Tampering**: Attempting to modify `borrowDate` or revert `status: 'returned'` back to `'borrowed'` -> `PERMISSION_DENIED`.
12. **Negative/Overflow Copies Poisoning**: Attempting `update` on `/books/book1` with `availableCopies: -1` or `availableCopies: 999` (`> copies`) -> `PERMISSION_DENIED`.
