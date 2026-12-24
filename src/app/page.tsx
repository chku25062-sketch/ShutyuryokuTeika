"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Play,
  CheckCircle2,
  AlertCircle,
  Clock,
  Activity,
  ChevronDown,
  ChevronUp,
  Gauge,
} from "lucide-react";
import {
  getAllSessions,
  getLatestCurrentVersionSession,
} from "@/lib/storage";
import {
  evaluateSubjectiveGap,
  getFeedbackForScore,
  getStabilityFeedback,
  SUB_TEST_LABELS,
} from "@/lib/score";
import {
  LAPSE_REASON_LABELS,
  SUBJECTIVE_ENERGY_LABELS,
  SubTestKey,
  TestSessionRecord,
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
  const [showDetails, setShowDetails] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const currentLatest = getLatestCurrentVersionSession();
    setLatestSession(currentLatest);
    if (!currentLatest && getAllSessions().length > 0) {
      setHasLegacyOnly(true);
    }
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
  const subjectiveGap =
    latestSession && latestSession.subjectiveEnergy !== undefined
      ? evaluateSubjectiveGap(
          latestSession.subjectiveEnergy,
          latestSession.totalScore
        )
      : null;

  return (
    <div className="space-y-6 max-w-lg mx-auto py-2">
      {/* 現在のコンディション（基本はコンパクト表示・詳細は折りたたみ） */}
      <section className="bg-white dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between mb-3 gap-2">
          <h2 className="text-xs font-semibold text-gray-500 dark:text-gray-400 tracking-wider truncate">
            {latestSession?.deckTitle
              ? `直近の観察：${latestSession.deckTitle}`
              : "現在のコンディション"}
          </h2>
          {latestSession && (
            <span className="text-xs text-gray-400 flex-shrink-0">
              {new Date(latestSession.createdAt).toLocaleTimeString("ja-JP", {
                hour: "2-digit",
                minute: "2-digit",
              })}
              {" 計測"}
            </span>
          )}
        </div>

        {latestSession && feedback ? (
          <div className="space-y-4">
            {/* スコアと一言ステータス */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-baseline gap-1">
                <span className="text-4xl sm:text-5xl font-extrabold text-blue-600 dark:text-blue-400">
                  {latestSession.totalScore}
                </span>
                <span className="text-base text-gray-400">/ 100</span>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                  feedback.type === "high"
                    ? "bg-green-50 dark:bg-green-950/50 text-green-700 dark:text-green-300"
                    : feedback.type === "medium"
                    ? "bg-yellow-50 dark:bg-yellow-950/50 text-yellow-700 dark:text-yellow-300"
                    : "bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300"
                }`}
              >
                {feedback.type === "high" ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : feedback.type === "medium" ? (
                  <Clock className="w-3.5 h-3.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5" />
                )}
                <span>{feedback.title}</span>
              </span>
            </div>

            {/* 集中度ゲージ */}
            <div className="w-full bg-gray-200 dark:bg-gray-700 h-2.5 rounded-full overflow-hidden">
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

            {/* 詳細折りたたみトグル */}
            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              aria-expanded={showDetails}
              className="w-full pt-2 border-t border-gray-100 dark:border-gray-700/60 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition"
            >
              <span>{showDetails ? "詳細を閉じる" : "詳細を見る"}</span>
              {showDetails ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {/* 展開時のみ表示する詳細情報 */}
            {showDetails && (
              <div className="space-y-3 pt-1">
                <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 leading-relaxed bg-gray-50 dark:bg-gray-900/50 rounded-xl p-3.5 border border-gray-100 dark:border-gray-700/60">
                  {latestSession.focusCurve?.observationComment ??
                    feedback.actionAdvice}
                </p>

                {latestSession.focusCurve && (
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700/60">
                      <div className="text-[10px] text-gray-400">平均秒数</div>
                      <div className="text-xs font-bold text-gray-800 dark:text-gray-200">
                        {latestSession.metrics?.avgResponseSec ?? "-"}秒
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700/60">
                      <div className="text-[10px] text-gray-400">連続正解</div>
                      <div className="text-xs font-bold text-gray-800 dark:text-gray-200">
                        {latestSession.focusCurve.maxStreak}問
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700/60">
                      <div className="text-[10px] text-gray-400">フリーズ</div>
                      <div className="text-xs font-bold text-gray-800 dark:text-gray-200">
                        {latestSession.focusCurve.freezeCount}回
                      </div>
                    </div>
                  </div>
                )}

                {latestSession.subjectiveEnergy !== undefined && subjectiveGap && (
                  <div className="flex items-center justify-between gap-2 text-xs px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700/60">
                    <span className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
                      <Gauge className="w-3.5 h-3.5 text-blue-500" />
                      <span>
                        開始前の元気度：{latestSession.subjectiveEnergy}/5（
                        {SUBJECTIVE_ENERGY_LABELS[latestSession.subjectiveEnergy]}）
                      </span>
                    </span>
                    <span
                      className={`font-semibold px-2 py-0.5 rounded-full text-[11px] flex-shrink-0 ${
                        subjectiveGap.type === "underestimated"
                          ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                          : subjectiveGap.type === "overestimated"
                          ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                          : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {subjectiveGap.badgeLabel}
                    </span>
                  </div>
                )}

                {latestSession.lapseReason && (
                  <div className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700/60">
                    <span className="text-gray-500 dark:text-gray-400">
                      崩れ方の自己メモ
                    </span>
                    <span className="font-semibold text-gray-700 dark:text-gray-200">
                      {LAPSE_REASON_LABELS[latestSession.lapseReason]}
                    </span>
                  </div>
                )}

                {isComprehensive && (
                  <div className="grid grid-cols-4 gap-2">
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

                {stability && (
                  <div className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700/60">
                    <span className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
                      <Activity className="w-3.5 h-3.5 text-blue-500" />
                      <span>集中の安定度</span>
                    </span>
                    <span className="font-semibold text-gray-700 dark:text-gray-200">
                      {stability.label}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="py-5 text-center space-y-1.5">
            <p className="text-sm text-gray-600 dark:text-gray-300 font-medium">
              {hasLegacyOnly
                ? "最新の基準での観察記録がまだありません"
                : "まだ観察記録がありません"}
            </p>
            <p className="text-xs text-gray-400">
              演習を解いて、どこで集中が途切れるかを観察してみましょう。
            </p>
          </div>
        )}
      </section>

      {/* 単一アクション：問題に取り組む（演習ディレクトリへ遷移） */}
      <Link
        href="/decks"
        className="w-full py-4 px-6 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-center shadow transition flex items-center justify-center gap-2 text-base"
      >
        <Play className="w-5 h-5" />
        <span>問題に取り組む</span>
      </Link>
    </div>
  );
}
