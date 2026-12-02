import fs from 'node:fs';
import path from 'node:path';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;

export function getFirebaseConfig(): FirebaseAppletConfig {
  if (cachedConfig) return cachedConfig;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  cachedConfig = JSON.parse(raw) as FirebaseAppletConfig;
  return cachedConfig;
}

function getFirestoreBaseUrl(): { baseUrl: string; docRoot: string; apiKey: string } {
  const cfg = getFirebaseConfig();
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const docRoot = `projects/${cfg.projectId}/databases/${dbId}/documents`;
  const baseUrl = `https://firestore.googleapis.com/v1/${docRoot}`;
  return { baseUrl, docRoot, apiKey: cfg.apiKey };
}

type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

export function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map((item) => toFirestoreValue(item)),
      },
    };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function fromFirestoreValue(val: FirestoreValue): unknown {
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('stringValue' in val) return val.stringValue;
  if ('arrayValue' in val) {
    return (val.arrayValue.values ?? []).map((item) => fromFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields ?? {})) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

export function fromFirestoreDoc(doc: { name?: string; fields?: Record<string, FirestoreValue> }): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

export async function commitFirestoreDocument(params: {
  collection: string;
  docId: string;
  data: Record<string, unknown>;
  serverTimestampField: string;
}): Promise<void> {
  const { docRoot, apiKey } = getFirestoreBaseUrl();
  const cfg = getFirebaseConfig();
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${dbId}/documents:commit?key=${encodeURIComponent(apiKey)}`;

  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(params.data)) {
    if (v !== undefined && k !== params.serverTimestampField) {
      fields[k] = toFirestoreValue(v);
    }
  }

  const body = {
    writes: [
      {
        update: {
          name: `${docRoot}/${params.collection}/${params.docId}`,
          fields,
        },
        currentDocument: {
          exists: false,
        },
        updateTransforms: [
          {
            fieldPath: params.serverTimestampField,
            setToServerValue: 'REQUEST_TIME',
          },
        ],
      },
    ],
  };

  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore commit error (${res.status}): ${errText}`);
  }
}

export async function getFirestoreDocument(
  collection: string,
  docId: string
): Promise<Record<string, unknown> | null> {
  const { baseUrl, apiKey } = getFirestoreBaseUrl();
  const url = `${baseUrl}/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore get error (${res.status}): ${errText}`);
  }
  const doc = (await res.json()) as { fields?: Record<string, FirestoreValue> };
  return fromFirestoreDoc(doc);
}

export async function queryPublicRecentTests(limitCount = 12): Promise<Record<string, unknown>[]> {
  const { apiKey } = getFirestoreBaseUrl();
  const cfg = getFirebaseConfig();
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${dbId}/documents:runQuery?key=${encodeURIComponent(apiKey)}`;

  const body = {
    structuredQuery: {
      from: [{ collectionId: 'tests' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'isPublic' },
                op: 'EQUAL',
                value: { booleanValue: true },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'status' },
                op: 'EQUAL',
                value: { stringValue: 'active' },
              },
            },
          ],
        },
      },
      limit: limitCount * 2,
    },
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore query error (${res.status}): ${errText}`);
  }

  const rows = (await res.json()) as Array<{ document?: { fields?: Record<string, FirestoreValue> } }>;
  const items: Record<string, unknown>[] = [];
  for (const row of rows) {
    if (row.document) {
      items.push(fromFirestoreDoc(row.document));
    }
  }
  items.sort((a, b) => {
    const ta = typeof a.createdAt === 'string' ? Date.parse(a.createdAt) : 0;
    const tb = typeof b.createdAt === 'string' ? Date.parse(b.createdAt) : 0;
    return tb - ta;
  });
  return items.slice(0, limitCount);
}
