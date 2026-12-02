// 読みもの /guide/busuu/ — 同人誌の印刷部数の決め方（損益分岐から逆算する）。
// 数値例はすべて lib/guide.ts がシミュレータと同じ計算ロジックで出した値を表示する
// （文面に金額・部数を手書きしない）。例は架空で、特定の印刷所・委託先の価格ではない。
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Chogashira, Okuzuke } from "../../chrome";
import { SITE_URL } from "../../config";
import {
  buildGuideExample,
  EXAMPLE_SCENARIOS,
  narrativeViolations,
  PRICE_HINT_SHARE,
  PRICE_HINT_STEP,
} from "../../../lib/guide";
import { formatChobo, formatYen } from "../../../lib/soneki";

const PAGE_URL = `${SITE_URL}guide/busuu/`;
const TITLE = "同人誌の印刷部数の決め方｜損益分岐から逆算する";
const TITLE_FULL = `${TITLE}｜同人ソンエキ`;
const DESCRIPTION =
  "同人誌を何部刷るか迷ったときの考え方。損益分岐部数の求め方、頒布想定を弱気・並・強気に分けた比較、委託の手数料で分岐がどう動くかを、架空の数値例で順に解説します。";
const PUBLISHED = "2026-12-03";
/** 内容（数値例・文面）を直したら、この日付も上げる。 */
const MODIFIED = "2026-12-03";

export const metadata: Metadata = {
  title: TITLE_FULL,
  description: DESCRIPTION,
  alternates: { canonical: PAGE_URL },
  openGraph: {
    title: TITLE_FULL,
    description: DESCRIPTION,
    type: "article",
    locale: "ja_JP",
    url: PAGE_URL,
    siteName: "同人ソンエキ",
    publishedTime: PUBLISHED,
    modifiedTime: MODIFIED,
    images: [
      {
        url: `${SITE_URL}og.png`,
        width: 1200,
        height: 630,
        alt: "同人ソンエキ — 同人誌の損益分岐シミュレータと頒布カウンター",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE_FULL,
    description: DESCRIPTION,
    images: [`${SITE_URL}og.png`],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Article",
      headline: TITLE,
      description: DESCRIPTION,
      inLanguage: "ja",
      datePublished: PUBLISHED,
      dateModified: MODIFIED,
      mainEntityOfPage: PAGE_URL,
      image: `${SITE_URL}og.png`,
      author: { "@type": "Organization", name: "同人ソンエキ", url: SITE_URL },
      publisher: { "@type": "Organization", name: "同人ソンエキ", url: SITE_URL },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "同人ソンエキ", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "印刷部数の決め方", item: PAGE_URL },
      ],
    },
  ],
};

/**
 * 損益の表記（△表記は視覚用に伏せ、読み上げは「赤字/黒字 ◯円」）。
 * en=true は文中用: 視覚側にだけ「円」を付ける（読み上げ側は既に円を含むので、
 * 本文に「円」を直書きすると「円円」と読まれる）。
 */
function Son({ n, en = false }: { n: number; en?: boolean }) {
  const c = formatChobo(n);
  return (
    <span className={`suji ${n < 0 ? "akaji-ji" : ""}`}>
      <span aria-hidden="true">
        {c.text}
        {en ? "円" : ""}
      </span>
      <span className="sr-only">{c.aria}</span>
    </span>
  );
}

function Cho({
  no,
  id,
  title,
  children,
}: {
  no: string;
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="shinan-cho" aria-labelledby={id}>
      <div className="shinan-ban" aria-hidden="true">
        {no}
      </div>
      <div className="shinan-hon">
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </section>
  );
}

const pct = (r: number): string => `${Math.round(r * 1000) / 10}%`;

