import { describe, it, expect } from "vitest";
import {
  normalizeFolderPath,
  buildDeckFolderTree,
  collectAllFolderPaths,
  TreeDeckItem,
} from "./folderTree";
import { StudyDeck } from "@/types";

function makeDeck(overrides: Partial<StudyDeck>): StudyDeck {
  return {
    id: overrides.id ?? "deck-1",
    title: overrides.title ?? "テストパック",
    subject: overrides.subject ?? "情報",
    folderPath: overrides.folderPath,
    source: "ai_import",
    questions: [
      {
        id: "q-1",
        prompt: "Q?",
        options: ["A", "B"],
        correctIndex: 0,
      },
    ],
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
    ...overrides,
  };
}

describe("ディレクトリツリー構築・パス正規化ロジック", () => {
  it("全角スラッシュや余分な空白を正規化し最大3階層に制限すること", () => {
    expect(normalizeFolderPath(" 情報 ／ AWS / 基礎 / 余剰 ")).toBe(
      "情報/AWS/基礎"
    );
    expect(normalizeFolderPath("///数学///")).toBe("数学");
    expect(normalizeFolderPath("")).toBe("");
  });

  it("標準フォルダとユーザー教科・サブフォルダを1つの階層ツリーへ統合構築すること", () => {
    const decks: StudyDeck[] = [
      makeDeck({ id: "d1", title: "AWS基礎", subject: "情報", folderPath: "情報/AWS" }),
      makeDeck({ id: "d2", title: "ネットワーク", subject: "情報", folderPath: "情報" }),
      // folderPath未設定の既存データはsubjectで自動分類されること
      makeDeck({ id: "d3", title: "線形代数", subject: "数学" }),
    ];

    const builtins: TreeDeckItem[] = [
      {
        id: "builtin-math-sustain",
        title: "連続・基礎計算",
        questionCount: 12,
        href: "/study/builtin-math-sustain",
        isBuiltin: true,
      },
    ];

    const tree = buildDeckFolderTree(decks, ["英語/リスニング"], builtins);
    expect(tree.map((n) => n.name)).toEqual(["標準", "英語", "情報", "数学"]);
    expect(tree[0].isSystem).toBe(true);
    expect(tree[0].items[0].title).toBe("連続・基礎計算");

    const infoNode = tree.find((n) => n.name === "情報");
    expect(infoNode?.totalDeckCount).toBe(2);
    expect(infoNode?.items).toHaveLength(1);
    expect(infoNode?.children).toHaveLength(1);
    expect(infoNode?.children[0].fullPath).toBe("情報/AWS");
    expect(infoNode?.children[0].items[0].title).toBe("AWS基礎");

    const engNode = tree.find((n) => n.name === "英語");
    expect(engNode?.totalDeckCount).toBe(0);
    expect(engNode?.children[0].fullPath).toBe("英語/リスニング");
  });

  it("全ユーザーフォルダパスを親階層含めて一覧取得できること", () => {
    const decks = [makeDeck({ folderPath: "情報/AWS" })];
    const paths = collectAllFolderPaths(decks, ["数学/微積"]);
    expect(paths).toContain("情報");
    expect(paths).toContain("情報/AWS");
    expect(paths).toContain("数学");
    expect(paths).toContain("数学/微積");
  });
});
