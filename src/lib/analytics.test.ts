import { describe, it, expect } from "vitest";
import {
  buildDashboardAnalytics,
  communityHoursToChartData,
  communityHeatmapToCells,
  communityEnergyToStats,
  buildCommunityComparisonInsight,
  CommunityStats,
} from "./analytics";
import { CURRENT_TEST_VERSION, TestSessionRecord } from "@/types";

function makeSession(
  overrides: Partial<TestSessionRecord> & { localIso: string }
): TestSessionRecord {
  const { localIso, ...rest } = overrides;
  return {
    id: crypto.randomUUID(),
    createdAt: new Date(localIso).toISOString(),
    totalScore: 80,
    subScores: { memory: 80, calculation: 80, typing: 80, reading: 80 },
    contextTag: "normal",
    feedbackType: "high",
    testMode: "comprehensive",
    testVersion: CURRENT_TEST_VERSION,
    synced: false,
    metrics: {
      accuracyRate: 90,
      avgResponseSec: 5.0,
      responseTimeSd: 1.0,
      responseTimeCv: 0.2,
      stabilityLevel: "stable",
    },
    ...rest,
  };
}

describe("1時間刻み・7×24ヒートマップ集計ロジック", () => {
  it("空配列の場合でも24時間×7曜日の168マス構造を安全に返すこと", () => {
    const res = buildDashboardAnalytics([], { modeFilter: "comprehensive" });
    expect(res.totalCount).toBe(0);
    expect(res.averageScore).toBeNull();
    expect(res.bestHour).toBeNull();
    expect(res.hourlyStats).toHaveLength(24);
    expect(res.daysOfWeek).toHaveLength(7);
    expect(res.heatmapCells).toHaveLength(168);
    expect(res.filledHeatmapCells).toBe(0);
    expect(res.trend).toHaveLength(0);
  });

  it("旧バージョン（v1.0や未設定）およびクイック計測（モードフィルタ時）を正確に除外すること", () => {
    const sessions: TestSessionRecord[] = [
      makeSession({
        localIso: "2026-12-01T09:00:00",
        totalScore: 40,
        testVersion: undefined,
      }),
      makeSession({
        localIso: "2026-12-01T12:00:00",
        totalScore: 50,
        testMode: "quick",
      }),
      makeSession({
        localIso: "2026-12-01T20:00:00",
        totalScore: 88,
        testMode: "comprehensive",
      }),
    ];

    const compOnly = buildDashboardAnalytics(sessions, {
      modeFilter: "comprehensive",
    });
    expect(compOnly.totalCount).toBe(1);
    expect(compOnly.averageScore).toBe(88);

    const allModes = buildDashboardAnalytics(sessions, { modeFilter: "all" });
    expect(allModes.totalCount).toBe(2);
    expect(allModes.averageScore).toBe(69);
  });

  it("1時間刻み・曜日×時刻ヒートマップとベスト時刻・要注意時刻を正しく集計すること", () => {
    const sessions: TestSessionRecord[] = [
      makeSession({
        localIso: "2026-12-01T09:10:00", // 火・9時
        totalScore: 90,
      }),
      makeSession({
        localIso: "2026-12-01T09:50:00", // 火・9時
        totalScore: 86,
      }),
      makeSession({
        localIso: "2026-12-02T23:30:00", // 水・23時
        totalScore: 52,
      }),
    ];

    const res = buildDashboardAnalytics(sessions, {
      modeFilter: "comprehensive",
    });
    expect(res.totalCount).toBe(3);
    expect(res.averageScore).toBe(76);
    expect(res.bestHour?.hour).toBe(9);
    expect(res.bestHour?.averageScore).toBe(88);
    expect(res.worstHour?.hour).toBe(23);
    expect(res.worstHour?.averageScore).toBe(52);
    expect(res.filledHeatmapCells).toBe(2);
    expect(res.insightMessage).toContain("9時台");
    expect(res.insightMessage).toContain("23時台");

    // ヒートマップの 火(2)・9時 セルを検証
    const tue9 = res.heatmapCells.find(
      (c) => c.dayIndex === 2 && c.hour === 9
    );
    expect(tue9?.count).toBe(2);
    expect(tue9?.averageScore).toBe(88);

    const wed23 = res.heatmapCells.find(
      (c) => c.dayIndex === 3 && c.hour === 23
    );
    expect(wed23?.count).toBe(1);
    expect(wed23?.averageScore).toBe(52);
  });

  it("みんなの傾向データを24時間グラフ・168マスヒートマップ・比較インサイトへ変換できること", () => {
    const community: CommunityStats = {
      totalSamples: 25,
      averageScore: 70,
      byHour: {
        "9": { count: 10, averageScore: 80 },
        "22": { count: 15, averageScore: 63 },
      },
      byDayHour: {
        "1_9": { count: 4, averageScore: 84 },
      },
      byDayOfWeek: { "1": { count: 10, averageScore: 72 } },
      byCategory: { university_student: { count: 18, averageScore: 71 } },
      byAgeGroup: { "20s": { count: 20, averageScore: 72 } },
    };

    const hours = communityHoursToChartData(community);
    expect(hours).toHaveLength(24);
    expect(hours[9].averageScore).toBe(80);
    expect(hours[10].averageScore).toBeNull();

    const cells = communityHeatmapToCells(community);
    expect(cells).toHaveLength(168);
    const mon9 = cells.find((c) => c.dayIndex === 1 && c.hour === 9);
    expect(mon9?.averageScore).toBe(84);
    expect(mon9?.count).toBe(4);

    const insight = buildCommunityComparisonInsight({
      myAverage: 82,
      community,
      categoryLabel: "大学生",
      categoryAverage: 71,
      ageGroupLabel: "20代",
      ageGroupAverage: 72,
    });
    expect(insight).toContain("+12点");
    expect(insight).toContain("大学生");
    expect(insight).toContain("20代");
  });

  it("5段階元気度別の平均スコアと主観ズレ集計（疲れている錯覚・隠れ疲労・体感一致）を正確に算出すること", () => {
    const sessions: TestSessionRecord[] = [
      makeSession({
        localIso: "2026-12-10T10:00:00",
        totalScore: 80,
        subjectiveEnergy: 2, // 疲れている錯覚
      }),
      makeSession({
        localIso: "2026-12-10T14:00:00",
        totalScore: 72,
        subjectiveEnergy: 2, // 疲れている錯覚
      }),
      makeSession({
        localIso: "2026-12-11T22:00:00",
        totalScore: 48,
        subjectiveEnergy: 4, // 隠れ疲労
      }),
      makeSession({
        localIso: "2026-12-12T09:00:00",
        totalScore: 86,
        subjectiveEnergy: 5, // 体感一致
      }),
      makeSession({
        localIso: "2026-12-12T15:00:00",
        totalScore: 75,
        subjectiveEnergy: undefined, // 未選択はスキップ
      }),
    ];

    const res = buildDashboardAnalytics(sessions, {
      modeFilter: "comprehensive",
    });
    expect(res.energyStats).toHaveLength(5);
    expect(res.energyStats[0].averageScore).toBeNull(); // level 1
    expect(res.energyStats[1].count).toBe(2); // level 2
    expect(res.energyStats[1].averageScore).toBe(76);
    expect(res.energyStats[3].count).toBe(1); // level 4
    expect(res.energyStats[3].averageScore).toBe(48);
    expect(res.energyStats[4].count).toBe(1); // level 5
    expect(res.energyStats[4].averageScore).toBe(86);

    expect(res.gapSummary.totalWithEnergy).toBe(4);
    expect(res.gapSummary.underestimatedCount).toBe(2);
    expect(res.gapSummary.overestimatedCount).toBe(1);
    expect(res.gapSummary.alignedCount).toBe(1);
    expect(res.gapSummary.insightMessage).toContain("76点");
    expect(res.gapSummary.insightMessage).toContain("48点");

    // 曜日×時刻 主観ズレヒートマップのセル判定も検証
    expect(res.gapHeatmapCells).toHaveLength(168);
    expect(res.filledGapHeatmapCells).toBe(4);
    const thu10 = res.gapHeatmapCells.find(
      (c) => c.dayIndex === 4 && c.hour === 10
    );
    expect(thu10?.dominantGap).toBe("underestimated");
    expect(thu10?.averageEnergy).toBe(2);
    const fri22 = res.gapHeatmapCells.find(
      (c) => c.dayIndex === 5 && c.hour === 22
    );
    expect(fri22?.dominantGap).toBe("overestimated");
  });

  it("みんなの元気度別集計を1〜5の配列形式へ変換できること", () => {
    const community: CommunityStats = {
      totalSamples: 10,
      averageScore: 70,
      byDayOfWeek: {},
      byCategory: {},
      byAgeGroup: {},
      byEnergy: {
        "2": { count: 4, averageScore: 68 },
        "5": { count: 6, averageScore: 82 },
      },
    };
    const stats = communityEnergyToStats(community);
    expect(stats).toHaveLength(5);
    expect(stats[0].count).toBe(0);
    expect(stats[0].averageScore).toBeNull();
    expect(stats[1].count).toBe(4);
    expect(stats[1].averageScore).toBe(68);
    expect(stats[4].count).toBe(6);
    expect(stats[4].averageScore).toBe(82);
  });
});
