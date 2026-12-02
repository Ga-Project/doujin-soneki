// 読みもの /guide/busuu/ の数値例と配線の固定。
// 例の数字はページが直接出す値なので、ここで手計算の値と突き合わせて固定する
// （計算ロジックを直したとき、文面の数字だけが静かにずれるのを防ぐ）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildGuideExample,
  EXAMPLE_PRICE,
  EXAMPLE_FIXED,
  EXAMPLE_PLANS,
  CONSIGN_PERCENT,
  CONSIGN_FLAT_YEN,
  PRICE_HINT_SHARE,
  narrativeViolations,
} from "../lib/guide.ts";
import { priceRange } from "../lib/soneki.ts";
import { selectPrecache, splitPrecache } from "../scripts/stamp-sw-select.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const g = buildGuideExample();
const row = (copies) => g.rows.find((r) => r.copies === copies);
const profit = (copies, id) => row(copies).outcomes.find((o) => o.id === id).profit;

test("損益分岐部数: (印刷総額+固定費) ÷ 頒価 の切り上げ（手計算）", () => {
  // 25,000/800=31.25→32, 33,000/800=41.25→42, 45,000/800=56.25→57
  assert.deepEqual(g.rows.map((r) => r.breakEven), [32, 42, 57]);
  assert.deepEqual(g.rows.map((r) => r.baseCost), [25000, 33000, 45000]);
  assert.equal(g.price, EXAMPLE_PRICE);
  assert.equal(g.fixed, EXAMPLE_FIXED);
  assert.equal(EXAMPLE_PLANS.length, 3);
});

test("元を取る割合は部数案が大きいほど下がる", () => {
  assert.deepEqual(g.rows.map((r) => r.breakEvenShare), [0.64, 0.42, 0.285]);
  assert.deepEqual(g.rows.map((r) => r.unitCost), [400, 280, 200]);
});

test("想定別の損益: 売れる数は刷り部数で頭打ち（手計算）", () => {
  // 弱気40部
  assert.equal(profit(50, "low"), 7000); // 40*800-25,000
  assert.equal(profit(100, "low"), -1000); // 32,000-33,000
  assert.equal(profit(200, "low"), -13000); // 32,000-45,000
  // 並60部
  assert.equal(profit(50, "mid"), 15000); // 50で頭打ち: 40,000-25,000
  assert.equal(profit(100, "mid"), 15000); // 48,000-33,000
  assert.equal(profit(200, "mid"), 3000); // 48,000-45,000
  // 強気100部
  assert.equal(profit(50, "high"), 15000);
  assert.equal(profit(100, "high"), 47000); // 80,000-33,000
  assert.equal(profit(200, "high"), 35000); // 80,000-45,000
});

test("頭打ちの扱い: 完売と取り逃し部数", () => {
  const mid50 = row(50).outcomes.find((o) => o.id === "mid");
  assert.equal(mid50.sold, 50);
  assert.equal(mid50.soldOut, true);
  assert.equal(mid50.missed, 10);
  const high50 = row(50).outcomes.find((o) => o.id === "high");
  assert.equal(high50.missed, 50);
  const high100 = row(100).outcomes.find((o) => o.id === "high");
  assert.equal(high100.soldOut, true); // ちょうど完売
  assert.equal(high100.missed, 0);
  const low100 = row(100).outcomes.find((o) => o.id === "low");
  assert.equal(low100.soldOut, false);
});

test("本文が述べる並び: 弱気は50部案・強気は100部案が最良、並は50と100が同額", () => {
  assert.equal(g.bestByScenario.low, 50);
  assert.equal(g.bestByScenario.high, 100);
  assert.equal(profit(50, "mid"), profit(100, "mid"));
});

