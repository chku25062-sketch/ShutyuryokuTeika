"use client";

import { DayOfWeekStat } from "@/lib/analytics";

interface DayOfWeekChartProps {
  data: DayOfWeekStat[];
}

function getBarColorClass(score: number): string {
  if (score >= 75) return "fill-green-500 dark:fill-green-400";
  if (score >= 50) return "fill-blue-500 dark:fill-blue-400";
  return "fill-red-500 dark:fill-red-400";
}

export function DayOfWeekChart({ data }: DayOfWeekChartProps) {
  const width = 360;
  const height = 175;
  const padTop = 24;
  const padBottom = 34;
  const padLeft = 28;
  const padRight = 10;
  const chartHeight = height - padTop - padBottom;
  const chartWidth = width - padLeft - padRight;
  const slotWidth = chartWidth / data.length;
  const barWidth = Math.min(28, slotWidth * 0.56);

  const gridValues = [0, 50, 75, 100];

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="曜日別の平均集中力スコア棒グラフ"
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
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-gray-400 text-[9px] font-mono"
              >
                {val}
              </text>
            </g>
          );
        })}

        {data.map((day, idx) => {
          const centerX = padLeft + slotWidth * idx + slotWidth / 2;
          const x = centerX - barWidth / 2;
          const hasData = day.averageScore !== null && day.count > 0;
          const score = day.averageScore ?? 0;
          const barH = hasData ? Math.max(4, (score / 100) * chartHeight) : 0;
          const y = padTop + chartHeight - barH;

          return (
            <g key={day.dayIndex}>
              {hasData ? (
                <>
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={barH}
                    rx="4"
                    className={`${getBarColorClass(score)} transition-all duration-300`}
                  />
                  <text
                    x={centerX}
                    y={y - 6}
                    textAnchor="middle"
                    className="fill-gray-800 dark:fill-gray-100 text-[10.5px] font-bold"
                  >
                    {score}
                  </text>
                </>
              ) : (
                <rect
                  x={x}
                  y={padTop + chartHeight - 8}
                  width={barWidth}
                  height={8}
                  rx="3"
                  className="fill-gray-100 dark:fill-gray-700/60"
                />
              )}

              <text
                x={centerX}
                y={height - 17}
                textAnchor="middle"
                className="fill-gray-700 dark:fill-gray-200 text-[11px] font-semibold"
              >
                {day.label}
              </text>
              <text
                x={centerX}
                y={height - 4}
                textAnchor="middle"
                className="fill-gray-400 text-[8.5px] font-mono"
              >
                n={day.count}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
