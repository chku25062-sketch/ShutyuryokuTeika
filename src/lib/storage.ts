import {
  AgeGroup,
  CURRENT_TEST_VERSION,
  LapseReason,
  LEGACY_TEST_VERSION,
  LocalSettings,
  LocalSettingsSchema,
  StudyDeck,
  StudyDeckSchema,
  StudyDeckSource,
  StudyQuestion,
  TestSessionRecord,
  TestSessionRecordSchema,
  UserCategory,
  UserProfile,
  UserProfileSchema,
} from "@/types";
import { normalizeFolderPath } from "@/lib/decks/folderTree";

const SESSIONS_STORAGE_KEY = "shutyuryoku_sessions_v1";
const SEEN_READING_TEMPLATES_KEY = "shutyuryoku_seen_reading_v1";
const SEEN_ENGLISH_PASSAGES_KEY = "shutyuryoku_seen_english_v1";
const CUSTOM_DECKS_STORAGE_KEY = "shutyuryoku_decks_v1";
const CUSTOM_FOLDERS_STORAGE_KEY = "shutyuryoku_folders_v1";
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

/**
 * 同一パック（deckId）の現行バージョン履歴を新しい順で取得する
 */
export function getSessionsByDeckId(deckId: string): TestSessionRecord[] {
  return getCurrentVersionSessions().filter((s) => s.deckId === deckId);
}

/**
 * 既存セッションへ「崩れ方原因（lapseReason）」を後から1タップ追記する
 */
export function updateSessionLapseReason(
  sessionId: string,
  lapseReason: LapseReason | undefined
): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const updated = getAllSessions().map((s) =>
      s.id === sessionId ? { ...s, lapseReason } : s
    );
    storage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error("Failed to update lapse reason", e);
  }
}

/**
 * 直近に出題した英語リスニングパッセージIDを取得する
 */
export function getSeenEnglishPassageIds(): string[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(SEEN_ENGLISH_PASSAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

/**
 * 出題した英語リスニングパッセージIDを記録する（最大6件保持して連続重複回避）
 */
export function recordSeenEnglishPassageIds(ids: string[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const prev = getSeenEnglishPassageIds();
    const merged = Array.from(new Set([...ids, ...prev])).slice(0, 6);
    storage.setItem(SEEN_ENGLISH_PASSAGES_KEY, JSON.stringify(merged));
  } catch (e) {
    console.error("Failed to save english passage history", e);
  }
}

/**
 * ローカル保存されたマイ演習パック一覧を取得する（更新日時降順）
 */
export function getAllCustomDecks(): StudyDeck[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(CUSTOM_DECKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: StudyDeck[] = [];
    for (const item of parsed) {
      const res = StudyDeckSchema.safeParse(item);
      if (res.success) valid.push(res.data);
    }
    return valid.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  } catch (e) {
    console.error("Failed to load custom decks", e);
    return [];
  }
}

/**
 * ID指定でマイ演習パックを取得する
 */
export function getCustomDeckById(deckId: string): StudyDeck | null {
  return getAllCustomDecks().find((d) => d.id === deckId) ?? null;
}

/**
 * マイ演習パックを新規保存または上書き更新する（ローカル専用・Zod検証付き）
 */
export function saveCustomDeck(input: {
  id?: string;
  title: string;
  subject: string;
  folderPath?: string;
  source: StudyDeckSource;
  description?: string;
  questions: StudyQuestion[];
}): StudyDeck {
  const now = new Date().toISOString();
  const existingDecks = getAllCustomDecks();
  const existing = input.id
    ? existingDecks.find((d) => d.id === input.id)
    : undefined;

  const cleanSubject = input.subject.trim() || "一般";
  const cleanFolderPath = normalizeFolderPath(
    input.folderPath ?? existing?.folderPath ?? cleanSubject
  );

  const candidate: StudyDeck = {
    id: existing?.id ?? input.id ?? `deck-${generateUuid().slice(0, 8)}`,
    title: input.title.trim(),
    subject: cleanSubject,
    folderPath: cleanFolderPath || cleanSubject,
    source: input.source,
    description: input.description?.trim() || undefined,
    questions: input.questions,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  const validated = StudyDeckSchema.parse(candidate);
  const storage = getStorage();
  if (!storage) return validated;

  try {
    const nextDecks = [
      validated,
      ...existingDecks.filter((d) => d.id !== validated.id),
    ];
    storage.setItem(CUSTOM_DECKS_STORAGE_KEY, JSON.stringify(nextDecks));
    if (validated.folderPath) {
      addCustomFolder(validated.folderPath);
    }
  } catch (e) {
    console.error("Failed to save custom deck", e);
  }

  return validated;
}

/**
 * マイ演習パックを削除する
 */
export function deleteCustomDeck(deckId: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const remaining = getAllCustomDecks().filter((d) => d.id !== deckId);
    storage.setItem(CUSTOM_DECKS_STORAGE_KEY, JSON.stringify(remaining));
  } catch (e) {
    console.error("Failed to delete custom deck", e);
  }
}

/**
 * マイ演習パックの保存先フォルダを移動する
 */
export function moveCustomDeckToFolder(
  deckId: string,
  targetFolderPath: string
): void {
  const storage = getStorage();
  if (!storage) return;
  const normalized = normalizeFolderPath(targetFolderPath) || "未分類";
  const rootSubject = normalized.split("/")[0] || "一般";
  try {
    const updated = getAllCustomDecks().map((d) =>
      d.id === deckId
        ? {
            ...d,
            folderPath: normalized,
            subject: rootSubject,
            updatedAt: new Date().toISOString(),
          }
        : d
    );
    storage.setItem(CUSTOM_DECKS_STORAGE_KEY, JSON.stringify(updated));
    addCustomFolder(normalized);
  } catch (e) {
    console.error("Failed to move deck", e);
  }
}

/**
 * ユーザーが作成したカスタムフォルダパス一覧を取得する
 */
export function getAllCustomFolders(): string[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(CUSTOM_FOLDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .filter((item): item is string => typeof item === "string")
          .map((p) => normalizeFolderPath(p))
          .filter(Boolean)
      )
    );
  } catch {
    return [];
  }
}