test("委託: 手数料が重いほど分岐が後ろへずれる（100部案・費用33,000円）", () => {
  // 例の手数料率は既存プリセット（30%）とずらした架空値
  assert.equal(CONSIGN_PERCENT, 25);
  assert.equal(CONSIGN_FLAT_YEN, 50);
  const by = Object.fromEntries(g.channels.map((c) => [c.id, c]));
  assert.equal(by.venue.net, 800);
  assert.equal(by.rate.net, 600); // 800*0.75
  assert.equal(by.rateFlat.net, 550); // 600-50
  assert.equal(by.venue.breakEven, 42);
  assert.equal(by.rate.breakEven, 55); // 33,000/600=55 ちょうど
  assert.equal(by.rateFlat.breakEven, 60); // 33,000/550=60 ちょうど
  assert.equal(by.rate.label, "委託 手数料25%");
  assert.equal(by.rateFlat.label, "委託 手数料25%＋1冊50円");
  assert.equal(g.channelPlan, 100);
  assert.equal(g.consignPercent, 25);
});

test("会場60+委託20の損益と、刷り増し分だけの分岐", () => {
  assert.equal(g.mix.profit, 60 * 800 + 20 * 600 - 33000);
  assert.equal(g.mix.profit, 27000);
  // 100→200部: 追加の印刷総額 12,000円 = 追加100部で1冊120円。12,000/800=15
  assert.deepEqual(g.extra, { from: 100, to: 200, cost: 12000, perCopy: 120, breakEven: 15 });
});

test("頒価の逆算（10円単位切り上げ）: 完売で収支ゼロ=330円・7割で=480円", () => {
  // 33,000/100=330 / 33,000/70=471.4→480
  assert.deepEqual(g.priceHint, { sellout: 330, at70: 480 });
  // 本文の「7割」は priceRange の内部の 7 割と一致している
  assert.equal(PRICE_HINT_SHARE, 0.7);
  const pr = priceRange(100, { feeRate: 0, perItemFee: 0 }, 33000);
  assert.deepEqual(pr, g.priceHint);
  assert.equal(Math.ceil(33000 / Math.floor(100 * PRICE_HINT_SHARE) / 10) * 10, pr.at70);
});

test("本文の前提（narrativeViolations）が例の数値で全て成立する", () => {
  assert.deepEqual(narrativeViolations(g), []);
});

test("本文の前提が崩れたら narrativeViolations が名指しで検出する", () => {
  const broken = structuredClone(g);
  broken.bestByScenario.low = 100;
  broken.rows[1].outcomes[0].profit = 5000; // 中間案が弱気で黒字に
  broken.channels[1].breakEven = 40; // 委託が会場より早く損益分岐
  const v = narrativeViolations(broken);
  assert.ok(v.includes("弱気の最良は最小案"));
  assert.ok(v.includes("弱気で中間案は赤字"));
  assert.ok(v.includes("委託は会場より、定額付きは率のみより分岐が遅い"));
});

test("配線: sitemap・トップ・奥付からページへ導線がある", () => {
  assert.match(read("app/sitemap.ts"), /"guide\/busuu\/"/);
  assert.match(read("app/page.tsx"), /href="\/guide\/busuu\/"/);
  assert.match(read("app/chrome.tsx"), /href="\/guide\/busuu\/"/);
});

test("ページ: canonical・構造化データ・シミュレータへのリンクを持つ", () => {
  const src = read("app/guide/busuu/page.tsx");
  assert.match(src, /canonical: PAGE_URL/);
  assert.match(src, /PAGE_URL = `\$\{SITE_URL\}guide\/busuu\/`/);
  assert.match(src, /"@type": "Article"/);
  assert.match(src, /"@type": "BreadcrumbList"/);
  assert.doesNotMatch(src, /"@type": "(FAQPage|HowTo|Product|Review|AggregateRating)"/);
  assert.match(src, /href="\/#chomen"/);
  assert.match(src, /type: "article"/);
});

/**
 * JSX の本文テキスト断片だけを取り出す: return 以降から {…}（式・属性の式）を
 * 入れ子ごと除き、タグの外側の文字列を返す。式の後ろに続く数字や ¥33,000 形式も
 * 断片として残るので、本文への金額・部数の手書きを検出できる。
 */
