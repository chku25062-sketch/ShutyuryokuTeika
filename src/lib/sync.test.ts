import { describe, it, expect } from "vitest";
import { buildTelemetryPayload } from "./sync";
import { CURRENT_TEST_VERSION, TestSessionRecord } from "@/types";

describe("匿名統計ペイロード構築ロジック", () => {
  it("現行バージョンのみ抽出し、個人情報を含まず時刻・曜日・スコアのみを整形すること", () => {
    const anonId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const sessions: TestSessionRecord[] = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        createdAt: "2026-12-06T09:30:00.000Z",
        totalScore: 84,
        subScores: { memory: 80, calculation: 90, typing: 82, reading: 84 },
        contextTag: "normal",
        subjectiveEnergy: 2,
        userCategory: "university_student",
        feedbackType: "high",
        testMode: "comprehensive",
        testVersion: CURRENT_TEST_VERSION,
        synced: false,
        durationSec: 155,
        metrics: {
          accuracyRate: 90,
          avgResponseSec: 6.2,
          responseTimeSd: 2.1,
          responseTimeCv: 0.21,
          stabilityLevel: "stable",
        },
      },
      {
        // 旧バージョン（除外されるべき）
        id: "22222222-2222-4222-8222-222222222222",
        createdAt: "2026-11-27T09:30:00.000Z",
        totalScore: 95,
        subScores: { memory: 95, calculation: 95, typing: 95, reading: 95 },
        contextTag: "normal",
        feedbackType: "high",
        testVersion: "1.0",
      },
    ];

    const payload = buildTelemetryPayload(sessions, anonId);
    expect(payload).toHaveLength(1);
    expect(payload[0].sessionId).toBe("11111111-1111-4111-8111-111111111111");
    expect(payload[0].anonymousClientId).toBe(anonId);
    expect(payload[0].testVersion).toBe(CURRENT_TEST_VERSION);
    expect(payload[0].userCategory).toBe("university_student");
    expect(payload[0].subjectiveEnergy).toBe(2);
    expect(payload[0].stabilityLevel).toBe("stable");
    expect(payload[0].hourOfDay).toBeGreaterThanOrEqual(0);
    expect(payload[0].hourOfDay).toBeLessThanOrEqual(23);
    expect(payload[0].dayOfWeek).toBeGreaterThanOrEqual(0);
    expect(payload[0].dayOfWeek).toBeLessThanOrEqual(6);
    // 表示名・メール等の個人特定キーが含まれないこと
    expect("displayName" in payload[0]).toBe(false);
    expect("email" in payload[0]).toBe(false);
  });
});
