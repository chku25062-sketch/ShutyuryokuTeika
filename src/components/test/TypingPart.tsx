"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Send, ShieldAlert } from "lucide-react";
import { TypingQuestion, PartResult } from "@/types";
import { calculateTextAccuracy, calculateTypingScore } from "@/lib/score";

interface TypingPartProps {
  questions: TypingQuestion[];
  onQuestionAdvance?: (localIndex: number) => void;
  onComplete: (result: PartResult) => void;
}

export function TypingPart({
  questions,
  onQuestionAdvance,
  onComplete,
}: TypingPartProps) {
  const [index, setIndex] = useState(0);
  const [inputValue, setInputValue] = useState("");
  const [guardWarning, setGuardWarning] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const startRef = useRef<number>(Date.now());
  const backspaceCountRef = useRef<number>(0);
  const timesRef = useRef<number[]>([]);
  const accuraciesRef = useRef<number[]>([]);
  const charCountsRef = useRef<number[]>([]);

  const currentQuestion = questions[index];

  useEffect(() => {
    startRef.current = Date.now();
    setGuardWarning(null);
    inputRef.current?.focus();
  }, [index]);

  const submitAnswer = useCallback(
    (finalText: string) => {
      if (!currentQuestion) return;
      const normalized = finalText.trim().toLowerCase();
      if (normalized.length === 0) return;

      const elapsedSec = Math.max(0.5, (Date.now() - startRef.current) / 1000);
      const accuracy = calculateTextAccuracy(currentQuestion.text, normalized);

      const nextTimes = [...timesRef.current, elapsedSec];
      const nextAccuracies = [...accuraciesRef.current, accuracy];
      const nextChars = [...charCountsRef.current, currentQuestion.charCount];

      timesRef.current = nextTimes;
      accuraciesRef.current = nextAccuracies;
      charCountsRef.current = nextChars;

      if (index + 1 < questions.length) {
        const nextIndex = index + 1;
        setIndex(nextIndex);
        setInputValue("");
        setGuardWarning(null);
        onQuestionAdvance?.(nextIndex);
      } else {
        const totalChars = nextChars.reduce((s, c) => s + c, 0);
        const totalTime = nextTimes.reduce((s, t) => s + t, 0);
        const weightedAccuracy =
          nextAccuracies.reduce((sum, acc, i) => sum + acc * nextChars[i], 0) /
          Math.max(1, totalChars);

        const score = calculateTypingScore({
          totalChars,
          weightedAccuracy,
          totalTimeSec: totalTime,
          backspaceCount: backspaceCountRef.current,
        });

        const correctUnits = nextAccuracies.reduce((s, a) => s + a, 0);

        onComplete({
          part: "typing",
          score,
          accuracyRate: Math.round(weightedAccuracy * 100),
          responseTimesSec: nextTimes,
          totalQuestions: questions.length,
          correctUnits,
        });
      }
    },
    [currentQuestion, index, questions.length, onQuestionAdvance, onComplete]
  );

  const handleChange = (rawNextVal: string) => {
    // スマホの自動先頭大文字化を吸収するため小文字へ正規化
    const nextVal = rawNextVal.toLowerCase();

    // 予測変換候補タップ・一括入力ガード：1イベントで2文字以上一気に増加した場合はブロック
    if (nextVal.length - inputValue.length > 1) {
      setGuardWarning(
        "予測変換や貼り付けによる一括入力は使用できません。1文字ずつ入力してください。"
      );
      return;
    }

    if (nextVal.length < inputValue.length) {
      backspaceCountRef.current += inputValue.length - nextVal.length;
    }

    setGuardWarning(null);
    setInputValue(nextVal);

    // 課題文と完全一致したら自動で次問へ進む
    if (currentQuestion && nextVal === currentQuestion.text) {
      submitAnswer(nextVal);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitAnswer(inputValue);
  };

  if (!currentQuestion) return null;

  const chars = Array.from(currentQuestion.text);
  const typedChars = Array.from(inputValue);

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
          <span>
            タイピング（英単語） {index + 1} / {questions.length}
          </span>
          <span>
            {Math.min(typedChars.length, chars.length)} / {chars.length} 文字
          </span>
        </div>

        {/* 単語ごとの意味ヒント（学習価値） */}
        <div className="flex flex-wrap gap-1.5">
          {currentQuestion.words.map((item) => (
            <span
              key={item.word}
              className="text-[11px] px-2.5 py-1 rounded-full bg-gray-100 dark:bg-gray-900/70 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300"
            >
              <strong className="font-mono text-gray-800 dark:text-gray-100">
                {item.word}
              </strong>{" "}
              ({item.meaning})
            </span>
          ))}
        </div>

        {/* リアルタイム文字照合ボックス */}
        <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900/70 border border-gray-200 dark:border-gray-700 font-mono text-lg sm:text-2xl font-bold tracking-wider break-words select-none">
          {chars.map((ch, idx) => {
            if (idx < typedChars.length) {
              const matched = typedChars[idx] === ch;
              return (
                <span
                  key={idx}
                  className={
                    matched
                      ? "text-blue-600 dark:text-blue-400"
                      : "text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-950/60 rounded"
                  }
                >
                  {ch === " " ? "\u00A0" : ch}
                </span>
              );
            }
            return (
              <span key={idx} className="text-gray-700 dark:text-gray-300">
                {ch === " " ? "\u00A0" : ch}
              </span>
            );
          })}
        </div>

        {guardWarning && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span>{guardWarning}</span>
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-3">
          <input
            ref={inputRef}
            type="text"
            inputMode="text"
            lang="en"
            value={inputValue}
            onChange={(e) => handleChange(e.target.value)}
            onPaste={(e) => {
              e.preventDefault();
              setGuardWarning(
                "貼り付けは使用できません。1文字ずつ入力してください。"
              );
            }}
            placeholder="英字キーボードでスペース区切り入力"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="done"
            className="w-full px-4 py-3.5 font-mono text-base sm:text-lg bg-white dark:bg-gray-900 border-2 border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:outline-none rounded-xl transition"
          />

          <button
            type="submit"
            disabled={inputValue.trim().length === 0}
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 dark:disabled:bg-gray-700 text-white font-bold rounded-xl transition flex items-center justify-center gap-2 text-sm"
          >
            <Send className="w-4 h-4" />
            <span>入力を確定して次へ</span>
          </button>
        </form>
      </div>

      <p className="text-center text-xs text-gray-400">
        正確な計測のため、予測変換・貼り付けは無効化されています。完全一致で次へ進みます。
      </p>
    </div>
  );
}
