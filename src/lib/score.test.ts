import { describe, it, expect } from "vitest";
import {
  calculateTotalScore,
  calculatePerformanceScore,
  calculateLevenshteinDistance,
  calculateTextAccuracy,
  calculateTypingScore,
  calculateTimeStability,
  calculateNormalizedStability,
  analyzeAbilityBalance,
  getFeedbackForScore,
  getStabilityFeedback,
  evaluateSubjectiveGap,
  analyzeFocusCurve,
  calculateStudyFocusScore,
  compareDeckProgress,
} from "./score";
import { TestSessionRecord } from "@/types";

describe("パフォーマンス集中力スコア算出ロジック（正答率×所要時間）", () => {
  it("基準時間以内で全問正解した場合、100点となること", () => {
    const score = calculatePerformanceScore({
      totalQuestions: 5,
      correctCount: 5,
      averageTimeSec: 1.8,
      targetTimeSec: 2.0,
    });
    expect(score).toBe(100);
  });

  it("全問正解でも回答に時間がかかった場合（平均4.0秒）、スコアが減衰すること", () => {
    const score = calculatePerformanceScore({
      totalQuestions: 5,
      correctCount: 5,
      averageTimeSec: 4.0,
      targetTimeSec: 2.0,
    });
    expect(score).toBe(50);
  });

  it("回答が高速でも正答率が低い場合、大幅減点されること", () => {
    const score = calculatePerformanceScore({
      totalQuestions: 5,
      correctCount: 2,
      averageTimeSec: 1.5,
      targetTimeSec: 2.0,
    });
    expect(score).toBeLessThan(30);
  });

  it("0問正解の場合は0点となること", () => {
    const score = calculatePerformanceScore({
      totalQuestions: 5,
      correctCount: 0,
      averageTimeSec: 1.5,
    });
    expect(score).toBe(0);
  });
});

describe("タイピング評価・編集距離ロジック", () => {
  it("完全一致の文字は距離0・一致率1.0になること", () => {
    expect(calculateLevenshteinDistance("あさのさんぽ", "あさのさんぽ")).toBe(0);
    expect(calculateTextAccuracy("あさのさんぽ", "あさのさんぽ")).toBe(1);
  });

  it("1文字誤りの場合、編集距離1で適切に一致率が下がること", () => {
    expect(calculateLevenshteinDistance("あさのさんぽ", "あさのたんぽ")).toBe(1);
    const acc = calculateTextAccuracy("あさのさんぽ", "あさのたんぽ");
    expect(acc).toBeCloseTo(5 / 6, 3);
  });

  it("十分な速度と正確さで高スコア、低速または低正確度で低スコアになること", () => {
    const high = calculateTypingScore({
      totalChars: 40,
      weightedAccuracy: 1.0,
      totalTimeSec: 18, // 2.2文字/秒
      backspaceCount: 0,
    });
    const low = calculateTypingScore({
      totalChars: 40,
      weightedAccuracy: 0.5,
      totalTimeSec: 40,
      backspaceCount: 10,
    });
    expect(high).toBe(100);
    expect(low).toBeLessThan(30);
  });
});

describe("回答時間ばらつき（標準偏差・CV・安定度）算出ロジック", () => {
  it("均一な回答時間ではCVが低くstableになること", () => {
    const res = calculateTimeStability([2.0, 2.1, 1.9, 2.0, 2.0]);
    expect(res.level).toBe("stable");
    expect(res.cv).toBeLessThan(0.1);
  });

  it("大きくばらついた回答時間ではunstableになること", () => {
    const res = calculateTimeStability([1.0, 1.2, 1.1, 8.5, 1.0]);
    expect(res.level).toBe("unstable");
    expect(res.cv).toBeGreaterThanOrEqual(0.5);
  });

  it("パートごとに基準時間が異なっても各パート内で一定なら正規化CVがstableになること", () => {
    // 計算パート: 約2秒、読解パート: 約12秒（どちらもパート内では完全に安定）
    const res = calculateNormalizedStability([
      [2.0, 2.1, 1.9],
      [12.0, 12.2, 11.8],
    ]);
    expect(res.stabilityLevel).toBe("stable");
    expect(res.responseTimeCv).toBeLessThan(0.1);
  });

  it("安定度フィードバックに絵文字を含まず適切なラベルを返すこと", () => {
    expect(getStabilityFeedback("stable").label).toBe("安定");
    expect(getStabilityFeedback("moderate").label).toBe("ややムラあり");
    expect(getStabilityFeedback("unstable").label).toBe("集中途切れ傾向");
  });
});

