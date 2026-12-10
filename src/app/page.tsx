"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Play,
  Zap,
  History,
  Info,
  CheckCircle2,
  AlertCircle,
  Clock,
  Activity,
  User,
  ChevronRight,
  BarChart3,
} from "lucide-react";
import {
  getAllSessions,
  getLatestCurrentVersionSession,
  getUserProfile,
} from "@/lib/storage";
import {
  getFeedbackForScore,
  getStabilityFeedback,
  SUB_TEST_LABELS,
} from "@/lib/score";
import {
  AGE_GROUP_LABELS,
  CURRENT_TEST_VERSION,
  SubTestKey,
  TestSessionRecord,
  UserProfile,
  USER_CATEGORY_LABELS,
} from "@/types";

const SUB_TEST_KEYS: SubTestKey[] = [
  "memory",
  "calculation",
  "typing",
  "reading",
];

export default function HomePage() {
  const [latestSession, setLatestSession] = useState<TestSessionRecord | null>(
    null
  );
  const [hasLegacyOnly, setHasLegacyOnly] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const currentLatest = getLatestCurrentVersionSession();
    setLatestSession(currentLatest);
    if (!currentLatest && getAllSessions().length > 0) {
      setHasLegacyOnly(true);
    }
    setProfile(getUserProfile());
  }, []);

  if (!mounted) {
    return <div className="py-12 text-center text-gray-400">読み込み中...</div>;
  }

  const feedback = latestSession
    ? getFeedbackForScore(latestSession.totalScore)
    : null;
  const isComprehensive = latestSession?.testMode === "comprehensive";
  const stability = latestSession?.metrics
    ? getStabilityFeedback(latestSession.metrics.stabilityLevel)
    : null;

  return (
    <div className="space-y-6">
      {/* ローカルプロフィールバー */}
      <Link
        href="/profile"
        className="flex items-center justify-between px-4 py-3 rounded-xl bg-white dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 hover:border-blue-400 dark:hover:border-blue-600 transition text-sm"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
            <User className="w-4 h-4" />
          </div>
          {profile ? (
            <div className="truncate flex items-center gap-1.5">
              <span className="font-semibold text-gray-800 dark:text-gray-100 truncate">
                {profile.displayName}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 flex-shrink-0">
                {USER_CATEGORY_LABELS[profile.userCategory]}
              </span>
              {profile.ageGroup && profile.ageGroup !== "prefer_not_to_say" && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 flex-shrink-0">
                  {AGE_GROUP_LABELS[profile.ageGroup]}
                </span>
              )}
            </div>
          ) : (
            <div className="truncate">
              <span className="font-medium text-gray-700 dark:text-gray-200">
                プロフィール未設定
              </span>
              <span className="ml-2 text-xs text-gray-400">
                タップして表示名・属性を設定
              </span>
            </div>
          )}
        </div>
        <ChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
      </Link>

      {/* ヒーローカード / 最新ステータス */}
      <section className="bg-white dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
            現在のコンディション
          </h2>
          {latestSession && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-300">
                v{CURRENT_TEST_VERSION}
              </span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  isComprehensive
                    ? "bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
                    : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                }`}
              >
                {isComprehensive ? "4種総合" : "クイック"}
              </span>
            </div>
          )}
        </div>

        {latestSession && feedback ? (
          <div className="space-y-4">
            <div className="flex items-baseline justify-between">
              <div>
                <span className="text-4xl sm:text-5xl font-extrabold text-blue-600 dark:text-blue-400">
                  {latestSession.totalScore}
                </span>
                <span className="text-lg text-gray-500 ml-1">/ 100</span>
              </div>
              <span className="text-xs text-gray-400">
                最終計測:{" "}
                {new Date(latestSession.createdAt).toLocaleTimeString("ja-JP", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>

            {/* 集中度ゲージバー */}
            <div className="w-full bg-gray-200 dark:bg-gray-700 h-3 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  latestSession.totalScore >= 75
                    ? "bg-green-500"
                    : latestSession.totalScore >= 50
                    ? "bg-yellow-500"
                    : "bg-red-500"
                }`}
                style={{ width: `${latestSession.totalScore}%` }}
              />
            </div>

            {/* 4種総合テストの場合は能力別内訳を表示 */}
            {isComprehensive && (
              <div className="grid grid-cols-4 gap-2 pt-1">
                {SUB_TEST_KEYS.map((key) => (
                  <div
                    key={key}
                    className="p-2 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700/60 text-center"
                  >
                    <div className="text-[10px] text-gray-400 truncate">
                      {SUB_TEST_LABELS[key]}
                    </div>
                    <div className="text-sm font-bold text-gray-800 dark:text-gray-200">
                      {latestSession.subScores[key]}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 集中の安定度サブ指標 */}
            {stability && (
              <div className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700/60">
                <span className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
                  <Activity className="w-3.5 h-3.5 text-blue-500" />
                  <span>集中の安定度</span>
                </span>
                <span className="font-semibold text-gray-700 dark:text-gray-200">
                  {stability.label}
                </span>
              </div>
            )}

            {/* フィードバックカード */}
            <div
              className={`p-4 rounded-xl border flex items-start gap-3 ${
                feedback.type === "high"
                  ? "bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800 text-green-900 dark:text-green-300"
                  : feedback.type === "medium"
                  ? "bg-yellow-50 dark:bg-yellow-950/30 border-yellow-200 dark:border-yellow-800 text-yellow-900 dark:text-yellow-300"
                  : "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-900 dark:text-red-300"
              }`}
            >
              <div className="mt-0.5 flex-shrink-0">
                {feedback.type === "high" ? (
                  <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400" />
                ) : feedback.type === "medium" ? (
                  <Clock className="w-5 h-5 text-yellow-600 dark:text-yellow-400" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400" />
                )}
              </div>
              <div className="space-y-0.5">
                <div className="font-bold text-base">{feedback.title}</div>
                <div className="text-sm leading-relaxed">
                  {feedback.actionAdvice}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-6 text-center space-y-2">
            <p className="text-gray-600 dark:text-gray-300 font-medium">
              {hasLegacyOnly
                ? `現行バージョン（v${CURRENT_TEST_VERSION}）の計測記録がまだありません`
                : "まだ集中力の計測記録がありません"}
            </p>
            <p className="text-xs text-gray-400">
              {hasLegacyOnly
                ? "測定基準の統一のため、旧バージョンの記録はコンディションへ反映されません（履歴画面から閲覧可能です）。"
                : "まずは4種総合テスト（全10問・約2分半〜4分）で、今の集中状態をチェックしてみましょう。"}
            </p>
          </div>
        )}
      </section>

      {/* アクションボタン（第10回：4種総合テスト ／ 第9回：クイック計測の別枠構成） */}
      <div className="flex flex-col gap-3">
        <Link
          href="/test/comprehensive"
          className="w-full py-4 px-6 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-center shadow transition flex items-center justify-center gap-2 text-base sm:text-lg"
        >
          <Play className="w-5 h-5" />
          <span>4種総合テストで計測する（全10問）</span>
        </Link>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <Link
            href="/dashboard"
            className="w-full py-3 px-4 bg-white hover:bg-gray-50 dark:bg-gray-800 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 font-semibold rounded-xl text-center transition text-sm flex items-center justify-center gap-2"
          >
            <BarChart3 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>分析グラフ</span>
          </Link>

          <Link
            href="/test"
            className="w-full py-3 px-4 bg-white hover:bg-gray-50 dark:bg-gray-800 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 font-semibold rounded-xl text-center transition text-sm flex items-center justify-center gap-2"
          >
            <Zap className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>クイック計測</span>
          </Link>

          <Link
            href="/history"
            className="w-full py-3 px-4 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 font-medium rounded-xl text-center transition text-sm flex items-center justify-center gap-2"
          >
            <History className="w-4 h-4" />
            <span>履歴を見る</span>
          </Link>
        </div>
      </div>

      {/* 第11回スライスの説明カード */}
      <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-xs text-gray-500 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
        <div className="space-y-0.5">
          <p className="font-semibold text-gray-700 dark:text-gray-300">
            第11回スライス（個人分析ダッシュボード・クラウド同期対応版）
          </p>
          <p>
            オフラインで蓄積した現行バージョン（v{CURRENT_TEST_VERSION}）の記録から、時間帯別・曜日別の集中力推移グラフを可視化し、オンライン時にクラウド同期・匿名統計連携を行えます。
          </p>
        </div>
      </div>
    </div>
  );
}
