import { describe, it, expect } from "vitest";
import { generateMemoryQuestions } from "./memory";
import { generateCalculationQuestions } from "./calculation";
import { generateTypingQuestions } from "./typing";
import { generateReadingQuestions } from "./reading";

describe("短期暗記ジェネレーター（英単語ペア）", () => {
  it("3組の重複しない英単語ペアと、同時提示ペアの取り違えを含む4択を生成すること", () => {
    const questions = generateMemoryQuestions({ count: 2, pairsPerQuestion: 3 });
    expect(questions).toHaveLength(2);

    const allWords = new Set<string>();
    for (const q of questions) {
      expect(q.pairs).toHaveLength(3);
      for (const p of q.pairs) {
        allWords.add(p.word);
      }
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options[q.correctIndex]).toBe(q.correctMeaning);
      // 同時提示された他のペアの訳も選択肢に含まれていること
      for (const p of q.pairs) {
        expect(q.options).toContain(p.meaning);
      }
    }
    expect(allWords.size).toBe(6);
  });
});

describe("計算ジェネレーター（四則・微分・定積分）", () => {
  it("includeCalculus=true のとき四則・微分・定積分の3種を生成し整数解と4択が整合すること", () => {
    const questions = generateCalculationQuestions({ count: 3, includeCalculus: true });
    expect(questions).toHaveLength(3);
    expect(questions.map((q) => q.kind)).toEqual([
      "arithmetic",
      "derivative",
      "integral",
    ]);

    for (const q of questions) {
      expect(Number.isInteger(q.answer)).toBe(true);
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.answer);
      expect(q.prompt.length).toBeGreaterThan(5);
    }
  });

  it("includeCalculus=false のとき四則・方程式のみを生成すること", () => {
    const questions = generateCalculationQuestions({ count: 3, includeCalculus: false });
    expect(questions).toHaveLength(3);
    for (const q of questions) {
      expect(q.kind).toBe("arithmetic");
      expect(q.options).toContain(q.answer);
    }
  });
});

describe("タイピングジェネレーター（案A：英単語スペル連続入力）", () => {
  it("指定問数の小文字英単語3語スペース区切りフレーズを重複なく生成すること", () => {
    const questions = generateTypingQuestions({ count: 2, wordsPerQuestion: 3 });
    expect(questions).toHaveLength(2);
    expect(questions[0].text).not.toBe(questions[1].text);

    const allWords = new Set<string>();
    for (const q of questions) {
      expect(q.words).toHaveLength(3);
      expect(q.text).toMatch(/^[a-z]+ [a-z]+ [a-z]+$/);
      expect(q.charCount).toBe(q.text.length);
      for (const w of q.words) {
        allWords.add(w.word);
      }
    }
    expect(allWords.size).toBe(6);
  });
});

describe("文章読解ジェネレーター（本格エッセイ読解）", () => {
  it("2段落以上の本格エッセイと整合する4択問題を重複なく生成すること", () => {
    const questions = generateReadingQuestions({ count: 3 });
    expect(questions).toHaveLength(3);

    const templateIds = new Set<string>();
    for (const q of questions) {
      templateIds.add(q.templateId);
      expect(q.paragraphs.length).toBeGreaterThanOrEqual(2);
      const totalChars = q.paragraphs.join("").length;
      expect(totalChars).toBeGreaterThanOrEqual(180);
      expect(q.options).toHaveLength(4);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThan(4);
      expect(new Set(q.options).size).toBe(4);
    }
    expect(templateIds.size).toBe(3);
  });

  it("除外指定されたテンプレートIDを避けて出題すること", () => {
    const exclude = [
      "essay_subjective_fatigue",
      "essay_spaced_repetition",
      "essay_context_switching",
    ];
    const questions = generateReadingQuestions({
      count: 3,
      excludeTemplateIds: exclude,
    });
    expect(questions).toHaveLength(3);
    for (const q of questions) {
      expect(exclude).not.toContain(q.templateId);
    }
  });
});
