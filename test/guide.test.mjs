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
} from "../lib/guide.ts";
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
  const by = Object.fromEntries(g.channels.map((c) => [c.id, c]));
  assert.equal(by.venue.net, 800);
  assert.equal(by.rate.net, 560); // 800*0.7
  assert.equal(by.rateFlat.net, 510); // 560-50
  assert.equal(by.venue.breakEven, 42);
  assert.equal(by.rate.breakEven, 59); // 33,000/560=58.93
  assert.equal(by.rateFlat.breakEven, 65); // 33,000/510=64.70
  assert.equal(g.channelPlan, 100);
});

test("会場60+委託20の損益と、刷り増し分だけの分岐", () => {
  assert.equal(g.mix.profit, 60 * 800 + 20 * 560 - 33000); // 26,200
  assert.equal(g.mix.profit, 26200);
  // 100→200部: 追加の印刷総額 12,000円 = 追加100部で1冊120円。12,000/800=15
  assert.deepEqual(g.extra, { from: 100, to: 200, cost: 12000, perCopy: 120, breakEven: 15 });
});

test("頒価の逆算（10円単位切り上げ）: 完売で収支ゼロ=330円・7割で=480円", () => {
  // 33,000/100=330 / 33,000/70=471.4→480
  assert.deepEqual(g.priceHint, { sellout: 330, at70: 480 });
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

test("ページ文面: 数値は計算結果から出す（金額リテラルを本文に手書きしない）", () => {
  const src = read("app/guide/busuu/page.tsx");
  // JSX 本文中の「数字+円/部」の直書きを禁じる（式の説明に使う「1冊」「2〜3通り」等は対象外）
  const body = src.slice(src.indexOf("export default function"));
  assert.doesNotMatch(body, />[^<{]*[0-9,]{3,}\s*円/);
  assert.doesNotMatch(body, />[^<{]*[0-9]{2,}\s*部/);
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
