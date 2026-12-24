import {
  SubTestScore,
  SubTestKey,
  FeedbackMessage,
  StabilityLevel,
  StabilityFeedback,
  AbilityBalanceSummary,
  SubjectiveEnergy,
  SubjectiveGapFeedback,
  QuestionLog,
  FocusCurveSummary,
  FadeStatus,
  TestSessionRecord,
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
 * 集中力スコアから客観的な観察フィードバックを決定する（効率化説教を排し、向き合い方の状態を伝える・絵文字不使用）
 */
export function getFeedbackForScore(score: number): FeedbackMessage {
  if (score >= 75) {
    return {
      type: "high",
      title: "集中安定",
      actionAdvice:
        "最後までペースと正確性を保って向き合い切れています。今の集中の保ち方をそのまま維持できています。",
    };
  } else if (score >= 50) {
    return {
      type: "medium",
      title: "やや揺らぎあり",
      actionAdvice:
        "一部でペースの揺らぎやミスが見られました。どの問で意識が逸れたかを振り返ると崩れ方の癖が見えてきます。",
    };
  } else {
    return {
      type: "low",
      title: "集中途切れ傾向",
      actionAdvice:
        "回答の止まりや単純ミスが増えています。無理に詰め込む前に、一息入れてからもう一度同じ範囲で変化を確かめてみましょう。",
    };
  }
}

/**
 * 配列の中央値を算出する
 */
function calculateMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

/**
 * 1演習内の問ごとの回答ログから、集中カーブ・フリーズ（意識飛び）検知・前半vs後半の失速・最大ノーミス連続数を分析する
 */
export function analyzeFocusCurve(logs: QuestionLog[]): FocusCurveSummary {
  if (logs.length === 0) {
    return {
      firstHalfAvgSec: 0,
      secondHalfAvgSec: 0,
      firstHalfAccuracy: 0,
      secondHalfAccuracy: 0,
      medianSec: 0,
      maxStreak: 0,
      freezeCount: 0,
      freezeIndices: [],
      fadeStatus: "sustained",
      fadeStartIndex: null,
      observationComment: "回答ログがありません。",
    };
  }

  const times = logs.map((l) => Math.max(0.1, Math.min(120, l.responseSec)));
  const medianSec = Math.round(calculateMedian(times) * 10) / 10;

  // 最大ノーミス連続数
  let maxStreak = 0;
  let currentStreak = 0;
  for (const log of logs) {
    if (log.isCorrect) {
      currentStreak++;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    } else {
      currentStreak = 0;
    }
  }

  // フリーズ（意識飛び）検知：問数3問以上で、中央値の1.8倍以上 かつ 中央値+2.0秒以上 かつ 3.5秒以上
  const freezeIndices: number[] = [];
  if (logs.length >= 3) {
    const threshold = Math.max(medianSec * 1.8, medianSec + 2.0, 3.5);
    for (const log of logs) {
      if (log.responseSec >= threshold) {
        freezeIndices.push(log.index);
      }
    }
  }
  const freezeSet = new Set(freezeIndices);

  // 前半・後半分割
  const splitIdx = Math.max(1, Math.floor(logs.length / 2));
  const firstHalf = logs.slice(0, splitIdx);
  const secondHalf = logs.slice(splitIdx);

  const avg = (arr: QuestionLog[]) =>
    arr.length === 0
      ? 0
      : Math.round(
          (arr.reduce((sum, l) => sum + l.responseSec, 0) / arr.length) * 10
        ) / 10;

  const acc = (arr: QuestionLog[]) =>
    arr.length === 0
      ? 0
      : Math.round(
          (arr.filter((l) => l.isCorrect).length / arr.length) * 100
        );

  const firstHalfAvgSec = avg(firstHalf);
  const secondHalfAvgSec = secondHalf.length > 0 ? avg(secondHalf) : firstHalfAvgSec;
  const firstHalfAccuracy = acc(firstHalf);
  const secondHalfAccuracy =
    secondHalf.length > 0 ? acc(secondHalf) : firstHalfAccuracy;

  const secondHalfHasIssue = secondHalf.some(
    (l) => !l.isCorrect || freezeSet.has(l.index)
  );

  let fadeStatus: FadeStatus = "sustained";
  if (logs.length >= 4) {
    if (
      secondHalfAccuracy <= firstHalfAccuracy - 15 ||
      (firstHalfAvgSec > 0 &&
        secondHalfAvgSec >= firstHalfAvgSec * 1.35 &&
        secondHalfHasIssue)
    ) {
      fadeStatus = "dropped";
    } else if (
      (firstHalfAvgSec > 0 && secondHalfAvgSec >= firstHalfAvgSec * 1.2) ||
      freezeIndices.length >= 2
    ) {
      fadeStatus = "slowing";
    }
  } else if (freezeIndices.length >= 2) {
    fadeStatus = "slowing";
  }

  // 最初に崩れた問番号（後半の最初のミス/フリーズを優先、なければ全体の最初のミス/フリーズ）
  const firstSecondHalfIssue = secondHalf.find(
    (l) => !l.isCorrect || freezeSet.has(l.index)
  );
  const firstAnyIssue = logs.find(
    (l) => !l.isCorrect || freezeSet.has(l.index)
  );
  const fadeStartIndex =
    fadeStatus === "dropped" && firstSecondHalfIssue
      ? firstSecondHalfIssue.index
      : firstAnyIssue
      ? firstAnyIssue.index
      : null;

  // 客観的な観察コメント生成
  const totalCorrect = logs.filter((l) => l.isCorrect).length;
  let observationComment: string;
  if (totalCorrect === logs.length && freezeIndices.length === 0) {
    observationComment = `全${logs.length}問をノーミス・フリーズなしで向き合い切れました（平均 ${avg(logs)}秒/問）。`;
  } else if (fadeStatus === "dropped") {
    observationComment = `前半（平均${firstHalfAvgSec}秒・正答率${firstHalfAccuracy}%）から、後半（平均${secondHalfAvgSec}秒・正答率${secondHalfAccuracy}%）にかけて集中低下が見られました${fadeStartIndex ? `（問${fadeStartIndex}付近から崩れ始め）` : ""}。`;
  } else if (freezeIndices.length > 0) {
    observationComment = `問${freezeIndices.join("・")}で一時的なフリーズ（意識の止まり）を検知しました。最大ノーミス連続数は${maxStreak}問です。`;
  } else if (fadeStatus === "slowing") {
    observationComment = `後半にかけて回答ペースがやや減速しています（前半 ${firstHalfAvgSec}秒 → 後半 ${secondHalfAvgSec}秒）。最大ノーミス連続数は${maxStreak}問です。`;
  } else {
    observationComment = `前半と後半でペースを大きく崩さず取り組めました（最大ノーミス連続 ${maxStreak}問）。`;
  }

  return {
    firstHalfAvgSec,
    secondHalfAvgSec,
    firstHalfAccuracy,
    secondHalfAccuracy,
    medianSec,
    maxStreak,
    freezeCount: freezeIndices.length,
    freezeIndices,
    fadeStatus,
    fadeStartIndex,
    observationComment,
  };
}

/**
 * 問題種別・難易度に依存しない「集中維持スコア（0〜100）」を算出する（案A）
 * 正確性（60%）＋ ペース安定度・フリーズ少なさ（25%）＋ 後半維持（15%）
 */
export function calculateStudyFocusScore(params: {
  accuracyRate: number; // 0〜100
  responseTimeCv: number;
  freezeCount: number;
  totalQuestions: number;
  fadeStatus: FadeStatus;
}): number {
  const {
    accuracyRate,
    responseTimeCv,
    freezeCount,
    totalQuestions,
    fadeStatus,
  } = params;

  const accuracyPart = Math.max(0, Math.min(100, accuracyRate)) * 0.6;

  // CVが0.15以下なら満点、0.80以上で0点に近づく線形マッピング＋フリーズ1回あたり減点
  const cvNormalized = Math.max(0, Math.min(1, 1 - (responseTimeCv - 0.15) / 0.65));
  const freezePenalty =
    totalQuestions > 0 ? Math.min(0.6, (freezeCount / totalQuestions) * 1.5) : 0;
  const stabilityPart = Math.max(0, cvNormalized - freezePenalty) * 25;

  const sustainPart =
    fadeStatus === "sustained" ? 15 : fadeStatus === "slowing" ? 9 : 3;

  return Math.max(0, Math.min(100, Math.round(accuracyPart + stabilityPart + sustainPart)));
}

export interface DeckProgressComparison {
  attemptCount: number; // 今回を含めた累計回数
  previousAvgSec: number | null;
  avgSecDelta: number | null; // マイナスほどスピードアップ
  isFastestSpeed: boolean;
  previousAccuracy: number | null;
  accuracyDelta: number | null;
  previousMaxStreak: number | null;
  maxStreakDelta: number | null;
  isBestStreak: boolean;
  previousFreezeCount: number | null;
  freezeDelta: number | null;
}

/**
 * 同一パック（deckId）の過去記録と今回の記録を比較し、解答スピード・正確性・連続正解・フリーズの成長を算出する
 */
export function compareDeckProgress(
  current: {
    avgResponseSec: number;
    accuracyRate: number;
    maxStreak: number;
    freezeCount: number;
  },
  previousSessions: TestSessionRecord[]
): DeckProgressComparison {
  if (previousSessions.length === 0) {
    return {
      attemptCount: 1,
      previousAvgSec: null,
      avgSecDelta: null,
      isFastestSpeed: false,
      previousAccuracy: null,
      accuracyDelta: null,
      previousMaxStreak: null,
      maxStreakDelta: null,
      isBestStreak: false,
      previousFreezeCount: null,
      freezeDelta: null,
    };
  }

  // 新しい順を想定して最新1件を前回とする
  const sorted = [...previousSessions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const prev = sorted[0];

  const previousAvgSec = prev.metrics?.avgResponseSec ?? null;
  const avgSecDelta =
    previousAvgSec !== null
      ? Math.round((current.avgResponseSec - previousAvgSec) * 10) / 10
      : null;

  const pastSpeeds = sorted
    .map((s) => s.metrics?.avgResponseSec)
    .filter((v): v is number => typeof v === "number" && v > 0);
  const bestPastSpeed = pastSpeeds.length > 0 ? Math.min(...pastSpeeds) : null;
  // 正答率60%以上で過去最速を上回った場合のみ「最速スピード更新」と認定（当てずっぽう早押し除外）
  const isFastestSpeed =
    bestPastSpeed !== null &&
    current.accuracyRate >= 60 &&
    current.avgResponseSec < bestPastSpeed;

  const previousAccuracy = prev.metrics?.accuracyRate ?? null;
  const accuracyDelta =
    previousAccuracy !== null ? current.accuracyRate - previousAccuracy : null;

  const previousMaxStreak = prev.focusCurve?.maxStreak ?? null;
  const maxStreakDelta =
    previousMaxStreak !== null ? current.maxStreak - previousMaxStreak : null;

  const pastStreaks = sorted
    .map((s) => s.focusCurve?.maxStreak)
    .filter((v): v is number => typeof v === "number");
  const bestPastStreak = pastStreaks.length > 0 ? Math.max(...pastStreaks) : null;
  const isBestStreak =
    bestPastStreak !== null && current.maxStreak > bestPastStreak;

  const previousFreezeCount = prev.focusCurve?.freezeCount ?? null;
  const freezeDelta =
    previousFreezeCount !== null
      ? current.freezeCount - previousFreezeCount
      : null;

  return {
    attemptCount: sorted.length + 1,
    previousAvgSec,
    avgSecDelta,
    isFastestSpeed,
    previousAccuracy,
    accuracyDelta,
    previousMaxStreak,
    maxStreakDelta,
    isBestStreak,
    previousFreezeCount,
    freezeDelta,
  };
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
