import { CalculationQuestion } from "@/types";

export interface CalculationGeneratorOptions {
  count: number;
  includeCalculus?: boolean;
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildOptionsFromCandidates(
  answer: number,
  plausibleWrongs: number[]
): number[] {
  const wrongSet = new Set<number>();
  for (const w of plausibleWrongs) {
    if (Number.isInteger(w) && w !== answer) {
      wrongSet.add(w);
    }
    if (wrongSet.size >= 3) break;
  }

  const fallbackDeltas = [-10, -4, -3, -2, -1, 1, 2, 3, 4, 10];
  let guard = 0;
  while (wrongSet.size < 3 && guard < 40) {
    const delta =
      fallbackDeltas[Math.floor(Math.random() * fallbackDeltas.length)];
    const candidate = answer + delta;
    if (candidate !== answer) {
      wrongSet.add(candidate);
    }
    guard++;
  }

  let step = 1;
  while (wrongSet.size < 3) {
    if (!wrongSet.has(answer + step)) {
      wrongSet.add(answer + step);
    }
    step++;
  }

  return shuffle([answer, ...Array.from(wrongSet).slice(0, 3)]);
}

function formatSignedTerm(coeff: number, variable: string): string {
  if (coeff === 0) return "";
  const abs = Math.abs(coeff);
  const sign = coeff > 0 ? " + " : " - ";
  if (!variable) return `${sign}${abs}`;
  return `${sign}${abs === 1 ? "" : abs}${variable}`;
}

/**
 * 2段階四則演算または一次穴埋め問題
 */
function buildArithmeticQuestion(index: number): CalculationQuestion {
  const variant = index % 2;

  if (variant === 0) {
    // 2段階演算: a + b - c
    const a = randomInt(14, 38);
    const b = randomInt(12, 29);
    const c = randomInt(7, 22);
    const answer = a + b - c;
    const options = buildOptionsFromCandidates(answer, [
      answer + 10,
      answer - 10,
      answer + 2,
      answer - 2,
      a + b + c,
    ]);
    return {
      id: `calc-arith-${index}-${a}-${b}-${c}`,
      kind: "arithmetic",
      prompt: "次の計算の答えを求めてください",
      expression: `${a} + ${b} - ${c} = ?`,
      answer,
      options,
    };
  }

  // 一次方程式 / 穴埋め: a * x + b = target
  const a = randomInt(2, 6);
  const x = randomInt(3, 12);
  const b = randomInt(4, 19);
  const rhs = a * x + b;
  const options = buildOptionsFromCandidates(x, [
    x + 1,
    x - 1,
    x + 2,
    Math.round((rhs + b) / a),
  ]);

  return {
    id: `calc-eq-${index}-${a}-${x}-${b}`,
    kind: "arithmetic",
    prompt: "次の方程式を満たす x を求めてください",
    expression: `${a}x + ${b} = ${rhs}`,
    answer: x,
    options,
  };
}

/**
 * 多項式の微分係数問題: f(x) = a x^2 + b x + c における f'(k)
 * 導関数 f'(x) = 2ax + b、答え = 2ak + b（必ず整数）
 */
function buildDerivativeQuestion(index: number): CalculationQuestion {
  const a = randomInt(1, 5);
  const b = randomInt(-7, 7) || 3;
  const c = randomInt(1, 9);
  const k = randomInt(1, 4);

  const answer = 2 * a * k + b;
  const lead = a === 1 ? "x²" : `${a}x²`;
  const expr = `f(x) = ${lead}${formatSignedTerm(b, "x")}${formatSignedTerm(c, "")}`;

  // ありがちな計算ミス：2を掛け忘れ(a*k+b)、符号ミス(2*a*k-b)、定数項cを足してしまう(+c)
  const options = buildOptionsFromCandidates(answer, [
    a * k + b,
    2 * a * k - b,
    answer + c,
    2 * a * (k + 1) + b,
  ]);

  return {
    id: `calc-deriv-${index}-${a}-${b}-${c}-${k}`,
    kind: "derivative",
    prompt: `導関数を求め、x = ${k} のときの微分係数 f'(${k}) を答えてください`,
    expression: expr,
    answer,
    options,
  };
}

/**
 * 多項式の定積分問題: ∫[0→u] (3a x^2 + 2b x) dx = a*u^3 + b*u^2（必ず整数）
 * または ∫[1→u] (2b x + c) dx = b*(u^2 - 1) + c*(u - 1)
 */
function buildIntegralQuestion(index: number): CalculationQuestion {
  const useCubic = Math.random() > 0.45;

  if (useCubic) {
    const a = randomInt(1, 3);
    const b = randomInt(1, 4);
    const upper = randomInt(2, 3);

    const answer = a * Math.pow(upper, 3) + b * Math.pow(upper, 2);
    const coeff2 = 3 * a;
    const coeff1 = 2 * b;
    const expr = `∫[0 → ${upper}] (${coeff2}x² + ${coeff1}x) dx`;

    // ありがちなミス：係数を割り忘れ、上端代入ミス、微分との混同
    const options = buildOptionsFromCandidates(answer, [
      coeff2 * Math.pow(upper, 2) + coeff1 * upper,
      a * Math.pow(upper, 2) + b * upper,
      answer + coeff1,
      Math.max(1, answer - b * upper),
    ]);

    return {
      id: `calc-int-c-${index}-${a}-${b}-${upper}`,
      kind: "integral",
      prompt: "次の定積分の値を求めてください",
      expression: expr,
      answer,
      options,
    };
  }

  const b = randomInt(1, 4);
  const c = randomInt(1, 6);
  const lower = 1;
  const upper = randomInt(3, 5);

  const answer =
    b * (upper * upper - lower * lower) + c * (upper - lower);
  const coeff1 = 2 * b;
  const expr = `∫[${lower} → ${upper}] (${coeff1}x + ${c}) dx`;

  // 下端1を引き忘れるミス（b*upper^2 + c*upper）をリアルな誤答に含める
  const options = buildOptionsFromCandidates(answer, [
    b * upper * upper + c * upper,
    answer + 2 * b,
    Math.max(1, answer - c),
    coeff1 * (upper - lower) + c,
  ]);

  return {
    id: `calc-int-q-${index}-${b}-${c}-${upper}`,
    kind: "integral",
    prompt: "次の定積分の値を求めてください",
    expression: expr,
    answer,
    options,
  };
}

/**
 * 計算テスト用の問題リストを動的生成する
 * includeCalculus = true の場合：四則/方程式 + 微分係数 + 定積分をバランスよく出題
 */
export function generateCalculationQuestions(
  options: CalculationGeneratorOptions = { count: 3, includeCalculus: true }
): CalculationQuestion[] {
  const { count, includeCalculus = true } = options;
  const seenExpressions = new Set<string>();
  const questions: CalculationQuestion[] = [];

  for (let i = 0; i < count; i++) {
    const build = (): CalculationQuestion => {
      if (!includeCalculus) {
        return buildArithmeticQuestion(i);
      }
      const slot = i % 3;
      if (slot === 0) return buildArithmeticQuestion(i);
      if (slot === 1) return buildDerivativeQuestion(i);
      return buildIntegralQuestion(i);
    };

    let q = build();
    let guard = 0;
    while (seenExpressions.has(q.expression) && guard < 20) {
      q = build();
      guard++;
    }
    seenExpressions.add(q.expression);
    questions.push(q);
  }

  return questions;
}
