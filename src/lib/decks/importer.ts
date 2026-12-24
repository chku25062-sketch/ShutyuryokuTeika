import { z } from "zod";
import { StudyQuestion } from "@/types";

export interface PromptBuilderOptions {
  subject: string;
  topic: string;
  notes?: string;
  questionCount: number;
  includeAudio: boolean;
}

/**
 * NotebookLM / Gemini / ChatGPT にそのまま貼り付けて使えるJSON生成プロンプトを構築する
 */
export function buildAiDeckPrompt(opts: PromptBuilderOptions): string {
  const count = Math.max(3, Math.min(20, Math.round(opts.questionCount)));
  const subject = opts.subject.trim() || "一般";
  const topic = opts.topic.trim() || "学習内容の確認";
  const notesBlock = opts.notes?.trim()
    ? `\n【参考にしたい学習メモ・範囲】\n${opts.notes.trim()}\n`
    : "";

  const audioInstruction = opts.includeAudio
    ? `- 英語リスニング・音読演習として使うため、各問に英語本文を "passage" と "audioText"（読み上げ用英語テキスト）の両方へ入れてください。"audioLang" は "en-US" にしてください。`
    : `- 長文や前提条件がある問題のみ "passage" を使い、短い単問なら "passage" は省略して構いません。`;

  return `外部の学習アプリへインポートするための JSON データ（${count} 問分）を生成してください。

【出力形式の絶対条件】
- インタラクティブなクイズUI・フラッシュカード機能・専用ウィジェットは絶対に使用しないでください。
- 通常のテキスト回答として、コピー可能な JSON コードブロック（\`\`\`json ... \`\`\`）のみを出力してください。前置きや補足説明は不要です。

【科目】${subject}
【テーマ】${topic}${notesBlock}
【データ作成ルール】
- 各問の選択肢（options）は必ず4つにし、紛らわしい誤答（よくある勘違いやケアレスミス）を含めてください。
- correctIndex は正解の配列インデックス（0〜3の整数）にしてください。
- 各問に簡潔な日本語の解説（explanation）を付けてください。
${audioInstruction}

【出力JSONフォーマット】
\`\`\`json
{
  "title": "${topic} 演習パック",
  "subject": "${subject}",
  "description": "この演習パックの狙い（1文）",
  "questions": [
    {
      "prompt": "問題文をここに記述",
      "passage": "（任意）長文や前提文がある場合のみ記述",
      "audioText": "（任意）英語音声で読み上げたいテキストがある場合のみ記述",
      "audioLang": "en-US",
      "options": ["選択肢A", "選択肢B", "選択肢C", "選択肢D"],
      "correctIndex": 0,
      "explanation": "簡潔な解説"
    }
  ]
}
\`\`\``;
}

const RawQuestionImportSchema = z.object({
  prompt: z.string().trim().min(1, "問題文（prompt）が空です。").max(600),
  passage: z.string().trim().max(2000).optional(),
  audioText: z.string().trim().max(1500).optional(),
  audioLang: z.enum(["en-US", "ja-JP"]).optional(),
  options: z
    .array(z.string().trim().min(1, "空の選択肢は指定できません。").max(200))
    .min(2, "選択肢は2〜6個必要です。")
    .max(6, "選択肢は最大6個までです。"),
  correctIndex: z.number().int().min(0),
  explanation: z.string().trim().max(600).optional(),
});

const RawDeckImportSchema = z.object({
  title: z.string().trim().min(1).max(60).optional(),
  subject: z.string().trim().min(1).max(24).optional(),
  description: z.string().trim().max(200).optional(),
  questions: z
    .array(RawQuestionImportSchema)
    .min(1, "問題が1問以上必要です。")
    .max(50, "1パックあたり最大50問までです。"),
});

export interface ParsedDeckDraft {
  title: string;
  subject: string;
  description?: string;
  questions: StudyQuestion[];
  autoSynthesizedOptions?: boolean;
}

export type ParseDeckResult =
  | { ok: true; draft: ParsedDeckDraft }
  | { ok: false; message: string };

/**
 * Markdownコードブロックや前後の挨拶文が混ざったテキストからJSON本体を抽出する
 */
