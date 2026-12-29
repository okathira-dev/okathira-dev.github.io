import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const oldOrigin = "https://okathira-dev.github.io";
export const newOrigin = "https://okathira.github.io";
const sandbox = "client-web-api-sandbox";
const collidoscope = "opencollidoscope-web";

// Only deployed entry points. Never derive destinations from request parameters.
const tools = {
  "button-accordion-with-keyboard": "キーボードによるボタンアコーディオン",
  "computation-of-tears": "Computation of Tears",
  "edge-mobile-upload": "Edge モバイルアップロード",
  "encoder-capability-inspector": "エンコーダー実用可否検査",
  "kojo-xml-viewer": "控除証明書 XML 閲覧ツール",
  "lcg-predictor": "線形合同法乱数予測ツール",
  "pdf-compressor-wasm": "PDF 圧縮・変換",
  "povo-optimizer": "povo 最適プラン計算",
  "webcodecs-data-moshing": "WebCodecs Data Moshing",
  "webcodecs-data-moshing-react": "WebCodecs Data Moshing (React)",
};

export const pages = [
  { path: collidoscope, name: "Open Collidoscope", storage: "synth" },
  { path: sandbox, name: "Client Web API Sandbox", storage: "inspector" },
  ...Object.entries(tools).map(([slug, name]) => ({
    path: sandbox + "/" + slug,
    name,
    storage: slug === "encoder-capability-inspector" ? "inspector" : "none",
  })),
];

const source = (file) => new URL("./src/" + file, import.meta.url);
const synthGuide = `<p>録音は含まれません。必要な JSON をすべて保存し、プリセットの番号と名前を控えてください。</p>
  <details><summary>新サイトでの復元手順</summary>
    <ol>
      <li>新サイトに設定がある場合は、先に JSON で控えます。</li>
      <li>毎回「設定をリセット」してから「プリセット」で JSON を 1 件ずつインポートします。</li>
      <li>各プリセットに名前を付けて保存します。同名のプリセットは上書きされます。</li>
      <li>最後にもう一度リセットし、「現在の設定」を読み込みます。</li>
    </ol>
  </details>`;
const inspectorGuide = `<p>エンコーダー検査の設定は新サイトで再入力してください。検査レポートは記録用で、端末やブラウザーの情報を含みます。新サイトへの自動取り込みはありません。</p>`;

export async function build(out, auto = false) {
  const layout = await readFile(source("layout.html"), "utf8");
  await mkdir(out, { recursive: true });
  await copyFile(source("style.css"), join(out, "style.css"));
  await copyFile(source("recovery.js"), join(out, "recovery.js"));
  await writeFile(join(out, ".nojekyll"), "");
  const write = (file, title, body, script = "") =>
    writeFile(join(out, file), layout.replace("{{title}}", title)
      .replace("{{content}}", body).replace("{{script}}", script));

  const directory = pages.slice(0, 2).map(({path, name}) =>
    `<a class="row" href="/${path}/">${name}<span aria-hidden="true">→</span></a>`
  ).join("\n");
  for (const missing of [false, true]) {
    const title = missing ? "ページが見つかりません" : "移転先のご案内";
    await write(missing ? "404.html" : "index.html", title,
      `<h1>${title}</h1><p>以前のサイトを選ぶと、保存データの確認と移転先への案内が表示されます。</p>
      <nav aria-label="移転したサイト">${directory}</nav>`);
  }
  for (const {path, name, storage} of pages) {
    await mkdir(join(out, path), { recursive: true });
    const dest = newOrigin + "/" + path + "/" + (path.includes("/") ? "index.html" : "");
    const guide = storage === "synth" ? synthGuide : inspectorGuide;
    const recovery = storage === "none" ? "" : `
      <section id="recovery" hidden>
        <h2>この端末に保存する</h2>
        <ul id="downloads"></ul>
        ${guide}
      </section>
      <noscript><p>保存データを取り出すには、以前と同じブラウザーで JavaScript を有効にして開き直してください。</p></noscript>`;
    await write(path + "/index.html", name + " の移転", `
      <h1>${name}</h1>
      <p class="intro">サイトが移転しました。新しいアドレスをブックマークしてください。</p>
      <p id="status" role="status" hidden></p>
      <p id="warning" role="alert" hidden>保存内容の一部を確認できませんでした。元のサイトのデータは消さず、ブラウザーの保存設定を確認してください。</p>
      ${recovery}
      <div class="destination">
        <a id="destination" href="${dest}" rel="noreferrer">新しいサイトを開く<span aria-hidden="true">↗</span></a>
        <span class="url">${dest.slice(8)}</span>
      </div>`, `<script src="/recovery.js" defer data-path="/${path}" data-storage="${storage}" data-mode="${auto ? "auto" : "manual"}"></script>`);
  }
}

if (import.meta.main) {
  const out = fileURLToPath(new URL("./dist/", import.meta.url));
  await rm(out, { recursive: true, force: true });
  await build(out, process.argv.includes("--auto"));
}
