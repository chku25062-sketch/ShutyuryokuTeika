import {
  SubTestScore,
  SubTestKey,
  FeedbackMessage,
  StabilityLevel,
  StabilityFeedback,
  AbilityBalanceSummary,
  SubjectiveEnergy,
  SubjectiveGapFeedback,
} from "@/types";

export interface PerformanceInput {
  totalQuestions: number;
  correctCount: number;
  averageTimeSec: number;
  targetTimeSec?: number; // デフォルト 2.0秒
  penaltyPerSec?: number; // 1秒超過あたりの速度スコア減点（デフォルト 25）
}

export const SUB_TEST_LABELS: Record<SubTestKey, string> = {
  memory: "短期暗記",
  calculation: "計算",
  typing: "タイピング",
  reading: "文章読解",
};

/**
 * 正答率と平均所要時間から、0〜100のパフォーマンス集中力スコアを算出する
 */
export function calculatePerformanceScore(input: PerformanceInput): number {
  const {
    totalQuestions,
    correctCount,
    averageTimeSec,
    targetTimeSec = 2.0,
    penaltyPerSec = 25,
  } = input;

  if (totalQuestions <= 0) return 0;

  // 正答率（0.0 〜 1.0）
  const accuracy = Math.max(0, Math.min(1.0, correctCount / totalQuestions));

  // 速度スコア（0 〜 100）
  const diffSec = averageTimeSec - targetTimeSec;
  const speedScore = Math.max(
    0,
    Math.min(100, Math.round(100 - Math.max(0, diffSec) * penaltyPerSec))
  );

  // 正確性と速度の統合（正答率が低いと早打ちでも大幅減点）
  const total = Math.round(Math.pow(accuracy, 1.8) * speedScore);

  return Math.max(0, Math.min(100, total));
}

/**
 * 文字列間のレーベンシュタイン距離を算出する（タイピング一致率評価用）
 */
export function calculateLevenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array<number>(n + 1).fill(0)
  );

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

/**
 * 文字列の一致率（0.0〜1.0）を算出する
 */
export function calculateTextAccuracy(expected: string, actual: string): number {
  if (expected.length === 0) return 0;
  const trimmedActual = actual.trim();
  if (trimmedActual.length === 0) return 0;

  const distance = calculateLevenshteinDistance(expected, trimmedActual);
  const maxLen = Math.max(expected.length, trimmedActual.length);
  return Math.max(0, Math.min(1, 1 - distance / maxLen));
}

/**
 * 短期暗記パートの1問あたり一致率（桁一致率 0.0〜1.0）を算出する
 */
export function calculateDigitAccuracy(expected: string, actual: string): number {
  if (expected.length === 0) return 0;
  if (expected === actual) return 1;
  return calculateTextAccuracy(expected, actual);
}

/**
 * タイピングパートのスコアを算出する（文字一致率 × 入力速度(文字/秒)）
 * スマホのフリック入力（目安 1.8〜2.5文字/秒）とPC入力の双方で適正レンジになる基準を設定
 */
export function calculateTypingScore(params: {
  totalChars: number;
  weightedAccuracy: number; // 0.0 〜 1.0
  totalTimeSec: number;
  backspaceCount?: number;
}): number {
  const { totalChars, weightedAccuracy, totalTimeSec, backspaceCount = 0 } = params;
  if (totalChars <= 0 || totalTimeSec <= 0) return 0;

  const charsPerSec = totalChars / totalTimeSec;
  // 2.0文字/秒（120CPM）以上で速度スコア満点100、0.4文字/秒以下で最低20点
  const speedRatio = Math.max(0, Math.min(1, (charsPerSec - 0.4) / 1.6));
  const speedScore = Math.round(20 + speedRatio * 80);

  // 過度な修正（バックスペース）は最大10%の軽微な正確性ペナルティ
  const correctionPenalty = Math.min(0.1, (backspaceCount / Math.max(1, totalChars)) * 0.25);
  const effectiveAccuracy = Math.max(0, Math.min(1, weightedAccuracy - correctionPenalty));

  const score = Math.round(Math.pow(effectiveAccuracy, 1.8) * speedScore);
  return Math.max(0, Math.min(100, score));
}