describe("4種総合スコアおよび能力バランス分析", () => {
  it("4種のサブスコアの平均値を四捨五入して正確に算出すること", () => {
    const scores = {
      memory: 80,
      calculation: 85,
      typing: 75,
      reading: 90,
    };
    expect(calculateTotalScore(scores)).toBe(83);
  });

  it("最高能力と最低能力の差が大きい場合、低下傾向のコメントを返すこと", () => {
    const summary = analyzeAbilityBalance({
      memory: 90,
      calculation: 85,
      typing: 80,
      reading: 55,
    });
    expect(summary.strongest).toBe("memory");
    expect(summary.weakest).toBe("reading");
    expect(summary.spread).toBe(35);
    expect(summary.comment).toContain("文章読解");
  });
});

describe("行動フィードバック判定ロジック", () => {
  it("75点以上でhighのフィードバックを返すこと", () => {
    const feedback = getFeedbackForScore(80);
    expect(feedback.type).toBe("high");
    expect(feedback.title).toBe("集中安定");
  });

  it("50点〜74点でmediumのフィードバックを返すこと", () => {
    const feedback = getFeedbackForScore(60);
    expect(feedback.type).toBe("medium");
  });

  it("49点以下でlowのフィードバックを返すこと", () => {
    const feedback = getFeedbackForScore(40);
    expect(feedback.type).toBe("low");
    expect(feedback.actionAdvice).toContain("一息");
  });
});

