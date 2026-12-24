import { StudyDeck } from "@/types";

export interface TreeDeckItem {
  id: string;
  title: string;
  questionCount: number;
  href: string;
  isBuiltin: boolean;
  deck?: StudyDeck;
}

export interface DeckFolderNode {
  name: string;
  fullPath: string;
  depth: number;
  isSystem?: boolean; // 「標準」フォルダなどリネーム・削除不可の組み込みフォルダ
  children: DeckFolderNode[];
  items: TreeDeckItem[];
  totalDeckCount: number;
}

/**
 * フォルダパスを正規化する（全角スラッシュ・前後空白・連続スラッシュを除去し最大3階層に整える）
 */
export function normalizeFolderPath(raw: string | undefined | null): string {
  if (!raw) return "";
  const segments = raw
    .replace(/[／\\]/g, "/")
    .split("/")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== "." && s !== "..")
    .slice(0, 3)
    .map((s) => s.slice(0, 24));
  return segments.join("/");
}

/**
 * パックの実効フォルダパスを取得する（folderPath未設定の既存データはsubjectをルートフォルダ扱い）
 */
export function getDeckEffectiveFolderPath(deck: StudyDeck): string {
  const normalized = normalizeFolderPath(deck.folderPath);
  if (normalized) return normalized;
  const fromSubject = normalizeFolderPath(deck.subject);
  return fromSubject || "未分類";
}

/**
 * 標準パック・マイ演習パック・ユーザー作成フォルダを1つの階層ディレクトリツリーへ統合構築する
 */
export function buildDeckFolderTree(
  decks: StudyDeck[],
  customFolders: string[] = [],
  builtinItems: TreeDeckItem[] = []
): DeckFolderNode[] {
  interface MutableNode {
    name: string;
    fullPath: string;
    depth: number;
    childMap: Map<string, MutableNode>;
    items: TreeDeckItem[];
  }

  const rootMap = new Map<string, MutableNode>();

  const ensurePath = (rawPath: string): MutableNode | null => {
    const clean = normalizeFolderPath(rawPath);
    if (!clean) return null;
    const segments = clean.split("/");
    let currentMap = rootMap;
    let currentPath = "";
    let node: MutableNode | null = null;

    for (let depth = 0; depth < segments.length; depth++) {
      const seg = segments[depth];
      currentPath = currentPath ? `${currentPath}/${seg}` : seg;
      let existing = currentMap.get(seg);
      if (!existing) {
        existing = {
          name: seg,
          fullPath: currentPath,
          depth,
          childMap: new Map(),
          items: [],
        };
        currentMap.set(seg, existing);
      }
      node = existing;
      currentMap = existing.childMap;
    }

    return node;
  };

  for (const folder of customFolders) {
    ensurePath(folder);
  }

  for (const deck of decks) {
    const path = getDeckEffectiveFolderPath(deck);
    const target = ensurePath(path);
    if (target) {
      target.items.push({
        id: deck.id,
        title: deck.title,
        questionCount: deck.questions.length,
        href: `/study/${deck.id}`,
        isBuiltin: false,
        deck,
      });
    }
  }

  const finalize = (map: Map<string, MutableNode>): DeckFolderNode[] => {
    const nodes = Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name, "ja")
    );
    return nodes.map((n) => {
      const children = finalize(n.childMap);
      const sortedItems = [...n.items].sort((a, b) => {
        const ta = a.deck ? new Date(a.deck.updatedAt).getTime() : 0;
        const tb = b.deck ? new Date(b.deck.updatedAt).getTime() : 0;
        return tb - ta;
      });
      const childTotal = children.reduce(
        (sum, c) => sum + c.totalDeckCount,
        0
      );
      return {
        name: n.name,
        fullPath: n.fullPath,
        depth: n.depth,
        children,
        items: sortedItems,
        totalDeckCount: sortedItems.length + childTotal,
      };
    });
  };

  const userTree = finalize(rootMap);

  if (builtinItems.length === 0) {
    return userTree;
  }

  const builtinRoot: DeckFolderNode = {
    name: "標準",
    fullPath: "__builtin__",
    depth: 0,
    isSystem: true,
    children: [],
    items: builtinItems,
    totalDeckCount: builtinItems.length,
  };

  return [builtinRoot, ...userTree];
}

/**
 * 選択UI用に存在するすべてのユーザーフォルダパスを重複排除・ソートして返す
 */
export function collectAllFolderPaths(
  decks: StudyDeck[],
  customFolders: string[] = []
): string[] {
  const pathSet = new Set<string>();

  const addWithParents = (rawPath: string) => {
    const clean = normalizeFolderPath(rawPath);
    if (!clean) return;
    const segs = clean.split("/");
    let acc = "";
    for (const s of segs) {
      acc = acc ? `${acc}/${s}` : s;
      pathSet.add(acc);
    }
  };

  for (const f of customFolders) addWithParents(f);
  for (const d of decks) addWithParents(getDeckEffectiveFolderPath(d));

  return Array.from(pathSet).sort((a, b) => a.localeCompare(b, "ja"));
}
