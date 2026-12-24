"use client";

import { useState } from "react";
import { QuestionLog, FocusCurveSummary } from "@/types";

interface FocusCurveChartProps {
  logs: QuestionLog[];
  summary: FocusCurveSummary;
}

export function FocusCurveChart({ logs, summary }: FocusCurveChartProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  if (logs.length === 0) return null;

  const freezeSet = new Set(summary.freezeIndices);
  const width = 340;
  const height = 156;
  const padLeft = 32;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxSec = Math.max(
    5,
    Math.ceil(Math.max(...logs.map((l) => l.responseSec)) * 1.15)
  );

  const getX = (idx: number) => {
    if (logs.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (logs.length - 1)) * plotW;
  };

  const getY = (sec: number) => {
    const clamped = Math.max(0, Math.min(maxSec, sec));
    return padTop + plotH - (clamped / maxSec) * plotH;
  };

  const polylinePoints = logs
    .map((log, i) => `${getX(i).toFixed(1)},${getY(log.responseSec).toFixed(1)}`)
    .join(" ");

  // 前半・後半の境界線
  const splitIdx = Math.max(1, Math.floor(logs.length / 2));
  const dividerX =
    logs.length >= 4
      ? (getX(splitIdx - 1) + getX(splitIdx)) / 2
      : null;

  const medianY = getY(summary.medianSec);
  const activeLog =
    selectedIndex !== null
      ? logs.find((l) => l.index === selectedIndex) ?? null
      : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500 dark:text-gray-400">
        <span className="font-semibold text-gray-700 dark:text-gray-200">
          1演習内の集中カーブ（問ごとの回答秒数）
        </span>
        <div className="flex items-center gap-2.5 text-[10px]">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
            正解
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-red-500 inline-block" />
            ミス
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full border-2 border-amber-500 inline-block" />
            フリーズ
          </span>
        </div>
      </div>

      <div className="rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto select-none"
          role="img"
          aria-label="問ごとの回答時間とミス・フリーズ推移グラフ"
        >
          {/* Y軸グリッド（0, 中央, 最大） */}
          {[0, Math.round(maxSec / 2), maxSec].map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  className="text-gray-200 dark:text-gray-700"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 5}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-gray-400 text-[9px]"
                >
                  {tick}s
                </text>
              </g>
            );
          })}

          {/* 中央値ライン */}
          {summary.medianSec > 0 && (
            <line
              x1={padLeft}
              y1={medianY}
              x2={width - padRight}
              y2={medianY}
              stroke="#3b82f6"
              strokeOpacity={0.35}
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          )}

          {/* 前半・後半境界 */}
          {dividerX !== null && (
            <g>
              <line
                x1={dividerX}
                y1={padTop}
                x2={dividerX}
                y2={height - padBottom}
                stroke="#9ca3af"
                strokeOpacity={0.5}
                strokeDasharray="3 3"
                strokeWidth={1}
              />
              <text
                x={padLeft + (dividerX - padLeft) / 2}
                y={padTop - 5}
                textAnchor="middle"
                className="fill-gray-400 text-[9px]"
              >
                前半
              </text>
              <text
                x={dividerX + (width - padRight - dividerX) / 2}
                y={padTop - 5}
                textAnchor="middle"
                className="fill-gray-400 text-[9px]"
              >
                後半
              </text>
            </g>
          )}

          {/* 折れ線 */}
          <polyline
            fill="none"
            stroke="#3b82f6"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={polylinePoints}
          />

          {/* 各問マーカー */}
          {logs.map((log, i) => {
            const cx = getX(i);
            const cy = getY(log.responseSec);
            const isFreeze = freezeSet.has(log.index);
            const isSelected = selectedIndex === log.index;
            const showLabel =
              logs.length <= 12 ||
              i === 0 ||
              i === logs.length - 1 ||
              (i + 1) % 3 === 0;

            return (
              <g
                key={log.index}
                className="cursor-pointer"
                onClick={() =>
                  setSelectedIndex(isSelected ? null : log.index)
                }
              >
                {isFreeze && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 9 : 7.5}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth={2}
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 5.5 : 4.2}
                  fill={log.isCorrect ? "#10b981" : "#ef4444"}
                  stroke="#ffffff"
                  strokeWidth={1.2}
                />
                {showLabel && (
                  <text
                    x={cx}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-gray-400 text-[9px]"
                  >
                    {log.index}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div className="text-[11px] text-center text-gray-500 dark:text-gray-400 pt-1 border-t border-gray-200/70 dark:border-gray-700/70">
          {activeLog ? (
            <span>
              <strong>問{activeLog.index}</strong>：{activeLog.responseSec}秒（
              {activeLog.isCorrect ? "正解" : "ミス"}
              {freezeSet.has(activeLog.index) ? "・フリーズ検知" : ""}
              {activeLog.replayCount && activeLog.replayCount > 1
                ? `・音声${activeLog.replayCount}回再生`
                : ""}
              ）
            </span>
          ) : (
            <span>
              各点をタップすると問ごとの秒数・ミス・フリーズ詳細を確認できます
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
