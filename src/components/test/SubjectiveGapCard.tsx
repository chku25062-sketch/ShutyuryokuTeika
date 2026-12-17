"use client";

import { TrendingUp, AlertTriangle, CheckCircle2, Gauge } from "lucide-react";
import { SubjectiveEnergy, SUBJECTIVE_ENERGY_LABELS } from "@/types";
import { evaluateSubjectiveGap } from "@/lib/score";

interface SubjectiveGapCardProps {
  subjectiveEnergy: SubjectiveEnergy;
  totalScore: number;
}

export function SubjectiveGapCard({
  subjectiveEnergy,
  totalScore,
}: SubjectiveGapCardProps) {
  const gap = evaluateSubjectiveGap(subjectiveEnergy, totalScore);

  const containerStyle =
    gap.type === "underestimated"
      ? "bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200"
      : gap.type === "overestimated"
      ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200"
      : "bg-gray-50 dark:bg-gray-900/60 border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200";

  const badgeStyle =
    gap.type === "underestimated"
      ? "bg-blue-100 dark:bg-blue-900/70 text-blue-700 dark:text-blue-300"
      : gap.type === "overestimated"
      ? "bg-amber-100 dark:bg-amber-900/70 text-amber-700 dark:text-amber-300"
      : "bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300";

  return (
    <div className={`p-4 rounded-xl border text-left space-y-2.5 ${containerStyle}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold flex items-center gap-1.5">
          {gap.type === "underestimated" ? (
            <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
          ) : gap.type === "overestimated" ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
          )}
          <span>主観 vs 実測ギャップ分析</span>
        </span>
        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${badgeStyle}`}>
          {gap.badgeLabel}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs opacity-90">
        <span className="inline-flex items-center gap-1">
          <Gauge className="w-3.5 h-3.5" />
          <span>
            開始前：元気度 {subjectiveEnergy}/5（{SUBJECTIVE_ENERGY_LABELS[subjectiveEnergy]}）
          </span>
        </span>
        <span>実測スコア：{totalScore} / 100</span>
      </div>

      <div className="space-y-0.5">
        <div className="text-sm font-bold">{gap.title}</div>
        <p className="text-xs leading-relaxed opacity-90">{gap.advice}</p>
      </div>
    </div>
  );
}
