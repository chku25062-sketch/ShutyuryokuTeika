"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Trash2, Activity, Layers, Gauge } from "lucide-react";
import {
  getAllSessions,
  clearAllSessions,
  getSessionVersion,
  isCurrentVersionSession,
} from "@/lib/storage";
import {
  evaluateSubjectiveGap,
  getFeedbackForScore,
  getStabilityFeedback,
  SUB_TEST_LABELS,
} from "@/lib/score";
import {
  AGE_GROUP_LABELS,
  CURRENT_TEST_VERSION,
  SubTestKey,
  TestSessionRecord,
  USER_CATEGORY_LABELS,
} from "@/types";

const SUB_TEST_KEYS: SubTestKey[] = [
  "memory",
  "calculation",
  "typing",
  "reading",
];

export default function HistoryPage() {
  const [allSessions, setAllSessions] = useState<TestSessionRecord[]>([]);
  const [showLegacy, setShowLegacy] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setAllSessions(getAllSessions());
  }, []);

  const handleClear = () => {
    if (confirm("すべての測定履歴を削除しますか？")) {
      clearAllSessions();
      setAllSessions([]);
    }
  };

  if (!mounted) {
    return <div className="py-12 text-center text-gray-400">読み込み中...</div>;
  }

  const currentSessions = allSessions.filter(isCurrentVersionSession);
  const legacyCount = allSessions.length - currentSessions.length;
  const visibleSessions = showLegacy ? allSessions : currentSessions;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">測定履歴</h1>
          <p className="text-xs text-gray-400">
            現行バージョン（v{CURRENT_TEST_VERSION}）の記録を統計・表示対象として管理しています
          </p>
        </div>
        {allSessions.length > 0 && (
          <button
            onClick={handleClear}
            className="text-xs text-red-500 hover:text-red-700 underline flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>履歴を消去</span>
          </button>
        )}
      </div>

      {/* バージョン分別フィルタバー */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-900/70 border border-gray-200 dark:border-gray-700 text-xs">
        <div className="flex items-center gap-2 text-gray-600 dark:text-gray-300">
          <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>
            表示対象:{" "}
            <strong>
              {showLegacy
                ? `全バージョン（${allSessions.length}件）`
                : `現行 v${CURRENT_TEST_VERSION} のみ（${currentSessions.length}件）`}
            </strong>
          </span>
        </div>

        <label className="inline-flex items-center gap-2 cursor-pointer select-none text-gray-600 dark:text-gray-300">
          <input
            type="checkbox"
            checked={showLegacy}
            onChange={(e) => setShowLegacy(e.target.checked)}
            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          <span>
            旧バージョンの記録も表示{legacyCount > 0 ? `（${legacyCount}件）` : ""}
          </span>
        </label>
      </div>

      {visibleSessions.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-8 text-center space-y-3">
          <p className="text-gray-500">
            {legacyCount > 0 && !showLegacy
              ? `現行バージョン（v${CURRENT_TEST_VERSION}）の記録はまだありません（旧バージョンが${legacyCount}件あります）。`
              : "まだ測定履歴がありません。"}
          </p>
          <Link
            href="/test/comprehensive"
            className="inline-block py-2.5 px-5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition"
          >
            4種総合テストを受けて記録する
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleSessions.map((item) => {
            const fb = getFeedbackForScore(item.totalScore);
            const isComprehensive = item.testMode === "comprehensive";
            const version = getSessionVersion(item);
            const isCurrent = isCurrentVersionSession(item);
            const stability = item.metrics
              ? getStabilityFeedback(item.metrics.stabilityLevel)
              : null;
            const subjectiveGap =
              item.subjectiveEnergy !== undefined
                ? evaluateSubjectiveGap(item.subjectiveEnergy, item.totalScore)
                : null;
            const dateObj = new Date(item.createdAt);
            const dateStr = dateObj.toLocaleDateString("ja-JP", {
              month: "short",
              day: "numeric",
              weekday: "short",
            });
            const timeStr = dateObj.toLocaleTimeString("ja-JP", {
              hour: "2-digit",
              minute: "2-digit",
            });

            return (
              <div
                key={item.id}
                className={`bg-white dark:bg-gray-800 border rounded-xl p-4 shadow-sm space-y-3 ${
                  isCurrent
                    ? "border-gray-200 dark:border-gray-700"
                    : "border-dashed border-gray-300 dark:border-gray-700 opacity-80"
                }`}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-gray-400">
                        {dateStr} {timeStr}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full ${
                          isCurrent
                            ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                            : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        v{version}
                        {!isCurrent ? " (統計除外)" : ""}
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
                      {stability && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700/80 text-gray-600 dark:text-gray-300 inline-flex items-center gap-1">
                          <Activity className="w-3 h-3" />
                          <span>{stability.label}</span>
                        </span>
                      )}
                      {item.subjectiveEnergy !== undefined && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700/80 text-gray-600 dark:text-gray-300 inline-flex items-center gap-1">
                          <Gauge className="w-3 h-3" />
                          <span>元気度 {item.subjectiveEnergy}/5</span>
                        </span>
                      )}
                      {subjectiveGap && subjectiveGap.type !== "aligned" && (
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            subjectiveGap.type === "underestimated"
                              ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                              : "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {subjectiveGap.badgeLabel}
                        </span>
                      )}
                      {item.userCategory && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700/80 text-gray-600 dark:text-gray-300">
                          {USER_CATEGORY_LABELS[item.userCategory]}
                        </span>
                      )}
                      {item.ageGroup && item.ageGroup !== "prefer_not_to_say" && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700/80 text-gray-600 dark:text-gray-300">
                          {AGE_GROUP_LABELS[item.ageGroup]}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-600 dark:text-gray-300">
                      {fb.title}：{fb.actionAdvice}
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <span
                      className={`text-2xl font-black ${
                        item.totalScore >= 75
                          ? "text-green-600 dark:text-green-400"
                          : item.totalScore >= 50
                          ? "text-yellow-600 dark:text-yellow-400"
                          : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {item.totalScore}
                    </span>
                    <span className="text-xs text-gray-400 ml-0.5">点</span>
                  </div>
                </div>

                {/* 4種総合テストの場合は能力別スコアを表示 */}
                {isComprehensive && (
                  <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-gray-100 dark:border-gray-700/60">
                    {SUB_TEST_KEYS.map((key) => (
                      <div
                        key={key}
                        className="text-center py-1 px-1.5 rounded-lg bg-gray-50 dark:bg-gray-900/50"
                      >
                        <div className="text-[10px] text-gray-400 truncate">
                          {SUB_TEST_LABELS[key]}
                        </div>
                        <div className="text-xs font-bold text-gray-700 dark:text-gray-200">
                          {item.subScores[key]}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="pt-2">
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
