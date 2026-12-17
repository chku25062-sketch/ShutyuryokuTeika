"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Brain,
  Calculator,
  Keyboard,
  BookOpen,
  Activity,
  RotateCcw,
  Home,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  SubTestScore,
  SubTestKey,
  SessionMetrics,
  FeedbackMessage,
  SubjectiveEnergy,
} from "@/types";
import {
  SUB_TEST_LABELS,
  getStabilityFeedback,
  analyzeAbilityBalance,
} from "@/lib/score";
import { SubjectiveGapCard } from "@/components/test/SubjectiveGapCard";

interface TestResultViewProps {
  totalScore: number;
  subScores: SubTestScore;
  durationSec: number;
  metrics: SessionMetrics;
  feedback: FeedbackMessage;
  subjectiveEnergy?: SubjectiveEnergy;
  onRetry: () => void;
}

const PART_ICONS: Record<SubTestKey, React.ReactNode> = {
  memory: <Brain className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
  calculation: <Calculator className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
  typing: <Keyboard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
  reading: <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
};

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m === 0) return `${s}秒`;
  return `${m}分${s}秒`;
}

export function TestResultView({
  totalScore,
  subScores,
  durationSec,
  metrics,
  feedback,
  subjectiveEnergy,
  onRetry,
}: TestResultViewProps) {
  const [showDetails, setShowDetails] = useState(false);
  const stability = getStabilityFeedback(metrics.stabilityLevel);
  const balance = analyzeAbilityBalance(subScores);
  const partKeys: SubTestKey[] = ["memory", "calculation", "typing", "reading"];

  return (
    <div className="space-y-4 max-w-lg mx-auto py-2">
      {/* 総合スコアカード（上段は結論のみ、詳細は折りたたみ） */}
      <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
        <div className="text-center space-y-1.5">
          <div className="text-xs font-semibold text-gray-500">計測結果</div>
          <div>
            <span className="text-6xl font-extrabold text-blue-600 dark:text-blue-400">
              {totalScore}
            </span>
            <span className="text-xl text-gray-400 ml-1">/ 100</span>
          </div>
        </div>

        {/* 集中度ゲージ */}
        <div className="w-full bg-gray-200 dark:bg-gray-700 h-2.5 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-500 ${
              totalScore >= 75
                ? "bg-green-500"
                : totalScore >= 50
                ? "bg-yellow-500"
                : "bg-red-500"
            }`}
            style={{ width: `${totalScore}%` }}
          />
        </div>

        {/* アクションフィードバック */}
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
            <div className="font-bold text-sm sm:text-base">{feedback.title}</div>
            <div className="text-xs sm:text-sm leading-relaxed">
              {feedback.actionAdvice}
            </div>
          </div>
        </div>

        {/* 主観（元気度）vs 実測スコア ギャップカード（選択時のみ表示） */}
        {subjectiveEnergy !== undefined && (
          <SubjectiveGapCard
            subjectiveEnergy={subjectiveEnergy}
            totalScore={totalScore}
          />
        )}

        {/* 詳細データ折りたたみトグル */}
        <div className="pt-1 border-t border-gray-100 dark:border-gray-700/60">
          <button
            type="button"
            onClick={() => setShowDetails((prev) => !prev)}
            aria-expanded={showDetails}
            className="w-full py-2 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition"
          >
            <span>
              {showDetails
                ? "詳細データを閉じる"
                : "詳細データを見る（4能力内訳・正答率・安定度）"}
            </span>
            {showDetails ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {showDetails && (
            <div className="space-y-4 pt-3">
              {/* 基本メトリクス */}
              <div className="grid grid-cols-3 gap-2 py-2.5 px-2 rounded-xl bg-gray-50 dark:bg-gray-900/60 text-center">
                <div>
                  <div className="text-[11px] text-gray-400">正答率</div>
                  <div className="text-sm font-bold text-gray-800 dark:text-gray-200">
                    {metrics.accuracyRate}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-gray-400">平均時間</div>
                  <div className="text-sm font-bold text-gray-800 dark:text-gray-200">
                    {metrics.avgResponseSec}秒
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-gray-400">合計時間</div>
                  <div className="text-sm font-bold text-gray-800 dark:text-gray-200">
                    {formatDuration(durationSec)}
                  </div>
                </div>
              </div>

              {/* 4能力別スコア内訳 */}
              <div className="space-y-2.5">
                {partKeys.map((key) => {
                  const val = subScores[key];
                  return (
                    <div key={key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span className="flex items-center gap-1.5 text-gray-700 dark:text-gray-300">
                          {PART_ICONS[key]}
                          <span>{SUB_TEST_LABELS[key]}</span>
                        </span>
                        <span className="font-bold text-gray-900 dark:text-white">
                          {val}点
                        </span>
                      </div>
                      <div className="w-full bg-gray-100 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            val >= 75
                              ? "bg-green-500"
                              : val >= 50
                              ? "bg-blue-500"
                              : "bg-red-500"
                          }`}
                          style={{ width: `${val}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                <p className="text-xs text-gray-500 dark:text-gray-400 pt-1">
                  {balance.comment}
                </p>
              </div>

              {/* 集中の安定度 */}
              <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-900/70 border border-gray-200 dark:border-gray-700 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>集中の安定度</span>
                  </span>
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                      stability.level === "stable"
                        ? "bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-300"
                        : stability.level === "moderate"
                        ? "bg-yellow-100 dark:bg-yellow-950 text-yellow-700 dark:text-yellow-300"
                        : "bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300"
                    }`}
                  >
                    {stability.label}
                  </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {stability.description}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* アクションボタン（履歴・分析は上部ヘッダーからアクセス可能） */}
      <div className="grid grid-cols-2 gap-2.5">
        <Link
          href="/"
          className="py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-center transition text-sm flex items-center justify-center gap-1.5"
        >
          <Home className="w-4 h-4" />
          <span>ホームへ</span>
        </Link>
        <button
          type="button"
          onClick={onRetry}
          className="py-3.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 font-semibold rounded-xl text-center transition text-sm flex items-center justify-center gap-1.5"
        >
          <RotateCcw className="w-4 h-4" />
          <span>もう一度計測</span>
        </button>
      </div>
    </div>
  );
}