/**
 * 回答時間配列から平均・標準偏差・変動係数(CV)・安定度レベルを算出する
 * 異なるパート間（計算と読解など）の時間差を公平に評価するため、
 * 各問の回答時間をパートごとの平均で正規化した相対時間配列でも利用可能
 */
export function calculateTimeStability(responseTimesSec: number[]): {
  mean: number;
  sd: number;
  cv: number;
  level: StabilityLevel;
} {
  if (responseTimesSec.length === 0) {
    return { mean: 0, sd: 0, cv: 0, level: "stable" };
  }

  const n = responseTimesSec.length;
  const mean = responseTimesSec.reduce((sum, t) => sum + t, 0) / n;

  if (n === 1 || mean <= 0) {
    return {
      mean: Math.round(mean * 100) / 100,
      sd: 0,
      cv: 0,
      level: "stable",
    };
  }

  const variance =
    responseTimesSec.reduce((sum, t) => sum + Math.pow(t - mean, 2), 0) / n;
  const sd = Math.sqrt(variance);
  const cv = sd / mean;

  let level: StabilityLevel = "stable";
  if (cv >= 0.5) {
    level = "unstable";
  } else if (cv >= 0.25) {
    level = "moderate";
  }

  return {
    mean: Math.round(mean * 100) / 100,
    sd: Math.round(sd * 100) / 100,
    cv: Math.round(cv * 100) / 100,
    level,
  };
}

/**
 * パートごとの回答時間配列から、各パート内の平均で正規化した相対時間配列の変動係数(CV)を算出する
 * 計算(2秒)と読解(12秒)のような種別差による見かけのばらつきを除去し、純粋な集中ムラを評価する
 */
export function calculateNormalizedStability(partTimesList: number[][]): {
  avgResponseSec: number;
  responseTimeSd: number;
  responseTimeCv: number;
  stabilityLevel: StabilityLevel;
} {
  const allTimes = partTimesList.flat().filter((t) => t > 0);
  if (allTimes.length === 0) {
    return {
      avgResponseSec: 0,
      responseTimeSd: 0,
      responseTimeCv: 0,
      stabilityLevel: "stable",
    };
  }

  const overallStats = calculateTimeStability(allTimes);

  // 各パート内で平均1.0に正規化した相対時間を作成
  const normalizedRatios: number[] = [];
  for (const partTimes of partTimesList) {
    const valid = partTimes.filter((t) => t > 0);
    if (valid.length === 0) continue;
    const partMean = valid.reduce((s, v) => s + v, 0) / valid.length;
    if (partMean <= 0) continue;
    for (const t of valid) {
      normalizedRatios.push(t / partMean);
    }
  }

  const normalizedStats = calculateTimeStability(normalizedRatios);

  return {
    avgResponseSec: Math.round(overallStats.mean * 10) / 10,
    responseTimeSd: Math.round(overallStats.sd * 100) / 100,
    responseTimeCv: normalizedStats.cv,
    stabilityLevel: normalizedStats.level,
  };
}

/**
 * 安定度レベルの表示ラベルと解説を返す（絵文字不使用）
 */
export function getStabilityFeedback(level: StabilityLevel): StabilityFeedback {
  switch (level) {
    case "stable":
      return {
        level: "stable",
        label: "安定",
        description: "一定のペースで集中を維持して回答できています。",
      };
    case "moderate":
      return {
        level: "moderate",
        label: "ややムラあり",
        description: "一部の問題で迷いやペースの揺らぎが見られました。",
      };
    case "unstable":
      return {
        level: "unstable",
        label: "集中途切れ傾向",
        description: "回答時間に大きなばらつきがあります。思考が止まりやすい状態です。",
      };
  }
}

