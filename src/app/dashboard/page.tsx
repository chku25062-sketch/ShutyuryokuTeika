"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  BarChart3,
  Clock,
  Calendar,
  TrendingUp,
  RefreshCw,
  Play,
  Lightbulb,
  User,
  Users,
  Info,
  Grid3X3,
  AlertCircle,
} from "lucide-react";
import {
  AgeGroup,
  AGE_GROUP_LABELS,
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
  communityHeatmapToCells,
  communityHoursToChartData,
  CommunityStats,
} from "@/lib/analytics";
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
type CommunitySubTab = "category" | "age";

const CATEGORY_KEYS: UserCategory[] = [
  "university_student",
  "graduate_student",
  "high_school_student",
  "working_adult",
  "other",
];
const AGE_KEYS: AgeGroup[] = ["under_19", "20s", "30s", "40s", "50s_plus"];

interface CommunityFetchState {
  loading: boolean;
  available: boolean;
  reason?: string;
  stats: CommunityStats | null;
}

export default function DashboardPage() {
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<DashboardTab>("mine");
  const [commSubTab, setCommSubTab] = useState<CommunitySubTab>("category");
  const [sessions, setSessions] = useState<TestSessionRecord[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [unsyncedCount, setUnsyncedCount] = useState(0);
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

  const fetchCommunityStats = useCallback(async () => {
    setCommunityState((prev) => ({ ...prev, loading: true }));
    try {
      const res = await fetch("/api/stats/community?mode=all");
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
  }, []);

  useEffect(() => {
    setMounted(true);
    reloadLocal();
  }, [reloadLocal]);

  useEffect(() => {
    if (!mounted || activeTab !== "community") return;
    void fetchCommunityStats();
  }, [mounted, activeTab, fetchCommunityStats]);

  const handleManualSync = async () => {
    setIsSyncing(true);
    setSyncMessage(null);
    try {
      const outcome = await syncPendingData();
      setSyncMessage(outcome);
      reloadLocal();
      if (activeTab === "community") {
        void fetchCommunityStats();
      }
    } finally {
      setIsSyncing(false);
    }
  };

  if (!mounted) {
    return <div className="py-12 text-center text-gray-400">読み込み中...</div>;
  }

  const analytics = buildDashboardAnalytics(sessions, {
    modeFilter: "all",
    maxTrendPoints: 14,
  });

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

  // 「自分の傾向」用 1グラフ・スワイプ切替スライド（4グラフ：集中マップ・時刻別・曜日別・推移）
  const mySlides: ChartSlide[] = [
    {
      id: "my-heatmap",
      title: "曜日 × 時刻（0〜23時）集中力ヒートマップ",
      shortLabel: "集中マップ",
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
      title: `直近の推移（最新${analytics.trend.length}件）`,
      shortLabel: "推移",
      icon: <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      content: <ScoreTrendChart data={analytics.trend} />,
    },
  ];

  // 「みんなの傾向」用 1グラフ・スワイプ切替スライド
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
          title: "みんなの時刻別（0〜23時）平均",
          shortLabel: "時刻別",
          icon: <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
          content: (
            <HourlyChart data={communityHoursToChartData(communityStats)} />
          ),
        },
        {
          id: "comm-dayofweek",
          title: "みんなの曜日別（月〜日）平均",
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
    <div className="space-y-4">
      {/* コンパクトヘッダー：タイトル ＋ 自分／みんな切替 ＋ 同期アイコンボタン */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <span>分析</span>
        </h1>

        <div className="flex items-center gap-2">
          <div className="inline-flex p-0.5 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
            <button
              type="button"
              onClick={() => setActiveTab("mine")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1 ${
                activeTab === "mine"
                  ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-300 shadow-sm"
                  : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>自分の傾向</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("community")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1 ${
                activeTab === "community"
                  ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-300 shadow-sm"
                  : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>みんなの傾向</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleManualSync}
            disabled={isSyncing}
            title={
              unsyncedCount > 0
                ? `未同期 ${unsyncedCount}件を同期`
                : "クラウド同期"
            }
            aria-label="今すぐ同期"
            className="relative p-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-blue-400 disabled:opacity-50 transition"
          >
            <RefreshCw
              className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`}
            />
            {unsyncedCount > 0 && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-white dark:ring-gray-900" />
            )}
          </button>
        </div>
      </div>

      {/* 手動同期の結果メッセージのみ一時表示 */}
      {syncMessage && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs ${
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
                まだ分析対象の計測記録がありません
              </p>
              <Link
                href="/decks"
                className="inline-flex items-center gap-2 py-3 px-5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition"
              >
                <Play className="w-4 h-4" />
                <span>問題に取り組む</span>
              </Link>
            </div>
          ) : (
            <>
              {/* 自分の傾向インサイト（1ブロック） */}
              <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 flex items-start gap-2.5">
                <Lightbulb className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                <p className="text-xs sm:text-sm text-blue-900 dark:text-blue-200 leading-relaxed">
                  {analytics.insightMessage}
                </p>
              </div>

              {/* メイン：1グラフ集中表示・スワイプ切替カルーセル */}
              <ChartCarousel slides={mySlides} resetKey="mine" />

              {/* 崩れ方原因メモ集計（記録がある場合のみ表示） */}
              {analytics.lapseReasonStats.length > 0 && (
                <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 sm:p-5 shadow-sm space-y-2.5">
                  <h2 className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>よく起きる崩れ方原因（自己メモ）</span>
                  </h2>
                  <div className="flex flex-wrap gap-1.5">
                    {analytics.lapseReasonStats.map((lr) => (
                      <span
                        key={lr.reason}
                        className="text-xs px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-medium"
                      >
                        {lr.label}：{lr.count}回
                      </span>
                    ))}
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
                    みんなの傾向データを取得できませんでした
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                    オフライン環境、またはサーバー側が一時停止中のため表示できません。時間をおいて再取得してください。
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchCommunityStats()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>再取得する</span>
              </button>
            </div>
          ) : communityStats.totalSamples === 0 ? (
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-8 text-center space-y-2">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
                みんなのデータはまだ蓄積されていません
              </p>
              <p className="text-xs text-gray-400">
                計測して右上の同期ボタンを押すと最初のデータとして反映されます。
              </p>
            </div>
          ) : (
            <>
              {/* コンパクト3指標比較帯 */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3.5 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm">
                  <div className="text-[11px] text-gray-400">全体平均</div>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-2xl font-extrabold text-blue-600 dark:text-blue-400">
                      {communityStats.averageScore ?? "-"}
                    </span>
                    <span className="text-[11px] text-gray-400">点</span>
                  </div>
                  <div className="text-[11px] text-gray-400">
                    {communityStats.totalSamples}件
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm">
                  <div className="text-[11px] text-gray-400">自分の平均</div>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-2xl font-extrabold text-gray-900 dark:text-white">
                      {analytics.averageScore ?? "-"}
                    </span>
                    <span className="text-[11px] text-gray-400">点</span>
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
                        {analytics.averageScore -
                          communityStats.averageScore >=
                        0
                          ? "+"
                          : ""}
                        {analytics.averageScore - communityStats.averageScore}
                      </div>
                    )}
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm">
                  <div className="text-[11px] text-gray-400 truncate">
                    {myCategoryKey
                      ? USER_CATEGORY_LABELS[myCategoryKey]
                      : "同属性"}
                  </div>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-2xl font-extrabold text-gray-900 dark:text-white">
                      {myCategoryBucket ? myCategoryBucket.averageScore : "-"}
                    </span>
                    <span className="text-[11px] text-gray-400">点</span>
                  </div>
                  <div className="text-[11px] text-gray-400">
                    {myCategoryBucket ? `${myCategoryBucket.count}件` : "未設定"}
                  </div>
                </div>
              </div>

              {/* 比較インサイト */}
              <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 flex items-start gap-2.5">
                <Lightbulb className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                <p className="text-xs sm:text-sm text-blue-900 dark:text-blue-200 leading-relaxed">
                  {communityInsight}
                </p>
              </div>

              {/* みんなの1グラフ・スワイプ切替カルーセル */}
              <ChartCarousel slides={communitySlides} resetKey="comm" />

              {/* 下部統合カード：「分類別」／「年代別」を1カード内で切替 */}
              <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-900/70">
                  <button
                    type="button"
                    onClick={() => setCommSubTab("category")}
                    className={`py-1.5 rounded-lg text-xs font-bold transition ${
                      commSubTab === "category"
                        ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-300 shadow-sm"
                        : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
                    }`}
                  >
                    分類別
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommSubTab("age")}
                    className={`py-1.5 rounded-lg text-xs font-bold transition ${
                      commSubTab === "age"
                        ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-300 shadow-sm"
                        : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
                    }`}
                  >
                    年代別
                  </button>
                </div>

                {commSubTab === "category" && (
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
                            <span className="text-gray-700 dark:text-gray-200 font-semibold">
                              {b ? `${b.averageScore}点（${b.count}件）` : "-"}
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
                )}

                {commSubTab === "age" && (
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
                            <span className="text-gray-700 dark:text-gray-200 font-semibold">
                              {b ? `${b.averageScore}点（${b.count}件）` : "-"}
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
                )}
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}
