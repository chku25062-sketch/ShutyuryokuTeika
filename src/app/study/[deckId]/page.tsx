"use client";

import { useEffect, useState, useRef, useCallback, use } from "react";
import Link from "next/link";
import {
  Play,
  Volume2,
  Square,
  Eye,
  EyeOff,
  RotateCcw,
  BookOpen,
  CheckCircle2,
  XCircle,
  ArrowRight,
  AlertCircle,
  Clock,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  Layers,
  Award,
  AlertTriangle,
} from "lucide-react";
import {
  FeedbackMessage,
  FocusCurveSummary,
  LAPSE_REASON_LABELS,
  LapseReason,
  QuestionLog,
  StudyDeck,
  StudyQuestion,
  SubjectiveEnergy,
} from "@/types";
import {
  buildBuiltinDeck,
  BUILTIN_ENGLISH_DECK_ID,
} from "@/lib/decks/builtinDecks";
import {
  getCustomDeckById,
  getSeenEnglishPassageIds,
  getSessionsByDeckId,
  getUserProfile,
  recordSeenEnglishPassageIds,
  saveSession,
  updateSessionLapseReason,
} from "@/lib/storage";
import {
  analyzeFocusCurve,
  calculateStudyFocusScore,
  calculateTimeStability,
  compareDeckProgress,
  DeckProgressComparison,
  getFeedbackForScore,
} from "@/lib/score";
import { syncPendingData } from "@/lib/sync";
import { EnergyLevelSelector } from "@/components/test/EnergyLevelSelector";
import { SubjectiveGapCard } from "@/components/test/SubjectiveGapCard";
import { FocusCurveChart } from "@/components/study/FocusCurveChart";

type Stage = "intro" | "active" | "result";

interface PreparedQuestion {
  original: StudyQuestion;
  shuffledOptions: string[];
  shuffledCorrectIndex: number;
}

interface AnswerRecord {
  question: PreparedQuestion;
  selectedIndex: number;
  isCorrect: boolean;
  responseSec: number;
  replayCount: number;
}

const LAPSE_REASON_KEYS: LapseReason[] = [
  "careless_mistake",
  "skimming",
  "distracted",
  "sleepy",
  "knowledge_gap",
];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function prepareQuestions(
  questions: StudyQuestion[],
  shouldShuffle: boolean
): PreparedQuestion[] {
  const ordered = shouldShuffle ? shuffleArray(questions) : [...questions];
  return ordered.map((q) => {
    if (!shouldShuffle) {
      return {
        original: q,
        shuffledOptions: [...q.options],
        shuffledCorrectIndex: q.correctIndex,
      };
    }
    const indexed = q.options.map((text, idx) => ({ text, idx }));
    const mixed = shuffleArray(indexed);
    const correctIndex = mixed.findIndex((item) => item.idx === q.correctIndex);
    return {
      original: q,
      shuffledOptions: mixed.map((item) => item.text),
      shuffledCorrectIndex: correctIndex >= 0 ? correctIndex : 0,
    };
  });
}

