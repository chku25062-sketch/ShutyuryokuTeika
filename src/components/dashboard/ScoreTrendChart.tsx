"use client";

import { useState } from "react";
import { TrendPoint } from "@/lib/analytics";

interface ScoreTrendChartProps {
  data: TrendPoint[];
}

export function ScoreTrendChart({ data }: ScoreTrendChartProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-gray-400">
        推移を表示する記録がまだありません
      </div>
    );
  }

  const width = 360;
  const height = 170;
  const padTop = 20;
  const padBottom = 30;
  const padLeft = 28;
  const padRight = 16;
  const chartHeight = height - padTop - padBottom;
  const chartWidth = width - padLeft - padRight;

  const points = data.map((item, idx) => {
    const x =
      data.length === 1
        ? padLeft + chartWidth / 2
        : padLeft + (idx / (data.length - 1)) * chartWidth;
    const y = padTop + chartHeight * (1 - item.score / 100);
    return { ...item, x, y, idx };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(" ");
  const areaPath =
    points.length >= 2
      ? `M ${points[0].x} ${padTop + chartHeight} ` +
        points.map((p) => `L ${p.x} ${p.y}`).join(" ") +
        ` L ${points[points.length - 1].x} ${padTop + chartHeight} Z`
      : "";

  const activePoint =
    selectedIndex !== null && points[selectedIndex]
      ? points[selectedIndex]
      : points[points.length - 1];

  const gridValues = [0, 50, 75, 100];

  return (
    <div className="space-y-2">
      {/* 選択中ポイントの詳細表示バー（スマホタップ確認対応） */}
      <div className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700/60">
        <span className="text-gray-500 dark:text-gray-400">
          {activePoint.fullDateLabel}（
          {activePoint.testMode === "study"
            ? "演習"
            : activePoint.testMode === "comprehensive"
            ? "4種総合"
            : "クイック"}
          ）
        </span>
        <span className="font-bold text-blue-600 dark:text-blue-400">
          {activePoint.score}点
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="直近の集中力スコア推移折れ線グラフ"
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

        {areaPath && (
          <path
            d={areaPath}
            className="fill-blue-500/10 dark:fill-blue-400/15"
          />
        )}

        {points.length >= 2 && (
          <polyline
            fill="none"
            points={polylinePoints}
            className="stroke-blue-600 dark:stroke-blue-400"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((pt) => {
          const isActive = activePoint.idx === pt.idx;
          const showLabel =
            points.length <= 6 ||
            pt.idx === 0 ||
            pt.idx === points.length - 1 ||
            pt.idx % Math.ceil(points.length / 5) === 0;

          return (
            <g
              key={pt.id}
              onClick={() => setSelectedIndex(pt.idx)}
              className="cursor-pointer"
            >
              {/* タップ領域を広げる透明ヒットターゲット */}
              <circle cx={pt.x} cy={pt.y} r="12" fill="transparent" />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isActive ? 5 : 3.5}
                className={
                  isActive
                    ? "fill-blue-600 dark:fill-blue-400 stroke-white dark:stroke-gray-900"
                    : "fill-white dark:fill-gray-800 stroke-blue-600 dark:stroke-blue-400"
                }
                strokeWidth="2"
              />
              {showLabel && (
                <text
                  x={pt.x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-gray-400 text-[9px] font-mono"
                >
                  {pt.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