function extractJsonString(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // ```json ... ``` または ``` ... ``` を優先抽出
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }

  // 直接 { ... } または [ ... ] のうち外側に現れる方を切り出す
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  const firstBracket = trimmed.indexOf("[");
  const lastBracket = trimmed.lastIndexOf("]");

  if (
    firstBracket !== -1 &&
    lastBracket > firstBracket &&
    (firstBrace === -1 || firstBracket < firstBrace)
  ) {
    return trimmed.slice(firstBracket, lastBracket + 1);
  }

  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  return null;
}

/**
 * ChatGPT等のインタラクティブクイズUIが出てしまった時に、全問を一括テキスト出力させるための1文
 */
export const CONVERT_EXISTING_QUIZ_PROMPT =
  "インタラクティブなクイズUIは使わず、先ほどの問題すべてを問題文・選択肢（A〜D）・正解・解説が分かる通常のテキスト（またはJSON）でまとめて出力してください。";

const OPTION_LINE_RE =
  /^(?:[-*•]\s*)?(?:\(?([A-Fa-f])\)|([A-Fa-f])[.．、):：\s]|([1-6])[.．、):：]|([ア-カ])[.．、):：\s])\s*(.+)$/;

const QUESTION_HEADER_RE =
  /^(?:#{1,4}\s*)?(?:【?\s*(?:問題|問|Q|Question)\s*(\d+)\s*(?:\/\d+)?\s*】?|(\d+)\s*[.．、):：])(?:\s*[:：.\-ー]?\s*)(.*)$/i;

const ANSWER_LINE_RE =
  /^(?:\*{0,2})(?:正解|答え|解答|Answer|Correct(?:\s*answer)?)(?:\*{0,2})\s*[:：は]?\s*(.+)$/i;

const EXPLANATION_LINE_RE =
  /^(?:\*{0,2})(?:解説|説明|理由|ポイント|Explanation|正解です[。.]?|不正解です[。.]?)(?:\*{0,2})\s*[:：]?\s*(.*)$/i;

const ANSWER_KEY_HEADER_RE =
  /^(?:#{1,4}\s*)?(?:【?\s*(?:解答|正解|答え)(?:一覧|まとめ)?\s*】?|Answers?)\s*[:：]?$/i;

function letterOrDigitToIndex(token: string): number | null {
  const t = token.trim().toUpperCase();
  if (t === "A" || t === "1" || t === "ア") return 0;
  if (t === "B" || t === "2" || t === "イ") return 1;
  if (t === "C" || t === "3" || t === "ウ") return 2;
  if (t === "D" || t === "4" || t === "エ") return 3;
  if (t === "E" || t === "5" || t === "オ") return 4;
  if (t === "F" || t === "6" || t === "カ") return 5;
  return null;
}

function cleanOptionText(raw: string): { text: string; markedCorrect: boolean } {
  let markedCorrect = false;
  let text = raw.trim();

  if (
    /\bcorrect\s*answer\b/i.test(text) ||
    /[（(【\[]\s*正解\s*[）)】\]]/.test(text) ||
    /^[✓✔○◎]\s*/.test(text) ||
    /\s*[✓✔]$/.test(text)
  ) {
    markedCorrect = true;
  }

  text = text
    .replace(/\bcorrect\s*answer\b/gi, "")
    .replace(/\byour\s*answer\b/gi, "")
    .replace(/[（(【\[]\s*(?:正解|あなたの回答)\s*[）)】\]]/g, "")
    .replace(/^[✓✔○◎×✕]\s*/, "")
    .replace(/\s*[✓✔]$/, "")
    .trim();

  return { text, markedCorrect };
}

/**
 * 通常のMarkdown・プレーンテキストのAI問題集や、ChatGPTクイズカードからコピーしたテキストを自動パースする
 */
function parsePlainTextDeck(
  rawText: string,
  fallbackMeta?: { title?: string; subject?: string }
): ParseDeckResult {
  const lines = rawText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && l !== "次へ" && l !== "戻る");

  if (lines.length < 3) {
    return {
      ok: false,
      message:
        "問題データを認識できませんでした。問題文・選択肢（A〜D）・正解が含まれるテキスト、またはJSONを貼り付けてください。",
    };
  }

  // 末尾に「解答一覧（1. A / 2. B ...）」がある場合は先に回収する
  const answerKeyMap = new Map<number, number>();
  let contentEndIdx = lines.length;
  for (let i = 0; i < lines.length; i++) {
    if (ANSWER_KEY_HEADER_RE.test(lines[i])) {
      contentEndIdx = i;
      for (let j = i + 1; j < lines.length; j++) {
        const pairMatches = Array.from(
          lines[j].matchAll(/(?:問題|問|Q)?\s*(\d+)\s*[.．、:：)\-]?\s*([A-Fa-f1-6ア-カ])/gi)
        );
        for (const m of pairMatches) {
          const qNo = Number(m[1]);
          const ansIdx = letterOrDigitToIndex(m[2]);
          if (qNo >= 1 && ansIdx !== null) {
            answerKeyMap.set(qNo, ansIdx);
          }
        }
      }
      break;
    }
  }

  const contentLines = lines.slice(0, contentEndIdx);

  interface TempQuestion {
    numberHint: number;
    promptLines: string[];
    options: string[];
    correctIndex: number | null;
    explanationLines: string[];
  }

  const tempList: TempQuestion[] = [];
  let current: TempQuestion | null = null;
  let inExplanation = false;

  const ensureCurrent = (numHint: number) => {
    if (!current) {
      current = {
        numberHint: numHint,
        promptLines: [],
        options: [],
        correctIndex: null,
        explanationLines: [],
      };
      tempList.push(current);
      inExplanation = false;
    }
  };

  for (const line of contentLines) {
    // 1. 解説行（"解説: ..." / "不正解です。..." 等）
    const expMatch = line.match(EXPLANATION_LINE_RE);
    if (expMatch && current && current.options.length >= 2) {
      inExplanation = true;
      const body = expMatch[1]?.trim();
      if (body) current.explanationLines.push(body);
      continue;
    }

    // 2. 正解行（"正解: A" / "答え: 2" 等）
    const ansMatch = line.match(ANSWER_LINE_RE);
    if (ansMatch && current && current.options.length >= 2) {
      const rest = ansMatch[1].trim();
      const tokenMatch = rest.match(/^[\(（【\[]?([A-Fa-f1-6ア-カ])/);
      if (tokenMatch) {
        const idx = letterOrDigitToIndex(tokenMatch[1]);
        if (idx !== null) current.correctIndex = idx;
      } else {
        // 選択肢本文そのものが書かれているケース
        const matchedIdx = current.options.findIndex(
          (o) => rest.includes(o) || o.includes(rest)
        );
        if (matchedIdx !== -1) current.correctIndex = matchedIdx;
      }
      continue;
    }

    // 3. 問題見出し（ただし選択肢収集中に "1. 〜" が来た場合は選択肢優先）
    const qHeaderMatch = line.match(QUESTION_HEADER_RE);
    const optMatch = line.match(OPTION_LINE_RE);

    const isLikelyNumericOption =
      current !== null &&
      current.promptLines.length > 0 &&
      optMatch !== null &&
      Boolean(optMatch[3]) &&
      !line.match(/^(?:問題|問|Q|Question)/i) &&
      current.options.length < 6 &&
      !inExplanation;

    if (qHeaderMatch && !isLikelyNumericOption) {
      const qNo = Number(qHeaderMatch[1] ?? qHeaderMatch[2] ?? tempList.length + 1);
      const restPrompt = (qHeaderMatch[3] ?? "").trim();
      // 既に選択肢がある状態、または初回なら新しい問題ブロックを開始
      if (!current || current.options.length > 0 || current.promptLines.length > 0) {
        current = {
          numberHint: qNo,
          promptLines: restPrompt ? [restPrompt] : [],
          options: [],
          correctIndex: null,
          explanationLines: [],
        };
        tempList.push(current);
        inExplanation = false;
      } else if (restPrompt) {
        current.promptLines.push(restPrompt);
      }
      continue;
    }

    // 4. 選択肢行（A. / B. / 1. / ア.）または ChatGPT クイズカードの "Correct answer" / "Your answer" 行
    if (optMatch && !inExplanation) {
      ensureCurrent(tempList.length + 1);
      const cleaned = cleanOptionText(optMatch[5]);
      if (cleaned.text && current && current.options.length < 6) {
        if (cleaned.markedCorrect) {
          current.correctIndex = current.options.length;
        }
        current.options.push(cleaned.text);
      }
      continue;
    }

    if (
      !inExplanation &&
      (/\bcorrect\s*answer\b/i.test(line) || /\byour\s*answer\b/i.test(line))
    ) {
      ensureCurrent(tempList.length + 1);
      const cleaned = cleanOptionText(line);
      if (cleaned.text && current && current.options.length < 6) {
        if (cleaned.markedCorrect) {
          current.correctIndex = current.options.length;
        }
        current.options.push(cleaned.text);
      }
      continue;
    }

    // 5. 通常テキスト行（問題文の続き or 解説の続き）
    ensureCurrent(tempList.length + 1);
    if (current) {
      if (inExplanation) {
        current.explanationLines.push(line);
      } else if (current.options.length === 0) {
        current.promptLines.push(line);
      } else {
        current.explanationLines.push(line);
      }
    }
  }

  const questions: StudyQuestion[] = [];
  for (let i = 0; i < tempList.length; i++) {
    const tq = tempList[i];
    const prompt = tq.promptLines.join(" ").trim();
    if (!prompt || tq.options.length < 2) continue;

    const resolvedCorrect =
      tq.correctIndex !== null
        ? tq.correctIndex
        : answerKeyMap.get(tq.numberHint) ?? answerKeyMap.get(i + 1) ?? null;

    if (
      resolvedCorrect === null ||
      resolvedCorrect < 0 ||
      resolvedCorrect >= tq.options.length
    ) {
      return {
        ok: false,
        message: `問${i + 1} の正解を特定できませんでした。テキスト内に「正解: A」や「Correct answer」を含めるか、AIに「正解と解説付きでテキスト出力して」と依頼してください。`,
      };
    }

    questions.push({
      id: `q-${i + 1}-${Math.random().toString(36).slice(2, 7)}`,
      prompt: prompt.slice(0, 600),
      options: tq.options.slice(0, 6).map((o) => o.slice(0, 200)),
      correctIndex: resolvedCorrect,
      explanation:
        tq.explanationLines.length > 0
          ? tq.explanationLines.join(" ").slice(0, 600)
          : undefined,
    });
  }

  if (questions.length === 0) {
    return {
      ok: false,
      message:
        "問題と選択肢（2〜4択）を抽出できませんでした。問題文・選択肢（A〜D）・正解が含まれるテキスト、またはJSONを貼り付けてください。",
    };
  }

  return {
    ok: true,
    draft: {
      title: fallbackMeta?.title?.trim() || "AI取り込み演習パック",
      subject: fallbackMeta?.subject?.trim() || "一般",
      questions,
    },
  };
}

type UnknownRecord = Record<string, unknown>;

function isRecord(v: unknown): v is UnknownRecord {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function pickString(obj: UnknownRecord, keys: string[]): string | undefined {
  for (const k of keys) {
    const val = obj[k];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return undefined;
}

interface ExtractedOptionsInfo {
  options: string[];
  correctIndexFromObjects: number | null;
  rationaleFromCorrect?: string;
}

function extractOptionsWithMeta(obj: UnknownRecord): ExtractedOptionsInfo {
  const raw =
    obj.options ??
    obj.answerOptions ??
    obj.answer_options ??
    obj.choices ??
    obj.answers ??
    obj.selects ??
    obj["選択肢"];

  if (Array.isArray(raw)) {
    const out: string[] = [];
    let correctIndexFromObjects: number | null = null;
    let rationaleFromCorrect: string | undefined;

    for (const item of raw) {
      if (out.length >= 6) break;
      if (typeof item === "string" && item.trim()) {
        out.push(item.trim());
      } else if (isRecord(item)) {
        const text = pickString(item, [
          "text",
          "label",
          "value",
          "content",
          "option",
          "answer",
        ]);
        if (text) {
          const isMarkedCorrect =
            item.isCorrect === true ||
            item.is_correct === true ||
            item.correct === true;
          if (isMarkedCorrect && correctIndexFromObjects === null) {
            correctIndexFromObjects = out.length;
            rationaleFromCorrect = pickString(item, [
              "rationale",
              "explanation",
              "reason",
              "feedback",
              "解説",
            ]);
          }
          out.push(text);
        }
      }
    }
    return { options: out, correctIndexFromObjects, rationaleFromCorrect };
  }

  // { A: "...", B: "...", C: "...", D: "..." } 形式にも対応
  if (isRecord(raw)) {
    const orderedKeys = Object.keys(raw).sort();
    const out: string[] = [];
    for (const k of orderedKeys) {
      if (out.length >= 6) break;
      const val = raw[k];
      if (typeof val === "string" && val.trim()) {
        out.push(val.trim());
      }
    }
    return { options: out, correctIndexFromObjects: null };
  }

  return { options: [], correctIndexFromObjects: null };
}

function resolveCorrectAnswerIndex(
  obj: UnknownRecord,
  options: string[]
): { index: number | null; textAnswer?: string } {
  // 数値インデックス（0始まり / 1始まり）
  const rawIdx =
    obj.correctIndex ??
    obj.correct_index ??
    obj.answerIndex ??
    obj.answer_index;
  if (typeof rawIdx === "number" && Number.isInteger(rawIdx)) {
    if (rawIdx >= 0 && rawIdx < options.length) return { index: rawIdx };
    if (rawIdx >= 1 && rawIdx <= options.length && options.length > 0) {
      return { index: rawIdx - 1 };
    }
    return { index: rawIdx }; // 範囲外エラー検出用
  }

  // 文字・本文指定（correctAnswer / answer / correct / 正解 など）
  const rawAns =
    obj.correctAnswer ??
    obj.correct_answer ??
    obj.answer ??
    obj.correct ??
    obj["正解"] ??
    obj["答え"];

  if (typeof rawAns === "number" && Number.isInteger(rawAns)) {
    if (rawAns >= 0 && rawAns < options.length) return { index: rawAns };
    if (rawAns >= 1 && rawAns <= options.length && options.length > 0) {
      return { index: rawAns - 1 };
    }
  }

  if (typeof rawAns === "string" && rawAns.trim().length > 0) {
    const trimmed = rawAns.trim();
    // 1文字の記号（A/B/C/D/1/2/3/4/ア/イ/ウ/エ）ならインデックス変換
    if (trimmed.length <= 2 && options.length > 0) {
      const letterIdx = letterOrDigitToIndex(trimmed.replace(/[.．)）]/g, ""));
      if (letterIdx !== null && letterIdx < options.length) {
        return { index: letterIdx, textAnswer: trimmed };
      }
    }

    // 選択肢本文との一致検索（完全一致 → 部分一致）
    const exactIdx = options.findIndex((o) => o === trimmed);
    if (exactIdx !== -1) return { index: exactIdx, textAnswer: trimmed };

    const partialIdx = options.findIndex(
      (o) => o.includes(trimmed) || trimmed.includes(o)
    );
    if (partialIdx !== -1) return { index: partialIdx, textAnswer: trimmed };

    return { index: null, textAnswer: trimmed };
  }

  return { index: null };
}

/**
 * 自由なキー名（question / correctAnswer / choices 等）や選択肢省略のJSONも柔軟に正規化して取り込む
 */
function parseFlexibleJsonDeck(
  parsedJson: unknown,
  fallbackMeta?: { title?: string; subject?: string }
): ParseDeckResult {
  let rootObj: UnknownRecord = {};
  let rawItems: unknown[] = [];

  if (Array.isArray(parsedJson)) {
    rawItems = parsedJson;
  } else if (isRecord(parsedJson)) {
    rootObj = parsedJson;
    const listCandidate =
      parsedJson.questions ??
      parsedJson.items ??
      parsedJson.quiz ??
      parsedJson.problems ??
      parsedJson.data ??
      parsedJson["問題"] ??
      parsedJson["問題一覧"];
    if (Array.isArray(listCandidate)) {
      rawItems = listCandidate;
    } else if (
      pickString(parsedJson, ["prompt", "question", "text", "問題", "問題文"])
    ) {
      // 単一問題オブジェクトにも対応
      rawItems = [parsedJson];
    }
  }

  if (rawItems.length === 0) {
    return {
      ok: false,
      message:
        "JSON内に問題配列（questions 等）が見つかりませんでした。形式を確認してください。",
    };
  }

  if (rawItems.length > 50) {
    return {
      ok: false,
      message: "1パックあたり最大50問までです。問題を50問以内に分けて取り込んでください。",
    };
  }

  interface NormalizedItem {
    prompt: string;
    passage?: string;
    audioText?: string;
    audioLang?: "en-US" | "ja-JP";
    options: string[];
    correctIndex: number | null;
    textAnswer?: string;
    explanation?: string;
  }

  const normalized: NormalizedItem[] = [];
  const answerPool: string[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const entry = rawItems[i];
    if (!isRecord(entry)) {
      return {
        ok: false,
        message: `問${i + 1} のデータ形式が不正です。`,
      };
    }

    const prompt = pickString(entry, [
      "prompt",
      "question",
      "text",
      "statement",
      "q",
      "問題",
      "問題文",
    ]);
    if (!prompt) {
      return {
        ok: false,
        message: `問${i + 1} に問題文（prompt または question）がありません。`,
      };
    }

    const { options, correctIndexFromObjects, rationaleFromCorrect } =
      extractOptionsWithMeta(entry);
    const resolvedFromFields = resolveCorrectAnswerIndex(entry, options);
    const correctIndex =
      correctIndexFromObjects !== null
        ? correctIndexFromObjects
        : resolvedFromFields.index;
    const textAnswer = resolvedFromFields.textAnswer;
    if (textAnswer && !answerPool.includes(textAnswer)) {
      answerPool.push(textAnswer);
    }

    const passage = pickString(entry, ["passage", "context", "body", "本文"]);
    const audioText = pickString(entry, ["audioText", "audio_text", "transcript"]);
    const rawLang = pickString(entry, ["audioLang", "audio_lang"]);
    const audioLang: "en-US" | "ja-JP" | undefined = audioText
      ? rawLang === "ja-JP"
        ? "ja-JP"
        : "en-US"
      : undefined;

    const explanation =
      pickString(entry, [
        "explanation",
        "rationale",
        "reason",
        "comment",
        "解説",
        "説明",
      ]) ??
      rationaleFromCorrect ??
      pickString(entry, ["hint", "ヒント"]) ??
      (pickString(entry, ["category", "topic", "分野"])
        ? `分野：${pickString(entry, ["category", "topic", "分野"])}`
        : undefined);

    normalized.push({
      prompt: prompt.slice(0, 600),
      passage: passage?.slice(0, 2000),
      audioText: audioText?.slice(0, 1500),
      audioLang,
      options: options.map((o) => o.slice(0, 200)),
      correctIndex,
      textAnswer: textAnswer?.slice(0, 200),
      explanation: explanation?.slice(0, 600),
    });
  }

  let autoSynthesizedOptions = false;
  const questions: StudyQuestion[] = [];

  for (let i = 0; i < normalized.length; i++) {
    const item = normalized[i];
    let finalOptions = [...item.options];
    let finalCorrectIdx = item.correctIndex;

    // 選択肢が省略され「問題＋正解テキスト」だけ出力された場合、同パック内の他の正解から4択を自動補完
    if (finalOptions.length < 2 && item.textAnswer) {
      const distractors = answerPool.filter((ans) => ans !== item.textAnswer);
      if (distractors.length >= 1) {
        // 決定的に近い分散抽出（隣接問だけでなく全体からバランス良く選ぶ）
        const picked: string[] = [];
        for (let step = 0; step < distractors.length && picked.length < 3; step++) {
          const idx = (i * 3 + step * 2) % distractors.length;
          const candidate = distractors[idx];
          if (!picked.includes(candidate)) picked.push(candidate);
        }
        for (const d of distractors) {
          if (picked.length >= 3) break;
          if (!picked.includes(d)) picked.push(d);
        }
        finalOptions = [item.textAnswer, ...picked];
        finalCorrectIdx = 0;
        autoSynthesizedOptions = true;
      }
    }

    if (finalOptions.length < 2) {
      return {
        ok: false,
        message: `問${i + 1} の選択肢（options）が不足しています。選択肢を2〜4個含めるか、複数問の正解テキストを含めてください。`,
      };
    }

    if (
      finalCorrectIdx === null ||
      finalCorrectIdx < 0 ||
      finalCorrectIdx >= finalOptions.length
    ) {
      return {
        ok: false,
        message: `問${i + 1} の正解インデックス（correctIndex: ${String(finalCorrectIdx)}）が選択肢の数（${finalOptions.length}）と一致しません。`,
      };
    }

    questions.push({
      id: `q-${i + 1}-${Math.random().toString(36).slice(2, 7)}`,
      prompt: item.prompt,
      passage: item.passage,
      audioText: item.audioText,
      audioLang: item.audioLang,
      options: finalOptions,
      correctIndex: finalCorrectIdx,
      explanation: item.explanation,
    });
  }

  const title =
    pickString(rootObj, ["title", "name", "deckTitle", "タイトル"]) ||
    fallbackMeta?.title?.trim() ||
    "AI取り込み演習パック";
  const subject =
    pickString(rootObj, ["subject", "category", "topic", "科目"]) ||
    fallbackMeta?.subject?.trim() ||
    "一般";
  const description = pickString(rootObj, ["description", "summary", "説明"]);

  return {
    ok: true,
    draft: {
      title: title.slice(0, 60),
      subject: subject.slice(0, 24),
      description: description?.slice(0, 200),
      questions,
      autoSynthesizedOptions,
    },
  };
}

/**
 * AI（NotebookLM / Gemini / ChatGPT等）が出力した問題テキスト（標準JSON・自由形式JSON・通常テキスト）を柔軟にパース・検証する
 */
export function parseAiDeckInput(
  rawText: string,
  fallbackMeta?: { title?: string; subject?: string }
): ParseDeckResult {
  const jsonCandidate = extractJsonString(rawText);
  if (jsonCandidate) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(jsonCandidate);
    } catch {
      // JSONらしい断片が壊れていた場合は通常テキストパーサーへフォールバック試行
      const fallbackTextRes = parsePlainTextDeck(rawText, fallbackMeta);
      if (fallbackTextRes.ok) return fallbackTextRes;
      return {
        ok: false,
        message:
          "JSONの構文を解析できませんでした（括弧やカンマの不足・途切れ）。AIに「有効なJSONまたは通常テキストで出力して」と依頼してください。",
      };
    }

    // 1. まず厳格スキーマで検証
    const normalizedObj = Array.isArray(parsedJson)
      ? { questions: parsedJson }
      : parsedJson;
    const validated = RawDeckImportSchema.safeParse(normalizedObj);
    if (validated.success) {
      const data = validated.data;
      const questions: StudyQuestion[] = [];
      for (let i = 0; i < data.questions.length; i++) {
        const q = data.questions[i];
        if (q.correctIndex >= q.options.length) {
          return {
            ok: false,
            message: `問${i + 1} の正解インデックス（correctIndex: ${q.correctIndex}）が選択肢の数（${q.options.length}）を超えています。`,
          };
        }
        questions.push({
          id: `q-${i + 1}-${Math.random().toString(36).slice(2, 7)}`,
          prompt: q.prompt,
          passage: q.passage && q.passage.length > 0 ? q.passage : undefined,
          audioText:
            q.audioText && q.audioText.length > 0 ? q.audioText : undefined,
          audioLang: q.audioText ? q.audioLang ?? "en-US" : undefined,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation:
            q.explanation && q.explanation.length > 0
              ? q.explanation
              : undefined,
        });
      }
      return {
        ok: true,
        draft: {
          title:
            data.title || fallbackMeta?.title?.trim() || "AI取り込み演習パック",
          subject: data.subject || fallbackMeta?.subject?.trim() || "一般",
          description:
            data.description && data.description.length > 0
              ? data.description
              : undefined,
          questions,
        },
      };
    }

    // 2. 厳格スキーマに合わない場合（ユーザーが単に「JSONで出力して」と頼んだ自由形式JSON）を柔軟に正規化
    return parseFlexibleJsonDeck(parsedJson, fallbackMeta);
  }

  // JSONではない通常のテキスト問題集（ChatGPT / Gemini / NotebookLMの通常回答やクイズ画面コピー）を自動パース
  return parsePlainTextDeck(rawText, fallbackMeta);
}
