/**
 * Payload-First Security Test Suite for Firestore Security Rules.
 * Covers all 12 "Dirty Dozen" adversarial payloads and expected allow/deny behaviors.
 * Can be run against a local Firestore Emulator using @firebase/rules-unit-testing.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  docId: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Project Creation',
    collectionPath: 'projects',
    docId: 'hack-proj',
    operation: 'create',
    auth: null,
    payload: {
      id: 'hack-proj',
      title: 'Hack',
      slug: 'hack-proj',
      category: 'product',
      status: 'published',
      order: 1,
      route: '/hack-proj'
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 2,
    name: 'Unverified Admin Email Spoof',
    collectionPath: 'siteSettings',
    docId: 'primary',
    operation: 'update',
    auth: { uid: 'spoof-uid', email: 'zanewick123@gmail.com', email_verified: false },
    payload: { brandName: 'Hacked' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 3,
    name: 'Draft Project Read Leak',
    collectionPath: 'projects',
    docId: 'draft-case',
    operation: 'get',
    auth: null,
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 4,
    name: 'Unfiltered Project List Leak',
    collectionPath: 'projects',
    docId: '',
    operation: 'list',
    auth: null,
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 5,
    name: 'Visitor Log PII Scrape',
    collectionPath: 'visitorLogs',
    docId: '',
    operation: 'list',
    auth: { uid: 'random-user', email: 'random@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 6,
    name: 'Self-Assigned Admin Escalation',
    collectionPath: 'admins',
    docId: 'attacker-uid',
    operation: 'create',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: { uid: 'attacker-uid', role: 'admin', email: 'attacker@example.com' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 7,
    name: 'Shadow Ghost Field on Visitor Log',
    collectionPath: 'visitorLogs',
    docId: 'sess-1',
    operation: 'create',
    auth: null,
    payload: {
      id: 'vis-1',
      sessionId: 'sess-1',
      ipAddress: '1.2.3.4',
      browserName: 'Chrome',
      osName: 'Linux',
      deviceType: 'Desktop',
      pagePath: '/',
      pagesVisited: [],
      activities: [],
      timezone: 'UTC',
      referrer: '',
      isAdmin: true
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 8,
    name: 'Session ID Mismatch on Visitor Log',
    collectionPath: 'visitorLogs',
    docId: 'sess-1',
    operation: 'create',
    auth: null,
    payload: {
      id: 'vis-1',
      sessionId: 'sess-other',
      ipAddress: '1.2.3.4',
      browserName: 'Chrome',
      osName: 'Linux',
      deviceType: 'Desktop',
      pagePath: '/',
      pagesVisited: [],
      activities: [],
      timezone: 'UTC',
      referrer: ''
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 9,
    name: 'Immutable Timestamp Tampering on Visitor Log Update',
    collectionPath: 'visitorLogs',
    docId: 'sess-1',
    operation: 'update',
    auth: null,
    payload: {
      sessionId: 'sess-1',
      visitedAt: '1999-01-01T00:00:00.000Z',
      pagePath: '/about'
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 10,
    name: 'Array Exhaustion on Visitor Log',
    collectionPath: 'visitorLogs',
    docId: 'sess-1',
    operation: 'update',
    auth: null,
    payload: {
      activities: Array.from({ length: 101 }, (_, i) => ({
        type: 'click',
        action: `Click ${i}`,
        pagePath: '/',
        at: new Date().toISOString()
      }))
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 11,
    name: 'Path ID Poisoning',
    collectionPath: 'visitorLogs',
    docId: 'bad$id',
    operation: 'create',
    auth: null,
    payload: {
      id: 'vis-1',
      sessionId: 'bad$id',
      pagePath: '/',
      pagesVisited: [],
      activities: []
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 12,
    name: 'Media Library Unauthorized Access',
    collectionPath: 'media',
    docId: 'media-1',
    operation: 'get',
    auth: { uid: 'random-user', email: 'random@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED'
  }
];
