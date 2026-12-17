"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  BarChart3,
  Clock,
  Calendar,
  TrendingUp,
  Activity,
  RefreshCw,
  ArrowLeft,
  Play,
  Cloud,
  Brain,
  Calculator,
  Keyboard,
  BookOpen,
  Lightbulb,
  User,
  Users,
  Info,
  Grid3X3,
  Gauge,
} from "lucide-react";
import {
  AgeGroup,
  AGE_GROUP_LABELS,
  CURRENT_TEST_VERSION,
  SubTestKey,
  TestSessionRecord,
  UserCategory,
  USER_CATEGORY_LABELS,
  UserProfile,
} from "@/types";
import {
  getAllSessions,
  getUnsyncedCurrentVersionSessions,
  getUserProfile,
} from "@/lib/storage";
import {
  buildCommunityComparisonInsight,
  buildDashboardAnalytics,
  communityDaysToChartData,
  communityEnergyToStats,
  communityHeatmapToCells,
  communityHoursToChartData,
  CommunityStats,
} from "@/lib/analytics";
import { getStabilityFeedback, SUB_TEST_LABELS } from "@/lib/score";
import { syncPendingData, SyncOutcome } from "@/lib/sync";
import { FocusHeatmapChart } from "@/components/dashboard/FocusHeatmapChart";
import { HourlyChart } from "@/components/dashboard/HourlyChart";
import { DayOfWeekChart } from "@/components/dashboard/DayOfWeekChart";
import { ScoreTrendChart } from "@/components/dashboard/ScoreTrendChart";
import {
  ChartCarousel,
  ChartSlide,
} from "@/components/dashboard/ChartCarousel";

type DashboardTab = "mine" | "community";

const PART_KEYS: SubTestKey[] = ["memory", "calculation", "typing", "reading"];
const CATEGORY_KEYS: UserCategory[] = [
  "university_student",
  "graduate_student",
  "high_school_student",
  "working_adult",
  "other",
];
const AGE_KEYS: AgeGroup[] = ["under_19", "20s", "30s", "40s", "50s_plus"];

const PART_ICONS: Record<SubTestKey, React.ReactNode> = {
  memory: <Brain className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
  calculation: (
    <Calculator className="w-4 h-4 text-blue-600 dark:text-blue-400" />
  ),
  typing: (
    <Keyboard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
  ),
  reading: <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
};

interface CommunityFetchState {
  loading: boolean;
  available: boolean;
  reason?: string;
  stats: CommunityStats | null;
}