export default function StudyPlayerPage({
  params,
}: {
  params: Promise<{ deckId: string }>;
}) {
  const { deckId } = use(params);

  const [mounted, setMounted] = useState(false);
  const [deck, setDeck] = useState<StudyDeck | null>(null);
  const [stage, setStage] = useState<Stage>("intro");
  const [subjectiveEnergy, setSubjectiveEnergy] = useState<
    SubjectiveEnergy | undefined
  >(undefined);
  const [shuffleEnabled, setShuffleEnabled] = useState(true);
  const [showInstantFeedback, setShowInstantFeedback] = useState(true);
  const [listeningMode, setListeningMode] = useState(true);
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [pastCount, setPastCount] = useState(0);
  const [pastAvgSec, setPastAvgSec] = useState<number | null>(null);

  // 演習中の状態
  const [prepared, setPrepared] = useState<PreparedQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [replayCount, setReplayCount] = useState(0);
  const [showPassageHint, setShowPassageHint] = useState(false);
  const [pendingAnswer, setPendingAnswer] = useState<AnswerRecord | null>(null);

  const questionStartRef = useRef<number>(0);
  const audioTimerStartedRef = useRef<boolean>(false);
  const sessionStartRef = useRef<number>(0);

  // 結果状態
  const [resultState, setResultState] = useState<{
    sessionId: string;
    totalScore: number;
    accuracyRate: number;
    avgResponseSec: number;
    durationSec: number;
    logs: QuestionLog[];
    focusCurve: FocusCurveSummary;
    feedback: FeedbackMessage;
    progress: DeckProgressComparison;
    subjectiveEnergy?: SubjectiveEnergy;
  } | null>(null);
  const [selectedLapseReason, setSelectedLapseReason] = useState<
    LapseReason | undefined
  >(undefined);
  const [showReview, setShowReview] = useState(false);

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const loadDeck = useCallback(() => {
    const seenEnglish = getSeenEnglishPassageIds();
    const builtin = buildBuiltinDeck(deckId, seenEnglish);
    const loaded = builtin ?? getCustomDeckById(deckId);
    setDeck(loaded);

    if (loaded) {
      const hasAudio = loaded.questions.some((q) => Boolean(q.audioText));
      setListeningMode(hasAudio);
      const history = getSessionsByDeckId(loaded.id);
      setPastCount(history.length);
      setPastAvgSec(history[0]?.metrics?.avgResponseSec ?? null);
    }
  }, [deckId]);

  useEffect(() => {
    setMounted(true);
    setSpeechSupported(
      typeof window !== "undefined" && "speechSynthesis" in window
    );
    loadDeck();
    return () => {
      stopSpeech();
    };
  }, [loadDeck, stopSpeech]);

  const speakAudio = useCallback(
    (text: string, lang: "en-US" | "ja-JP" = "en-US", rate = 1.0) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang;
      utter.rate = rate;
      utter.onstart = () => setIsSpeaking(true);
      utter.onend = () => setIsSpeaking(false);
      utter.onerror = () => setIsSpeaking(false);

      // 案A：リスニングモードでは初回再生開始時点を回答タイマー起点とする
      if (!audioTimerStartedRef.current) {
        questionStartRef.current = Date.now();
        audioTimerStartedRef.current = true;
      }
      setReplayCount((prev) => prev + 1);
      window.speechSynthesis.speak(utter);
    },
    []
  );

  const startExercise = () => {
    // 標準パックの場合は毎回最新問題セットを再生成
    const seenEnglish = getSeenEnglishPassageIds();
    const freshDeck = buildBuiltinDeck(deckId, seenEnglish) ?? deck;
    if (!freshDeck) return;
    setDeck(freshDeck);

    const list = prepareQuestions(freshDeck.questions, shuffleEnabled);
    setPrepared(list);
    setCurrentIndex(0);
    setAnswers([]);
    setPendingAnswer(null);
    setReplayCount(0);
    setShowPassageHint(false);
    setResultState(null);
    setSelectedLapseReason(undefined);
    setShowReview(false);

    const now = Date.now();
    sessionStartRef.current = now;
    questionStartRef.current = now;
    audioTimerStartedRef.current = false;
    setStage("active");
  };

  const finishExercise = useCallback(
    (nextAnswers: AnswerRecord[]) => {
      if (!deck) return;

      // 演習完了：集中カーブ・スコア・前回比較・ローカル保存
      const logs: QuestionLog[] = nextAnswers.map((a, idx) => ({
        index: idx + 1,
        responseSec: a.responseSec,
        isCorrect: a.isCorrect,
        replayCount: a.replayCount > 0 ? a.replayCount : undefined,
      }));

      const focusCurve = analyzeFocusCurve(logs);
      const totalCorrect = nextAnswers.filter((a) => a.isCorrect).length;
      const accuracyRate = Math.round((totalCorrect / nextAnswers.length) * 100);
      const stability = calculateTimeStability(logs.map((l) => l.responseSec));
      const avgResponseSec = Math.round(stability.mean * 10) / 10;
      // 1問ごとの正誤確認ON時は解説閲覧時間を除いた純粋な解答時間合計を記録
      const durationSec = showInstantFeedback
        ? Math.max(
            1,
            Math.round(logs.reduce((sum, l) => sum + l.responseSec, 0))
          )
        : Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000));

      const totalScore = calculateStudyFocusScore({
        accuracyRate,
        responseTimeCv: stability.cv,
        freezeCount: focusCurve.freezeCount,
        totalQuestions: logs.length,
        fadeStatus: focusCurve.fadeStatus,
      });

      const feedback = getFeedbackForScore(totalScore);
      const previousSessions = getSessionsByDeckId(deck.id);
      const progress = compareDeckProgress(
        {
          avgResponseSec,
          accuracyRate,
          maxStreak: focusCurve.maxStreak,
          freezeCount: focusCurve.freezeCount,
        },
        previousSessions
      );

      const profile = getUserProfile();
      const saved = saveSession({
        totalScore,
        subScores: {
          memory: totalScore,
          calculation: totalScore,
          typing: totalScore,
          reading: totalScore,
        },
        contextTag: "normal",
        subjectiveEnergy,
        userCategory: profile?.userCategory,
        ageGroup: profile?.ageGroup,
        feedbackType: feedback.type,
        testMode: "study",
        durationSec,
        metrics: {
          accuracyRate,
          avgResponseSec,
          responseTimeSd: stability.sd,
          responseTimeCv: stability.cv,
          stabilityLevel: stability.level,
        },
        deckId: deck.id,
        deckTitle: deck.title,
        questionLogs: logs,
        focusCurve,
      });

      if (deck.id === BUILTIN_ENGLISH_DECK_ID) {
        recordSeenEnglishPassageIds(deck.questions.map((q) => q.id));
      }

      void syncPendingData();

      setResultState({
        sessionId: saved.id,
        totalScore,
        accuracyRate,
        avgResponseSec,
        durationSec,
        logs,
        focusCurve,
        feedback,
        progress,
        subjectiveEnergy,
      });
      setStage("result");
    },
    [deck, showInstantFeedback, subjectiveEnergy]
  );

  const handleProceedNext = useCallback(() => {
    if (!pendingAnswer) return;
    const nextAnswers = [...answers, pendingAnswer];
    setAnswers(nextAnswers);
    setPendingAnswer(null);

    if (currentIndex + 1 < prepared.length) {
      setCurrentIndex(currentIndex + 1);
      setReplayCount(0);
      setShowPassageHint(false);
      // 次の問題が表示された瞬間からタイマーを再開（解説閲覧時間を混ぜない）
      questionStartRef.current = Date.now();
      audioTimerStartedRef.current = false;
      return;
    }

    finishExercise(nextAnswers);
  }, [answers, currentIndex, finishExercise, pendingAnswer, prepared.length]);

  useEffect(() => {
    if (stage !== "active" || !pendingAnswer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleProceedNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stage, pendingAnswer, handleProceedNext]);

  const handleAnswer = (selectedOptionIdx: number) => {
    if (pendingAnswer) return;
    stopSpeech();
    const currentItem = prepared[currentIndex];
    if (!currentItem || !deck) return;

    const rawSec = (Date.now() - questionStartRef.current) / 1000;
    const responseSec =
      Math.round(Math.max(0.1, Math.min(120, rawSec)) * 10) / 10;
    const isCorrect = selectedOptionIdx === currentItem.shuffledCorrectIndex;

    const record: AnswerRecord = {
      question: currentItem,
      selectedIndex: selectedOptionIdx,
      isCorrect,
      responseSec,
      replayCount,
    };

    if (showInstantFeedback) {
      setPendingAnswer(record);
      return;
    }

    const nextAnswers = [...answers, record];
    setAnswers(nextAnswers);

    if (currentIndex + 1 < prepared.length) {
      setCurrentIndex(currentIndex + 1);
      setReplayCount(0);
      setShowPassageHint(false);
      questionStartRef.current = Date.now();
      audioTimerStartedRef.current = false;
      return;
    }

    finishExercise(nextAnswers);
  };

  const handleSelectLapseReason = (reason: LapseReason) => {
    if (!resultState) return;
    const next = selectedLapseReason === reason ? undefined : reason;
    setSelectedLapseReason(next);
    updateSessionLapseReason(resultState.sessionId, next);
  };

  if (!mounted) {
    return <div className="py-12 text-center text-gray-400">読み込み中...</div>;
  }

  if (!deck) {
    return (
      <div className="max-w-md mx-auto py-8 text-center space-y-4">
        <p className="text-sm text-gray-500">指定された演習パックが見つかりませんでした。</p>
        <Link
          href="/decks"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-xl"
        >
          <Layers className="w-4 h-4" />
          <span>演習パック一覧へ</span>
        </Link>
      </div>
    );
  }

  const deckHasAudio = deck.questions.some((q) => Boolean(q.audioText));

  // ==================== ステージ1：開始前 ====================
  if (stage === "intro") {
    return (
      <div className="space-y-4 max-w-lg mx-auto py-2">
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                {deck.subject}
              </span>
              <span className="text-[11px] text-gray-400">
                全{deck.questions.length}問
                {pastCount > 0
                  ? ` ・ 過去${pastCount}回実施${pastAvgSec ? `（前回平均 ${pastAvgSec}秒）` : ""}`
                  : ""}
              </span>
            </div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">
              {deck.title}
            </h1>
            {deck.description && (
              <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                {deck.description}
              </p>
            )}
          </div>

          <EnergyLevelSelector
            value={subjectiveEnergy}
            onChange={setSubjectiveEnergy}
          />

          {/* 演習オプション（コンパクト） */}
          <div className="space-y-2">
            {deckHasAudio && (
              <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>リスニングモード（本文を隠して音声で解く）</span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={listeningMode}
                    onClick={() => setListeningMode((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      listeningMode
                        ? "bg-blue-600"
                        : "bg-gray-300 dark:bg-gray-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                        listeningMode ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                {speechSupported && (
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-gray-200/70 dark:border-gray-700/70">
                    <span className="text-gray-500">読み上げ速度</span>
                    <div className="inline-flex gap-1">
                      {[0.85, 1.0, 1.15].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setSpeechRate(r)}
                          className={`px-2 py-0.5 rounded-md font-semibold transition ${
                            speechRate === r
                              ? "bg-blue-600 text-white"
                              : "bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300"
                          }`}
                        >
                          {r}x
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700">
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                1問ごとに正誤・解説を確認する
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={showInstantFeedback}
                onClick={() => setShowInstantFeedback((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  showInstantFeedback
                    ? "bg-blue-600"
                    : "bg-gray-300 dark:bg-gray-600"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                    showInstantFeedback ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700">
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                問題と選択肢をシャッフルする
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={shuffleEnabled}
                onClick={() => setShuffleEnabled((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  shuffleEnabled
                    ? "bg-blue-600"
                    : "bg-gray-300 dark:bg-gray-600"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                    shuffleEnabled ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={startExercise}
            className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow transition flex items-center justify-center gap-2 text-base"
          >
            <Play className="w-5 h-5" />
            <span>演習を開始する</span>
          </button>
        </div>
      </div>
    );
  }

  // ==================== ステージ3：観察結果・成長比較 ====================
  if (stage === "result" && resultState) {
    const {
      totalScore,
      accuracyRate,
      avgResponseSec,
      logs,
      focusCurve,
      feedback,
      progress,
    } = resultState;
    const freezeSet = new Set(focusCurve.freezeIndices);
    const hasLapseOrMiss =
      accuracyRate < 100 || focusCurve.freezeCount > 0;

    return (
      <div className="space-y-4 max-w-lg mx-auto py-2">
        <section className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
          {/* スコアヘッダー */}
          <div className="text-center space-y-1">
            <div className="text-xs text-gray-400 truncate">{deck.title}</div>
            <div>
              <span className="text-5xl sm:text-6xl font-extrabold text-blue-600 dark:text-blue-400">
                {totalScore}
              </span>
              <span className="text-lg text-gray-400 ml-1">/ 100</span>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
              {feedback.type === "high" ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              ) : feedback.type === "medium" ? (
                <Clock className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 text-red-500" />
              )}
              <span>{feedback.title}</span>
            </div>
          </div>

          {/* 3指標コンパクト帯 */}
          <div className="grid grid-cols-3 gap-2 py-2.5 px-2 rounded-xl bg-gray-50 dark:bg-gray-900/60 text-center">
            <div>
              <div className="text-[11px] text-gray-400">正答率</div>
              <div className="text-base font-extrabold text-gray-900 dark:text-white">
                {accuracyRate}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-gray-400">平均秒数</div>
              <div className="text-base font-extrabold text-gray-900 dark:text-white">
                {avgResponseSec}秒
              </div>
            </div>
            <div>
              <div className="text-[11px] text-gray-400">最大連続正解</div>
              <div className="text-base font-extrabold text-gray-900 dark:text-white">
                {focusCurve.maxStreak}問
              </div>
            </div>
          </div>

          {/* 1演習内の集中カーブSVG＆客観観察コメント */}
          <FocusCurveChart logs={logs} summary={focusCurve} />

          <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 text-xs sm:text-sm text-blue-900 dark:text-blue-200 leading-relaxed">
            {focusCurve.observationComment}
          </div>

          {/* 同じパックでの成長比較（2回目以降） */}
          {progress.attemptCount >= 2 && (
            <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>前回との成長比較（{progress.attemptCount}回目）</span>
                </span>
                <div className="flex items-center gap-1">
                  {progress.isFastestSpeed && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white inline-flex items-center gap-0.5">
                      <Award className="w-3 h-3" />
                      最速更新
                    </span>
                  )}
                  {progress.isBestStreak && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white">
                      連続記録更新
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {progress.previousAvgSec !== null &&
                  progress.avgSecDelta !== null && (
                    <div className="p-2.5 rounded-lg bg-white/80 dark:bg-gray-800/80">
                      <div className="text-[10px] text-gray-400">解答スピード</div>
                      <div className="font-bold text-gray-800 dark:text-gray-100">
                        {progress.previousAvgSec}秒 → {avgResponseSec}秒
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          progress.avgSecDelta < 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : progress.avgSecDelta > 0
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-gray-400"
                        }`}
                      >
                        {progress.avgSecDelta < 0
                          ? `${progress.avgSecDelta}秒 スピードアップ`
                          : progress.avgSecDelta > 0
                          ? `+${progress.avgSecDelta}秒`
                          : "変化なし"}
                      </div>
                    </div>
                  )}

                {progress.previousAccuracy !== null &&
                  progress.accuracyDelta !== null && (
                    <div className="p-2.5 rounded-lg bg-white/80 dark:bg-gray-800/80">
                      <div className="text-[10px] text-gray-400">正答率</div>
                      <div className="font-bold text-gray-800 dark:text-gray-100">
                        {progress.previousAccuracy}% → {accuracyRate}%
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          progress.accuracyDelta > 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : progress.accuracyDelta < 0
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-gray-400"
                        }`}
                      >
                        {progress.accuracyDelta > 0
                          ? `+${progress.accuracyDelta}pt`
                          : progress.accuracyDelta < 0
                          ? `${progress.accuracyDelta}pt`
                          : "変化なし"}
                      </div>
                    </div>
                  )}
              </div>
            </div>
          )}

          {/* 主観 vs 実測ギャップカード */}
          {resultState.subjectiveEnergy !== undefined && (
            <SubjectiveGapCard
              subjectiveEnergy={resultState.subjectiveEnergy}
              totalScore={totalScore}
            />
          )}

          {/* 崩れ方原因の1タップ自己観察記録（ミスまたはフリーズがあった時のみ表示） */}
          {hasLapseOrMiss && (
            <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                  <span>ミス・フリーズの主な原因（任意・1タップ）</span>
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {LAPSE_REASON_KEYS.map((key) => {
                  const active = selectedLapseReason === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectLapseReason(key)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                        active
                          ? "bg-blue-600 border-blue-600 text-white"
                          : "bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-blue-400"
                      }`}
                    >
                      {LAPSE_REASON_LABELS[key]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 問題の振り返り・解説（折りたたみ） */}
          <div className="pt-1 border-t border-gray-100 dark:border-gray-700/60">
            <button
              type="button"
              onClick={() => setShowReview((prev) => !prev)}
              aria-expanded={showReview}
              className="w-full py-2 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>
                {showReview
                  ? "問題の振り返り・解説を閉じる"
                  : "問題の振り返り・解説を見る"}
              </span>
              {showReview ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {showReview && (
              <div className="space-y-3 pt-3">
                {answers.map((ans, idx) => {
                  const qNum = idx + 1;
                  const isFreeze = freezeSet.has(qNum);
                  return (
                    <div
                      key={qNum}
                      className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                        !ans.isCorrect
                          ? "bg-red-50/50 dark:bg-red-950/20 border-red-200 dark:border-red-900/60"
                          : isFreeze
                          ? "bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60"
                          : "bg-gray-50 dark:bg-gray-900/50 border-gray-200 dark:border-gray-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-gray-800 dark:text-gray-100">
                          問{qNum}（{ans.responseSec}秒）
                        </span>
                        <div className="flex items-center gap-1">
                          {isFreeze && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 font-semibold text-[10px]">
                              フリーズ
                            </span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${
                              ans.isCorrect
                                ? "bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300"
                                : "bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300"
                            }`}
                          >
                            {ans.isCorrect ? "正解" : "ミス"}
                          </span>
                        </div>
                      </div>
                      <p className="font-medium text-gray-800 dark:text-gray-200">
                        {ans.question.original.prompt}
                      </p>
                      <div className="text-gray-600 dark:text-gray-300">
                        正解：
                        <strong>
                          {
                            ans.question.shuffledOptions[
                              ans.question.shuffledCorrectIndex
                            ]
                          }
                        </strong>
                        {!ans.isCorrect && (
                          <span className="text-red-600 dark:text-red-400 ml-2">
                            （選択：{ans.question.shuffledOptions[ans.selectedIndex]}）
                          </span>
                        )}
                      </div>
                      {ans.question.original.explanation && (
                        <p className="text-gray-500 dark:text-gray-400 leading-relaxed pt-0.5">
                          {ans.question.original.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 次アクション */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSubjectiveEnergy(undefined);
              loadDeck();
              setStage("intro");
            }}
            className="py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition text-sm inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            <span>もう一度演習</span>
          </button>
          <Link
            href="/decks"
            className="py-3.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 font-semibold rounded-xl transition text-sm inline-flex items-center justify-center gap-1.5"
          >
            <Layers className="w-4 h-4" />
            <span>演習一覧へ</span>
          </Link>
        </div>
      </div>
    );
  }

  // ==================== ステージ2：演習実行中 ====================
  const currentQ = prepared[currentIndex];
  if (!currentQ) return null;

  const hasAudio = Boolean(currentQ.original.audioText);
  const hasPassage = Boolean(currentQ.original.passage);
  const shouldHidePassage = hasAudio && listeningMode && !showPassageHint;

  return (
    <div className="space-y-4 max-w-lg mx-auto py-2">
      {/* 進捗ヘッダー */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-gray-500">
          <span className="truncate font-medium">{deck.title}</span>
          <span className="flex-shrink-0 font-semibold">
            問 {currentIndex + 1} / {prepared.length}
          </span>
        </div>
        <div className="w-full bg-gray-200 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
          <div
            className="bg-blue-600 h-full transition-all duration-300"
            style={{
              width: `${((currentIndex + 1) / prepared.length) * 100}%`,
            }}
          />
        </div>
      </div>

      {/* 問題カード */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
        {/* 英語音声プレイヤー（audioTextがある場合） */}
        {hasAudio && currentQ.original.audioText && (
          <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (isSpeaking) {
                    stopSpeech();
                  } else {
                    speakAudio(
                      currentQ.original.audioText ?? "",
                      currentQ.original.audioLang ?? "en-US",
                      speechRate
                    );
                  }
                }}
                disabled={!speechSupported}
                className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-bold rounded-xl text-sm transition inline-flex items-center justify-center gap-2"
              >
                {isSpeaking ? (
                  <>
                    <Square className="w-4 h-4" />
                    <span>再生を停止</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4" />
                    <span>
                      {replayCount === 0
                        ? `音声を再生（${speechRate}x）`
                        : `もう一度聴く（${replayCount}回再生済み）`}
                    </span>
                  </>
                )}
              </button>
            </div>

            {!speechSupported && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                このブラウザは音声読み上げに非対応のため、本文を表示して解答してください。
              </p>
            )}

            {hasPassage && listeningMode && (
              <button
                type="button"
                onClick={() => setShowPassageHint((prev) => !prev)}
                className="w-full text-xs text-blue-700 dark:text-blue-300 hover:underline inline-flex items-center justify-center gap-1"
              >
                {showPassageHint ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>英文を隠す</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>聴き取れない場合は英文を見る</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* 本文パッセージ */}
        {hasPassage && (!shouldHidePassage || !speechSupported) && (
          <div className="p-4 rounded-xl bg-amber-50/40 dark:bg-gray-900/70 border border-gray-200 dark:border-gray-700 text-sm leading-relaxed text-gray-800 dark:text-gray-200 font-serif whitespace-pre-wrap">
            {currentQ.original.passage}
          </div>
        )}

        {/* 設問文 */}
        <div
          className={`font-bold text-gray-900 dark:text-white leading-snug ${
            !hasPassage && !hasAudio
              ? "text-2xl sm:text-3xl text-center py-3"
              : "text-base sm:text-lg"
          }`}
        >
          {currentQ.original.prompt}
        </div>

        {/* 選択肢 */}
        <div
          className={
            !hasPassage && !hasAudio
              ? "grid grid-cols-2 gap-3"
              : "space-y-2.5"
          }
        >
          {currentQ.shuffledOptions.map((opt, idx) => {
            const isAnswered = pendingAnswer !== null;
            const isCorrectOption = idx === currentQ.shuffledCorrectIndex;
            const isSelectedOption = pendingAnswer?.selectedIndex === idx;

            let optionColorClass =
              "border-gray-200 dark:border-gray-600 hover:border-blue-500 bg-gray-50 hover:bg-blue-50 dark:bg-gray-700/60 dark:hover:bg-blue-900/40";
            if (isAnswered) {
              if (isCorrectOption) {
                optionColorClass =
                  "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200";
              } else if (isSelectedOption) {
                optionColorClass =
                  "border-red-500 bg-red-50 dark:bg-red-950/50 text-red-900 dark:text-red-200";
              } else {
                optionColorClass =
                  "border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40 text-gray-400 opacity-60";
              }
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={isAnswered}
                onClick={() => handleAnswer(idx)}
                className={`w-full border rounded-xl transition flex items-center gap-2 ${
                  !isAnswered ? "active:scale-[0.98]" : "cursor-default"
                } ${optionColorClass} ${
                  !hasPassage && !hasAudio
                    ? "py-4 px-3 text-xl font-bold justify-center"
                    : "py-3.5 px-4 text-sm font-medium text-left justify-between"
                }`}
              >
                <span>{opt}</span>
                {isAnswered && isCorrectOption && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                )}
                {isAnswered && isSelectedOption && !isCorrectOption && (
                  <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* 1問ごとの正誤・解説フィードバック（回答直後に表示・タイマー停止中） */}
        {pendingAnswer && (
          <div
            className={`p-4 rounded-xl border space-y-3 ${
              pendingAnswer.isCorrect
                ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70"
                : "bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-800/70"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div
                className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                  pendingAnswer.isCorrect
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-red-700 dark:text-red-300"
                }`}
              >
                {pendingAnswer.isCorrect ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <XCircle className="w-4 h-4" />
                )}
                <span>{pendingAnswer.isCorrect ? "正解" : "不正解"}</span>
              </div>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                回答時間 {pendingAnswer.responseSec}秒
              </span>
            </div>

            {!pendingAnswer.isCorrect && (
              <div className="text-xs text-gray-700 dark:text-gray-200">
                正解：
                <strong>
                  {currentQ.shuffledOptions[currentQ.shuffledCorrectIndex]}
                </strong>
              </div>
            )}

            {currentQ.original.explanation && (
              <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed">
                {currentQ.original.explanation}
              </p>
            )}

            <button
              type="button"
              onClick={handleProceedNext}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-sm transition inline-flex items-center justify-center gap-1.5"
            >
              <span>
                {currentIndex + 1 < prepared.length
                  ? "次の問題へ"
                  : "結果を見る"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