describe("集中カーブ分析・フリーズ検知・集中維持スコア・成長比較ロジック", () => {
  it("全問安定して正解した場合はsustained・フリーズ0・最大連続数=全問数となること", () => {
    const logs = [
      { index: 1, responseSec: 2.0, isCorrect: true },
      { index: 2, responseSec: 2.1, isCorrect: true },
      { index: 3, responseSec: 1.9, isCorrect: true },
      { index: 4, responseSec: 2.2, isCorrect: true },
      { index: 5, responseSec: 2.0, isCorrect: true },
      { index: 6, responseSec: 2.1, isCorrect: true },
    ];
    const curve = analyzeFocusCurve(logs);
    expect(curve.fadeStatus).toBe("sustained");
    expect(curve.freezeCount).toBe(0);
    expect(curve.maxStreak).toBe(6);
    expect(curve.fadeStartIndex).toBeNull();
  });

  it("中央値より大きく止まった問をフリーズ検知し、後半の失速とミスをdroppedと判定すること", () => {
    const logs = [
      { index: 1, responseSec: 2.0, isCorrect: true },
      { index: 2, responseSec: 2.1, isCorrect: true },
      { index: 3, responseSec: 1.9, isCorrect: true },
      { index: 4, responseSec: 2.0, isCorrect: true },
      { index: 5, responseSec: 6.5, isCorrect: false }, // フリーズ＆ミス
      { index: 6, responseSec: 3.8, isCorrect: false },
    ];
    const curve = analyzeFocusCurve(logs);
    expect(curve.freezeIndices).toContain(5);
    expect(curve.freezeCount).toBe(1);
    expect(curve.fadeStatus).toBe("dropped");
    expect(curve.fadeStartIndex).toBe(5);
    expect(curve.maxStreak).toBe(4);
  });

  it("問題種別に依存しない集中維持スコアが正確性・安定度・後半維持を正しく反映すること", () => {
    const high = calculateStudyFocusScore({
      accuracyRate: 100,
      responseTimeCv: 0.12,
      freezeCount: 0,
      totalQuestions: 12,
      fadeStatus: "sustained",
    });
    const low = calculateStudyFocusScore({
      accuracyRate: 50,
      responseTimeCv: 0.65,
      freezeCount: 3,
      totalQuestions: 12,
      fadeStatus: "dropped",
    });
    expect(high).toBe(100);
    expect(low).toBeLessThan(50);
  });

  it("同一パックの前回記録と比べ、解答スピード短縮と自己ベスト更新を正確に算出すること", () => {
    const prev: TestSessionRecord = {
      id: "11111111-1111-4111-8111-111111111111",
      createdAt: "2026-12-20T10:00:00.000Z",
      totalScore: 76,
      subScores: { memory: 76, calculation: 76, typing: 76, reading: 76 },
      contextTag: "normal",
      feedbackType: "high",
      testMode: "study",
      testVersion: "2.0",
      deckId: "builtin-math-sustain",
      metrics: {
        accuracyRate: 75,
        avgResponseSec: 4.2,
        responseTimeSd: 1.0,
        responseTimeCv: 0.24,
        stabilityLevel: "stable",
      },
      focusCurve: {
        firstHalfAvgSec: 3.8,
        secondHalfAvgSec: 4.6,
        firstHalfAccuracy: 83,
        secondHalfAccuracy: 67,
        medianSec: 4.0,
        maxStreak: 5,
        freezeCount: 2,
        freezeIndices: [8, 11],
        fadeStatus: "dropped",
        fadeStartIndex: 8,
        observationComment: "",
      },
    };

    const progress = compareDeckProgress(
      { avgResponseSec: 2.9, accuracyRate: 92, maxStreak: 10, freezeCount: 0 },
      [prev]
    );
    expect(progress.attemptCount).toBe(2);
    expect(progress.avgSecDelta).toBe(-1.3);
    expect(progress.isFastestSpeed).toBe(true);
    expect(progress.accuracyDelta).toBe(17);
    expect(progress.maxStreakDelta).toBe(5);
    expect(progress.isBestStreak).toBe(true);
    expect(progress.freezeDelta).toBe(-2);
  });
});

describe("主観（5段階元気度）vs 客観（実測スコア）ギャップ判定ロジック", () => {
  it("元気度1〜2で実測70点以上、または元気度3で実測85点以上なら疲れている錯覚（underestimated）を返すこと", () => {
    expect(evaluateSubjectiveGap(1, 70).type).toBe("underestimated");
    expect(evaluateSubjectiveGap(2, 82).type).toBe("underestimated");
    expect(evaluateSubjectiveGap(3, 85).type).toBe("underestimated");
    expect(evaluateSubjectiveGap(2, 70).badgeLabel).toBe("体感より高い");
  });

  it("元気度4〜5で実測60点未満、または元気度3で実測45点未満なら隠れ疲労（overestimated）を返すこと", () => {
    expect(evaluateSubjectiveGap(4, 59).type).toBe("overestimated");
    expect(evaluateSubjectiveGap(5, 40).type).toBe("overestimated");
    expect(evaluateSubjectiveGap(3, 44).type).toBe("overestimated");
    expect(evaluateSubjectiveGap(5, 50).badgeLabel).toBe("隠れ疲労");
  });

  it("境界値を含め主観と実測が整合する範囲では体感一致（aligned）を返すこと", () => {
    expect(evaluateSubjectiveGap(2, 69).type).toBe("aligned");
    expect(evaluateSubjectiveGap(3, 45).type).toBe("aligned");
    expect(evaluateSubjectiveGap(3, 84).type).toBe("aligned");
    expect(evaluateSubjectiveGap(4, 60).type).toBe("aligned");
    expect(evaluateSubjectiveGap(5, 92).type).toBe("aligned");
    expect(evaluateSubjectiveGap(1, 35).type).toBe("aligned");
  });
});
