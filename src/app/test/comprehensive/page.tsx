"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Brain,
  Calculator,
  Keyboard,
  BookOpen,
  Play,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  MemoryQuestion,
  CalculationQuestion,
  TypingQuestion,
  ReadingQuestion,
  PartResult,
  SubTestKey,
  SubTestScore,
  SessionMetrics,
  FeedbackMessage,
  SubjectiveEnergy,
} from "@/types";
import { generateMemoryQuestions } from "@/lib/generators/memory";
import { generateCalculationQuestions } from "@/lib/generators/calculation";
import { generateTypingQuestions } from "@/lib/generators/typing";
import { generateReadingQuestions } from "@/lib/generators/reading";
import {
  calculateTotalScore,
  calculateNormalizedStability,
  getFeedbackForScore,
} from "@/lib/score";
import {
  saveSession,
  getUserProfile,
  getSeenReadingTemplateIds,
  recordSeenReadingTemplateIds,
} from "@/lib/storage";
import { syncPendingData } from "@/lib/sync";
import { MemoryPart } from "@/components/test/MemoryPart";
import { CalculationPart } from "@/components/test/CalculationPart";
import { TypingPart } from "@/components/test/TypingPart";
import { ReadingPart } from "@/components/test/ReadingPart";
import { TestResultView } from "@/components/test/TestResultView";
import { EnergyLevelSelector } from "@/components/test/EnergyLevelSelector";

type Stage = "intro" | "intermission" | "active" | "result";

interface PartMeta {
  key: SubTestKey;
  title: string;
  count: number;
  offset: number;
  instruction: string;
  icon: React.ReactNode;
}

const TOTAL_QUESTIONS = 10;

interface GeneratedSet {
  memory: MemoryQuestion[];
  calculation: CalculationQuestion[];
  typing: TypingQuestion[];
  reading: ReadingQuestion[];
}

function createQuestionSet(includeCalculus: boolean): GeneratedSet {
  const seenReading = getSeenReadingTemplateIds();
  return {
    memory: generateMemoryQuestions({
      count: 2,
      pairsPerQuestion: 3,
      displayDurationMs: 5000,
    }),
    calculation: generateCalculationQuestions({
      count: 3,
      includeCalculus,
    }),
    typing: generateTypingQuestions({ count: 2, wordsPerQuestion: 3 }),
    reading: generateReadingQuestions({
      count: 3,
      excludeTemplateIds: seenReading,
    }),
  };
}

