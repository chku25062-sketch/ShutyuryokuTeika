"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Folder,
  FolderOpen,
  FolderPlus,
  FolderInput,
  FileText,
  FilePlus2,
  ChevronRight,
  ChevronDown,
  Edit3,
  Trash2,
  Pencil,
  Check,
  X,
} from "lucide-react";
import { StudyDeck } from "@/types";
import { DeckFolderNode } from "@/lib/decks/folderTree";

export interface DeckQuickStat {
  count: number;
  latestAvgSec: number | null;
  latestScore: number | null;
}

interface DeckDirectoryTreeProps {
  tree: DeckFolderNode[];
  allFolderPaths: string[];
  deckStats: Record<string, DeckQuickStat>;
  onAddFolder: (path: string) => void;
  onAddDeckInFolder: (folderPath: string) => void;
  onRenameFolder: (oldPath: string, newPath: string) => void;
  onDeleteFolder: (path: string) => void;
  onMoveDeck: (deckId: string, targetFolder: string) => void;
  onEditDeck: (deck: StudyDeck) => void;
  onDeleteDeck: (deck: StudyDeck) => void;
}

function collectNodePaths(nodes: DeckFolderNode[]): string[] {
  const result: string[] = [];
  for (const n of nodes) {
    result.push(n.fullPath);
    result.push(...collectNodePaths(n.children));
  }
  return result;
}

