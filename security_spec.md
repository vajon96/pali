# Firestore Security Specification

## 1. Data Invariants
1. **No Plaintext Answers in `tests/`**: A `ModelTest` document in `/tests/{testId}` must contain sanitized questions only (`id`, `subject`, `topic`, `question`, `options`, `difficulty`, `source`), paired with `encryptedAnswerKey` created by the trusted server. Updates and deletes are completely blocked (`allow update, delete: if false`).
2. **Referential Integrity on `attempts/`**: A `TestAttempt` in `/attempts/{attemptId}` cannot be created unless its `testId` points to an existing `/tests/{testId}` document (`exists(...)`). Submitted attempts are immutable (`allow update, delete: if false`).
3. **Zero PII Collection**: Neither `tests` nor `attempts` accept `email`, `phone`, `password`, or `address` fields; strict `keys().hasOnly(...)` rejects shadow/extra fields.
4. **Path Variable & Volumetric Hardening**: All document IDs (`testId`, `attemptId`, `questionId`) must satisfy `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars), and all strings, lists, and maps enforce explicit `.size()` boundaries.
5. **Temporal Integrity**: `createdAt` on `/tests` and `/questionBank` and `submittedAt` on `/attempts` must equal `request.time`.

## 2. "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Path ID Poisoning**: Creating `/tests/../../evil` or a 500-char ID.
2. **Ghost / Shadow Field Injection**: Creating `/tests/AVD-2026-9999` with an extra `isOfficial: true` or `adminOverride: true` key.
3. **Plaintext Answer Leak Attempt**: Creating `/tests/AVD-2026-9999` with `questions[0].correctAnswer = 1` or empty `encryptedAnswerKey`.
4. **Oversized Question Array (Denial of Wallet)**: Creating `/tests/AVD-2026-9999` with 101+ questions or a 10KB title string.
5. **Client-Spoofed Timestamp**: Creating `/tests/AVD-2026-9999` with a backdated `createdAt` not equal to `request.time`.
6. **Test Tampering (Update/Delete)**: Calling `updateDoc` or `deleteDoc` on an existing `/tests/{testId}`.
7. **Orphaned Attempt Creation**: Creating `/attempts/ATT-1` referencing a nonexistent `testId: "DOES-NOT-EXIST"`.
8. **Attempt Score Tampering (Update)**: Updating `score` or `correctCount` on an existing `/attempts/{attemptId}`.
9. **Attempt Shadow PII Injection**: Creating `/attempts/ATT-1` with an `email` or `phone` field.
10. **Non-Public Test Listing Scrape**: Listing `/tests` where `isPublic == false` or without matching the rule filter.
11. **Unverified Question Bank Poisoning**: Creating `/questionBank/Q-1` with `verified: false` or invalid `options` length (`!= 4`).
12. **Catch-All Unauthorized Collection Access**: Reading or writing `/admins/1` or `/users/1`.
