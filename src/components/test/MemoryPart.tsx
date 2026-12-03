"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Eye } from "lucide-react";
import { MemoryQuestion, PartResult } from "@/types";
import { calculatePerformanceScore } from "@/lib/score";

interface MemoryPartProps {
  questions: MemoryQuestion[];
  onQuestionAdvance?: (localIndex: number) => void;
  onComplete: (result: PartResult) => void;
}

export function MemoryPart({
  questions,
  onQuestionAdvance,
  onComplete,
}: MemoryPartProps) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"memorize" | "answer">("memorize");
  const [remainingMs, setRemainingMs] = useState(
    questions[0]?.displayDurationMs ?? 5000
  );
  const answerStartRef = useRef<number>(0);
  const correctRef = useRef<number>(0);
  const timesListRef = useRef<number[]>([]);

  const currentQuestion = questions[index];

  // 記憶フェーズのカウントダウンタイマー（5秒間）
  useEffect(() => {
    if (!currentQuestion || phase !== "memorize") return;

    const duration = currentQuestion.displayDurationMs;
    const startAt = Date.now();
    setRemainingMs(duration);

    const interval = setInterval(() => {
      const elapsed = Date.now() - startAt;
      const left = Math.max(0, duration - elapsed);
      setRemainingMs(left);
      if (left <= 0) {
        clearInterval(interval);
        setPhase("answer");
        answerStartRef.current = Date.now();
      }
    }, 50);

    return () => clearInterval(interval);
  }, [currentQuestion, phase]);

  const handleSelect = useCallback(
    (selectedIdx: number) => {
      if (!currentQuestion || phase !== "answer") return;

      const elapsedSec = Math.max(
        0.2,
        (Date.now() - answerStartRef.current) / 1000
      );
      const isCorrect = selectedIdx === currentQuestion.correctIndex;
      const nextCorrect = correctRef.current + (isCorrect ? 1 : 0);
      const nextTimesList = [...timesListRef.current, elapsedSec];

      correctRef.current = nextCorrect;
      timesListRef.current = nextTimesList;

      if (index + 1 < questions.length) {
        const nextIndex = index + 1;
        setIndex(nextIndex);
        setPhase("memorize");
        onQuestionAdvance?.(nextIndex);
      } else {
        const avgTime =
          nextTimesList.reduce((s, t) => s + t, 0) / nextTimesList.length;
        const score = calculatePerformanceScore({
          totalQuestions: questions.length,
          correctCount: nextCorrect,
          averageTimeSec: avgTime,
          targetTimeSec: 3.5,
          penaltyPerSec: 15,
        });

        onComplete({
          part: "memory",
          score,
          accuracyRate: Math.round((nextCorrect / questions.length) * 100),
          responseTimesSec: nextTimesList,
          totalQuestions: questions.length,
          correctUnits: nextCorrect,
        });
      }
    },
    [currentQuestion, phase, index, questions.length, onQuestionAdvance, onComplete]
  );

  // PCキーボード数字キー（1〜4）対応
  useEffect(() => {
    if (phase !== "answer" || !currentQuestion) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < currentQuestion.options.length) {
        e.preventDefault();
        handleSelect(idx);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, currentQuestion, handleSelect]);

  if (!currentQuestion) return null;

  const progressPct = Math.max(
    0,
    Math.min(100, (remainingMs / currentQuestion.displayDurationMs) * 100)
  );
  const remainingSecText = (remainingMs / 1000).toFixed(1);

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex items-center justify-between text-xs font-medium text-gray-500 dark:text-gray-400">
          <span>
            短期暗記（英単語） {index + 1} / {questions.length}
          </span>
          {phase === "memorize" && (
            <span className="font-mono text-blue-600 dark:text-blue-400">
              残り {remainingSecText}秒
            </span>
          )}
        </div>

        {phase === "memorize" ? (
          <div className="space-y-4">
            <div className="text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-3 py-1 rounded-full">
                <Eye className="w-3.5 h-3.5" />
                <span>3組の英単語と意味を記憶してください</span>
              </div>
            </div>

            <div className="space-y-2.5 select-none">
              {currentQuestion.pairs.map((pair) => (
                <div
                  key={pair.id}
                  className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/70 border border-gray-200 dark:border-gray-700 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 flex-shrink-0">
                      {pair.partOfSpeech}
                    </span>
                    <span className="text-lg sm:text-xl font-bold tracking-wide text-gray-900 dark:text-white truncate">
                      {pair.word}
                    </span>
                  </div>
                  <span className="text-sm sm:text-base font-medium text-gray-700 dark:text-gray-200 text-right">
                    {pair.meaning}
                  </span>
                </div>
              ))}
            </div>

            <div className="w-full bg-gray-200 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
              <div
                className="bg-blue-600 h-full transition-all duration-75"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="text-center space-y-2 py-2">
              <div className="text-xs text-gray-500 dark:text-gray-400">
                次の英単語の意味として正しいものを選んでください
              </div>
              <div className="inline-flex items-center gap-2">
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  {currentQuestion.targetPartOfSpeech}
                </span>
                <span className="text-3xl font-extrabold tracking-wide text-gray-900 dark:text-white">
                  {currentQuestion.targetWord}
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              {currentQuestion.options.map((opt, optIdx) => (
                <button
                  key={optIdx}
                  type="button"
                  onClick={() => handleSelect(optIdx)}
                  className="w-full text-left px-4 py-3.5 text-sm sm:text-base font-semibold bg-gray-50 hover:bg-blue-50 dark:bg-gray-700/60 dark:hover:bg-blue-900/40 border border-gray-200 dark:border-gray-600 hover:border-blue-500 rounded-xl transition active:scale-[0.99] flex items-center gap-3"
                >
                  <span className="w-6 h-6 rounded-full bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-500 text-xs font-bold flex items-center justify-center flex-shrink-0 text-gray-500">
                    {optIdx + 1}
                  </span>
                  <span className="text-gray-800 dark:text-gray-100">{opt}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
