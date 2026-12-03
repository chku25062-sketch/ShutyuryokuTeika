"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { CalculationKind, CalculationQuestion, PartResult } from "@/types";
import { calculatePerformanceScore } from "@/lib/score";

interface CalculationPartProps {
  questions: CalculationQuestion[];
  onQuestionAdvance?: (localIndex: number) => void;
  onComplete: (result: PartResult) => void;
}

const KIND_LABELS: Record<CalculationKind, string> = {
  arithmetic: "四則・方程式",
  derivative: "微分係数",
  integral: "定積分",
};

export function CalculationPart({
  questions,
  onQuestionAdvance,
  onComplete,
}: CalculationPartProps) {
  const [index, setIndex] = useState(0);
  const startRef = useRef<number>(Date.now());
  const correctRef = useRef<number>(0);
  const timesRef = useRef<number[]>([]);

  const currentQuestion = questions[index];
  const hasCalculus = questions.some(
    (q) => q.kind === "derivative" || q.kind === "integral"
  );

  useEffect(() => {
    startRef.current = Date.now();
  }, [index]);

  const handleSelect = useCallback(
    (optionValue: number) => {
      if (!currentQuestion) return;

      const elapsedSec = Math.max(0.2, (Date.now() - startRef.current) / 1000);
      const isCorrect = optionValue === currentQuestion.answer;
      const nextCorrect = correctRef.current + (isCorrect ? 1 : 0);
      const nextTimes = [...timesRef.current, elapsedSec];

      correctRef.current = nextCorrect;
      timesRef.current = nextTimes;

      if (index + 1 < questions.length) {
        const nextIndex = index + 1;
        setIndex(nextIndex);
        onQuestionAdvance?.(nextIndex);
      } else {
        const avgTime =
          nextTimes.reduce((sum, t) => sum + t, 0) / nextTimes.length;
        const score = calculatePerformanceScore({
          totalQuestions: questions.length,
          correctCount: nextCorrect,
          averageTimeSec: avgTime,
          targetTimeSec: hasCalculus ? 8.0 : 4.5,
          penaltyPerSec: hasCalculus ? 6 : 12,
        });

        onComplete({
          part: "calculation",
          score,
          accuracyRate: Math.round((nextCorrect / questions.length) * 100),
          responseTimesSec: nextTimes,
          totalQuestions: questions.length,
          correctUnits: nextCorrect,
        });
      }
    },
    [currentQuestion, index, questions.length, hasCalculus, onQuestionAdvance, onComplete]
  );

  // PCキーボード数字キー（1〜4）対応
  useEffect(() => {
    if (!currentQuestion) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < currentQuestion.options.length) {
        e.preventDefault();
        handleSelect(currentQuestion.options[idx]);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentQuestion, handleSelect]);

  if (!currentQuestion) return null;

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-6 shadow-sm text-center space-y-5">
        <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
          <span>
            計算 {index + 1} / {questions.length}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 font-semibold">
            {KIND_LABELS[currentQuestion.kind]}
          </span>
        </div>

        <div className="text-xs sm:text-sm font-medium text-gray-600 dark:text-gray-300">
          {currentQuestion.prompt}
        </div>

        <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900/70 border border-gray-200 dark:border-gray-700">
          <div className="text-2xl sm:text-3xl font-mono font-bold tracking-wide text-gray-900 dark:text-white break-words">
            {currentQuestion.expression}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {currentQuestion.options.map((opt, optIdx) => (
            <button
              key={optIdx}
              type="button"
              onClick={() => handleSelect(opt)}
              className="relative py-4 text-xl font-bold bg-gray-50 hover:bg-blue-50 dark:bg-gray-700/60 dark:hover:bg-blue-900/40 border border-gray-200 dark:border-gray-600 hover:border-blue-500 rounded-xl transition active:scale-95"
            >
              <span className="hidden sm:inline absolute top-2 left-2.5 text-[10px] font-medium text-gray-400">
                {optIdx + 1}
              </span>
              {opt}
            </button>
          ))}
        </div>
      </div>

      <p className="text-center text-xs text-gray-400">
        正確さと処理速度の両方がスコアに反映されます
      </p>
    </div>
  );
}