/**
 * 4つのサブテストスコアから総合集中力スコア（0〜100）を算出する
 */
export function calculateTotalScore(subScores: SubTestScore): number {
  const { memory, calculation, typing, reading } = subScores;
  const average = (memory + calculation + typing + reading) / 4;
  return Math.round(Math.max(0, Math.min(100, average)));
}

/**
 * 4能力のバランス（最も高い能力・低下している能力）を分析する
 */
export function analyzeAbilityBalance(subScores: SubTestScore): AbilityBalanceSummary {
  const entries = (Object.keys(subScores) as SubTestKey[]).map((key) => ({
    key,
    value: subScores[key],
  }));

  entries.sort((a, b) => b.value - a.value);
  const strongest = entries[0];
  const weakest = entries[entries.length - 1];
  const spread = strongest.value - weakest.value;

  let comment = "4つの能力がバランスよく発揮されています。";
  if (spread >= 20) {
    comment = `${SUB_TEST_LABELS[strongest.key]}は良好ですが、${SUB_TEST_LABELS[weakest.key]}にやや低下傾向が見られます。`;
  } else if (weakest.value < 50) {
    comment = `全体的に処理速度・正確性が低下しています。特に${SUB_TEST_LABELS[weakest.key]}の負荷が高い状態です。`;
  }

  return {
    strongest: strongest.key,
    weakest: weakest.key,
    spread,
    comment,
  };
}

/**
 * 集中力スコアからフィードバックメッセージを決定する（絵文字不使用）
 */
export function getFeedbackForScore(score: number): FeedbackMessage {
  if (score >= 75) {
    return {
      type: "high",
      title: "集中力十分",
      actionAdvice: "素早く正確に解答できています。重い課題や難関タスクを一気に進めましょう。",
    };
  } else if (score >= 50) {
    return {
      type: "medium",
      title: "標準コンディション",
      actionAdvice: "集中力は標準的です。無理のないペースで、通常の作業を進めましょう。",
    };
  } else {
    return {
      type: "low",
      title: "集中力低下中",
      actionAdvice: "回答に遅れやミスが目立っています。時間を浪費する前に、軽い作業に切り替えるか休憩を挟みましょう。",
    };
  }
}

/**
 * テスト開始前の主観的な元気度（1〜5）とテスト後の実測集中力スコア（0〜100）を比較し、
 * 「疲れている錯覚」「隠れ疲労」「体感一致」のギャップ判定を返す（絵文字不使用）
 */
export function evaluateSubjectiveGap(
  energy: SubjectiveEnergy,
  totalScore: number
): SubjectiveGapFeedback {
  const clampedScore = Math.max(0, Math.min(100, Math.round(totalScore)));

  if (
    (energy <= 2 && clampedScore >= 70) ||
    (energy === 3 && clampedScore >= 85)
  ) {
    return {
      type: "underestimated",
      badgeLabel: "体感より高い",
      title: "疲れている錯覚（思っているより集中できる）",
      advice:
        "思っているより集中力が高い状態です。休みすぎず、まず軽い作業から着手してみましょう。",
    };
  }

  if (
    (energy >= 4 && clampedScore < 60) ||
    (energy === 3 && clampedScore < 45)
  ) {
    return {
      type: "overestimated",
      badgeLabel: "隠れ疲労",
      title: "隠れ疲労（自覚より集中力が低下）",
      advice:
        "自覚しているより集中力が低下しています。重い課題に時間を浪費する前に、軽い作業へ切り替えるか休憩を挟みましょう。",
    };
  }

  return {
    type: "aligned",
    badgeLabel: "体感一致",
    title: "体感と実測が概ね一致",
    advice:
      "主観的な元気度と実測の集中力スコアが概ね一致しています。今の体感を目安に作業と休憩を組み立てられます。",
  };
}