function jsxTextFragments(src) {
  const body = src.slice(src.indexOf("return (\n    <>"));
  let out = "";
  let depth = 0;
  for (const ch of body) {
    if (ch === "{") depth++;
    else if (ch === "}") depth = Math.max(0, depth - 1);
    else if (depth === 0) out += ch;
  }
  // 式を除いた残りから、タグの外側（>…<）の断片を取る
  return [...out.matchAll(/>([^<>]+)</g)].map((m) => m[1]).filter((t) => t.trim());
}
/** 金額（¥・円）・部数・割合の数字を含む断片。「2〜3通り」「1冊」等の数え方は対象外。 */
const HAND_WRITTEN = /[¥￥]\s*[0-9０-９]|[0-9０-９][0-9０-９,，]*\s*(円|部|%|％|割)|[0-9０-９],[0-9０-９]{3}/;
const handWritten = (src) => jsxTextFragments(src).filter((t) => HAND_WRITTEN.test(t));

test("ページ文面: 金額・部数・割合を本文に手書きしない（式の後ろの数字・¥表記も検出）", () => {
  const src = read("app/guide/busuu/page.tsx");
  assert.ok(jsxTextFragments(src).length > 30, "断片の抽出が機能している");
  assert.deepEqual(handWritten(src), []);
});

test("手書き検出の変異: 本文に数字を混ぜた版は fail する", () => {
  const src = read("app/guide/busuu/page.tsx");
  const mutate = (from, to) => {
    assert.ok(src.includes(from), `変異元が見つからない: ${from}`);
    return src.replace(from, to);
  };
  // 式の直後に続く数字（{…}の後ろ）
  const m1 = mutate("費用は{formatYen(p100.baseCost)}。", "費用は33,000円。");
  assert.ok(handWritten(m1).length > 0, "「費用は33,000円。」を検出する");
  // ¥ 表記と割合
  const m2 = mutate("費用は{formatYen(p100.baseCost)}。", "費用は¥33,000。手数料50%。");
  assert.ok(handWritten(m2).length > 0, "「¥33,000」「50%」を検出する");
  // 部数の手書き
  const m3 = mutate("{g.extra.from}部案から{g.extra.to}部案へ", "{g.extra.from}部案から200部案へ");
  assert.ok(handWritten(m3).length > 0, "「200部案」を検出する");
});

test("円の二重: 文中の Son は en 指定で視覚側にだけ円を付け、直後に円を直書きしない", () => {
  const src = read("app/guide/busuu/page.tsx");
  assert.doesNotMatch(src, /<Son [^>]*\/>\s*円/);
  assert.match(src, /\{en \? "円" : ""\}/);
});

test("公開文面に特定の印刷所・委託先の固有名を出さない（価格の断定を避ける）", () => {
  const guide = read("app/guide/busuu/page.tsx") + read("lib/guide.ts");
  assert.doesNotMatch(guide, /とらのあな|メロンブックス|BOOTH|ブース|ねこのしっぽ|ちょ古っ都/);
});

test("オフライン控え: 新ページは任意枠に入り、必須枠（当日の主戦場）を増やさない", () => {
  const files = [
    "index.html",
    "index.txt",
    "tally/index.html",
    "tally/index.txt",
    "guide/busuu/index.html",
    "guide/busuu/index.txt",
    "_next/static/chunks/a.js",
  ];
  const pre = selectPrecache(files);
  assert.ok(pre.includes("guide/busuu/"));
  assert.ok(pre.includes("guide/busuu/index.txt"));
  const { required, optional } = splitPrecache(pre, ["_next/static/chunks/a.js"]);
  assert.ok(!required.includes("guide/busuu/"));
  assert.ok(optional.includes("guide/busuu/"));
  assert.ok(optional.includes("guide/busuu/index.txt"));
});
