"use client";

import { Gauge } from "lucide-react";
import {
  SubjectiveEnergy,
  SUBJECTIVE_ENERGY_LEVELS,
  SUBJECTIVE_ENERGY_LABELS,
} from "@/types";

interface EnergyLevelSelectorProps {
  value: SubjectiveEnergy | undefined;
  onChange: (value: SubjectiveEnergy | undefined) => void;
}

const ACTIVE_BUTTON_STYLES: Record<SubjectiveEnergy, string> = {
  1: "bg-red-600 border-red-600 text-white shadow-sm",
  2: "bg-amber-500 border-amber-500 text-white shadow-sm",
  3: "bg-sky-600 border-sky-600 text-white shadow-sm",
  4: "bg-emerald-600 border-emerald-600 text-white shadow-sm",
  5: "bg-blue-600 border-blue-600 text-white shadow-sm",
};

export function EnergyLevelSelector({
  value,
  onChange,
}: EnergyLevelSelectorProps) {
  const handleSelect = (level: SubjectiveEnergy) => {
    // 選択済みのボタンを再タップすると未選択へ戻せる
    if (value === level) {
      onChange(undefined);
    } else {
      onChange(level);
    }
  };

  return (
    <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-1.5">
          <Gauge className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>今の主観的な元気度（テスト前）</span>
        </span>
        <span className="text-[11px] text-gray-400">任意・スキップ可</span>
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        {SUBJECTIVE_ENERGY_LEVELS.map((level) => {
          const isSelected = value === level;
          return (
            <button
              key={level}
              type="button"
              onClick={() => handleSelect(level)}
              aria-pressed={isSelected}
              aria-label={`元気度 ${level}: ${SUBJECTIVE_ENERGY_LABELS[level]}`}
              className={`py-2.5 rounded-lg border text-sm font-bold transition active:scale-95 ${
                isSelected
                  ? ACTIVE_BUTTON_STYLES[level]
                  : "bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:border-blue-400"
              }`}
            >
              {level}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-gray-400">
        <span>1: かなり疲れている</span>
        <span>5: 絶好調</span>
      </div>

      <div className="text-xs text-center pt-0.5">
        {value !== undefined ? (
          <span className="font-semibold text-gray-800 dark:text-gray-100">
            選択中：元気度 {value} / 5（{SUBJECTIVE_ENERGY_LABELS[value]}）
          </span>
        ) : (
          <span className="text-gray-400">
            選ぶと、テスト後に「体感と実測のズレ」を自動判定します
          </span>
        )}
      </div>
    </div>
  );
}
