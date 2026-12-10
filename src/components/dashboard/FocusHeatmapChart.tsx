"use client";

import { useState, useMemo } from "react";
import { DAY_ORDER, HeatmapCell, HOURS_24 } from "@/lib/analytics";

interface FocusHeatmapChartProps {
  cells: HeatmapCell[];
}

function getCellColorClass(score: number | null, count: number): string {
  if (score === null || count === 0) {
    return "bg-gray-100 dark:bg-gray-800/80 border-gray-200/70 dark:border-gray-700/60";
  }
  if (score >= 75) {
    return "bg-emerald-500 dark:bg-emerald-500/90 border-emerald-600/40 text-white";
  }
  if (score >= 65) {
    return "bg-sky-500 dark:bg-sky-500/90 border-sky-600/40 text-white";
  }
  if (score >= 50) {
    return "bg-amber-400 dark:bg-amber-500/90 border-amber-500/50 text-gray-900";
  }
  return "bg-red-500 dark:bg-red-500/90 border-red-600/40 text-white";
}

function formatHourRange(hour: number): string {
  const start = String(hour).padStart(2, "0");
  const end = String(hour + 1).padStart(2, "0");
  return `${start}:00〜${end}:00`;
}

export function FocusHeatmapChart({ cells }: FocusHeatmapChartProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const cellMap = useMemo(() => {
    const map = new Map<string, HeatmapCell>();
    for (const c of cells) {
      map.set(`${c.dayIndex}_${c.hour}`, c);
    }
    return map;
  }, [cells]);

  const filledCount = useMemo(
    () => cells.filter((c) => c.count > 0 && c.averageScore !== null).length,
    [cells]
  );

  // 未選択時はデータがあるセルのうち最高スコアのセルを参考表示
  const defaultCell = useMemo(() => {
    const populated = cells.filter(
      (c) => c.count > 0 && c.averageScore !== null
    );
    if (populated.length === 0) return null;
    return [...populated].sort(
      (a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0)
    )[0];
  }, [cells]);

  const activeCell =
    (selectedKey ? cellMap.get(selectedKey) : null) ?? defaultCell;

  return (
    <div className="space-y-3">
      {/* 選択中セルの詳細バー */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-900/70 border border-gray-100 dark:border-gray-700/60">
        {activeCell && activeCell.count > 0 && activeCell.averageScore !== null ? (
          <>
            <span className="text-gray-600 dark:text-gray-300 font-medium">
              {activeCell.dayLabel}曜 {formatHourRange(activeCell.hour)}
            </span>
            <span className="font-bold text-gray-900 dark:text-white">
              平均 {activeCell.averageScore}点
              <span className="ml-1.5 text-[11px] font-mono text-gray-400">
                (n={activeCell.count})
              </span>
            </span>
          </>
        ) : activeCell ? (
          <>
            <span className="text-gray-600 dark:text-gray-300 font-medium">
              {activeCell.dayLabel}曜 {formatHourRange(activeCell.hour)}
            </span>
            <span className="text-gray-400">未計測</span>
          </>
        ) : (
          <span className="text-gray-400">
            マスをタップすると曜日・時刻ごとの詳細が表示されます
          </span>
        )}
      </div>

      {/* 7曜日 × 24時間 ヒートマップ本体 */}
      <div className="w-full select-none">
        {/* 曜日ヘッダー */}
        <div className="grid grid-cols-[36px_repeat(7,minmax(0,1fr))] gap-1 mb-1">
          <div className="text-[10px] text-gray-400 text-right pr-1 font-mono">
            時刻
          </div>
          {DAY_ORDER.map((d) => (
            <div
              key={d.dayIndex}
              className="text-[11px] font-semibold text-center text-gray-600 dark:text-gray-300"
            >
              {d.label}
            </div>
          ))}
        </div>

        {/* 24時間グリッド（0:00〜23:00） */}
        <div className="space-y-[3px]">
          {HOURS_24.map((hour) => {
            const showHourLabel = hour % 3 === 0;
            const showMajorDivider = hour > 0 && hour % 6 === 0;

            return (
              <div
                key={hour}
                className={
                  showMajorDivider
                    ? "pt-1 border-t border-gray-200/80 dark:border-gray-700/80"
                    : ""
                }
              >
                <div className="grid grid-cols-[36px_repeat(7,minmax(0,1fr))] gap-1 items-center">
                  <div className="text-[10px] font-mono text-gray-400 text-right pr-1 leading-none">
                    {showHourLabel ? `${hour}:00` : ""}
                  </div>
                  {DAY_ORDER.map((day) => {
                    const key = `${day.dayIndex}_${hour}`;
                    const cell = cellMap.get(key);
                    const score = cell?.averageScore ?? null;
                    const count = cell?.count ?? 0;
                    const isSelected = selectedKey === key;
                    const isSingleSample = count === 1;

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedKey(key)}
                        aria-label={`${day.label}曜 ${hour}時台 ${
                          score !== null ? `平均${score}点 ${count}件` : "未計測"
                        }`}
                        className={`h-[18px] sm:h-[20px] rounded-[4px] border text-[9px] font-bold leading-none flex items-center justify-center transition ${getCellColorClass(
                          score,
                          count
                        )} ${
                          isSingleSample ? "border-dashed opacity-85" : ""
                        } ${
                          isSelected
                            ? "ring-2 ring-blue-600 dark:ring-white ring-offset-1 dark:ring-offset-gray-800 z-10"
                            : "hover:opacity-90"
                        }`}
                      >
                        {score !== null ? (
                          <span className="hidden sm:inline">{score}</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 凡例＆記録進捗 */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-gray-700/60 text-[10px] text-gray-500 dark:text-gray-400">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-600" />
            <span>未計測</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-red-500" />
            <span>0-49</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-amber-400" />
            <span>50-64</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-sky-500" />
            <span>65-74</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-500" />
            <span>75+</span>
          </span>
        </div>
        <span className="font-mono text-gray-400">
          記録済み {filledCount} / 168 マス（破線枠: n=1）
        </span>
      </div>
    </div>
  );
}
