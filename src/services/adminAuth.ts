const ADMIN_AUTH_STORAGE_KEY = 'gyosiltalk_admin_auth_v1';

// Precomputed SHA-256 of `${DEFAULT_ADMIN_SALT}:${initialPasscode}` so no plaintext default is stored
const DEFAULT_ADMIN_SALT = 'gyosiltalk_admin_salt_v1';
const DEFAULT_ADMIN_HASH =
  '2dede28c37204c8e02b039cde69e5da76eb1587e08b52cc5964ca9d5fa45979e';

export interface AdminPasscodeRecord {
  version: 1;
  initialized: boolean;
  salt: string;
  hash: string;
  updatedAt: string;
}

// Pure-TypeScript SHA-256 fallback in case crypto.subtle is unavailable in a non-secure preview context
function sha256FallbackHex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

async function sha256Hex(text: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return sha256FallbackHex(text);
    }
  }
  return sha256FallbackHex(text);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function generateSaltHex(byteLen = 16): string {
  const bytes = new Uint8Array(byteLen);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLen; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readStoredRecord(): AdminPasscodeRecord | null {
  try {
    const raw = localStorage.getItem(ADMIN_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminPasscodeRecord>;
    if (
      parsed &&
      parsed.version === 1 &&
      typeof parsed.initialized === 'boolean' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string' &&
      parsed.hash.length === 64
    ) {
      return parsed as AdminPasscodeRecord;
    }
    return null;
  } catch {
    return null;
  }
}

export function getAdminPasscodeStatus(): { initialized: boolean; updatedAt?: string } {
  const rec = readStoredRecord();
  if (!rec || !rec.initialized) {
    return { initialized: false };
  }
  return { initialized: true, updatedAt: rec.updatedAt };
}

export async function isInitialDefaultPasscode(candidate: string): Promise<boolean> {
  const digest = await sha256Hex(`${DEFAULT_ADMIN_SALT}:${candidate}`);
  return constantTimeEqual(digest, DEFAULT_ADMIN_HASH);
}

export async function verifyAdminPasscode(
  candidate: string
): Promise<{ ok: boolean; mustChangePassword: boolean }> {
  const rec = readStoredRecord();
  if (!rec || !rec.initialized) {
    const matchesDefault = await isInitialDefaultPasscode(candidate);
    return { ok: matchesDefault, mustChangePassword: matchesDefault };
  }

  const digest = await sha256Hex(`${rec.salt}:${candidate}`);
  return { ok: constantTimeEqual(digest, rec.hash), mustChangePassword: false };
}

export async function setNewAdminPasscode(
  newPasscode: string
): Promise<{ ok: boolean; error?: string }> {
  if (newPasscode.length < 4 || newPasscode.length > 64) {
    return { ok: false, error: '관리자 암호는 4자 이상 64자 이하로 입력해 주세요.' };
  }
  if (await isInitialDefaultPasscode(newPasscode)) {
    return { ok: false, error: '초기 암호와 다른 새 암호를 입력해 주세요.' };
  }

  const salt = generateSaltHex(16);
  const hash = await sha256Hex(`${salt}:${newPasscode}`);
  const record: AdminPasscodeRecord = {
    version: 1,
    initialized: true,
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(ADMIN_AUTH_STORAGE_KEY, JSON.stringify(record));
    return { ok: true };
  } catch {
    return { ok: false, error: '새 암호를 저장하지 못했습니다.' };
  }
}

export async function changeAdminPasscode(
  currentPasscode: string,
  newPasscode: string
): Promise<{ ok: boolean; error?: string }> {
  const verified = await verifyAdminPasscode(currentPasscode);
  if (!verified.ok) {
    return { ok: false, error: '현재 관리자 암호가 올바르지 않습니다.' };
  }
  return setNewAdminPasscode(newPasscode);
}

// ==========================================
// 학생 관리 메뉴 암호 잠금 (Student Management Menu Lock)
// ==========================================
const STUDENT_MENU_AUTH_STORAGE_KEY = 'gyosiltalk_student_menu_auth_v1';
const DEFAULT_STUDENT_SALT = 'gyosiltalk_student_salt_v1';
const DEFAULT_STUDENT_HASH =
  'c2ae066425853f62f5d77cd717e90b78e829e835ca7e2842ad0fcd3193a55bd6';

function readStudentMenuRecord(): AdminPasscodeRecord | null {
  try {
    const raw = localStorage.getItem(STUDENT_MENU_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminPasscodeRecord>;
    if (
      parsed &&
      parsed.version === 1 &&
      typeof parsed.initialized === 'boolean' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string' &&
      parsed.hash.length === 64
    ) {
      return parsed as AdminPasscodeRecord;
    }
    return null;
  } catch {
    return null;
  }
}

export function getStudentMenuPasscodeStatus(): { initialized: boolean; updatedAt?: string } {
  const rec = readStudentMenuRecord();
  if (!rec || !rec.initialized) {
    return { initialized: false };
  }
  return { initialized: true, updatedAt: rec.updatedAt };
}

export async function verifyStudentMenuPasscode(candidate: string): Promise<boolean> {
  const rec = readStudentMenuRecord();
  if (!rec || !rec.initialized) {
    const digest = await sha256Hex(`${DEFAULT_STUDENT_SALT}:${candidate}`);
    return constantTimeEqual(digest, DEFAULT_STUDENT_HASH);
  }
  const digest = await sha256Hex(`${rec.salt}:${candidate}`);
  return constantTimeEqual(digest, rec.hash);
}

export async function setStudentMenuPasscode(
  newPasscode: string,
  currentPasscode?: string
): Promise<{ ok: boolean; error?: string }> {
  const rec = readStudentMenuRecord();
  if (rec && rec.initialized && currentPasscode !== undefined) {
    const verified = await verifyStudentMenuPasscode(currentPasscode);
    if (!verified) {
      return { ok: false, error: '현재 학생 관리 메뉴 암호가 일치하지 않습니다.' };
    }
  }
  if (newPasscode.length < 4 || newPasscode.length > 64) {
    return { ok: false, error: '학생 관리 메뉴 암호는 4자 이상 64자 이하로 입력해 주세요.' };
  }
  const salt = generateSaltHex(16);
  const hash = await sha256Hex(`${salt}:${newPasscode}`);
  const record: AdminPasscodeRecord = {
    version: 1,
    initialized: true,
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STUDENT_MENU_AUTH_STORAGE_KEY, JSON.stringify(record));
    return { ok: true };
  } catch {
    return { ok: false, error: '학생 관리 메뉴 암호를 저장하지 못했습니다.' };
  }
}
