import {
  AgeGroup,
  CURRENT_TEST_VERSION,
  LEGACY_TEST_VERSION,
  LocalSettings,
  LocalSettingsSchema,
  TestSessionRecord,
  TestSessionRecordSchema,
  UserCategory,
  UserProfile,
  UserProfileSchema,
} from "@/types";

const SESSIONS_STORAGE_KEY = "shutyuryoku_sessions_v1";
const SEEN_READING_TEMPLATES_KEY = "shutyuryoku_seen_reading_v1";
const PROFILE_STORAGE_KEY = "shutyuryoku_profile_v1";
const ANONYMOUS_ID_STORAGE_KEY = "shutyuryoku_anonymous_id_v1";
const SETTINGS_STORAGE_KEY = "shutyuryoku_settings_v1";

/**
 * LocalStorageが利用可能か判定（SSR対策）
 */
function getStorage(): Storage | null {
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  if (typeof localStorage !== "undefined") {
    return localStorage;
  }
  return null;
}

function generateUuid(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * レコードの測定バージョンを正規化して返す（未設定の過去データはLEGACY扱い）
 */
export function getSessionVersion(record: TestSessionRecord): string {
  return record.testVersion ?? LEGACY_TEST_VERSION;
}

/**
 * 現行バージョンのレコードかどうか判定する
 */
export function isCurrentVersionSession(record: TestSessionRecord): boolean {
  return getSessionVersion(record) === CURRENT_TEST_VERSION;
}

/**
 * すべてのセッション履歴を取得する（新しい順にソート）
 */
export function getAllSessions(): TestSessionRecord[] {
  const storage = getStorage();
  if (!storage) return [];

  try {
    const raw = storage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    // Zodでバリデーションし、破損したデータは除外（第9回保存分も後方互換で通過）
    const validSessions: TestSessionRecord[] = [];
    for (const item of parsed) {
      const result = TestSessionRecordSchema.safeParse(item);
      if (result.success) {
        validSessions.push(result.data);
      }
    }

    // 新しい順（降順）にソート
    return validSessions.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch (e) {
    console.error("Failed to load sessions from localStorage", e);
    return [];
  }
}

/**
 * 現行バージョンのみのセッション履歴を取得する（統計・反映対象）
 */
export function getCurrentVersionSessions(): TestSessionRecord[] {
  return getAllSessions().filter(isCurrentVersionSession);
}

/**
 * 最新のセッション履歴を取得する（全バージョン対象）
 */
export function getLatestSession(): TestSessionRecord | null {
  const sessions = getAllSessions();
  return sessions.length > 0 ? sessions[0] : null;
}

/**
 * 現行バージョンにおける最新のセッション履歴を取得する（ホーム表示・予測反映用）
 */
export function getLatestCurrentVersionSession(): TestSessionRecord | null {
  const sessions = getCurrentVersionSessions();
  return sessions.length > 0 ? sessions[0] : null;
}

/**
 * 未同期かつ現行バージョンのセッション履歴を取得する（クラウド同期・匿名統計送信用）
 */
export function getUnsyncedCurrentVersionSessions(): TestSessionRecord[] {
  return getCurrentVersionSessions().filter((s) => s.synced !== true);
}

/**
 * 指定IDのセッションを同期済み（synced: true）へ更新する
 */
export function markSessionsAsSynced(sessionIds: string[]): void {
  if (sessionIds.length === 0) return;
  const storage = getStorage();
  if (!storage) return;

  try {
    const idSet = new Set(sessionIds);
    const updated = getAllSessions().map((s) =>
      idSet.has(s.id) ? { ...s, synced: true } : s
    );
    storage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error("Failed to mark sessions as synced", e);
  }
}

/**
 * クラウドから取得したセッションをローカル履歴とID重複排除でマージする
 */
export function mergeCloudSessions(cloudRecords: TestSessionRecord[]): number {
  if (cloudRecords.length === 0) return 0;
  const storage = getStorage();
  if (!storage) return 0;

  try {
    const localSessions = getAllSessions();
    const localIds = new Set(localSessions.map((s) => s.id));
    const additions: TestSessionRecord[] = [];

    for (const raw of cloudRecords) {
      const parsed = TestSessionRecordSchema.safeParse({
        ...raw,
        synced: true,
      });
      if (parsed.success && !localIds.has(parsed.data.id)) {
        additions.push(parsed.data);
        localIds.add(parsed.data.id);
      }
    }

    if (additions.length === 0) return 0;

    const merged = [...additions, ...localSessions].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    storage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(merged));
    return additions.length;
  } catch (e) {
    console.error("Failed to merge cloud sessions", e);
    return 0;
  }
}

/**
 * 新しい測定セッションを保存する（デフォルトで現行バージョン・未同期フラグを付与）
 */
export function saveSession(
  recordInput: Omit<TestSessionRecord, "id" | "createdAt">
): TestSessionRecord {
  const newRecord: TestSessionRecord = {
    ...recordInput,
    testMode: recordInput.testMode ?? "quick",
    testVersion: recordInput.testVersion ?? CURRENT_TEST_VERSION,
    synced: recordInput.synced ?? false,
    id: generateUuid(),
    createdAt: new Date().toISOString(),
  };

  const storage = getStorage();
  if (!storage) return newRecord;

  try {
    const currentSessions = getAllSessions();
    const updatedSessions = [newRecord, ...currentSessions];
    storage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(updatedSessions));
  } catch (e) {
    console.error("Failed to save session to localStorage", e);
  }

  return newRecord;
}