export default function BusuuGuide() {
  const g = buildGuideExample();
  const [p50, p100, p200] = g.rows;
  if (!p50 || !p100 || !p200) throw new Error("guide example: 部数案が足りません");
  const sc = (id: "low" | "mid" | "high") =>
    EXAMPLE_SCENARIOS.find((s) => s.id === id)!;
  const out = (row: typeof p100, id: "low" | "mid" | "high") =>
    row.outcomes.find((o) => o.id === id)!;
  const best = (id: "low" | "mid" | "high") =>
    Math.max(...g.rows.map((r) => out(r, id).profit));
  const chVenue = g.channels[0]!;
  const chRate = g.channels[1]!;
  const chFlat = g.channels[2]!;

  // 本文は例の数値の並びを前提に書いている。前提が崩れたら、嘘の文章を出すより
  // 先にビルドを止める（同じ述語を test/guide.test.mjs も呼ぶ）。
  const broken = narrativeViolations(g);
  if (broken.length > 0) {
    throw new Error(`guide example: 本文の前提が崩れています: ${broken.join(", ")}`);
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <a className="tobira" href="#honmon">
        本文へ飛ぶ
      </a>

      <Chogashira />

      <main id="honmon" tabIndex={-1} style={{ outline: "none" }}>
        <div className="daicho">
          <article className="shinan">
            <header className="shinan-atama">
              <p className="shinan-koto">読みもの ／ 印刷の前に</p>
              <h1>
                同人誌は何部刷る？
                <span className="sr-only">：</span>
                <span className="shinan-kobun">損益分岐から逆算する、部数の決め方</span>
              </h1>
              <p className="shinan-lead">
                冬の即売会が近づくと、印刷所への入稿より先に「何部にするか」で手が止まります。部数は「売れそうな数」だけでは決まりません。<strong>損をしない最小の数</strong>と、<strong>売れ残ったときの傷の深さ</strong>の二つを、割り算で並べて見るのが近道です。
              </p>
              <nav className="shinan-mokuji" aria-label="この読みものの目次">
                <ol role="list">
                  <li><a href="#cho-1">損益分岐部数は割り算ひとつ</a></li>
                  <li><a href="#cho-2">部数の案を並べ、頒布の想定をかける</a></li>
                  <li><a href="#cho-3">「多く刷るほど安い」の読み方</a></li>
                  <li><a href="#cho-4">委託を混ぜると分岐はずれる</a></li>
                  <li><a href="#cho-5">決める順番</a></li>
                </ol>
              </nav>
              <p className="shinan-chui sai">
                本文の金額・部数は、考え方を見せるための<strong>架空の例</strong>です。特定の印刷所や委託先の価格ではありません。実際の単価・手数料は、各社の最新の案内でご確認ください。
              </p>
            </header>

            <Cho no="一" id="cho-1" title="損益分岐部数は割り算ひとつ">
              <p>
                「何部売れれば元が取れるか」は、掛かった費用を1冊あたりの手取りで割れば出ます。小数は切り上げます。
              </p>
              <div className="shinan-shiki">
                <span>損益分岐部数</span>
                <span aria-hidden="true">＝</span>
                <span>
                  （印刷費の総額 ＋ 固定費）<i aria-hidden="true">÷</i>1冊あたりの手取り
                </span>
              </div>
              <ul className="shinan-list" role="list">
                <li>
                  <b>印刷費の総額</b>
                  ：見積の合計。表紙の加工などのオプション、送料も入れます。
                </li>
                <li>
                  <b>固定費</b>
                  ：部数に関わらず掛かる分。会場の参加費、搬入の費用、見本誌、ディスプレイ用品など。
                </li>
                <li>
                  <b>1冊あたりの手取り</b>
                  ：頒価から委託の手数料などを引いた額。会場で直接頒布するなら頒価そのものです。
                </li>
              </ul>
              <p>
                例として、頒価{formatYen(g.price)}、固定費{formatYen(g.fixed)}、{p100.copies}部で印刷総額{formatYen(p100.printTotal)}とします。費用は{formatYen(p100.baseCost)}。会場で頒布するなら1冊の手取りは{formatYen(g.channels[0]!.net)}なので、{formatYen(p100.baseCost)} ÷ {formatYen(g.channels[0]!.net)} ＝ 切り上げて<strong className="suji">{p100.breakEven}部</strong>が損益分岐です。
              </p>
            </Cho>

            <Cho no="二" id="cho-2" title="部数の案を並べ、頒布の想定をかける">
              <p>
                印刷所には、部数を変えた見積を2〜3通り頼んでおきます。そのうえで、頒布の想定を「弱気・並・強気」の三段で置き、案ごとの損益を横に並べます。刷った数より多くは売れないので、強気の想定でも売れる数は刷り部数で頭打ちです。
              </p>
              <div className="shinan-hyo" role="region" aria-label="部数案ごとの損益の比較表">
                <table>
                  <caption>
                    頒価{formatYen(g.price)}・固定費{formatYen(g.fixed)}・会場頒布のみ
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col"><span className="sr-only">項目</span></th>
                      {g.rows.map((r) => (
                        <th scope="col" key={r.copies} className="suji">
                          {r.copies}部案
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">印刷総額</th>
                      {g.rows.map((r) => (
                        <td key={r.copies} className="suji">{formatYen(r.printTotal)}</td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">1冊の印刷費</th>
                      {g.rows.map((r) => (
                        <td key={r.copies} className="suji">{formatYen(r.unitCost)}</td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">損益分岐</th>
                      {g.rows.map((r) => (
                        <td key={r.copies} className="suji">{r.breakEven}部</td>
                      ))}
                    </tr>
                  </tbody>
                  <tbody>
                    <tr className="shinan-hyo-kugiri">
                      <th scope="rowgroup" colSpan={4}>
                        損益（円）
                      </th>
                    </tr>
                    {EXAMPLE_SCENARIOS.map((s) => (
                      <tr key={s.id}>
                        <th scope="row">
                          <span className="shinan-th-1">{s.label}</span>{" "}
                          <span className="shinan-th-2 suji">{s.sold}部</span>
                        </th>
                        {g.rows.map((r) => {
                          const o = out(r, s.id);
                          return (
                            <td
                              key={r.copies}
                              className={o.profit === best(s.id) ? "shinan-saiyo" : undefined}
                            >
                              <Son n={o.profit} />
                              {o.profit === best(s.id) ? (
                                <span className="sr-only">（最良）</span>
                              ) : null}
                              {o.soldOut && o.missed > 0 ? (
                                <span className="shinan-chu">
                                  完売{" "}
                                  <br />
                                  {o.missed}部逃し
                                </span>
                              ) : null}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="sai shinan-chu-p">
                太字で下罫のついた欄は、その想定でいちばん損益が大きい案です（同額なら並べて示します）。△は赤字。
              </p>
              <p>
                この例では、弱気（{sc("low").sold}部）なら{p50.copies}部案が最良で、{p100.copies}部案は<Son n={out(p100, "low").profit} en />と赤字に転じ、{p200.copies}部案は<Son n={out(p200, "low").profit} en />まで沈みます。並（{sc("mid").sold}部）では{p50.copies}部案と{p100.copies}部案がどちらも<Son n={out(p100, "mid").profit} en />で並び、差は「{p50.copies}部案は{out(p50, "mid").missed}部を取り逃す代わりに、下振れが浅い」ことだけです。強気（{sc("high").sold}部）になって初めて、{g.bestByScenario.high}部案が{p50.copies}部案を大きく引き離します。
              </p>
              <p>
                つまり部数は「いくつ売れるか」の予想を一点で当てる作業ではなく、<strong>外れたときにどこまで耐えられるかを選ぶ作業</strong>です。弱気でも赤字を許容できる範囲に収まる案のうち、強気で伸びしろの大きい案を選びます。
              </p>
            </Cho>

            <Cho no="三" id="cho-3" title="「多く刷るほど安い」の読み方">
              <p>
                多くの印刷所では、部数が増えるほど1冊あたりの単価が下がる階段状の料金になっています。例でも、1冊あたり印刷費は{p50.copies}部で{formatYen(p50.unitCost)}、{p100.copies}部で{formatYen(p100.unitCost)}、{p200.copies}部で{formatYen(p200.unitCost)}と下がります。刷り部数のうち何割を頒布できれば元が取れるかも、{pct(p50.breakEvenShare)}、{pct(p100.breakEvenShare)}、{pct(p200.breakEvenShare)}と下がっていきます。
              </p>
              <ul className="shinan-bar" role="list" aria-label="刷り部数のうち元を取るのに要る割合">
                {g.rows.map((r) => (
                  <li key={r.copies}>
                    <span className="shinan-bar-na suji">{r.copies}部案</span>
                    <span className="shinan-bar-waku" aria-hidden="true">
                      <span
                        className="shinan-bar-moto"
                        style={{ width: `${r.breakEvenShare * 100}%` }}
                      />
                    </span>
                    <span className="shinan-bar-suu suji">
                      {r.breakEven}部 ／ {r.copies}部（{pct(r.breakEvenShare)}）
                    </span>
                  </li>
                ))}
              </ul>
              <p className="sai shinan-chu-p">
                帯の墨の部分が「元を取るまで」、残りが「そこから先の利益」。
              </p>
              <p>
                ただし、割合が下がることと、総額が増えることは別の話です。{g.extra.from}部案から{g.extra.to}部案へ刷り増すと、印刷総額は{formatYen(g.extra.cost)}増えます。増やした{g.extra.to - g.extra.from}部の分だけを見れば、1冊あたり{formatYen(g.extra.perCopy)}で作ることになり、{g.extra.from}部を売り切った上で、さらに{g.extra.breakEven}部（計{g.extra.from + g.extra.breakEven}部）売れて初めて、刷り増し分の費用を回収できます。<strong>刷り増しの判断は、追加した部数の分だけを取り出して、同じ割り算で確かめます。</strong>
              </p>
            </Cho>

            <Cho no="四" id="cho-4" title="委託を混ぜると分岐はずれる">
              <p>
                書店やダウンロードの委託、通販サービスを使うと、頒布のたびに頒価から手数料が引かれます。1冊あたりの手取りが減るので、同じ費用でも損益分岐は後ろにずれます。{p100.copies}部案（費用{formatYen(p100.baseCost)}）で、頒価{formatYen(g.price)}のまま手数料だけを変えてみます。
              </p>
              <div className="shinan-hyo shinan-hyo-tate" role="region" aria-label="頒布方法ごとの損益分岐">
                <table>
                  <caption>{g.channelPlan}部案・頒価{formatYen(g.price)}</caption>
                  <thead>
                    <tr>
                      <th scope="col">頒布方法</th>
                      <th scope="col">1冊の手取り</th>
                      <th scope="col">損益分岐</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[chVenue, chRate, chFlat].map((c) => (
                      <tr key={c.id}>
                        <th scope="row">{c.label}</th>
                        <td className="suji">{formatYen(c.net)}</td>
                        <td className="suji">{c.breakEven}部</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>
                手数料が率だけか、1冊ごとの定額も付くかで分岐は動きます。委託の売れ行きを当てにして刷るなら、会場で売る分と委託で売る分を分けて数えます。例の{g.channelPlan}部案で、会場{g.mix.venue}部・委託{g.mix.consign}部（手数料{g.consignPercent}%）を頒布すると、損益は<Son n={g.mix.profit} en />です。
              </p>
              <p>
                委託の料率は委託先ごとに違い、改定もあります。必ず各委託先の最新の案内で確かめた値を使ってください。
              </p>
            </Cho>

            <Cho no="五" id="cho-5" title="決める順番">
              <ol className="shinan-juni" role="list">
                <li>
                  <div>
                  <b>見積を2〜3通りの部数で取る。</b>
                  オプションと送料まで含めた総額で並べます。
                </div>
                </li>
                <li>
                  <div>
                  <b>固定費を足す。</b>
                  参加費や搬入など、部数と無関係に掛かる分を漏らさず足します。
                </div>
                </li>
                <li>
                  <div>
                  <b>頒布の想定を三段で置く。</b>
                  前回の頒布数、完売までの時間、告知への反応を材料に、弱気・並・強気を決めます。
                </div>
                </li>
                <li>
                  <div>
                  <b>弱気で耐えられる案に絞る。</b>
                  そのなかで強気の伸びしろが大きい案を選びます。
                </div>
                </li>
                <li>
                  <div>
                  <b>頒価を見直す。</b>
                  {g.channelPlan}部案で損益がゼロ以上になる最小の頒価（{PRICE_HINT_STEP}円刻み）は、完売なら{formatYen(g.priceHint.sellout)}、{Math.round(PRICE_HINT_SHARE * 10)}割の頒布なら{formatYen(g.priceHint.at70)}です。頒価を上げれば1冊の手取りは増えますが、値上げで頒布数が減ることもあります。部数を決めたあとも、頒価は見直せる材料です。
                </div>
                </li>
              </ol>

              <aside className="shinan-iza">
                <p>
                  この計算をご自分の数字でやるには、印刷所の階段単価と委託の手数料を入れるだけです。損益グラフで分岐点と完売時の損益が見えます。登録は要らず、入力はこの端末の中にだけ保存されます。
                </p>
                <div className="shinan-iza-bt">
                  <Link className="bt bt-main" href="/#chomen">
                    自分の数字で損益を弾く
                  </Link>
                  <Link className="bt bt-sub" href="/tally/">
                    当日の頒布カウンター
                  </Link>
                </div>
              </aside>
            </Cho>

            <footer className="shinan-oku sai">
              <p>
                数値例は目次の下に記したとおりすべて架空で、同人ソンエキのシミュレータと同じ式で計算しています。
              </p>
              <p>
                <Link href="/">同人ソンエキ（損益分岐シミュレータ）に戻る →</Link>
              </p>
            </footer>
          </article>
        </div>
      </main>

      <Okuzuke />
    </>
  );
}
