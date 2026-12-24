import {
  SubTestKey,
  SubTestScore,
  TestSessionRecord,
  StabilityLevel,
  SubjectiveEnergy,
  SUBJECTIVE_ENERGY_LEVELS,
  SUBJECTIVE_ENERGY_LABELS,
  LapseReason,
  LAPSE_REASON_LABELS,
} from "@/types";
import { isCurrentVersionSession } from "@/lib/storage";
import { evaluateSubjectiveGap } from "@/lib/score";

export interface HourStat {
  hour: number; // 0〜23
  label: string; // 例: "21時"
  count: number;
  averageScore: number | null;
  minScore: number | null;
  maxScore: number | null;
}

export interface DayOfWeekStat {
  dayIndex: number; // 0: 日 〜 6: 土（表示は月〜日順）
  label: string;
  count: number;
  averageScore: number | null;
}

export interface HeatmapCell {
  dayIndex: number; // 0: 日 〜 6: 土
  dayLabel: string;
  hour: number; // 0〜23
  count: number;
  averageScore: number | null;
}

export type DominantGapKind =
  | "underestimated"
  | "overestimated"
  | "aligned"
  | "mixed";

export interface GapHeatmapCell {
  dayIndex: number; // 0: 日 〜 6: 土
  dayLabel: string;
  hour: number; // 0〜23
  count: number;
  averageScore: number | null;
  averageEnergy: number | null;
  underestimatedCount: number;
  overestimatedCount: number;
  alignedCount: number;
  dominantGap: DominantGapKind | null;
}

export interface TrendPoint {
  id: string;
  label: string;
  fullDateLabel: string;
  score: number;
  testMode: "quick" | "comprehensive" | "study";
}

export interface LapseReasonStat {
  reason: LapseReason;
  label: string;
  count: number;
}

export interface EnergyLevelStat {
  level: SubjectiveEnergy;
  label: string;
  count: number;
  averageScore: number | null;
}

export interface SubjectiveGapSummary {
  totalWithEnergy: number;
  underestimatedCount: number;
  overestimatedCount: number;
  alignedCount: number;
  insightMessage: string;
}

export interface DashboardAnalytics {
  totalCount: number;
  averageScore: number | null;
  latestDelta: number | null;
  averageCv: number | null;
  dominantStability: StabilityLevel | null;
  hourlyStats: HourStat[];
  daysOfWeek: DayOfWeekStat[];
  heatmapCells: HeatmapCell[];
  filledHeatmapCells: number;
  gapHeatmapCells: GapHeatmapCell[];
  filledGapHeatmapCells: number;
  trend: TrendPoint[];
  subScoreAverages: SubTestScore | null;
  bestHour: HourStat | null;
  worstHour: HourStat | null;
  insightMessage: string;
  energyStats: EnergyLevelStat[];
  gapSummary: SubjectiveGapSummary;
  lapseReasonStats: LapseReasonStat[];
}

// 月曜始まりで並べる（1:月, 2:火, 3:水, 4:木, 5:金, 6:土, 0:日）
export const DAY_ORDER: readonly { dayIndex: number; label: string }[] = [
  { dayIndex: 1, label: "月" },
  { dayIndex: 2, label: "火" },
  { dayIndex: 3, label: "水" },
  { dayIndex: 4, label: "木" },
  { dayIndex: 5, label: "金" },
  { dayIndex: 6, label: "土" },
  { dayIndex: 0, label: "日" },
];

export const HOURS_24: readonly number[] = Array.from(
  { length: 24 },
  (_, i) => i
);

export interface CommunityBucket {
  count: number;
  averageScore: number;
}

export interface CommunityStats {
  totalSamples: number;
  averageScore: number | null;
  byHour?: Record<string, CommunityBucket>;
  byDayHour?: Record<string, CommunityBucket>;
  byDayOfWeek: Record<string, CommunityBucket>;
  byCategory: Record<string, CommunityBucket>;
  byAgeGroup: Record<string, CommunityBucket>;
  byEnergy?: Record<string, CommunityBucket>;
}

/**
 * みんなの傾向（CommunityStats）を元気度（1〜5）別集計リストへ変換する
 */
export function communityEnergyToStats(
  stats: CommunityStats
): EnergyLevelStat[] {
  const byEnergy = stats.byEnergy ?? {};
  return SUBJECTIVE_ENERGY_LEVELS.map((level) => {
    const bucket = byEnergy[String(level)];
    return {
      level,
      label: SUBJECTIVE_ENERGY_LABELS[level],
      count: bucket?.count ?? 0,
      averageScore: bucket ? bucket.averageScore : null,
    };
  });
}

