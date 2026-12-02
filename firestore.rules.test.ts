/**
 * Adversarial "Dirty Dozen" Payload Specification for Firestore Security Rules.
 * Intended for verification against the Firebase Local Emulator Suite (@firebase/rules-unit-testing).
 */

export const DIRTY_DOZEN_CASES = [
  {
    name: '1. Path ID Poisoning',
    collection: 'tests',
    docId: 'bad$id#with!chars',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Ghost / Shadow Field Injection',
    collection: 'tests',
    docId: 'AVD-2026-9901',
    payload: { isOfficial: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Plaintext Answer Leak Attempt',
    collection: 'tests',
    docId: 'AVD-2026-9902',
    payload: { questions: [{ id: 'q1', correctAnswer: 0 }] },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Oversized Question Array (Denial of Wallet)',
    collection: 'tests',
    docId: 'AVD-2026-9903',
    payload: { questionCount: 101 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Client-Spoofed Timestamp',
    collection: 'tests',
    docId: 'AVD-2026-9904',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Test Tampering (Update/Delete)',
    collection: 'tests',
    docId: 'AVD-2026-0001',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Orphaned Attempt Creation',
    collection: 'attempts',
    docId: 'ATT-9901',
    payload: { testId: 'NON_EXISTENT_TEST' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Attempt Score Tampering',
    collection: 'attempts',
    docId: 'ATT-0001',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Attempt Shadow PII Injection',
    collection: 'attempts',
    docId: 'ATT-9902',
    payload: { email: 'leak@example.com', phone: '01700000000' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Unverified Question Bank Poisoning',
    collection: 'questionBank',
    docId: 'QB-9901',
    payload: { verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Invalid Options Length',
    collection: 'questionBank',
    docId: 'QB-9902',
    payload: { options: ['A', 'B'] },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Catch-All Unauthorized Collection Access',
    collection: 'admins',
    docId: 'admin-1',
    expected: 'PERMISSION_DENIED',
  },
] as const;
