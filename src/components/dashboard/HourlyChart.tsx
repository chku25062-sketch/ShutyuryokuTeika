"use client";

import { useState, useMemo } from "react";
import { HourStat } from "@/lib/analytics";

interface HourlyChartProps {
  data: HourStat[];
}

function getBarColorClass(score: number): string {
  if (score >= 75) return "fill-emerald-500 dark:fill-emerald-400";
  if (score >= 65) return "fill-sky-500 dark:fill-sky-400";
  if (score >= 50) return "fill-amber-400 dark:fill-amber-400";
  return "fill-red-500 dark:fill-red-400";
}

export function HourlyChart({ data }: HourlyChartProps) {
  const [selectedHour, setSelectedHour] = useState<number | null>(null);

  const defaultHour = useMemo(() => {
    const populated = data.filter((d) => d.count > 0 && d.averageScore !== null);
    if (populated.length === 0) return null;
    return [...populated].sort(
      (a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0)
    )[0].hour;
  }, [data]);

  const activeStat =
    (selectedHour !== null ? data[selectedHour] : null) ??
    (defaultHour !== null ? data[defaultHour] : null);

  const width = 360;
  const height = 185;
  const padTop = 18;
  const padBottom = 30;
  const padLeft = 26;
  const padRight = 8;
  const chartHeight = height - padTop - padBottom;
  const chartWidth = width - padLeft - padRight;
  const slotWidth = chartWidth / 24;
  const barWidth = Math.max(7, slotWidth * 0.7);
  const gridValues = [0, 50, 75, 100];

  return (
    <div className="space-y-2.5">
      {/* 選択時刻の詳細バー */}
      <div className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700/60">
        {activeStat && activeStat.count > 0 && activeStat.averageScore !== null ? (
          <>
            <span className="text-gray-600 dark:text-gray-300 font-medium">
              {String(activeStat.hour).padStart(2, "0")}:00〜
              {String(activeStat.hour + 1).padStart(2, "0")}:00
            </span>
            <span className="font-bold text-gray-900 dark:text-white">
              平均 {activeStat.averageScore}点
              <span className="ml-1.5 text-[11px] font-mono text-gray-400">
                (n={activeStat.count})
              </span>
            </span>
          </>
        ) : (
          <span className="text-gray-400">
            バーをタップすると時刻ごとの詳細が表示されます
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="0時から23時までの1時間ごとの平均集中力スコア棒グラフ"
      >
        {gridValues.map((val) => {
          const y = padTop + chartHeight * (1 - val / 100);
          return (
            <g key={val}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                className={
                  val === 75 || val === 50
                    ? "stroke-gray-300 dark:stroke-gray-600"
                    : "stroke-gray-200 dark:stroke-gray-700"
                }
                strokeDasharray={val === 75 || val === 50 ? "3 3" : undefined}
                strokeWidth="1"
              />
              <text
                x={padLeft - 5}
                y={y + 3}
                textAnchor="end"
                className="fill-gray-400 text-[9px] font-mono"
              >
                {val}
              </text>
            </g>
          );
        })}

        {data.map((item) => {
          const centerX = padLeft + slotWidth * item.hour + slotWidth / 2;
          const x = centerX - barWidth / 2;
          const hasData = item.averageScore !== null && item.count > 0;
          const score = item.averageScore ?? 0;
          const barH = hasData ? Math.max(4, (score / 100) * chartHeight) : 0;
          const y = padTop + chartHeight - barH;
          const isSelected = activeStat?.hour === item.hour;
          const showLabel = item.hour % 3 === 0;

          return (
            <g
              key={item.hour}
              onClick={() => setSelectedHour(item.hour)}
              className="cursor-pointer"
            >
              {/* タップ領域 */}
              <rect
                x={padLeft + slotWidth * item.hour}
                y={padTop}
                width={slotWidth}
                height={chartHeight}
                fill="transparent"
              />

              {hasData ? (
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx="2.5"
                  className={`${getBarColorClass(score)} transition-all duration-200 ${
                    isSelected ? "stroke-gray-900 dark:stroke-white stroke-[1.5]" : ""
                  }`}
                />
              ) : (
                <rect
                  x={x}
                  y={padTop + chartHeight - 4}
                  width={barWidth}
                  height={4}
                  rx="1.5"
                  className="fill-gray-200 dark:fill-gray-700/60"
                />
              )}

              {showLabel && (
                <text
                  x={centerX}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-gray-500 dark:fill-gray-400 text-[9px] font-mono"
                >
                  {item.hour}時
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
