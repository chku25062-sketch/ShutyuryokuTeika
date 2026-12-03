"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { BookOpen } from "lucide-react";
import { ReadingQuestion, PartResult } from "@/types";
import { calculatePerformanceScore } from "@/lib/score";

interface ReadingPartProps {
  questions: ReadingQuestion[];
  onQuestionAdvance?: (localIndex: number) => void;
  onComplete: (result: PartResult) => void;
}

export function ReadingPart({
  questions,
  onQuestionAdvance,
  onComplete,
}: ReadingPartProps) {
  const [index, setIndex] = useState(0);
  const startRef = useRef<number>(Date.now());
  const correctRef = useRef<number>(0);
  const timesRef = useRef<number[]>([]);

  const currentQuestion = questions[index];

  useEffect(() => {
    startRef.current = Date.now();
  }, [index]);

  const handleSelect = useCallback(
    (selectedIdx: number) => {
      if (!currentQuestion) return;

      const elapsedSec = Math.max(0.5, (Date.now() - startRef.current) / 1000);
      const isCorrect = selectedIdx === currentQuestion.correctIndex;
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
        // 220〜320文字の本格エッセイ精読のため、1問22秒基準・1秒超過ごとに3点減点
        const score = calculatePerformanceScore({
          totalQuestions: questions.length,
          correctCount: nextCorrect,
          averageTimeSec: avgTime,
          targetTimeSec: 22.0,
          penaltyPerSec: 3,
        });

        onComplete({
          part: "reading",
          score,
          accuracyRate: Math.round((nextCorrect / questions.length) * 100),
          responseTimesSec: nextTimes,
          totalQuestions: questions.length,
          correctUnits: nextCorrect,
        });
      }
    },
    [currentQuestion, index, questions.length, onQuestionAdvance, onComplete]
  );

  // PCキーボード数字キー（1〜4）対応
  useEffect(() => {
    if (!currentQuestion) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < currentQuestion.options.length) {
        e.preventDefault();
        handleSelect(idx);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentQuestion, handleSelect]);

  if (!currentQuestion) return null;

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
          <span>
            文章読解 {index + 1} / {questions.length}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-stone-100 dark:bg-gray-700 text-stone-700 dark:text-gray-200 font-medium">
            <BookOpen className="w-3 h-3" />
            <span>{currentQuestion.category}</span>
          </span>
        </div>

        {/* 書籍の紙面を思わせる読書カード（明朝体・広めの行間・段落字下げ） */}
        <article className="p-5 sm:p-6 rounded-xl bg-stone-50 dark:bg-gray-900/80 border border-stone-200 dark:border-gray-700 space-y-3.5">
          <h3 className="font-serif font-bold text-base sm:text-lg text-stone-900 dark:text-gray-100 border-b border-stone-200 dark:border-gray-700 pb-2">
            {currentQuestion.title}
          </h3>
          <div className="space-y-3 font-serif text-sm sm:text-base leading-loose text-stone-800 dark:text-gray-200 tracking-wide">
            {currentQuestion.paragraphs.map((paragraph, pIdx) => (
              <p key={pIdx} className="indent-4">
                {paragraph}
              </p>
            ))}
          </div>
        </article>

        {/* 設問 */}
        <div className="font-bold text-sm sm:text-base text-gray-900 dark:text-white pt-1">
          {currentQuestion.question}
        </div>

        {/* 選択肢 */}
        <div className="space-y-2.5">
          {currentQuestion.options.map((opt, optIdx) => (
            <button
              key={optIdx}
              type="button"
              onClick={() => handleSelect(optIdx)}
              className="w-full text-left px-4 py-3.5 text-sm leading-relaxed font-medium bg-gray-50 hover:bg-blue-50 dark:bg-gray-700/60 dark:hover:bg-blue-900/40 border border-gray-200 dark:border-gray-600 hover:border-blue-500 rounded-xl transition active:scale-[0.99] flex items-start gap-3"
            >
              <span className="w-6 h-6 mt-0.5 rounded-full bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-500 text-xs font-bold flex items-center justify-center flex-shrink-0 text-gray-500">
                {optIdx + 1}
              </span>
              <span className="text-gray-800 dark:text-gray-100">{opt}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