/**
 * みんなの傾向（CommunityStats）を24時間棒グラフ形式へ変換する
 */
export function communityHoursToChartData(stats: CommunityStats): HourStat[] {
  const byHour = stats.byHour ?? {};
  return HOURS_24.map((hour) => {
    const bucket = byHour[String(hour)];
    return {
      hour,
      label: `${hour}時`,
      count: bucket?.count ?? 0,
      averageScore: bucket ? bucket.averageScore : null,
      minScore: null,
      maxScore: null,
    };
  });
}

/**
 * みんなの傾向（CommunityStats）を7曜日×24時間（168マス）ヒートマップ形式へ変換する
 */
export function communityHeatmapToCells(stats: CommunityStats): HeatmapCell[] {
  const byDayHour = stats.byDayHour ?? {};
  const cells: HeatmapCell[] = [];
  for (const hour of HOURS_24) {
    for (const day of DAY_ORDER) {
      const key = `${day.dayIndex}_${hour}`;
      const bucket = byDayHour[key];
      cells.push({
        dayIndex: day.dayIndex,
        dayLabel: day.label,
        hour,
        count: bucket?.count ?? 0,
        averageScore: bucket ? bucket.averageScore : null,
      });
    }
  }
  return cells;
}

/**
 * みんなの傾向（CommunityStats）を曜日別チャート形式へ変換する
 */
export function communityDaysToChartData(
  stats: CommunityStats
): DayOfWeekStat[] {
  return DAY_ORDER.map((d) => {
    const bucket = stats.byDayOfWeek[String(d.dayIndex)];
    return {
      dayIndex: d.dayIndex,
      label: d.label,
      count: bucket?.count ?? 0,
      averageScore: bucket ? bucket.averageScore : null,
    };
  });
}

/**
 * 自分の平均スコアとみんなの傾向の比較インサイトを生成する（絵文字不使用）
 */
export function buildCommunityComparisonInsight(params: {
  myAverage: number | null;
  community: CommunityStats | null;
  categoryLabel?: string;
  categoryAverage?: number | null;
  ageGroupLabel?: string;
  ageGroupAverage?: number | null;
}): string {
  const {
    myAverage,
    community,
    categoryLabel,
    categoryAverage,
    ageGroupLabel,
    ageGroupAverage,
  } = params;

  if (
    !community ||
    community.totalSamples === 0 ||
    community.averageScore === null
  ) {
    return "みんなの統計データがまだ蓄積されていません。計測データが同期されると、全体の時刻別傾向や同属性・同年代との比較が表示されます。";
  }

  const parts: string[] = [
    `全体の平均集中力スコアは${community.averageScore}点（計${community.totalSamples}件の計測）です。`,
  ];

  if (myAverage !== null) {
    const diff = myAverage - community.averageScore;
    if (diff >= 5) {
      parts.push(
        `あなたの平均（${myAverage}点）は全体平均より+${diff}点高い水準です。`
      );
    } else if (diff <= -5) {
      parts.push(
        `あなたの平均（${myAverage}点）は全体平均より${diff}点低めです。スコアが落ちやすい時刻を避けて重い課題を配置すると効率が上がります。`
      );
    } else {
      parts.push(`あなたの平均（${myAverage}点）は全体平均とほぼ同水準です。`);
    }
  }

  if (categoryLabel && typeof categoryAverage === "number") {
    parts.push(`${categoryLabel}の平均は${categoryAverage}点です。`);
  }
  if (ageGroupLabel && typeof ageGroupAverage === "number") {
    parts.push(`${ageGroupLabel}の平均は${ageGroupAverage}点です。`);
  }

  return parts.join(" ");
}

function roundAvg(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round(sum / values.length);
}

export interface AnalyticsFilterOptions {
  modeFilter: "comprehensive" | "study" | "all";
  maxTrendPoints?: number;
}

/**
 * セッション履歴からダッシュボード用の統計データを1時間刻み（0〜23時）で集計する
 * 現行バージョン（v2.0）のみを対象とし、旧バージョンの混入を防ぐ
 */