/**
 * 新しいフォルダ（サブフォルダ含む）を登録する
 */
export function addCustomFolder(rawPath: string): string | null {
  const normalized = normalizeFolderPath(rawPath);
  if (!normalized) return null;
  const storage = getStorage();
  if (!storage) return normalized;
  try {
    const current = getAllCustomFolders();
    if (!current.includes(normalized)) {
      storage.setItem(
        CUSTOM_FOLDERS_STORAGE_KEY,
        JSON.stringify([...current, normalized])
      );
    }
  } catch (e) {
    console.error("Failed to add folder", e);
  }
  return normalized;
}

/**
 * フォルダ名（および配下サブフォルダ・パックのパス）を一括変更する
 */
export function renameCustomFolder(
  oldRawPath: string,
  newRawPath: string
): boolean {
  const oldPath = normalizeFolderPath(oldRawPath);
  const newPath = normalizeFolderPath(newRawPath);
  if (!oldPath || !newPath || oldPath === newPath) return false;
  const storage = getStorage();
  if (!storage) return false;

  const replacePrefix = (p: string): string => {
    if (p === oldPath) return newPath;
    if (p.startsWith(`${oldPath}/`)) {
      return `${newPath}${p.slice(oldPath.length)}`;
    }
    return p;
  };

  try {
    const nextFolders = Array.from(
      new Set(
        getAllCustomFolders()
          .map(replacePrefix)
          .concat(newPath)
          .map((p) => normalizeFolderPath(p))
          .filter(Boolean)
      )
    );
    storage.setItem(CUSTOM_FOLDERS_STORAGE_KEY, JSON.stringify(nextFolders));

    const nextDecks = getAllCustomDecks().map((d) => {
      const currentPath = normalizeFolderPath(d.folderPath ?? d.subject);
      const replaced = replacePrefix(currentPath);
      if (replaced !== currentPath) {
        return {
          ...d,
          folderPath: replaced,
          subject: replaced.split("/")[0] || d.subject,
        };
      }
      return d;
    });
    storage.setItem(CUSTOM_DECKS_STORAGE_KEY, JSON.stringify(nextDecks));
    return true;
  } catch (e) {
    console.error("Failed to rename folder", e);
    return false;
  }
}

/**
 * フォルダを削除する（中のパックは消さずに親フォルダまたは「未分類」へ安全に退避）
 */
export function deleteCustomFolder(rawPath: string): void {
  const target = normalizeFolderPath(rawPath);
  if (!target) return;
  const storage = getStorage();
  if (!storage) return;

  const parentSegments = target.split("/").slice(0, -1);
  const fallbackFolder =
    parentSegments.length > 0 ? parentSegments.join("/") : "未分類";
  const fallbackSubject = parentSegments[0] || "一般";

  try {
    const nextFolders = getAllCustomFolders().filter(
      (f) => f !== target && !f.startsWith(`${target}/`)
    );
    storage.setItem(CUSTOM_FOLDERS_STORAGE_KEY, JSON.stringify(nextFolders));

    const nextDecks = getAllCustomDecks().map((d) => {
      const currentPath = normalizeFolderPath(d.folderPath ?? d.subject);
      if (currentPath === target || currentPath.startsWith(`${target}/`)) {
        return {
          ...d,
          folderPath: fallbackFolder,
          subject: fallbackSubject,
        };
      }
      return d;
    });
    storage.setItem(CUSTOM_DECKS_STORAGE_KEY, JSON.stringify(nextDecks));
  } catch (e) {
    console.error("Failed to delete folder", e);
  }
}
