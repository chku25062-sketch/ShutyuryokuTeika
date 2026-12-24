"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Layers,
  Plus,
  Copy,
  Check,
  ExternalLink,
  Sparkles,
  FilePlus2,
  AlertCircle,
  Folder,
} from "lucide-react";
import { StudyDeck, StudyQuestion } from "@/types";
import { BUILTIN_DECK_METAS } from "@/lib/decks/builtinDecks";
import {
  buildAiDeckPrompt,
  CONVERT_EXISTING_QUIZ_PROMPT,
  parseAiDeckInput,
  ParsedDeckDraft,
} from "@/lib/decks/importer";
import {
  buildDeckFolderTree,
  collectAllFolderPaths,
  normalizeFolderPath,
  TreeDeckItem,
} from "@/lib/decks/folderTree";
import {
  addCustomFolder,
  deleteCustomDeck,
  deleteCustomFolder,
  getAllCustomDecks,
  getAllCustomFolders,
  getSessionsByDeckId,
  moveCustomDeckToFolder,
  renameCustomFolder,
  saveCustomDeck,
} from "@/lib/storage";
import {
  DeckDirectoryTree,
  DeckQuickStat,
} from "@/components/decks/DeckDirectoryTree";

type CreateTab = "ai_import" | "manual";

interface ManualQuestionDraft {
  id: string;
  prompt: string;
  passage: string;
  audioText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

function createEmptyManualQuestion(): ManualQuestionDraft {
  return {
    id: `mq-${Math.random().toString(36).slice(2, 8)}`,
    prompt: "",
    passage: "",
    audioText: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    explanation: "",
  };
}

const BUILTIN_TREE_ITEMS: TreeDeckItem[] = [
  ...BUILTIN_DECK_METAS.map((meta) => ({
    id: meta.id,
    title: meta.title,
    questionCount: meta.questionCount,
    href: `/study/${meta.id}`,
    isBuiltin: true,
  })),
  {
    id: "__comprehensive__",
    title: "4種総合テスト",
    questionCount: 10,
    href: "/test/comprehensive",
    isBuiltin: true,
  },
  {
    id: "__quick__",
    title: "クイック計測",
    questionCount: 5,
    href: "/test",
    isBuiltin: true,
  },
];

export default function DecksPage() {
  const [mounted, setMounted] = useState(false);
  const [customDecks, setCustomDecks] = useState<StudyDeck[]>([]);
  const [customFolders, setCustomFolders] = useState<string[]>([]);
  const [deckStats, setDeckStats] = useState<Record<string, DeckQuickStat>>({});
  const [showCreator, setShowCreator] = useState(false);
  const [createTab, setCreateTab] = useState<CreateTab>("ai_import");

  // AIインポート用状態
  const [aiSubject, setAiSubject] = useState("数学");
  const [aiFolderPath, setAiFolderPath] = useState("");
  const [aiTopic, setAiTopic] = useState("");
  const [aiNotes, setAiNotes] = useState("");
  const [aiCount, setAiCount] = useState(8);
  const [aiIncludeAudio, setAiIncludeAudio] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedConvertPrompt, setCopiedConvertPrompt] = useState(false);
  const [rawAiOutput, setRawAiOutput] = useState("");
  const [parsedDraft, setParsedDraft] = useState<ParsedDeckDraft | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<{
    id: string;
    title: string;
  } | null>(null);

  // 手動作成・編集用状態
  const [editingDeckId, setEditingDeckId] = useState<string | undefined>(
    undefined
  );
  const [manualTitle, setManualTitle] = useState("");
  const [manualSubject, setManualSubject] = useState("数学");
  const [manualFolderPath, setManualFolderPath] = useState("");
  const [manualDesc, setManualDesc] = useState("");
  const [manualQuestions, setManualQuestions] = useState<ManualQuestionDraft[]>(
    [createEmptyManualQuestion()]
  );
  const [manualError, setManualError] = useState<string | null>(null);

