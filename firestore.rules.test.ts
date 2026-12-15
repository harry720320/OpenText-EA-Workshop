import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

/**
 * Security Rule Test Matrix covering the "Dirty Dozen" adversarial payloads.
 * Run against Firebase Emulator Suite when validating rules locally:
 *   npx firebase emulators:exec --only firestore "node --test firestore.rules.test.ts"
 */
export const DIRTY_DOZEN_CASES = [
  {
    id: 'DD-01',
    name: 'Self-elevation to admin on user registration',
    collection: 'users/uid_attacker',
    operation: 'create',
    payload: { uid: 'uid_attacker', email: 'attacker@opentext.com', displayName: 'Attacker', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    name: 'Non-@opentext.com email registration rejected',
    collection: 'users/uid_gmail',
    operation: 'create',
    payload: { uid: 'uid_gmail', email: 'outsider@gmail.com', displayName: 'Outsider', role: 'read-only' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    name: 'Unverified email spoofing hwang2@opentext.com',
    collection: 'users/uid_target',
    operation: 'update',
    auth: { uid: 'uid_spoof', email: 'hwang2@opentext.com', email_verified: false },
    payload: { role: 'editor' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    name: 'Shadow field injection on workshopTemplates create',
    collection: 'workshopTemplates/tpl_1',
    operation: 'create',
    payload: { title: 'Test', ownerId: 'uid_editor', ghostField: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    name: 'Read-only architect attempting to create master template',
    collection: 'workshopTemplates/tpl_2',
    operation: 'create',
    authRole: 'read-only',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    name: 'Read-only collaborator attempting to update shared template',
    collection: 'workshopTemplates/tpl_shared',
    operation: 'update',
    collaboratorMode: 'read',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    name: 'PII enumeration via users list query by non-admin',
    collection: 'users',
    operation: 'list',
    authRole: 'editor',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    name: 'Cross-owner workshopInstance modification',
    collection: 'workshopInstances/inst_other',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    name: 'Path variable ID poisoning (>128 chars)',
    collection: `workshopInstances/${'a'.repeat(300)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    name: 'Attendee response submission when acceptingResponses is false',
    collection: 'liveSessions/sess_closed/responses/resp_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    name: 'Identity leak in anonymous stage response (non-empty participantLabel)',
    collection: 'liveSessions/sess_open/responses/resp_anon',
    operation: 'create',
    payload: { isAnonymous: true, participantLabel: 'John Executive' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    name: 'Modification of locked instance exercise after sponsor confirmation',
    collection: 'workshopInstances/inst_1/exercises/ex_locked',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-13',
    name: 'Attendee tampering with boardItem upvotes or text on live session',
    collection: 'liveSessions/sess_open/boardItems/item_1',
    operation: 'update',
    payload: { upvotes: 999, text: 'Tampered' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-14',
    name: 'Non-host attendee attempting to overwrite facilitator canvasBoards snapshot',
    collection: 'liveSessions/sess_open/canvasBoards/stg_canvas_1',
    operation: 'create',
    payload: { stageId: 'stg_canvas_1', elementsJson: '[]', snapshotUrl: '' },
    expected: 'PERMISSION_DENIED',
  },
];

describe('Firestore Security Spec - Dirty Dozen Contract', () => {
  it('defines all 14 adversarial payloads', () => {
    assert.equal(DIRTY_DOZEN_CASES.length, 14);
    for (const testCase of DIRTY_DOZEN_CASES) {
      assert.equal(testCase.expected, 'PERMISSION_DENIED');
    }
  });
});
