// 読みもの「同人誌の印刷部数の決め方」（/guide/busuu/）の数値例。
//
// 例の数字はすべて架空で、特定の印刷所・委託先の価格ではない。ページに出す金額・部数は
// 手で書かず、この関数がシミュレータ本体と同じ計算（lib/soneki.ts）で出した値だけを使う。
// 文面の数字と計算ロジックが食い違うことを構造的に防ぎ、test/guide.test.mjs で固定する。
import {
  breakEvenCopies,
  netPerCopy,
  priceRange,
  profitAt,
  allocationProfit,
  type ChannelParams,
} from "./soneki.ts";

/** 例の頒価（円）。 */
export const EXAMPLE_PRICE = 800;
/** 例の固定費（円）。会場参加費・搬送費・見本誌など、部数に関わらず掛かる分。 */
export const EXAMPLE_FIXED = 5000;
/** 例の刷り部数案と印刷総額（円）。階段単価の形に合わせ、部数が増えるほど1冊あたりが下がる。 */
export const EXAMPLE_PLANS: readonly { copies: number; printTotal: number }[] = [
  { copies: 50, printTotal: 20000 },
  { copies: 100, printTotal: 28000 },
  { copies: 200, printTotal: 40000 },
];
/** 例の頒布想定（部）。弱気・並・強気。 */
export const EXAMPLE_SCENARIOS: readonly { id: "low" | "mid" | "high"; label: string; sold: number }[] = [
  { id: "low", label: "弱気", sold: 40 },
  { id: "mid", label: "並", sold: 60 },
  { id: "high", label: "強気", sold: 100 },
];

/** 会場頒布（手数料なし）。 */
export const VENUE: ChannelParams = { feeRate: 0, perItemFee: 0 };
/** 委託の例: 手数料率 30%。 */
export const CONSIGN_RATE: ChannelParams = { feeRate: 0.3, perItemFee: 0 };
/** 委託の例: 手数料率 30% ＋ 1冊あたり定額 50円。 */
export const CONSIGN_RATE_FLAT: ChannelParams = { feeRate: 0.3, perItemFee: 50 };

/** 仮に混ぜて頒布するときの例（会場 60 部 + 委託 20 部）。 */
export const MIX_VENUE = 60;
export const MIX_CONSIGN = 20;

export interface PlanRow {
  copies: number;
  printTotal: number;
  /** 印刷総額 + 固定費。 */
  baseCost: number;
  /** 1冊あたり印刷費（円・四捨五入）。 */
  unitCost: number;
  /** 会場頒布のみでの損益分岐部数。 */
  breakEven: number;
  /** 損益分岐部数 ÷ 刷り部数（0〜1）。何割売れれば元が取れるか。 */
  breakEvenShare: number;
  /** 想定ごとの損益。売れる部数は刷り部数で頭打ち。 */
  outcomes: { id: "low" | "mid" | "high"; sold: number; profit: number; soldOut: boolean; missed: number }[];
}

export interface ChannelRow {
  id: "venue" | "rate" | "rateFlat";
  label: string;
  net: number;
  breakEven: number;
}

export interface GuideExample {
  price: number;
  fixed: number;
  rows: PlanRow[];
  /** 想定ごとに最も損益の大きい刷り部数案（同額は小さい部数を採る）。 */
  bestByScenario: Record<"low" | "mid" | "high", number>;
  /** 100 部案を基準にした、頒布チャネル別の損益分岐。 */
  channelPlan: number;
  channels: ChannelRow[];
  /** 100 部案で会場 60 + 委託 20 を頒布したときの損益。 */
  mix: { venue: number; consign: number; profit: number };
  /** 100 部案から 200 部案へ刷り増す分だけを見たときの損益分岐。 */
  extra: { from: number; to: number; cost: number; perCopy: number; breakEven: number };
  /** 100 部案の、頒価の逆算（完売で損益 0 / 7 割頒布で損益 0）。 */
  priceHint: { sellout: number; at70: number };
}

function must<T>(v: T | null, what: string): T {
  if (v === null) throw new Error(`guide example: ${what} が算出できません`);
  return v;
}

export function buildGuideExample(): GuideExample {
  const rows: PlanRow[] = EXAMPLE_PLANS.map((p) => {
    const baseCost = p.printTotal + EXAMPLE_FIXED;
    const breakEven = must(
      breakEvenCopies(EXAMPLE_PRICE, VENUE, baseCost),
      `${p.copies}部案の損益分岐`,
    );
    return {
      copies: p.copies,
      printTotal: p.printTotal,
      baseCost,
      unitCost: Math.round(p.printTotal / p.copies),
      breakEven,
      breakEvenShare: breakEven / p.copies,
      outcomes: EXAMPLE_SCENARIOS.map((s) => {
        const sold = Math.min(s.sold, p.copies);
        return {
          id: s.id,
          sold,
          profit: profitAt(sold, EXAMPLE_PRICE, VENUE, baseCost),
          soldOut: s.sold >= p.copies,
          missed: Math.max(0, s.sold - p.copies),
        };
      }),
    };
  });

  const profitOf = (r: PlanRow, id: "low" | "mid" | "high"): number =>
    must(r.outcomes.find((o) => o.id === id) ?? null, `${id} の想定`).profit;
  const bestByScenario = { low: 0, mid: 0, high: 0 };
  for (const s of EXAMPLE_SCENARIOS) {
    // 同額なら小さい部数案を採る（rows は部数の昇順・厳密に大きいときだけ入れ替える）
    let best = must(rows[0] ?? null, "部数案");
    for (const r of rows) {
      if (profitOf(r, s.id) > profitOf(best, s.id)) best = r;
    }
    bestByScenario[s.id] = best.copies;
  }

  const channelPlan = 100;
  const plan = must(rows.find((r) => r.copies === channelPlan) ?? null, "100部案");
  const bigger = must(rows.find((r) => r.copies === 200) ?? null, "200部案");
  const extraCost = bigger.printTotal - plan.printTotal;
  const chRow = (id: ChannelRow["id"], label: string, ch: ChannelParams): ChannelRow => ({
    id,
    label,
    net: netPerCopy(EXAMPLE_PRICE, ch),
    breakEven: must(breakEvenCopies(EXAMPLE_PRICE, ch, plan.baseCost), `${label}の損益分岐`),
  });

  return {
    price: EXAMPLE_PRICE,
    fixed: EXAMPLE_FIXED,
    rows,
    bestByScenario,
    channelPlan,
    channels: [
      chRow("venue", "会場頒布（手数料なし）", VENUE),
      chRow("rate", "委託 手数料30%", CONSIGN_RATE),
      chRow("rateFlat", "委託 手数料30%＋1冊50円", CONSIGN_RATE_FLAT),
    ],
    mix: {
      venue: MIX_VENUE,
      consign: MIX_CONSIGN,
      profit: allocationProfit(
        [
          { copies: MIX_VENUE, ch: VENUE },
          { copies: MIX_CONSIGN, ch: CONSIGN_RATE },
        ],
        EXAMPLE_PRICE,
        plan.baseCost,
      ),
    },
    extra: {
      from: plan.copies,
      to: bigger.copies,
      cost: extraCost,
      perCopy: extraCost / (bigger.copies - plan.copies),
      breakEven: must(
        breakEvenCopies(EXAMPLE_PRICE, VENUE, extraCost),
        "刷り増し分の損益分岐",
      ),
    },
    priceHint: must(priceRange(channelPlan, VENUE, plan.baseCost), "頒価の逆算"),
  };
}
