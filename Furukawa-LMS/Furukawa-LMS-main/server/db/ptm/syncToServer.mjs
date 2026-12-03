import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const targetOrigin = (process.argv[2] || 'http://192.168.90.19:3000').replace(/\/+$/, '');
const apiBase = `${targetOrigin}/api`;
const seedPath = path.join(__dirname, 'recoveredSheetsSeed.json');

const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
const sheetByKey = new Map((seed.sheets || []).map((s) => [s.sheet_key, s]));

const existingRes = await fetch(`${apiBase}/ptm`);
const existingJson = await existingRes.json();
if (!existingJson?.success || !Array.isArray(existingJson.data)) {
  throw new Error(`Unexpected /api/ptm response: ${JSON.stringify(existingJson)}`);
}

const existingIds = new Set(existingJson.data.map((item) => item.id));
let uploaded = 0;

for (const item of seed.items || []) {
  if (existingIds.has(item.id)) {
    console.log(`Skipping existing sheet: ${item.id}`);
    continue;
  }

  const createPayload = {
    id: item.id,
    topic: item.topic,
    description: item.description ?? '',
    plant: item.plant || 'Bawal',
    scope: item.scope || 'Company',
    department: item.department ?? '',
    date: item.date ?? '',
    time: item.time ?? '',
    createdBy: {
      name: item.owner_name ?? '',
      code: item.owner_code ?? '',
      avatarBg: item.avatar_bg ?? 'bg-blue-100 text-blue-700',
      initials: item.initials ?? 'NA',
    },
    isBlankPTM: Boolean(item.is_blank_ptm),
    isSelf: Boolean(item.is_self),
  };

  const createRes = await fetch(`${apiBase}/ptm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(createPayload),
  });
  const createJson = await createRes.json();
  if (!createJson?.success) {
    throw new Error(`Failed creating ${item.id}: ${JSON.stringify(createJson)}`);
  }

  const sheetRecord = sheetByKey.get(`item_${item.id}`);
  if (sheetRecord) {
    const headerInfo = sheetRecord.header_info ? JSON.parse(sheetRecord.header_info) : null;
    const rows = sheetRecord.rows_data ? JSON.parse(sheetRecord.rows_data) : [];
    const saveRes = await fetch(`${apiBase}/sheets/${encodeURIComponent(`item_${item.id}`)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-user-role': 'admin',
        'x-user-is-admin': 'true',
      },
      body: JSON.stringify({ headerInfo, rows }),
    });
    const saveJson = await saveRes.json();
    if (!saveJson?.success) {
      throw new Error(`Failed saving sheet ${item.id}: ${JSON.stringify(saveJson)}`);
    }
  }

  uploaded += 1;
  console.log(`Uploaded ${item.id} (${item.topic})`);
}

console.log(`Sync complete for ${apiBase}. Uploaded ${uploaded} missing sheet(s).`);