export default function DashboardPage() {
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<DashboardTab>("mine");
  const [sessions, setSessions] = useState<TestSessionRecord[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [unsyncedCount, setUnsyncedCount] = useState(0);
  const [modeFilter, setModeFilter] = useState<"comprehensive" | "all">(
    "comprehensive"
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<SyncOutcome | null>(null);
  const [communityState, setCommunityState] = useState<CommunityFetchState>({
    loading: false,
    available: false,
    stats: null,
  });

  const reloadLocal = useCallback(() => {
    setSessions(getAllSessions());
    setProfile(getUserProfile());
    setUnsyncedCount(getUnsyncedCurrentVersionSessions().length);
  }, []);

  const fetchCommunityStats = useCallback(
    async (mode: "comprehensive" | "all") => {
      setCommunityState((prev) => ({ ...prev, loading: true }));
      try {
        const res = await fetch(`/api/stats/community?mode=${mode}`);
        if (!res.ok) {
          setCommunityState({
            loading: false,
            available: false,
            reason: "http_error",
            stats: null,
          });
          return;
        }
        const json = (await res.json()) as {
          available?: boolean;
          reason?: string;
          stats?: CommunityStats | null;
        };
        setCommunityState({
          loading: false,
          available: Boolean(json.available),
          reason: json.reason,
          stats: json.stats ?? null,
        });
      } catch {
        setCommunityState({
          loading: false,
          available: false,
          reason: "offline",
          stats: null,
        });
      }
    },
    []
  );

  useEffect(() => {
    setMounted(true);
    reloadLocal();
  }, [reloadLocal]);

  useEffect(() => {
    if (!mounted || activeTab !== "community") return;
    void fetchCommunityStats(modeFilter);
  }, [mounted, activeTab, modeFilter, fetchCommunityStats]);

  const handleManualSync = async () => {
    setIsSyncing(true);
    setSyncMessage(null);
    try {
      const outcome = await syncPendingData();
      setSyncMessage(outcome);
      reloadLocal();
      if (activeTab === "community") {
        void fetchCommunityStats(modeFilter);
      }
    } finally {
      setIsSyncing(false);
    }
  };

  if (!mounted) {
    return <div className="py-12 text-center text-gray-400">読み込み中...</div>;
  }

  const analytics = buildDashboardAnalytics(sessions, {
    modeFilter,
    maxTrendPoints: 14,
  });

  const stabilityInfo = analytics.dominantStability
    ? getStabilityFeedback(analytics.dominantStability)
    : null;

  const communityStats = communityState.stats;
  const myCategoryKey = profile?.userCategory;
  const myAgeKey =
    profile?.ageGroup && profile.ageGroup !== "prefer_not_to_say"
      ? profile.ageGroup
      : undefined;

  const myCategoryBucket =
    myCategoryKey && communityStats
      ? communityStats.byCategory[myCategoryKey]
      : undefined;
  const myAgeBucket =
    myAgeKey && communityStats ? communityStats.byAgeGroup[myAgeKey] : undefined;

  const communityInsight = buildCommunityComparisonInsight({
    myAverage: analytics.averageScore,
    community: communityStats,
    categoryLabel: myCategoryKey
      ? USER_CATEGORY_LABELS[myCategoryKey]
      : undefined,
    categoryAverage: myCategoryBucket?.averageScore ?? null,
    ageGroupLabel: myAgeKey ? AGE_GROUP_LABELS[myAgeKey] : undefined,
    ageGroupAverage: myAgeBucket?.averageScore ?? null,
  });

  // 「自分の傾向」用 1グラフ・スワイプ切替スライド（1枚目：曜日×時刻ヒートマップ）
  const mySlides: ChartSlide[] = [
    {
      id: "my-heatmap",
      title: "曜日 × 時刻（0〜23時）集中力ヒートマップ",
      shortLabel: "ヒートマップ",
      icon: <Grid3X3 className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      content: <FocusHeatmapChart cells={analytics.heatmapCells} />,
    },
    {
      id: "my-hourly",
      title: "時刻別（0〜23時）の平均スコア",
      shortLabel: "時刻別",
      icon: <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      content: <HourlyChart data={analytics.hourlyStats} />,
    },
    {
      id: "my-dayofweek",
      title: "曜日別（月〜日）の平均スコア",
      shortLabel: "曜日別",
      icon: <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      content: <DayOfWeekChart data={analytics.daysOfWeek} />,
    },
    {
      id: "my-trend",
      title: `直近のスコア推移（最新${analytics.trend.length}件）`,
      shortLabel: "推移",
      icon: <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      content: <ScoreTrendChart data={analytics.trend} />,
    },
  ];

  // 「みんなの傾向」用 1グラフ・スワイプ切替スライド（1枚目：みんなのヒートマップ）
  const communitySlides: ChartSlide[] = communityStats
    ? [
        {
          id: "comm-heatmap",
          title: "みんなの曜日 × 時刻ヒートマップ",
          shortLabel: "ヒートマップ",
          icon: (
            <Grid3X3 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          ),
          content: (
            <FocusHeatmapChart
              cells={communityHeatmapToCells(communityStats)}
            />
          ),
        },
        {
          id: "comm-hourly",
          title: "みんなの時刻別（0〜23時）平均スコア",
          shortLabel: "時刻別",
          icon: <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
          content: (
            <HourlyChart data={communityHoursToChartData(communityStats)} />
          ),
        },
        {
          id: "comm-dayofweek",
          title: "みんなの曜日別（月〜日）平均スコア",
          shortLabel: "曜日別",
          icon: (
            <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          ),
          content: (
            <DayOfWeekChart data={communityDaysToChartData(communityStats)} />
          ),
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* タイトル＆モード切替 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>集中力分析ダッシュボード</span>
          </h1>
          <p className="text-xs text-gray-400 mt-0.5">
            現行バージョン（v{CURRENT_TEST_VERSION}）の傾向を「自分」と「みんな」の両面から分析
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 self-start">
          <button
            type="button"
            onClick={() => setModeFilter("comprehensive")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              modeFilter === "comprehensive"
                ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-300 shadow-sm"
                : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
            }`}
          >
            4種総合のみ
          </button>
          <button
            type="button"
            onClick={() => setModeFilter("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              modeFilter === "all"
                ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-300 shadow-sm"
                : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
            }`}
          >
            全モード
          </button>
        </div>
      </div>

      {/* メインタブ：自分の傾向 ／ みんなの傾向 */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
        <button
          type="button"
          onClick={() => setActiveTab("mine")}
          className={`py-2.5 px-3 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 ${
            activeTab === "mine"
              ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-300 shadow-sm"
              : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
          }`}
        >
          <User className="w-4 h-4" />
          <span>自分の傾向</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("community")}
          className={`py-2.5 px-3 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 ${
            activeTab === "community"
              ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-300 shadow-sm"
              : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
          }`}
        >
          <Users className="w-4 h-4" />
          <span>みんなの傾向</span>
        </button>
      </div>

      {/* 同期ステータスバー */}
      <section className="px-4 py-3 rounded-xl bg-white dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
        <div className="flex items-center gap-2 text-gray-600 dark:text-gray-300">
          <Cloud className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
          <span>
            クラウド／匿名統計同期：
            <strong>
              {unsyncedCount > 0 ? `未同期 ${unsyncedCount}件` : "同期済み"}
            </strong>
          </span>
        </div>

        <button
          type="button"
          onClick={handleManualSync}
          disabled={isSyncing}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 disabled:opacity-50 text-gray-700 dark:text-gray-200 font-semibold transition self-start sm:self-auto"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`}
          />
          <span>{isSyncing ? "同期中..." : "今すぐ同期"}</span>
        </button>
      </section>

      {syncMessage && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs ${
            syncMessage.ok
              ? "bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800 text-green-800 dark:text-green-300"
              : "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300"
          }`}
        >
          {syncMessage.message}
        </div>
      )}

      {/* ==================== タブ1：自分の傾向 ==================== */}
      {activeTab === "mine" && (
        <>
          {analytics.totalCount === 0 ? (
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-8 text-center space-y-4">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
                {modeFilter === "comprehensive"
                  ? `現行バージョン（v${CURRENT_TEST_VERSION}）の4種総合テスト記録がまだありません。`
                  : `現行バージョン（v${CURRENT_TEST_VERSION}）の計測記録がまだありません。`}
              </p>
              <p className="text-xs text-gray-400">
                テストを受検すると、あなた専用の曜日×時刻ヒートマップと傾向グラフが自動的に描画されます。
              </p>
              <Link
                href="/test/comprehensive"
                className="inline-flex items-center gap-2 py-3 px-5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition"
              >
                <Play className="w-4 h-4" />
                <span>4種総合テストを計測する</span>
              </Link>
            </div>
          ) : (
            <>
              {/* 自分のKPIカード */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm space-y-1">
                  <div className="text-[11px] text-gray-400">自分の平均</div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-extrabold text-blue-600 dark:text-blue-400">
                      {analytics.averageScore}
                    </span>
                    <span className="text-xs text-gray-400">/ 100</span>
                  </div>
                  {analytics.latestDelta !== null && (
                    <div
                      className={`text-[11px] font-semibold ${
                        analytics.latestDelta >= 0
                          ? "text-green-600 dark:text-green-400"
                          : "text-red-500 dark:text-red-400"
                      }`}
                    >
                      前回比 {analytics.latestDelta >= 0 ? "+" : ""}
                      {analytics.latestDelta}点
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm space-y-1">
                  <div className="text-[11px] text-gray-400">計測回数</div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-extrabold text-gray-900 dark:text-white">
                      {analytics.totalCount}
                    </span>
                    <span className="text-xs text-gray-400">回</span>
                  </div>
                  <div className="text-[11px] text-gray-400">
                    {modeFilter === "comprehensive" ? "4種総合" : "全モード"}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm space-y-1">
                  <div className="text-[11px] text-gray-400">ベスト時刻</div>
                  <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    {analytics.bestHour ? `${analytics.bestHour.hour}時台` : "-"}
                  </div>
                  <div className="text-[11px] text-gray-400">
                    {analytics.bestHour?.averageScore !== null &&
                    analytics.bestHour
                      ? `平均 ${analytics.bestHour.averageScore}点`
                      : "データ収集中"}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm space-y-1">
                  <div className="text-[11px] text-gray-400">平均安定度</div>
                  <div className="text-base font-extrabold text-gray-900 dark:text-white truncate">
                    {stabilityInfo ? stabilityInfo.label : "-"}
                  </div>
                  <div className="text-[11px] text-gray-400 font-mono">
                    {analytics.averageCv !== null
                      ? `CV ${analytics.averageCv}`
                      : "-"}
                  </div>
                </div>
              </div>

              {/* 自分の傾向インサイト */}
              <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 flex items-start gap-3">
                <Lightbulb className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-blue-800 dark:text-blue-300">
                    あなたの傾向サマリー
                  </div>
                  <p className="text-xs sm:text-sm text-blue-900 dark:text-blue-200 leading-relaxed">
                    {analytics.insightMessage}
                  </p>
                </div>
              </div>

              {/* 1グラフ集中表示・スワイプ切替カルーセル（メイン：ヒートマップ） */}
              <ChartCarousel slides={mySlides} resetKey={`mine-${modeFilter}`} />

              {/* 元気度（1〜5）別の実測スコア＆主観ズレ分析 */}
              <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                    <Gauge className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>元気度（1〜5）別の実測スコア＆主観ズレ</span>
                  </h2>
                  <span className="text-[11px] text-gray-400">
                    記録済み {analytics.gapSummary.totalWithEnergy}件
                  </span>
                </div>

                <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700/70 rounded-xl p-3">
                  {analytics.gapSummary.insightMessage}
                </p>

                {analytics.gapSummary.totalWithEnergy > 0 && (
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/60">
                      <div className="text-[10px] text-blue-700 dark:text-blue-300">
                        疲れている錯覚
                      </div>
                      <div className="text-base font-extrabold text-blue-700 dark:text-blue-300">
                        {analytics.gapSummary.underestimatedCount}回
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/60">
                      <div className="text-[10px] text-amber-700 dark:text-amber-300">
                        隠れ疲労
                      </div>
                      <div className="text-base font-extrabold text-amber-700 dark:text-amber-300">
                        {analytics.gapSummary.overestimatedCount}回
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/60">
                      <div className="text-[10px] text-emerald-700 dark:text-emerald-300">
                        体感一致
                      </div>
                      <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                        {analytics.gapSummary.alignedCount}回
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  {analytics.energyStats.map((stat) => {
                    const val = stat.averageScore ?? 0;
                    return (
                      <div key={stat.level} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-gray-700 dark:text-gray-300 font-medium">
                            {stat.level}. {stat.label}
                          </span>
                          <span className="font-mono text-gray-700 dark:text-gray-200">
                            {stat.averageScore !== null
                              ? `平均 ${stat.averageScore}点 (n=${stat.count})`
                              : "-"}
                          </span>
                        </div>
                        <div className="w-full bg-gray-100 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              stat.averageScore === null
                                ? "bg-transparent"
                                : val >= 75
                                ? "bg-emerald-500"
                                : val >= 50
                                ? "bg-sky-500"
                                : "bg-red-500"
                            }`}
                            style={{
                              width: stat.averageScore !== null ? `${val}%` : "0%",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 4能力別平均バランス */}
              {analytics.subScoreAverages && (
                <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 shadow-sm space-y-3.5">
                  <h2 className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>自分の4能力別 平均スコア</span>
                  </h2>
                  <div className="space-y-3">
                    {PART_KEYS.map((key) => {
                      const val = analytics.subScoreAverages?.[key] ?? 0;
                      return (
                        <div key={key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-medium">
                            <span className="flex items-center gap-1.5 text-gray-700 dark:text-gray-300">
                              {PART_ICONS[key]}
                              <span>{SUB_TEST_LABELS[key]}</span>
                            </span>
                            <span className="font-bold text-gray-900 dark:text-white">
                              平均 {val}点
                            </span>
                          </div>
                          <div className="w-full bg-gray-100 dark:bg-gray-700 h-2.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                val >= 75
                                  ? "bg-emerald-500"
                                  : val >= 50
                                  ? "bg-sky-500"
                                  : "bg-red-500"
                              }`}
                              style={{ width: `${val}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </>
      )}

      {/* ==================== タブ2：みんなの傾向 ==================== */}
      {activeTab === "community" && (
        <div className="space-y-5">
          {communityState.loading ? (
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-8 text-center text-sm text-gray-400">
              みんなの傾向データを読み込み中...
            </div>
          ) : !communityState.available || !communityStats ? (
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-6 space-y-3">
              <div className="flex items-start gap-2.5">
                <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-gray-800 dark:text-gray-100">
                    みんなの傾向データはまだ接続されていません
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                    オフライン環境、または Supabase 側の集計テーブル／関数（`supabase/schema.sql`）が未適用のため表示できません。適用後に「今すぐ同期」または再読み込みを行うと、全体・属性別・年齢層別の傾向がここに表示されます。
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchCommunityStats(modeFilter)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>再取得する</span>
              </button>
            </div>
          ) : communityStats.totalSamples === 0 ? (
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
                みんなの匿名統計データはまだ0件です
              </p>
              <p className="text-xs text-gray-400">
                テストを計測して「今すぐ同期」を押すと、最初の母数として反映されます。
              </p>
            </div>
          ) : (
            <>
              {/* みんな vs 自分 比較KPIカード */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm space-y-1">
                  <div className="text-[11px] text-gray-400">全体の平均</div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-extrabold text-blue-600 dark:text-blue-400">
                      {communityStats.averageScore ?? "-"}
                    </span>
                    <span className="text-xs text-gray-400">/ 100</span>
                  </div>
                  <div className="text-[11px] text-gray-400">
                    母数 {communityStats.totalSamples}件
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm space-y-1">
                  <div className="text-[11px] text-gray-400">自分の平均</div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-extrabold text-gray-900 dark:text-white">
                      {analytics.averageScore ?? "-"}
                    </span>
                    <span className="text-xs text-gray-400">/ 100</span>
                  </div>
                  {analytics.averageScore !== null &&
                    communityStats.averageScore !== null && (
                      <div
                        className={`text-[11px] font-semibold ${
                          analytics.averageScore >= communityStats.averageScore
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        全体比{" "}
                        {analytics.averageScore - communityStats.averageScore >= 0
                          ? "+"
                          : ""}
                        {analytics.averageScore - communityStats.averageScore}点
                      </div>
                    )}
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm space-y-1">
                  <div className="text-[11px] text-gray-400 truncate">
                    {myCategoryKey
                      ? `同属性(${USER_CATEGORY_LABELS[myCategoryKey]})`
                      : "同属性平均"}
                  </div>
                  <div className="text-2xl font-extrabold text-gray-900 dark:text-white">
                    {myCategoryBucket ? myCategoryBucket.averageScore : "-"}
                  </div>
                  <div className="text-[11px] text-gray-400">
                    {myCategoryBucket
                      ? `n=${myCategoryBucket.count}`
                      : "プロフィール未設定"}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm space-y-1">
                  <div className="text-[11px] text-gray-400 truncate">
                    {myAgeKey
                      ? `同年代(${AGE_GROUP_LABELS[myAgeKey]})`
                      : "同年代平均"}
                  </div>
                  <div className="text-2xl font-extrabold text-gray-900 dark:text-white">
                    {myAgeBucket ? myAgeBucket.averageScore : "-"}
                  </div>
                  <div className="text-[11px] text-gray-400">
                    {myAgeBucket
                      ? `n=${myAgeBucket.count}`
                      : "年齢層未設定"}
                  </div>
                </div>
              </div>

              {/* みんな vs 自分 比較インサイト */}
              <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 flex items-start gap-3">
                <Lightbulb className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-blue-800 dark:text-blue-300">
                    みんなの傾向と比較
                  </div>
                  <p className="text-xs sm:text-sm text-blue-900 dark:text-blue-200 leading-relaxed">
                    {communityInsight}
                  </p>
                </div>
              </div>

              {/* みんなの1グラフ・スワイプ切替カルーセル（メイン：みんなのヒートマップ） */}
              <ChartCarousel
                slides={communitySlides}
                resetKey={`comm-${modeFilter}`}
              />

              {/* みんなの元気度（1〜5）別の実測平均（自分との比較） */}
              {(() => {
                const commEnergyStats = communityEnergyToStats(communityStats);
                const totalCommEnergy = commEnergyStats.reduce(
                  (sum, e) => sum + e.count,
                  0
                );
                return (
                  <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 shadow-sm space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                        <Gauge className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span>みんなの元気度（1〜5）別の実測平均</span>
                      </h2>
                      <span className="text-[11px] text-gray-400">
                        n={totalCommEnergy}
                      </span>
                    </div>

                    {totalCommEnergy === 0 ? (
                      <p className="text-xs text-gray-400 leading-relaxed">
                        元気度付きのみんなのデータがまだ蓄積されていません。テスト開始前に元気度を選んで同期すると、体感別の全体平均がここに表示されます。
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {commEnergyStats.map((stat) => {
                          const myStat = analytics.energyStats.find(
                            (e) => e.level === stat.level
                          );
                          const val = stat.averageScore ?? 0;
                          return (
                            <div key={stat.level} className="space-y-1">
                              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                                <span className="text-gray-700 dark:text-gray-300 font-medium">
                                  {stat.level}. {stat.label}
                                </span>
                                <div className="flex items-center gap-2 font-mono text-[11px]">
                                  <span className="text-gray-700 dark:text-gray-200">
                                    {stat.averageScore !== null
                                      ? `みんな ${stat.averageScore}点 (n=${stat.count})`
                                      : "みんな -"}
                                  </span>
                                  {myStat && myStat.averageScore !== null && (
                                    <span className="text-blue-600 dark:text-blue-400 font-bold">
                                      / 自分 {myStat.averageScore}点
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="w-full bg-gray-100 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-blue-500 rounded-full transition-all duration-500"
                                  style={{
                                    width:
                                      stat.averageScore !== null ? `${val}%` : "0%",
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* ユーザー分類別・年齢層別内訳 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 shadow-sm space-y-3">
                  <h2 className="text-sm font-bold text-gray-800 dark:text-gray-100">
                    ユーザー分類別の平均
                  </h2>
                  <div className="space-y-2.5">
                    {CATEGORY_KEYS.map((cat) => {
                      const b = communityStats.byCategory[cat];
                      const val = b?.averageScore ?? 0;
                      const isMine = myCategoryKey === cat;
                      return (
                        <div key={cat} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span
                              className={
                                isMine
                                  ? "font-bold text-blue-600 dark:text-blue-400"
                                  : "text-gray-600 dark:text-gray-300"
                              }
                            >
                              {USER_CATEGORY_LABELS[cat]}
                              {isMine ? "（あなた）" : ""}
                            </span>
                            <span className="font-mono text-gray-700 dark:text-gray-200">
                              {b ? `${b.averageScore}点 (n=${b.count})` : "-"}
                            </span>
                          </div>
                          <div className="w-full bg-gray-100 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
                            <div
                              className={
                                isMine
                                  ? "h-full bg-blue-600 rounded-full"
                                  : "h-full bg-gray-400 dark:bg-gray-500 rounded-full"
                              }
                              style={{ width: b ? `${val}%` : "0%" }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 shadow-sm space-y-3">
                  <h2 className="text-sm font-bold text-gray-800 dark:text-gray-100">
                    年齢層別の平均
                  </h2>
                  <div className="space-y-2.5">
                    {AGE_KEYS.map((ag) => {
                      const b = communityStats.byAgeGroup[ag];
                      const val = b?.averageScore ?? 0;
                      const isMine = myAgeKey === ag;
                      return (
                        <div key={ag} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span
                              className={
                                isMine
                                  ? "font-bold text-blue-600 dark:text-blue-400"
                                  : "text-gray-600 dark:text-gray-300"
                              }
                            >
                              {AGE_GROUP_LABELS[ag]}
                              {isMine ? "（あなた）" : ""}
                            </span>
                            <span className="font-mono text-gray-700 dark:text-gray-200">
                              {b ? `${b.averageScore}点 (n=${b.count})` : "-"}
                            </span>
                          </div>
                          <div className="w-full bg-gray-100 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
                            <div
                              className={
                                isMine
                                  ? "h-full bg-blue-600 rounded-full"
                                  : "h-full bg-gray-400 dark:bg-gray-500 rounded-full"
                              }
                              style={{ width: b ? `${val}%` : "0%" }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      )}

      <div className="pt-1">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-blue-600 dark:text-blue-400 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>ホームへ戻る</span>
        </Link>
      </div>
    </div>
  );
}
