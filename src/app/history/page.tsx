"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Trash2,
  Activity,
  Gauge,
  ChevronDown,
  ChevronUp,
  Layers,
  Play,
} from "lucide-react";
import {
  getAllSessions,
  clearAllSessions,
  isCurrentVersionSession,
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

export default function HistoryPage() {
  const [allSessions, setAllSessions] = useState<TestSessionRecord[]>([]);
  const [showLegacy, setShowLegacy] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setAllSessions(getAllSessions());
  }, []);

  const handleClear = () => {
    if (confirm("すべての測定履歴を削除しますか？")) {
      clearAllSessions();
      setAllSessions([]);
      setExpandedIds({});
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (!mounted) {
    return <div className="py-12 text-center text-gray-400">読み込み中...</div>;
  }

  const currentSessions = allSessions.filter(isCurrentVersionSession);
  const legacyCount = allSessions.length - currentSessions.length;
  const visibleSessions = showLegacy ? allSessions : currentSessions;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">測定履歴</h1>
        {allSessions.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="text-xs text-red-500 hover:text-red-700 inline-flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>履歴を消去</span>
          </button>
        )}
      </div>

      {/* 旧バージョンの記録が存在する場合のみフィルタバーを表示 */}
      {legacyCount > 0 && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/70 border border-gray-200 dark:border-gray-700 text-xs">
          <span className="inline-flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
            <Layers className="w-3.5 h-3.5" />
            <span>旧方式の記録（{legacyCount}件）</span>
          </span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-gray-600 dark:text-gray-300 font-medium">
            <input
              type="checkbox"
              checked={showLegacy}
              onChange={(e) => setShowLegacy(e.target.checked)}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span>あわせて表示</span>
          </label>
        </div>
      )}

      {visibleSessions.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-8 text-center space-y-4">
          <p className="text-sm text-gray-500">まだ測定履歴がありません。</p>
          <Link
            href="/decks"
            className="inline-flex items-center gap-2 py-3 px-5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition"
          >
            <Play className="w-4 h-4" />
            <span>問題に取り組む</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleSessions.map((item) => {
            const fb = getFeedbackForScore(item.totalScore);
            const isComprehensive = item.testMode === "comprehensive";
            const isStudy = item.testMode === "study";
            const isCurrent = isCurrentVersionSession(item);
            const isExpanded = Boolean(expandedIds[item.id]);
            const stability = item.metrics
              ? getStabilityFeedback(item.metrics.stabilityLevel)
              : null;
            const subjectiveGap =
              item.subjectiveEnergy !== undefined
                ? evaluateSubjectiveGap(item.subjectiveEnergy, item.totalScore)
                : null;
            const dateObj = new Date(item.createdAt);
            const dateStr = dateObj.toLocaleDateString("ja-JP", {
              month: "numeric",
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
                className={`bg-white dark:bg-gray-800 border rounded-xl shadow-sm overflow-hidden transition ${
                  isCurrent
                    ? "border-gray-200 dark:border-gray-700"
                    : "border-dashed border-gray-300 dark:border-gray-700 opacity-80"
                }`}
              >
                {/* コンパクト1行サマリー（タップで詳細を展開） */}
                <button
                  type="button"
                  onClick={() => toggleExpand(item.id)}
                  aria-expanded={isExpanded}
                  className="w-full p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left hover:bg-gray-50/70 dark:hover:bg-gray-700/30 transition"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                        {dateStr} {timeStr}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full truncate max-w-[160px] ${
                          isStudy || isComprehensive
                            ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                            : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                        }`}
                      >
                        {isStudy
                          ? item.deckTitle ?? "演習"
                          : isComprehensive
                          ? "4種総合"
                          : "クイック"}
                      </span>
                      {!isCurrent && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                          旧方式
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                        {fb.title}
                      </span>
                      {item.subjectiveEnergy !== undefined && (
                        <span className="text-[11px] text-gray-500 dark:text-gray-400 inline-flex items-center gap-0.5">
                          <Gauge className="w-3 h-3" />
                          <span>元気度 {item.subjectiveEnergy}/5</span>
                        </span>
                      )}
                      {subjectiveGap && subjectiveGap.type !== "aligned" && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                            subjectiveGap.type === "underestimated"
                              ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                              : "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {subjectiveGap.badgeLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <div className="text-right">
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
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-gray-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-gray-400" />
                    )}
                  </div>
                </button>

                {/* タップ展開時の詳細パネル */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-2 border-t border-gray-100 dark:border-gray-700/60 space-y-3 bg-gray-50/50 dark:bg-gray-900/30">
                    <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                      {item.focusCurve?.observationComment ?? fb.actionAdvice}
                    </p>

                    {isStudy && item.focusCurve && (
                      <div className="grid grid-cols-3 gap-1.5">
                        <div className="text-center py-1.5 px-1 rounded-lg bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700/60">
                          <div className="text-[10px] text-gray-400">平均秒数</div>
                          <div className="text-xs font-bold text-gray-800 dark:text-gray-200">
                            {item.metrics?.avgResponseSec ?? "-"}秒
                          </div>
                        </div>
                        <div className="text-center py-1.5 px-1 rounded-lg bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700/60">
                          <div className="text-[10px] text-gray-400">連続正解</div>
                          <div className="text-xs font-bold text-gray-800 dark:text-gray-200">
                            {item.focusCurve.maxStreak}問
                          </div>
                        </div>
                        <div className="text-center py-1.5 px-1 rounded-lg bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700/60">
                          <div className="text-[10px] text-gray-400">フリーズ</div>
                          <div className="text-xs font-bold text-gray-800 dark:text-gray-200">
                            {item.focusCurve.freezeCount}回
                          </div>
                        </div>
                      </div>
                    )}

                    {isComprehensive && (
                      <div className="grid grid-cols-4 gap-1.5">
                        {SUB_TEST_KEYS.map((key) => (
                          <div
                            key={key}
                            className="text-center py-1.5 px-1 rounded-lg bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700/60"
                          >
                            <div className="text-[10px] text-gray-400 truncate">
                              {SUB_TEST_LABELS[key]}
                            </div>
                            <div className="text-xs font-bold text-gray-800 dark:text-gray-200">
                              {item.subScores[key]}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-500 dark:text-gray-400">
                      {stability && (
                        <span className="inline-flex items-center gap-1">
                          <Activity className="w-3 h-3" />
                          <span>安定度：{stability.label}</span>
                        </span>
                      )}
                      {item.subjectiveEnergy !== undefined && (
                        <span>
                          開始前の体感：
                          {SUBJECTIVE_ENERGY_LABELS[item.subjectiveEnergy]}
                        </span>
                      )}
                      {item.lapseReason && (
                        <span>
                          原因メモ：{LAPSE_REASON_LABELS[item.lapseReason]}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