export function buildDashboardAnalytics(
  allSessions: TestSessionRecord[],
  options: AnalyticsFilterOptions = {
    modeFilter: "comprehensive",
    maxTrendPoints: 14,
  }
): DashboardAnalytics {
  const { modeFilter, maxTrendPoints = 14 } = options;

  const targetSessions = allSessions
    .filter(isCurrentVersionSession)
    .filter((s) =>
      modeFilter === "comprehensive"
        ? s.testMode === "comprehensive"
        : modeFilter === "study"
        ? s.testMode === "study"
        : true
    );

  const chronological = [...targetSessions].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  // 24時間バケット（0〜23）
  const hourBuckets: Record<number, number[]> = {};
  for (const h of HOURS_24) hourBuckets[h] = [];

  // 曜日バケット（0〜6）
  const dayBuckets: Record<number, number[]> = {
    0: [],
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
  };

  // 曜日×時刻2次元バケット（"day_hour"）
  const dayHourBuckets: Record<string, number[]> = {};
  const dayHourGapBuckets: Record<
    string,
    {
      scores: number[];
      energies: number[];
      underestimatedCount: number;
      overestimatedCount: number;
      alignedCount: number;
    }
  > = {};

  // 元気度（1〜5）バケットと主観ギャップ集計
  const energyBuckets: Record<SubjectiveEnergy, number[]> = {
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
  };
  let underestimatedCount = 0;
  let overestimatedCount = 0;
  let alignedCount = 0;

  const lapseCounts: Partial<Record<LapseReason, number>> = {};

  for (const session of chronological) {
    const dt = new Date(session.createdAt);
    const hour = dt.getHours();
    const day = dt.getDay();

    hourBuckets[hour].push(session.totalScore);
    dayBuckets[day].push(session.totalScore);

    const key = `${day}_${hour}`;
    if (!dayHourBuckets[key]) dayHourBuckets[key] = [];
    dayHourBuckets[key].push(session.totalScore);

    if (session.subjectiveEnergy !== undefined) {
      energyBuckets[session.subjectiveEnergy].push(session.totalScore);
      const gap = evaluateSubjectiveGap(
        session.subjectiveEnergy,
        session.totalScore
      );
      if (gap.type === "underestimated") underestimatedCount++;
      else if (gap.type === "overestimated") overestimatedCount++;
      else alignedCount++;

      if (!dayHourGapBuckets[key]) {
        dayHourGapBuckets[key] = {
          scores: [],
          energies: [],
          underestimatedCount: 0,
          overestimatedCount: 0,
          alignedCount: 0,
        };
      }
      dayHourGapBuckets[key].scores.push(session.totalScore);
      dayHourGapBuckets[key].energies.push(session.subjectiveEnergy);
      if (gap.type === "underestimated") {
        dayHourGapBuckets[key].underestimatedCount++;
      } else if (gap.type === "overestimated") {
        dayHourGapBuckets[key].overestimatedCount++;
      } else {
        dayHourGapBuckets[key].alignedCount++;
      }
    }

    if (session.lapseReason) {
      lapseCounts[session.lapseReason] =
        (lapseCounts[session.lapseReason] ?? 0) + 1;
    }
  }

  const hourlyStats: HourStat[] = HOURS_24.map((hour) => {
    const scores = hourBuckets[hour];
    return {
      hour,
      label: `${hour}時`,
      count: scores.length,
      averageScore: roundAvg(scores),
      minScore: scores.length > 0 ? Math.min(...scores) : null,
      maxScore: scores.length > 0 ? Math.max(...scores) : null,
    };
  });

  const daysOfWeek: DayOfWeekStat[] = DAY_ORDER.map((d) => {
    const scores = dayBuckets[d.dayIndex];
    return {
      dayIndex: d.dayIndex,
      label: d.label,
      count: scores.length,
      averageScore: roundAvg(scores),
    };
  });

  const heatmapCells: HeatmapCell[] = [];
  let filledHeatmapCells = 0;
  const gapHeatmapCells: GapHeatmapCell[] = [];
  let filledGapHeatmapCells = 0;

  for (const hour of HOURS_24) {
    for (const day of DAY_ORDER) {
      const dhKey = `${day.dayIndex}_${hour}`;
      const scores = dayHourBuckets[dhKey] ?? [];
      if (scores.length > 0) filledHeatmapCells++;
      heatmapCells.push({
        dayIndex: day.dayIndex,
        dayLabel: day.label,
        hour,
        count: scores.length,
        averageScore: roundAvg(scores),
      });

      const gb = dayHourGapBuckets[dhKey];
      if (!gb || gb.scores.length === 0) {
        gapHeatmapCells.push({
          dayIndex: day.dayIndex,
          dayLabel: day.label,
          hour,
          count: 0,
          averageScore: null,
          averageEnergy: null,
          underestimatedCount: 0,
          overestimatedCount: 0,
          alignedCount: 0,
          dominantGap: null,
        });
      } else {
        filledGapHeatmapCells++;
        const avgEnergy =
          Math.round(
            (gb.energies.reduce((s, v) => s + v, 0) / gb.energies.length) * 10
          ) / 10;
        let dominantGap: DominantGapKind = "aligned";
        if (
          gb.underestimatedCount > 0 &&
          gb.overestimatedCount > 0 &&
          gb.underestimatedCount === gb.overestimatedCount
        ) {
          dominantGap = "mixed";
        } else if (
          gb.underestimatedCount > gb.overestimatedCount &&
          gb.underestimatedCount >= gb.alignedCount
        ) {
          dominantGap = "underestimated";
        } else if (
          gb.overestimatedCount > gb.underestimatedCount &&
          gb.overestimatedCount >= gb.alignedCount
        ) {
          dominantGap = "overestimated";
        }
        gapHeatmapCells.push({
          dayIndex: day.dayIndex,
          dayLabel: day.label,
          hour,
          count: gb.scores.length,
          averageScore: roundAvg(gb.scores),
          averageEnergy: avgEnergy,
          underestimatedCount: gb.underestimatedCount,
          overestimatedCount: gb.overestimatedCount,
          alignedCount: gb.alignedCount,
          dominantGap,
        });
      }
    }
  }

  const recentSlice = chronological.slice(-maxTrendPoints);
  const trend: TrendPoint[] = recentSlice.map((s) => {
    const dt = new Date(s.createdAt);
    const m = dt.getMonth() + 1;
    const d = dt.getDate();
    const hh = String(dt.getHours()).padStart(2, "0");
    const mm = String(dt.getMinutes()).padStart(2, "0");
    return {
      id: s.id,
      label: `${m}/${d}`,
      fullDateLabel: `${m}/${d} ${hh}:${mm}`,
      score: s.totalScore,
      testMode:
        s.testMode === "comprehensive"
          ? "comprehensive"
          : s.testMode === "study"
          ? "study"
          : "quick",
    };
  });

  const allScores = chronological.map((s) => s.totalScore);
  const averageScore = roundAvg(allScores);

  const latestDelta =
    chronological.length >= 2
      ? chronological[chronological.length - 1].totalScore -
        chronological[chronological.length - 2].totalScore
      : null;

  const cvValues = chronological
    .map((s) => s.metrics?.responseTimeCv)
    .filter((v): v is number => typeof v === "number");
  const averageCv =
    cvValues.length > 0
      ? Math.round(
          (cvValues.reduce((sum, v) => sum + v, 0) / cvValues.length) * 100
        ) / 100
      : null;

  let dominantStability: StabilityLevel | null = null;
  if (averageCv !== null) {
    if (averageCv >= 0.5) dominantStability = "unstable";
    else if (averageCv >= 0.25) dominantStability = "moderate";
    else dominantStability = "stable";
  }

  const compSessions = chronological.filter(
    (s) => s.testMode === "comprehensive"
  );
  const subScoreSource =
    compSessions.length > 0 ? compSessions : chronological;
  let subScoreAverages: SubTestScore | null = null;
  if (subScoreSource.length > 0) {
    const keys: SubTestKey[] = ["memory", "calculation", "typing", "reading"];
    const computed: SubTestScore = {
      memory: 0,
      calculation: 0,
      typing: 0,
      reading: 0,
    };
    for (const k of keys) {
      computed[k] = roundAvg(subScoreSource.map((s) => s.subScores[k])) ?? 0;
    }
    subScoreAverages = computed;
  }

  // ベスト時刻・要注意時刻（1時間単位）
  const populatedHours = hourlyStats.filter(
    (h): h is HourStat & { averageScore: number } =>
      h.count > 0 && h.averageScore !== null
  );
  let bestHour: HourStat | null = null;
  let worstHour: HourStat | null = null;

  if (populatedHours.length > 0) {
    const sorted = [...populatedHours].sort(
      (a, b) => b.averageScore - a.averageScore || b.count - a.count
    );
    bestHour = sorted[0];
    if (sorted.length >= 2) {
      worstHour = sorted[sorted.length - 1];
    }
  }

  let insightMessage =
    "計測データを蓄積すると、あなたの集中しやすい時刻（ゴールデンタイム）や曜日×時刻のヒートマップ傾向が表示されます。";

  if (targetSessions.length > 0 && targetSessions.length < 3) {
    insightMessage = `現在${targetSessions.length}件の記録があります。異なる時刻であと${3 - targetSessions.length}回以上計測すると、集中しやすい時刻の比較精度が高まります。`;
  } else if (bestHour && bestHour.averageScore !== null) {
    if (
      worstHour &&
      worstHour.averageScore !== null &&
      bestHour.hour !== worstHour.hour
    ) {
      const gap = bestHour.averageScore - worstHour.averageScore;
      insightMessage = `最も集中力が高いのは「${bestHour.hour}時台（平均${bestHour.averageScore}点）」、崩れやすいのは「${worstHour.hour}時台（平均${worstHour.averageScore}点）」です（差${gap}点）。`;
    } else {
      insightMessage = `現在の記録は「${bestHour.hour}時台」に集中しています（平均${bestHour.averageScore}点）。別の時刻でも計測すると自分の波が比較できます。`;
    }
  }

  const energyStats: EnergyLevelStat[] = SUBJECTIVE_ENERGY_LEVELS.map(
    (level) => {
      const scores = energyBuckets[level];
      return {
        level,
        label: SUBJECTIVE_ENERGY_LABELS[level],
        count: scores.length,
        averageScore: roundAvg(scores),
      };
    }
  );

  const totalWithEnergy =
    underestimatedCount + overestimatedCount + alignedCount;
  let gapInsightMessage =
    "テスト開始前に5段階の元気度を選ぶと、主観と実測スコアのズレ傾向がここに蓄積されます。";

  if (totalWithEnergy > 0) {
    const lowEnergyHighScore = energyStats
      .filter(
        (e): e is EnergyLevelStat & { averageScore: number } =>
          e.level <= 2 && e.count > 0 && e.averageScore !== null && e.averageScore >= 70
      )
      .sort((a, b) => b.averageScore - a.averageScore)[0];

    const highEnergyLowScore = energyStats
      .filter(
        (e): e is EnergyLevelStat & { averageScore: number } =>
          e.level >= 4 && e.count > 0 && e.averageScore !== null && e.averageScore < 60
      )
      .sort((a, b) => a.averageScore - b.averageScore)[0];

    const remarks: string[] = [];
    if (lowEnergyHighScore) {
      remarks.push(
        `元気度 ${lowEnergyHighScore.level}（${lowEnergyHighScore.label}）と感じている時でも、平均すると実測 ${lowEnergyHighScore.averageScore}点出ています（休みすぎ注意）。`
      );
    }
    if (highEnergyLowScore) {
      remarks.push(
        `元気度 ${highEnergyLowScore.level}（${highEnergyLowScore.label}）と感じている時の実測平均は ${highEnergyLowScore.averageScore}点と低めです（隠れ疲労に注意）。`
      );
    }

    if (remarks.length > 0) {
      gapInsightMessage = remarks.join(" ");
    } else if (underestimatedCount > overestimatedCount && underestimatedCount > 0) {
      gapInsightMessage = `元気度記録済み ${totalWithEnergy}件のうち ${underestimatedCount}回で「疲れている錯覚」が見られました。疲れたと感じても意外と集中できているケースがあります。`;
    } else if (overestimatedCount > underestimatedCount && overestimatedCount > 0) {
      gapInsightMessage = `元気度記録済み ${totalWithEnergy}件のうち ${overestimatedCount}回で「隠れ疲労」が見られました。元気だと感じても早めの小休止が有効です。`;
    } else {
      gapInsightMessage = `元気度記録済み ${totalWithEnergy}件のうち ${alignedCount}回で体感と実測が一致しています。自分のコンディションを正確に把握できています。`;
    }
  }

  const gapSummary: SubjectiveGapSummary = {
    totalWithEnergy,
    underestimatedCount,
    overestimatedCount,
    alignedCount,
    insightMessage: gapInsightMessage,
  };

  const lapseReasonStats: LapseReasonStat[] = (
    Object.entries(lapseCounts) as [LapseReason, number][]
  )
    .map(([reason, count]) => ({
      reason,
      label: LAPSE_REASON_LABELS[reason],
      count,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalCount: targetSessions.length,
    averageScore,
    latestDelta,
    averageCv,
    dominantStability,
    hourlyStats,
    daysOfWeek,
    heatmapCells,
    filledHeatmapCells,
    gapHeatmapCells,
    filledGapHeatmapCells,
    trend,
    subScoreAverages,
    bestHour,
    worstHour,
    insightMessage,
    energyStats,
    gapSummary,
    lapseReasonStats,
  };
}