export default function ComprehensiveTestPage() {
  const [stage, setStage] = useState<Stage>("intro");
  const [partIndex, setPartIndex] = useState(0);
  const [localQuestionIndex, setLocalQuestionIndex] = useState(0);
  const [includeCalculus, setIncludeCalculus] = useState(true);
  const [showPartGuide, setShowPartGuide] = useState(false);
  const [subjectiveEnergy, setSubjectiveEnergy] = useState<
    SubjectiveEnergy | undefined
  >(undefined);
  const [questionSet, setQuestionSet] = useState<GeneratedSet | null>(null);

  const [finalResult, setFinalResult] = useState<{
    totalScore: number;
    subScores: SubTestScore;
    durationSec: number;
    metrics: SessionMetrics;
    feedback: FeedbackMessage;
    subjectiveEnergy?: SubjectiveEnergy;
  } | null>(null);

  const sessionStartRef = useRef<number>(0);
  const partResultsRef = useRef<Partial<Record<SubTestKey, PartResult>>>({});

  // プロフィールのユーザー分類に応じて計算のデフォルトを自動調整
  useEffect(() => {
    const profile = getUserProfile();
    if (
      profile?.userCategory === "working_adult" ||
      profile?.userCategory === "other"
    ) {
      setIncludeCalculus(false);
    } else {
      setIncludeCalculus(true);
    }
  }, []);

  const partFlow: PartMeta[] = [
    {
      key: "memory",
      title: "パート1：短期暗記（英単語）",
      count: 2,
      offset: 0,
      instruction:
        "5秒間表示される3組の英単語と日本語訳を記憶し、消えた直後に問われた単語の意味を4択から選んでください。",
      icon: <Brain className="w-5 h-5" />,
    },
    {
      key: "calculation",
      title: includeCalculus
        ? "パート2：計算（四則・微積）"
        : "パート2：計算（四則・方程式）",
      count: 3,
      offset: 2,
      instruction: includeCalculus
        ? "四則・方程式、微分係数、定積分の3問が出題されます。できるだけ素早く正確に選択肢を選んでください。"
        : "2段階四則演算および一次方程式の3問が出題されます。できるだけ素早く正確に選択肢を選んでください。",
      icon: <Calculator className="w-5 h-5" />,
    },
    {
      key: "typing",
      title: "パート3：タイピング（英単語）",
      count: 2,
      offset: 5,
      instruction:
        "表示される3つの英単語をスペース区切りで1文字ずつ入力してください。予測変換や貼り付けは無効化されています。",
      icon: <Keyboard className="w-5 h-5" />,
    },
    {
      key: "reading",
      title: "パート4：文章読解（エッセイ）",
      count: 3,
      offset: 7,
      instruction:
        "本の一節のような短い論説・エッセイを読み、設問に対して最も適切な選択肢を選んでください。",
      icon: <BookOpen className="w-5 h-5" />,
    },
  ];

  const startNewSession = useCallback(() => {
    const newSet = createQuestionSet(includeCalculus);
    setQuestionSet(newSet);
    partResultsRef.current = {};
    setPartIndex(0);
    setLocalQuestionIndex(0);
    setFinalResult(null);
    sessionStartRef.current = Date.now();
    setStage("intermission");
  }, [includeCalculus]);

  const handleRetry = useCallback(() => {
    setSubjectiveEnergy(undefined);
    setFinalResult(null);
    setStage("intro");
  }, []);

  const handleStartPart = () => {
    setLocalQuestionIndex(0);
    setStage("active");
  };

  const handlePartComplete = useCallback(
    (partResult: PartResult) => {
      partResultsRef.current = {
        ...partResultsRef.current,
        [partResult.part]: partResult,
      };

      if (partIndex + 1 < 4) {
        setPartIndex((prev) => prev + 1);
        setLocalQuestionIndex(0);
        setStage("intermission");
        return;
      }

      // 全4パート完了：総合スコア・安定度・ローカル保存
      const mem = partResultsRef.current.memory;
      const calc = partResultsRef.current.calculation;
      const typ = partResultsRef.current.typing;
      const read = partResultsRef.current.reading;

      if (!mem || !calc || !typ || !read) return;

      const subScores: SubTestScore = {
        memory: mem.score,
        calculation: calc.score,
        typing: typ.score,
        reading: read.score,
      };
      const totalScore = calculateTotalScore(subScores);
      const feedback = getFeedbackForScore(totalScore);
      const durationSec = Math.max(
        1,
        Math.round((Date.now() - sessionStartRef.current) / 1000)
      );

      const totalCorrectUnits =
        mem.correctUnits +
        calc.correctUnits +
        typ.correctUnits +
        read.correctUnits;
      const accuracyRate = Math.round(
        (totalCorrectUnits / TOTAL_QUESTIONS) * 100
      );

      const stabilityStats = calculateNormalizedStability([
        mem.responseTimesSec,
        calc.responseTimesSec,
        typ.responseTimesSec,
        read.responseTimesSec,
      ]);

      const metrics: SessionMetrics = {
        accuracyRate,
        avgResponseSec: stabilityStats.avgResponseSec,
        responseTimeSd: stabilityStats.responseTimeSd,
        responseTimeCv: stabilityStats.responseTimeCv,
        stabilityLevel: stabilityStats.stabilityLevel,
      };

      const profile = getUserProfile();
      saveSession({
        totalScore,
        subScores,
        contextTag: "normal",
        subjectiveEnergy,
        userCategory: profile?.userCategory,
        ageGroup: profile?.ageGroup,
        feedbackType: feedback.type,
        testMode: "comprehensive",
        durationSec,
        metrics,
      });

      if (questionSet) {
        recordSeenReadingTemplateIds(
          questionSet.reading.map((q) => q.templateId)
        );
      }

      // オフラインファーストを維持しつつ、オンライン時はバックグラウンドで非同期同期
      void syncPendingData();

      setFinalResult({
        totalScore,
        subScores,
        durationSec,
        metrics,
        feedback,
        subjectiveEnergy,
      });
      setStage("result");
    },
    [partIndex, questionSet, subjectiveEnergy]
  );

  // 結果画面
  if (stage === "result" && finalResult) {
    return (
      <TestResultView
        totalScore={finalResult.totalScore}
        subScores={finalResult.subScores}
        durationSec={finalResult.durationSec}
        metrics={finalResult.metrics}
        feedback={finalResult.feedback}
        subjectiveEnergy={finalResult.subjectiveEnergy}
        onRetry={handleRetry}
      />
    );
  }

  // イントロ画面（スマホでもスクロール不要で即開始できるスリム構成）
  if (stage === "intro") {
    return (
      <div className="space-y-4 max-w-lg mx-auto py-2">
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">
              4種総合テスト
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              全10問・約3分で今の集中力を計測します
            </p>
          </div>

          {/* テスト開始前の主観的な元気度（5段階・スキップ可） */}
          <EnergyLevelSelector
            value={subjectiveEnergy}
            onChange={setSubjectiveEnergy}
          />

          {/* 計算パートの微積ON/OFF（1行スリムトグル） */}
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700">
            <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
              計算パートに微分・積分を含める
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={includeCalculus}
              onClick={() => setIncludeCalculus((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                includeCalculus
                  ? "bg-blue-600"
                  : "bg-gray-300 dark:bg-gray-600"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                  includeCalculus ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={startNewSession}
            className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow transition flex items-center justify-center gap-2 text-base"
          >
            <Play className="w-5 h-5" />
            <span>計測を開始する</span>
          </button>

          {/* 4パートの詳細（折りたたみ） */}
          <div className="pt-1 border-t border-gray-100 dark:border-gray-700/60">
            <button
              type="button"
              onClick={() => setShowPartGuide((prev) => !prev)}
              aria-expanded={showPartGuide}
              className="w-full py-1.5 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition"
            >
              <span>
                {showPartGuide
                  ? "出題内容を閉じる"
                  : "出題内容を見る（4分野・全10問）"}
              </span>
              {showPartGuide ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {showPartGuide && (
              <div className="space-y-2 pt-2.5">
                {partFlow.map((part) => (
                  <div
                    key={part.key}
                    className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700/60"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="text-blue-600 dark:text-blue-400">
                        {part.icon}
                      </div>
                      <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                        {part.title}
                      </span>
                    </div>
                    <span className="text-xs text-gray-400">{part.count}問</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const currentMeta = partFlow[partIndex];
  const overallQuestionNum = Math.min(
    TOTAL_QUESTIONS,
    currentMeta.offset + localQuestionIndex + 1
  );
  const progressPct =
    stage === "intermission"
      ? (currentMeta.offset / TOTAL_QUESTIONS) * 100
      : (overallQuestionNum / TOTAL_QUESTIONS) * 100;

  return (
    <div className="space-y-5 max-w-lg mx-auto py-2">
      {/* 4フェーズ進捗ステッパー */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-4 gap-1.5">
          {partFlow.map((p, idx) => {
            const isCurrent = idx === partIndex;
            const isDone = idx < partIndex;
            return (
              <div
                key={p.key}
                className={`flex flex-col items-center gap-1 py-2 px-1 rounded-xl border text-[11px] font-semibold transition ${
                  isCurrent
                    ? "bg-blue-50 dark:bg-blue-950/50 border-blue-400 dark:border-blue-600 text-blue-700 dark:text-blue-300"
                    : isDone
                    ? "bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800 text-green-700 dark:text-green-400"
                    : "bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700 text-gray-400"
                }`}
              >
                {p.icon}
                <span className="truncate">
                  {p.key === "memory"
                    ? "英単語"
                    : p.key === "calculation"
                    ? "計算"
                    : p.key === "typing"
                    ? "入力"
                    : "読解"}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-xs text-gray-500">
          <span>{currentMeta.title}</span>
          <span>
            全体進捗{" "}
            {stage === "intermission" ? currentMeta.offset : overallQuestionNum}{" "}
            / {TOTAL_QUESTIONS} 問
          </span>
        </div>

        <div className="w-full bg-gray-200 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
          <div
            className="bg-blue-600 h-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* パート開始前インターミッション */}
      {stage === "intermission" && (
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-6 shadow-sm text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
            {currentMeta.icon}
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">
              {currentMeta.title}（{currentMeta.count}問）
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
              {currentMeta.instruction}
            </p>
          </div>
          <button
            type="button"
            onClick={handleStartPart}
            className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition flex items-center justify-center gap-2"
          >
            <span>このパートを始める</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 各パート実行UI */}
      {stage === "active" && questionSet && (
        <>
          {currentMeta.key === "memory" && (
            <MemoryPart
              questions={questionSet.memory}
              onQuestionAdvance={setLocalQuestionIndex}
              onComplete={handlePartComplete}
            />
          )}
          {currentMeta.key === "calculation" && (
            <CalculationPart
              questions={questionSet.calculation}
              onQuestionAdvance={setLocalQuestionIndex}
              onComplete={handlePartComplete}
            />
          )}
          {currentMeta.key === "typing" && (
            <TypingPart
              questions={questionSet.typing}
              onQuestionAdvance={setLocalQuestionIndex}
              onComplete={handlePartComplete}
            />
          )}
          {currentMeta.key === "reading" && (
            <ReadingPart
              questions={questionSet.reading}
              onQuestionAdvance={setLocalQuestionIndex}
              onComplete={handlePartComplete}
            />
          )}
        </>
      )}
    </div>
  );
}