/**
 * すべての履歴をクリアする（リセット用）
 */
export function clearAllSessions(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(SESSIONS_STORAGE_KEY);
  } catch (e) {
    console.error("Failed to clear sessions", e);
  }
}

/**
 * 直近に出題した読解テンプレートID一覧を取得する
 */
export function getSeenReadingTemplateIds(): string[] {
  const storage = getStorage();
  if (!storage) return [];

  try {
    const raw = storage.getItem(SEEN_READING_TEMPLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

/**
 * 出題した読解テンプレートIDを記録する（直近9件を保持し、12題プールを一巡するまで重複回避）
 */
export function recordSeenReadingTemplateIds(templateIds: string[]): void {
  const storage = getStorage();
  if (!storage) return;

  try {
    const prev = getSeenReadingTemplateIds();
    const merged = Array.from(new Set([...templateIds, ...prev])).slice(0, 9);
    storage.setItem(SEEN_READING_TEMPLATES_KEY, JSON.stringify(merged));
  } catch (e) {
    console.error("Failed to save reading template history", e);
  }
}

/**
 * ローカルに保存されたユーザープロフィールを取得する
 */
export function getUserProfile(): UserProfile | null {
  const storage = getStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const result = UserProfileSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch (e) {
    console.error("Failed to load user profile from localStorage", e);
    return null;
  }
}

/**
 * ユーザープロフィールをローカルに保存する
 */
export function saveUserProfile(input: {
  displayName: string;
  userCategory: UserCategory;
  ageGroup?: AgeGroup;
}): UserProfile {
  const trimmedName = input.displayName.trim();
  const candidate: UserProfile = {
    displayName: trimmedName,
    userCategory: input.userCategory,
    ageGroup: input.ageGroup,
    updatedAt: new Date().toISOString(),
  };

  const validated = UserProfileSchema.parse(candidate);
  const storage = getStorage();
  if (!storage) return validated;

  try {
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(validated));
  } catch (e) {
    console.error("Failed to save user profile to localStorage", e);
  }

  return validated;
}

/**
 * ローカルのユーザープロフィールを削除する
 */
export function clearUserProfile(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(PROFILE_STORAGE_KEY);
  } catch (e) {
    console.error("Failed to clear user profile", e);
  }
}

/**
 * 個人情報と紐づかない匿名クライアントIDを取得（初回はランダムUUIDを生成して保持）
 */
export function getOrCreateAnonymousClientId(): string {
  const storage = getStorage();
  if (!storage) return generateUuid();

  try {
    const existing = storage.getItem(ANONYMOUS_ID_STORAGE_KEY);
    if (existing && existing.length >= 16) {
      return existing;
    }
    const created = generateUuid();
    storage.setItem(ANONYMOUS_ID_STORAGE_KEY, created);
    return created;
  } catch (e) {
    console.error("Failed to access anonymous client id", e);
    return generateUuid();
  }
}

/**
 * ローカル動作設定（匿名統計協力オプトイン等）を取得する
 */
export function getLocalSettings(): LocalSettings {
  const fallback: LocalSettings = {
    anonymousStatsOptIn: true,
    updatedAt: new Date().toISOString(),
  };

  const storage = getStorage();
  if (!storage) return fallback;

  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const result = LocalSettingsSchema.safeParse(parsed);
    return result.success ? result.data : fallback;
  } catch (e) {
    console.error("Failed to load local settings", e);
    return fallback;
  }
}

/**
 * ローカル動作設定を保存する
 */
export function saveLocalSettings(input: {
  anonymousStatsOptIn: boolean;
}): LocalSettings {
  const validated = LocalSettingsSchema.parse({
    anonymousStatsOptIn: input.anonymousStatsOptIn,
    updatedAt: new Date().toISOString(),
  });

  const storage = getStorage();
  if (!storage) return validated;

  try {
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(validated));
  } catch (e) {
    console.error("Failed to save local settings", e);
  }

  return validated;
}
