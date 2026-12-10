"use client";

import { useState, useRef, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface ChartSlide {
  id: string;
  title: string;
  shortLabel: string;
  icon: React.ReactNode;
  content: React.ReactNode;
}

interface ChartCarouselProps {
  slides: ChartSlide[];
  resetKey?: string;
}

export function ChartCarousel({ slides, resetKey }: ChartCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // タブ切替時などにインデックス範囲を安全にリセット
  useEffect(() => {
    setActiveIndex(0);
  }, [resetKey]);

  const safeIndex = Math.min(activeIndex, Math.max(0, slides.length - 1));
  const currentSlide = slides[safeIndex];

  const handlePrev = () => {
    setActiveIndex((prev) => (prev > 0 ? prev - 1 : slides.length - 1));
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1 < slides.length ? prev + 1 : 0));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;

    const t = e.changedTouches[0];
    if (!t) return;

    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;

    // 縦スクロールとの誤爆を防ぐ厳格な水平スワイプ判定
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) {
        handleNext();
      } else {
        handlePrev();
      }
    }
  };

  if (!currentSlide) return null;

  return (
    <section
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4 touch-pan-y"
    >
      {/* ヘッダー：タイトル＋左右切替ボタン */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2 truncate">
            {currentSlide.icon}
            <span className="truncate">{currentSlide.title}</span>
          </h2>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {safeIndex + 1} / {slides.length}（左右スワイプ・矢印でグラフ切替）
          </p>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            type="button"
            onClick={handlePrev}
            aria-label="前のグラフへ"
            className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 hover:bg-gray-100 dark:bg-gray-900/60 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="次のグラフへ"
            className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 hover:bg-gray-100 dark:bg-gray-900/60 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* アクティブな1グラフのみ描画 */}
      <div className="min-h-[200px]">{currentSlide.content}</div>

      {/* 下部スライド切替ピル＆インジケーター（発見性向上） */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2 border-t border-gray-100 dark:border-gray-700/60">
        {slides.map((slide, idx) => {
          const active = idx === safeIndex;
          return (
            <button
              key={slide.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                active
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-gray-100 hover:bg-gray-200 dark:bg-gray-700/70 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300"
              }`}
            >
              {slide.shortLabel}
            </button>
          );
        })}
      </div>
    </section>
  );
}
