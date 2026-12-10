import { describe, it, expect, beforeEach } from "vitest";
import {
  saveSession,
  getAllSessions,
  getCurrentVersionSessions,
  getUnsyncedCurrentVersionSessions,
  markSessionsAsSynced,
  mergeCloudSessions,
  getLatestSession,
  getLatestCurrentVersionSession,
  getSessionVersion,
  clearAllSessions,
  getSeenReadingTemplateIds,
  recordSeenReadingTemplateIds,
  getUserProfile,
  saveUserProfile,
  clearUserProfile,
  getOrCreateAnonymousClientId,
  getLocalSettings,
  saveLocalSettings,
} from "./storage";
import { CURRENT_TEST_VERSION, LEGACY_TEST_VERSION } from "@/types";

// LocalStorageのモック
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString();
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();

Object.defineProperty(global, "localStorage", {
  value: localStorageMock,
  writable: true,
});

describe("LocalStorageデータ永続化モジュール", () => {
  beforeEach(() => {
    localStorageMock.clear();
  });

  it("初期状態では空の配列を返すこと", () => {
    expect(getAllSessions()).toEqual([]);
    expect(getLatestSession()).toBeNull();
    expect(getLatestCurrentVersionSession()).toBeNull();
  });

  it("第9回形式のセッションを後方互換で保存・取得し、デフォルトで現行バージョンと未同期フラグが付与されること", () => {
    const saved = saveSession({
      totalScore: 85,
      subScores: { memory: 80, calculation: 90, typing: 85, reading: 85 },
      contextTag: "normal",
      feedbackType: "high",
    });

    expect(saved.id).toBeDefined();
    expect(saved.createdAt).toBeDefined();
    expect(saved.testMode).toBe("quick");
    expect(saved.testVersion).toBe(CURRENT_TEST_VERSION);
    expect(saved.synced).toBe(false);

    const all = getAllSessions();
    expect(all.length).toBe(1);
    expect(all[0].totalScore).toBe(85);
    expect(getLatestSession()?.id).toBe(saved.id);
  });

  it("旧バージョン（testVersion未設定やv1.0）の記録を現行バージョンの統計・最新表示から分別できること", () => {
    // 旧バージョン（testVersionなし）の既存データを直接LocalStorageへ投入
    const legacyRecord = {
      id: "11111111-1111-4111-8111-111111111111",
      createdAt: "2026-11-27T12:00:00.000Z",
      totalScore: 95,
      subScores: { memory: 95, calculation: 95, typing: 95, reading: 95 },
      contextTag: "normal",
      feedbackType: "high",
    };
    localStorageMock.setItem(
      "shutyuryoku_sessions_v1",
      JSON.stringify([legacyRecord])
    );

    const allBefore = getAllSessions();
    expect(allBefore).toHaveLength(1);
    expect(getSessionVersion(allBefore[0])).toBe(LEGACY_TEST_VERSION);

    // 現行バージョンのみ取得すると旧記録は除外されること
    expect(getCurrentVersionSessions()).toHaveLength(0);
    expect(getLatestCurrentVersionSession()).toBeNull();

    // 現行バージョンの新規記録を追加すると現行取得に反映されること
    const currentSaved = saveSession({
      totalScore: 76,
      subScores: { memory: 80, calculation: 75, typing: 70, reading: 79 },
      contextTag: "normal",
      feedbackType: "high",
      testMode: "comprehensive",
    });

    expect(getAllSessions()).toHaveLength(2);
    expect(getCurrentVersionSessions()).toHaveLength(1);
    expect(getLatestCurrentVersionSession()?.id).toBe(currentSaved.id);
  });

  it("第10回4種総合テスト形式（metrics・durationSec付き）を保存・取得できること", () => {
    const saved = saveSession({
      totalScore: 78,
      subScores: { memory: 82, calculation: 90, typing: 72, reading: 68 },
      contextTag: "normal",
      feedbackType: "high",
      testMode: "comprehensive",
      durationSec: 142,
      metrics: {
        accuracyRate: 90,
        avgResponseSec: 5.4,
        responseTimeSd: 3.1,
        responseTimeCv: 0.22,
        stabilityLevel: "stable",
      },
    });

    expect(saved.testMode).toBe("comprehensive");
    const loaded = getLatestSession();
    expect(loaded?.testMode).toBe("comprehensive");
    expect(loaded?.durationSec).toBe(142);
    expect(loaded?.metrics?.stabilityLevel).toBe("stable");
  });

  it("複数セッションを保存した場合、新しい順にソートされて取得できること", async () => {
    saveSession({
      totalScore: 60,
      subScores: { memory: 60, calculation: 60, typing: 60, reading: 60 },
      contextTag: "normal",
      feedbackType: "medium",
    });

    await new Promise((r) => setTimeout(r, 10));

    const latest = saveSession({
      totalScore: 90,
      subScores: { memory: 90, calculation: 90, typing: 90, reading: 90 },
      contextTag: "after_exam",
      feedbackType: "high",
      testMode: "comprehensive",
    });

    const all = getAllSessions();
    expect(all.length).toBe(2);
    expect(all[0].id).toBe(latest.id);
    expect(all[0].totalScore).toBe(90);
    expect(all[1].totalScore).toBe(60);
  });

  it("clearAllSessionsで履歴が削除されること", () => {
    saveSession({
      totalScore: 70,
      subScores: { memory: 70, calculation: 70, typing: 70, reading: 70 },
      contextTag: "normal",
      feedbackType: "medium",
    });

    expect(getAllSessions().length).toBe(1);
    clearAllSessions();
    expect(getAllSessions().length).toBe(0);
  });

  it("読解テンプレート履歴を保存・取得できること", () => {
    expect(getSeenReadingTemplateIds()).toEqual([]);
    recordSeenReadingTemplateIds(["t1", "t2", "t3"]);
    expect(getSeenReadingTemplateIds()).toEqual(["t1", "t2", "t3"]);
  });

  it("ユーザープロフィールを保存・取得・削除できること", () => {
    expect(getUserProfile()).toBeNull();

    const saved = saveUserProfile({
      displayName: "  開発者テスト  ",
      userCategory: "university_student",
      ageGroup: "20s",
    });

    expect(saved.displayName).toBe("開発者テスト");
    expect(saved.userCategory).toBe("university_student");
    expect(saved.ageGroup).toBe("20s");
    expect(saved.updatedAt).toBeDefined();

    const loaded = getUserProfile();
    expect(loaded?.displayName).toBe("開発者テスト");
    expect(loaded?.userCategory).toBe("university_student");
    expect(loaded?.ageGroup).toBe("20s");

    clearUserProfile();
    expect(getUserProfile()).toBeNull();
  });

  it("空の表示名でプロフィール保存しようとするとバリデーションエラーになること", () => {
    expect(() =>
      saveUserProfile({
        displayName: "   ",
        userCategory: "other",
      })
    ).toThrow();
  });

  it("匿名クライアントIDが一貫して生成・保持されること", () => {
    const id1 = getOrCreateAnonymousClientId();
    const id2 = getOrCreateAnonymousClientId();
    expect(id1.length).toBeGreaterThanOrEqual(16);
    expect(id1).toBe(id2);
  });

  it("ローカル動作設定（匿名統計オプトイン）のデフォルトONおよびON/OFF切替が永続化されること", () => {
    expect(getLocalSettings().anonymousStatsOptIn).toBe(true);
    saveLocalSettings({ anonymousStatsOptIn: false });
    expect(getLocalSettings().anonymousStatsOptIn).toBe(false);
    saveLocalSettings({ anonymousStatsOptIn: true });
    expect(getLocalSettings().anonymousStatsOptIn).toBe(true);
  });

  it("未同期セッションの抽出・同期済みマーク・クラウドマージが正しく動作すること", () => {
    const s1 = saveSession({
      totalScore: 80,
      subScores: { memory: 80, calculation: 80, typing: 80, reading: 80 },
      contextTag: "normal",
      feedbackType: "high",
      testMode: "comprehensive",
    });

    expect(getUnsyncedCurrentVersionSessions()).toHaveLength(1);
    markSessionsAsSynced([s1.id]);
    expect(getUnsyncedCurrentVersionSessions()).toHaveLength(0);

    // クラウドから新規レコード1件と既存重複1件をマージ
    const added = mergeCloudSessions([
      s1,
      {
        id: "22222222-2222-4222-8222-222222222222",
        createdAt: "2026-12-05T10:00:00.000Z",
        totalScore: 72,
        subScores: { memory: 70, calculation: 75, typing: 70, reading: 73 },
        contextTag: "normal",
        feedbackType: "medium",
        testMode: "comprehensive",
        testVersion: CURRENT_TEST_VERSION,
        synced: true,
      },
    ]);

    expect(added).toBe(1);
    expect(getAllSessions()).toHaveLength(2);
    expect(getUnsyncedCurrentVersionSessions()).toHaveLength(0);
  });
});