export function DeckDirectoryTree({
  tree,
  allFolderPaths,
  deckStats,
  onAddFolder,
  onAddDeckInFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveDeck,
  onEditDeck,
  onDeleteDeck,
}: DeckDirectoryTreeProps) {
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [showNewFolderForm, setShowNewFolderForm] = useState(false);
  const [newFolderInput, setNewFolderInput] = useState("");
  const [addingSubUnder, setAddingSubUnder] = useState<string | null>(null);
  const [subFolderName, setSubFolderName] = useState("");
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameInput, setRenameInput] = useState("");
  const [movingDeckId, setMovingDeckId] = useState<string | null>(null);
  const [moveTargetInput, setMoveTargetInput] = useState("");

  const toggleCollapse = (path: string) => {
    setCollapsedMap((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const expandAll = () => setCollapsedMap({});

  const collapseAll = () => {
    const allPaths = collectNodePaths(tree);
    const next: Record<string, boolean> = {};
    for (const p of allPaths) next[p] = true;
    setCollapsedMap(next);
  };

  const handleCreateRootFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderInput.trim()) return;
    onAddFolder(newFolderInput.trim());
    setNewFolderInput("");
    setShowNewFolderForm(false);
  };

  const handleCreateSubFolder = (parentPath: string) => {
    if (!subFolderName.trim()) return;
    onAddFolder(`${parentPath}/${subFolderName.trim()}`);
    setCollapsedMap((prev) => ({ ...prev, [parentPath]: false }));
    setAddingSubUnder(null);
    setSubFolderName("");
  };

  const handleSubmitRename = (oldPath: string) => {
    if (!renameInput.trim()) return;
    const parentSegments = oldPath.split("/").slice(0, -1);
    const nextFullPath =
      parentSegments.length > 0
        ? `${parentSegments.join("/")}/${renameInput.trim()}`
        : renameInput.trim();
    onRenameFolder(oldPath, nextFullPath);
    setRenamingPath(null);
    setRenameInput("");
  };

  const renderNode = (node: DeckFolderNode) => {
    const isCollapsed = Boolean(collapsedMap[node.fullPath]);
    const isSystem = Boolean(node.isSystem);
    const canAddChild = !isSystem && node.depth < 2;

    return (
      <div key={node.fullPath} className="select-none">
        {/* フォルダ行 */}
        <div className="flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/40 transition">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => toggleCollapse(node.fullPath)}
              aria-expanded={!isCollapsed}
              className="flex items-center gap-1.5 min-w-0 text-left"
            >
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
              )}
              {isCollapsed ? (
                <Folder
                  className={`w-4 h-4 flex-shrink-0 ${
                    isSystem
                      ? "text-blue-500 dark:text-blue-400"
                      : "text-amber-500"
                  }`}
                />
              ) : (
                <FolderOpen
                  className={`w-4 h-4 flex-shrink-0 ${
                    isSystem
                      ? "text-blue-500 dark:text-blue-400"
                      : "text-amber-500"
                  }`}
                />
              )}
              {renamingPath !== node.fullPath && (
                <span className="text-sm font-semibold text-gray-800 dark:text-gray-100 truncate">
                  {node.name}
                </span>
              )}
            </button>

            {renamingPath === node.fullPath ? (
              <div className="flex items-center gap-1 flex-1 min-w-0">
                <input
                  type="text"
                  value={renameInput}
                  onChange={(e) => setRenameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSubmitRename(node.fullPath);
                    if (e.key === "Escape") setRenamingPath(null);
                  }}
                  autoFocus
                  className="px-2 py-0.5 text-xs bg-white dark:bg-gray-900 border border-blue-400 rounded w-36 sm:w-48"
                />
                <button
                  type="button"
                  onClick={() => handleSubmitRename(node.fullPath)}
                  aria-label="確定"
                  className="p-1 text-emerald-600"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRenamingPath(null)}
                  aria-label="キャンセル"
                  className="p-1 text-gray-400"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <span className="text-[11px] text-gray-400 flex-shrink-0">
                ({node.totalDeckCount})
              </span>
            )}
          </div>

          {!isSystem && renamingPath !== node.fullPath && (
            <div className="flex items-center gap-0.5 flex-shrink-0">
              <button
                type="button"
                onClick={() => onAddDeckInFolder(node.fullPath)}
                title={`「${node.name}」に問題を取り込み・追加`}
                aria-label={`${node.name}に問題を取り込み・追加`}
                className="p-1 rounded text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
              </button>
              {canAddChild && (
                <button
                  type="button"
                  onClick={() => {
                    setAddingSubUnder(
                      addingSubUnder === node.fullPath ? null : node.fullPath
                    );
                    setSubFolderName("");
                  }}
                  title="サブフォルダを作成"
                  aria-label="サブフォルダを作成"
                  className="p-1 rounded text-gray-400 hover:text-blue-600 transition"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setRenamingPath(node.fullPath);
                  setRenameInput(node.name);
                }}
                title="フォルダ名を変更"
                aria-label="フォルダ名を変更"
                className="p-1 rounded text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (
                    confirm(
                      `フォルダ「${node.fullPath}」を削除しますか？（中の問題集は親フォルダまたは「未分類」へ移動されます）`
                    )
                  ) {
                    onDeleteFolder(node.fullPath);
                  }
                }}
                title="フォルダを削除"
                aria-label="フォルダを削除"
                className="p-1 rounded text-gray-400 hover:text-red-600 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* サブフォルダ作成 */}
        {addingSubUnder === node.fullPath && (
          <div className="ml-6 pl-3 border-l border-gray-200 dark:border-gray-700 py-1.5 flex items-center gap-1.5">
            <input
              type="text"
              value={subFolderName}
              onChange={(e) => setSubFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreateSubFolder(node.fullPath);
                if (e.key === "Escape") setAddingSubUnder(null);
              }}
              placeholder="サブフォルダ名"
              autoFocus
              className="flex-1 max-w-xs px-2.5 py-1 text-xs bg-white dark:bg-gray-900 border border-blue-400 rounded-lg"
            />
            <button
              type="button"
              onClick={() => handleCreateSubFolder(node.fullPath)}
              className="px-2.5 py-1 bg-blue-600 text-white text-xs font-bold rounded-lg"
            >
              追加
            </button>
            <button
              type="button"
              onClick={() => setAddingSubUnder(null)}
              className="p-1 text-gray-400"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 配下の子フォルダ＆パック行（カード分割なし・必要最低限情報のみ） */}
        {!isCollapsed && (
          <div className="ml-4 pl-3 border-l border-gray-200 dark:border-gray-700 space-y-0.5">
            {node.children.map((child) => renderNode(child))}

            {node.items.map((item) => {
              const st = deckStats[item.id];
              const isMoving = !item.isBuiltin && movingDeckId === item.id;
              return (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg hover:bg-blue-50/60 dark:hover:bg-blue-950/30 transition">
                    <Link
                      href={item.href}
                      className="flex items-center gap-2 min-w-0 flex-1 group"
                    >
                      <FileText className="w-4 h-4 text-gray-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 flex-shrink-0 transition" />
                      <span className="text-sm text-gray-800 dark:text-gray-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 font-medium truncate transition">
                        {item.title}
                      </span>
                      <span className="text-[11px] text-gray-400 flex-shrink-0">
                        {item.questionCount}問
                      </span>
                      {st && st.latestScore !== null && (
                        <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 flex-shrink-0">
                          {st.latestScore}点
                        </span>
                      )}
                    </Link>

                    {!item.isBuiltin && item.deck && (
                      <div className="flex items-center gap-0.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (isMoving) {
                              setMovingDeckId(null);
                            } else {
                              setMovingDeckId(item.id);
                              setMoveTargetInput(
                                item.deck?.folderPath ?? item.deck?.subject ?? ""
                              );
                            }
                          }}
                          title="フォルダを移動"
                          aria-label="フォルダを移動"
                          className="p-1 rounded text-gray-400 hover:text-blue-600 transition"
                        >
                          <FolderInput className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => item.deck && onEditDeck(item.deck)}
                          title="編集"
                          aria-label="編集"
                          className="p-1 rounded text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => item.deck && onDeleteDeck(item.deck)}
                          title="削除"
                          aria-label="削除"
                          className="p-1 rounded text-gray-400 hover:text-red-600 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isMoving && (
                    <div className="ml-6 flex flex-wrap items-center gap-1.5 pb-1.5">
                      <input
                        type="text"
                        list="folder-path-suggestions"
                        value={moveTargetInput}
                        onChange={(e) => setMoveTargetInput(e.target.value)}
                        placeholder="移動先（例：情報/AWS）"
                        className="flex-1 min-w-[140px] px-2.5 py-1 text-xs bg-white dark:bg-gray-900 border border-blue-400 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!moveTargetInput.trim()) return;
                          onMoveDeck(item.id, moveTargetInput.trim());
                          setMovingDeckId(null);
                        }}
                        className="px-2.5 py-1 bg-blue-600 text-white text-xs font-bold rounded-lg"
                      >
                        移動
                      </button>
                      <button
                        type="button"
                        onClick={() => setMovingDeckId(null)}
                        className="px-1.5 py-1 text-xs text-gray-400"
                      >
                        取消
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {node.children.length === 0 && node.items.length === 0 && !isSystem && (
              <button
                type="button"
                onClick={() => onAddDeckInFolder(node.fullPath)}
                className="py-1.5 px-2 text-[11px] text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                <FilePlus2 className="w-3 h-3" />
                <span>このフォルダに問題を取り込む・作成</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-3.5 sm:p-4 shadow-sm space-y-3">
      {/* ツリー操作バー */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-gray-100 dark:border-gray-700/60">
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={expandAll}
            className="text-gray-500 hover:text-blue-600 dark:hover:text-blue-400 font-medium"
          >
            すべて展開
          </button>
          <span className="text-gray-300 dark:text-gray-600">/</span>
          <button
            type="button"
            onClick={collapseAll}
            className="text-gray-500 hover:text-blue-600 dark:hover:text-blue-400 font-medium"
          >
            折りたたむ
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowNewFolderForm((prev) => !prev)}
          className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200 inline-flex items-center gap-1 transition"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          <span>フォルダ作成</span>
        </button>
      </div>

      {/* 新規フォルダ作成 */}
      {showNewFolderForm && (
        <form
          onSubmit={handleCreateRootFolder}
          className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700"
        >
          <input
            type="text"
            value={newFolderInput}
            onChange={(e) => setNewFolderInput(e.target.value)}
            placeholder="例：情報/AWS、数学/線形代数（/ で階層化）"
            className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg"
            autoFocus
          />
          <button
            type="submit"
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg"
          >
            作成
          </button>
        </form>
      )}

      <datalist id="folder-path-suggestions">
        {allFolderPaths.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      {/* ツリー本体 */}
      <div className="space-y-1">{tree.map((node) => renderNode(node))}</div>
    </div>
  );
}