  const reload = useCallback(() => {
    const decks = getAllCustomDecks();
    setCustomDecks(decks);
    setCustomFolders(getAllCustomFolders());

    const stats: Record<string, DeckQuickStat> = {};
    const allIds = [
      ...BUILTIN_DECK_METAS.map((b) => b.id),
      ...decks.map((d) => d.id),
    ];
    for (const id of allIds) {
      const sessions = getSessionsByDeckId(id);
      stats[id] = {
        count: sessions.length,
        latestAvgSec: sessions[0]?.metrics?.avgResponseSec ?? null,
        latestScore: sessions[0]?.totalScore ?? null,
      };
    }
    setDeckStats(stats);
  }, []);

  useEffect(() => {
    setMounted(true);
    reload();
  }, [reload]);

  const generatedPrompt = buildAiDeckPrompt({
    subject: aiSubject,
    topic: aiTopic || `${aiSubject}の演習`,
    notes: aiNotes,
    questionCount: aiCount,
    includeAudio: aiIncludeAudio,
  });

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(generatedPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      setImportError("クリップボードへのコピーに失敗しました。手動で選択してください。");
    }
  };

  const handleCopyConvertPrompt = async () => {
    try {
      await navigator.clipboard.writeText(CONVERT_EXISTING_QUIZ_PROMPT);
      setCopiedConvertPrompt(true);
      setTimeout(() => setCopiedConvertPrompt(false), 2000);
    } catch {
      setImportError("クリップボードへのコピーに失敗しました。");
    }
  };

  const handlePreviewAiJson = () => {
    setImportError(null);
    setParsedDraft(null);
    const res = parseAiDeckInput(rawAiOutput, {
      title: aiTopic ? `${aiTopic} 演習` : undefined,
      subject: aiSubject,
    });
    if (!res.ok) {
      setImportError(res.message);
      return;
    }
    setParsedDraft(res.draft);
  };

  const handleSaveAiDraft = () => {
    if (!parsedDraft) return;
    const chosenFolder =
      normalizeFolderPath(aiFolderPath) ||
      normalizeFolderPath(parsedDraft.subject) ||
      "一般";
    const saved = saveCustomDeck({
      title: parsedDraft.title,
      subject: chosenFolder.split("/")[0] || parsedDraft.subject,
      folderPath: chosenFolder,
      source: "ai_import",
      description: parsedDraft.description,
      questions: parsedDraft.questions,
    });
    setRawAiOutput("");
    setParsedDraft(null);
    setAiFolderPath("");
    setImportError(null);
    setShowCreator(false);
    setSavedNotice({ id: saved.id, title: saved.title });
    reload();
  };

  const openManualEdit = (deck: StudyDeck) => {
    setEditingDeckId(deck.id);
    setManualTitle(deck.title);
    setManualSubject(deck.subject);
    setManualFolderPath(deck.folderPath ?? deck.subject);
    setManualDesc(deck.description ?? "");
    setManualQuestions(
      deck.questions.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        passage: q.passage ?? "",
        audioText: q.audioText ?? "",
        options: [
          q.options[0] ?? "",
          q.options[1] ?? "",
          q.options[2] ?? "",
          q.options[3] ?? "",
        ],
        correctIndex: q.correctIndex,
        explanation: q.explanation ?? "",
      }))
    );
    setManualError(null);
    setCreateTab("manual");
    setShowCreator(true);
  };

  const resetManualForm = () => {
    setEditingDeckId(undefined);
    setManualTitle("");
    setManualSubject("数学");
    setManualFolderPath("");
    setManualDesc("");
    setManualQuestions([createEmptyManualQuestion()]);
    setManualError(null);
  };

  const handleSaveManualDeck = (e: React.FormEvent) => {
    e.preventDefault();
    setManualError(null);

    if (!manualTitle.trim()) {
      setManualError("パック名を入力してください。");
      return;
    }

    const builtQuestions: StudyQuestion[] = [];
    for (let i = 0; i < manualQuestions.length; i++) {
      const mq = manualQuestions[i];
      if (!mq.prompt.trim()) {
        setManualError(`問${i + 1} の問題文を入力してください。`);
        return;
      }
      const nonEmptyOptions = mq.options.map((o) => o.trim()).filter(Boolean);
      if (nonEmptyOptions.length < 2) {
        setManualError(`問${i + 1} の選択肢は2つ以上入力してください。`);
        return;
      }
      const rawCorrectText = mq.options[mq.correctIndex]?.trim() ?? "";
      const mappedCorrectIdx = nonEmptyOptions.indexOf(rawCorrectText);
      if (mappedCorrectIdx === -1) {
        setManualError(`問${i + 1} の正解に選んだ選択肢が空になっています。`);
        return;
      }

      builtQuestions.push({
        id: mq.id,
        prompt: mq.prompt.trim(),
        passage: mq.passage.trim() || undefined,
        audioText: mq.audioText.trim() || undefined,
        audioLang: mq.audioText.trim() ? "en-US" : undefined,
        options: nonEmptyOptions,
        correctIndex: mappedCorrectIdx,
        explanation: mq.explanation.trim() || undefined,
      });
    }

    const resolvedFolder =
      normalizeFolderPath(manualFolderPath) ||
      normalizeFolderPath(manualSubject) ||
      "一般";

    const saved = saveCustomDeck({
      id: editingDeckId,
      title: manualTitle.trim(),
      subject: resolvedFolder.split("/")[0] || manualSubject.trim() || "一般",
      folderPath: resolvedFolder,
      source: "manual",
      description: manualDesc.trim() || undefined,
      questions: builtQuestions,
    });

    resetManualForm();
    setShowCreator(false);
    setSavedNotice({ id: saved.id, title: saved.title });
    reload();
  };

  const openCreatorForFolder = (folderPath: string) => {
    const normalized = normalizeFolderPath(folderPath);
    const rootSubject = normalized.split("/")[0] || "一般";
    resetManualForm();
    setSavedNotice(null);
    setAiFolderPath(normalized);
    setAiSubject(rootSubject);
    setManualFolderPath(normalized);
    setManualSubject(rootSubject);
    setRawAiOutput("");
    setParsedDraft(null);
    setImportError(null);
    setCreateTab("ai_import");
    setShowCreator(true);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleDeleteDeck = (deck: StudyDeck) => {
    if (confirm(`「${deck.title}」を削除しますか？`)) {
      deleteCustomDeck(deck.id);
      reload();
    }
  };

  const folderTree = buildDeckFolderTree(
    customDecks,
    customFolders,
    BUILTIN_TREE_ITEMS
  );
  const allFolderPaths = collectAllFolderPaths(customDecks, customFolders);

  if (!mounted) {
    return <div className="py-12 text-center text-gray-400">読み込み中...</div>;
  }

  const chatGptLaunchUrl = `https://chatgpt.com/?q=${encodeURIComponent(
    generatedPrompt
  )}`;

  return (
    <div className="space-y-4">
      {/* コンパクトヘッダー */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <Layers className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <span>演習</span>
        </h1>
        <button
          type="button"
          onClick={() => {
            if (showCreator) {
              setShowCreator(false);
            } else {
              resetManualForm();
              setSavedNotice(null);
              setShowCreator(true);
            }
          }}
          className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm transition inline-flex items-center gap-1.5 flex-shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{showCreator ? "閉じる" : "追加・AI取り込み"}</span>
        </button>
      </div>

      {/* 保存完了バナー */}
      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 flex items-center justify-between gap-3 text-xs">
          <span className="text-green-800 dark:text-green-300 font-medium">
            「{savedNotice.title}」を保存しました。
          </span>
          <Link
            href={`/study/${savedNotice.id}`}
            className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white font-bold rounded-lg flex-shrink-0"
          >
            今すぐ演習
          </Link>
        </div>
      )}

      {/* ==================== パック作成・AI取り込みパネル ==================== */}
      {showCreator && (
        <section className="bg-white dark:bg-gray-800 border border-blue-200 dark:border-blue-800 rounded-2xl p-5 shadow-sm space-y-4">
          {(aiFolderPath || manualFolderPath) && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200 truncate">
                <Folder className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
                <span className="truncate">
                  保存先フォルダ：{createTab === "ai_import" ? aiFolderPath || manualFolderPath : manualFolderPath || aiFolderPath}
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setAiFolderPath("");
                  setManualFolderPath("");
                }}
                className="text-[11px] text-gray-500 hover:text-gray-800 flex-shrink-0"
              >
                指定解除
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-900/70">
            <button
              type="button"
              onClick={() => setCreateTab("ai_import")}
              className={`py-2 rounded-lg text-xs font-bold transition inline-flex items-center justify-center gap-1.5 ${
                createTab === "ai_import"
                  ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-300 shadow-sm"
                  : "text-gray-500"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI出力を取り込む</span>
            </button>
            <button
              type="button"
              onClick={() => setCreateTab("manual")}
              className={`py-2 rounded-lg text-xs font-bold transition inline-flex items-center justify-center gap-1.5 ${
                createTab === "manual"
                  ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-300 shadow-sm"
                  : "text-gray-500"
              }`}
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>{editingDeckId ? "パックを編集" : "手動で作成"}</span>
            </button>
          </div>

          {createTab === "ai_import" ? (
            <div className="space-y-4">
              {/* Step 1: プロンプト生成＆外部AI起動 */}
              <div className="space-y-3 p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700">
                <div className="text-xs font-bold text-gray-700 dark:text-gray-200">
                  1. AI向けプロンプトをコピーして問題を作る
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={aiSubject}
                    onChange={(e) => setAiSubject(e.target.value)}
                    placeholder="科目（例：数学、英語）"
                    className="px-3 py-2 text-xs bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg"
                  />
                  <select
                    value={aiCount}
                    onChange={(e) => setAiCount(Number(e.target.value))}
                    className="px-3 py-2 text-xs bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg"
                  >
                    {[5, 8, 10, 12, 15].map((n) => (
                      <option key={n} value={n}>
                        {n}問で作成
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="テーマ（例：線形代数の行列式、TOEIC Part3風）"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg"
                />
                <textarea
                  value={aiNotes}
                  onChange={(e) => setAiNotes(e.target.value)}
                  rows={2}
                  placeholder="（任意）授業メモや重点的に出したい範囲を貼り付け"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg"
                />
                <label className="inline-flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aiIncludeAudio}
                    onChange={(e) => setAiIncludeAudio(e.target.checked)}
                    className="rounded border-gray-300 text-blue-600"
                  />
                  <span>英語リスニング音声用のテキストを含める</span>
                </label>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyPrompt}
                    className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition inline-flex items-center gap-1.5"
                  >
                    {copiedPrompt ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>コピーしました</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>プロンプトをコピー</span>
                      </>
                    )}
                  </button>
                  <a
                    href="https://notebooklm.google.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 hover:border-blue-400 text-gray-700 dark:text-gray-200 text-xs font-semibold rounded-lg inline-flex items-center gap-1"
                  >
                    <span>NotebookLM</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href="https://gemini.google.com/app"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 hover:border-blue-400 text-gray-700 dark:text-gray-200 text-xs font-semibold rounded-lg inline-flex items-center gap-1"
                  >
                    <span>Gemini</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={chatGptLaunchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 hover:border-blue-400 text-gray-700 dark:text-gray-200 text-xs font-semibold rounded-lg inline-flex items-center gap-1"
                  >
                    <span>ChatGPT</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* Step 2: AI出力の貼り付け＆プレビュー保存（通常テキスト・クイズコピー・JSON全対応） */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-200">
                    2. AIの回答（通常テキスト・クイズコピー・JSON）を貼り付け
                  </label>
                  <button
                    type="button"
                    onClick={handleCopyConvertPrompt}
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                  >
                    {copiedConvertPrompt ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>変換依頼をコピー済み</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>クイズUIが出た時の変換依頼をコピー</span>
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  value={rawAiOutput}
                  onChange={(e) => {
                    setRawAiOutput(e.target.value);
                    setImportError(null);
                    setParsedDraft(null);
                  }}
                  rows={5}
                  placeholder="普段通りChatGPT・Gemini・NotebookLMで作った問題テキスト（問題1 / A〜D / 正解・解説）、ChatGPTクイズ画面のコピー、またはJSONをそのまま貼り付けられます"
                  className="w-full px-3 py-2.5 text-xs bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded-xl"
                />

                {importError && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    <span>{importError}</span>
                  </div>
                )}

                {!parsedDraft ? (
                  <button
                    type="button"
                    onClick={handlePreviewAiJson}
                    disabled={!rawAiOutput.trim()}
                    className="w-full py-3 bg-gray-900 hover:bg-gray-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-bold rounded-xl transition"
                  >
                    内容を確認する
                  </button>
                ) : (
                  <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-3">
                    <div className="text-xs space-y-1">
                      <div className="font-bold text-blue-900 dark:text-blue-200">
                        取り込みプレビュー：{parsedDraft.title}（
                        {parsedDraft.subject}・全{parsedDraft.questions.length}問）
                      </div>
                      <p className="text-gray-600 dark:text-gray-300">
                        問1：{parsedDraft.questions[0].prompt}
                      </p>
                      {parsedDraft.autoSynthesizedOptions && (
                        <p className="text-[11px] text-blue-700 dark:text-blue-300">
                          ※入力に選択肢が含まれていなかったため、同パック内の他の正解から4択を自動補完しました（演習時は自動でシャッフルされます）。
                        </p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 flex items-center gap-1">
                        <Folder className="w-3.5 h-3.5 text-amber-500" />
                        <span>保存先フォルダ（/ で階層化・空欄なら「{parsedDraft.subject}」）</span>
                      </label>
                      <input
                        type="text"
                        list="folder-path-suggestions"
                        value={aiFolderPath}
                        onChange={(e) => setAiFolderPath(e.target.value)}
                        placeholder={`例：${parsedDraft.subject}/基礎、情報/AWS`}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-gray-900 border border-blue-300 dark:border-blue-700 rounded-lg"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleSaveAiDraft}
                      className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition"
                    >
                      この演習パックを保存する（ローカル保存）
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* 手動登録・編集フォーム */
            <form onSubmit={handleSaveManualDeck} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="パック名（例：微積・基本公式）"
                  className="px-3 py-2 text-xs bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded-lg"
                  required
                />
                <input
                  type="text"
                  list="folder-path-suggestions"
                  value={manualFolderPath}
                  onChange={(e) => {
                    setManualFolderPath(e.target.value);
                    const root = normalizeFolderPath(e.target.value).split("/")[0];
                    if (root) setManualSubject(root);
                  }}
                  placeholder="保存フォルダ（例：数学/微積、情報/AWS）"
                  className="px-3 py-2 text-xs bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded-lg"
                />
              </div>
              <input
                type="text"
                value={manualDesc}
                onChange={(e) => setManualDesc(e.target.value)}
                placeholder="（任意）ひとことメモ"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded-lg"
              />

              <div className="space-y-3">
                {manualQuestions.map((mq, qIdx) => (
                  <div
                    key={mq.id}
                    className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-700 dark:text-gray-200">
                        問 {qIdx + 1}
                      </span>
                      {manualQuestions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setManualQuestions((prev) =>
                              prev.filter((_, idx) => idx !== qIdx)
                            )
                          }
                          className="text-xs text-red-500 hover:underline"
                        >
                          削除
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={mq.prompt}
                      onChange={(e) => {
                        const val = e.target.value;
                        setManualQuestions((prev) =>
                          prev.map((item, idx) =>
                            idx === qIdx ? { ...item, prompt: val } : item
                          )
                        );
                      }}
                      placeholder="問題文"
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg"
                      required
                    />
                    <input
                      type="text"
                      value={mq.audioText}
                      onChange={(e) => {
                        const val = e.target.value;
                        setManualQuestions((prev) =>
                          prev.map((item, idx) =>
                            idx === qIdx
                              ? { ...item, audioText: val, passage: val }
                              : item
                          )
                        );
                      }}
                      placeholder="（任意）英語リスニング／本文パッセージ"
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {[0, 1, 2, 3].map((optIdx) => (
                        <label
                          key={optIdx}
                          className="flex items-center gap-1.5 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg px-2 py-1.5"
                        >
                          <input
                            type="radio"
                            name={`correct-${mq.id}`}
                            checked={mq.correctIndex === optIdx}
                            onChange={() =>
                              setManualQuestions((prev) =>
                                prev.map((item, idx) =>
                                  idx === qIdx
                                    ? { ...item, correctIndex: optIdx }
                                    : item
                                )
                              )
                            }
                          />
                          <input
                            type="text"
                            value={mq.options[optIdx]}
                            onChange={(e) => {
                              const val = e.target.value;
                              setManualQuestions((prev) =>
                                prev.map((item, idx) => {
                                  if (idx !== qIdx) return item;
                                  const nextOpts: [
                                    string,
                                    string,
                                    string,
                                    string,
                                  ] = [...item.options] as [
                                    string,
                                    string,
                                    string,
                                    string,
                                  ];
                                  nextOpts[optIdx] = val;
                                  return { ...item, options: nextOpts };
                                })
                              );
                            }}
                            placeholder={`選択肢${optIdx + 1}${optIdx < 2 ? "（必須）" : ""}`}
                            className="w-full text-xs bg-transparent focus:outline-none"
                          />
                        </label>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={mq.explanation}
                      onChange={(e) => {
                        const val = e.target.value;
                        setManualQuestions((prev) =>
                          prev.map((item, idx) =>
                            idx === qIdx ? { ...item, explanation: val } : item
                          )
                        );
                      }}
                      placeholder="（任意）解説"
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg"
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  setManualQuestions((prev) => [
                    ...prev,
                    createEmptyManualQuestion(),
                  ])
                }
                className="w-full py-2 border border-dashed border-gray-300 dark:border-gray-600 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-300 hover:border-blue-400"
              >
                + 問題を追加する
              </button>

              {manualError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                  {manualError}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition"
              >
                {editingDeckId ? "変更を保存する" : "マイ演習パックを保存する"}
              </button>
            </form>
          )}
        </section>
      )}

      {/* ==================== 統合ディレクトリツリー（標準＋マイ演習） ==================== */}
      <DeckDirectoryTree
        tree={folderTree}
        allFolderPaths={allFolderPaths}
        deckStats={deckStats}
        onAddFolder={(path) => {
          addCustomFolder(path);
          reload();
        }}
        onAddDeckInFolder={openCreatorForFolder}
        onRenameFolder={(oldPath, newPath) => {
          renameCustomFolder(oldPath, newPath);
          reload();
        }}
        onDeleteFolder={(path) => {
          deleteCustomFolder(path);
          reload();
        }}
        onMoveDeck={(deckId, targetFolder) => {
          moveCustomDeckToFolder(deckId, targetFolder);
          reload();
        }}
        onEditDeck={openManualEdit}
        onDeleteDeck={handleDeleteDeck}
      />
    </div>
  );
}
