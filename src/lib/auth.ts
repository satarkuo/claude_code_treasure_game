// 以 localStorage 模擬的會員功能，只供練習，不能當成真正的身分驗證
// 密碼以 PBKDF2 加鹽雜湊後儲存，不儲存明文

export interface AuthUser {
  username: string;
}

interface StoredUser {
  username: string;
  salt: string;
  hash: string;
  iterations: number;
}

// 同一個 github.io 網域下的專案共用 localStorage，因此加上專屬前綴
const USERS_KEY = 'treasure-game:users';
const SESSION_KEY = 'treasure-game:session';
const ITERATIONS = 600_000;

// 檢查資料是否為完整的帳號紀錄，排除損壞或舊版沒有密碼的資料
function isStoredUser(value: unknown): value is StoredUser {
  const user = value as StoredUser | null;
  return (
    typeof user?.username === 'string' &&
    typeof user.salt === 'string' &&
    typeof user.hash === 'string' &&
    Number.isInteger(user.iterations) &&
    user.iterations > 0
  );
}

// 讀取已註冊的帳號；資料損壞時視為沒有帳號
function readUsers(): StoredUser[] {
  try {
    const data = JSON.parse(localStorage.getItem(USERS_KEY) ?? '[]');
    return Array.isArray(data) ? data.filter(isStoredUser) : [];
  } catch {
    return [];
  }
}

// 以不分大小寫的方式尋找帳號
function findUser(username: string): StoredUser | undefined {
  return readUsers().find((user) => user.username.toLowerCase() === username.toLowerCase());
}

// 寫入 localStorage；瀏覽器停用儲存或空間不足時，拋出可顯示的錯誤
function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    throw new Error('瀏覽器無法儲存資料，請改用訪客模式');
  }
}

// 將位元組轉為十六進位字串
function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// 以 PBKDF2-SHA-256 計算密碼雜湊，回傳十六進位字串
async function hashPassword(password: string, salt: string, iterations: number): Promise<string> {
  // Web Crypto 只能在 HTTPS 或 localhost 使用
  if (!globalThis.crypto?.subtle) {
    throw new Error('此環境不支援密碼加密，請使用 HTTPS 或 localhost 開啟');
  }
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

// 註冊並直接登入；失敗時拋出含錯誤訊息的 Error
export async function register(input: string, password: string): Promise<AuthUser> {
  const username = input.trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    throw new Error('帳號需為 3–20 個英數字或底線');
  }
  if (password.length < 6 || password.length > 100) {
    throw new Error('密碼長度需為 6–100 個字元');
  }

  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await hashPassword(password, salt, ITERATIONS);

  // 雜湊完成後才檢查，避免等待期間其他分頁註冊了相同帳號
  if (findUser(username)) throw new Error('此帳號已被註冊');
  save(USERS_KEY, JSON.stringify([...readUsers(), { username, salt, hash, iterations: ITERATIONS }]));
  save(SESSION_KEY, username);
  return { username };
}

// 驗證帳號與密碼並登入；失敗時拋出含錯誤訊息的 Error
export async function login(input: string, password: string): Promise<AuthUser> {
  const user = findUser(input.trim());
  if (!user || (await hashPassword(password, user.salt, user.iterations)) !== user.hash) {
    throw new Error('帳號或密碼錯誤');
  }

  save(SESSION_KEY, user.username);
  return { username: user.username };
}

// 登出，保留已註冊的帳號
export function logout() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // 無法使用 localStorage 時本來就沒有登入狀態
  }
}

// 取得目前登入者；null 代表訪客模式
export function getCurrentUser(): AuthUser | null {
  try {
    const session = localStorage.getItem(SESSION_KEY);
    const user = session ? findUser(session) : undefined;
    return user ? { username: user.username } : null;
  } catch {
    return null;
  }
}
