/* 静的エクスポートされたアプリのスモークテスト(Playwright) */
import { chromium } from "playwright";

const BASE = process.env.SMOKE_BASE_URL || "http://localhost:3100";
let failures = 0;

function check(name, cond) {
  if (cond) {
    console.log(`  ✓ ${name}`);
  } else {
    failures++;
    console.log(`  ✗ ${name}`);
  }
}

const browser = await chromium.launch();

// Rich contenteditable とプレーンな入力のアクセシビリティを実 Chromium で確認する。
const semanticProbe = await browser.newPage();
await semanticProbe.setContent(
  '<div contenteditable="true" tabindex="0" aria-label="Native rich editor">example</div>' +
    '<div contenteditable="true" role="textbox" aria-multiline="true" tabindex="0" aria-label="Explicit rich editor">example</div>',
);
const cdp = await semanticProbe.context().newCDPSession(semanticProbe);
await cdp.send("Accessibility.enable");
const { nodes } = await cdp.send("Accessibility.getFullAXTree");
for (const node of nodes) {
  if (["Native rich editor", "Explicit rich editor"].includes(node.name?.value)) {
    console.log(
      "Rich editor accessibility:",
      node.name.value,
      node.role?.value,
      node.properties?.filter((p) => ["editable", "focusable", "multiline"].includes(p.name)),
    );
  }
}
check(
  "明示的なリッチtextboxがアクセシビリティツリーに存在する",
  (await semanticProbe.getByRole("textbox", { name: "Explicit rich editor" }).count()) === 1,
);
await semanticProbe.close();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (e) => {
  failures++;
  console.log(`  ✗ ページエラー: ${e.message}`);
});

console.log("1. 初期表示");
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
check(
  "ウェルカムページのタイトルが表示される",
  (await page.locator("h1", { hasText: "はじめに" }).count()) > 0,
);
check("サイドバーが表示される", (await page.locator("text=マイワークスペース").count()) > 0);
check("シードブロックが表示される", (await page.locator("[data-block-id]").count()) > 10);
check(
  "リッチ編集欄のroleとフォーカス性",
  (await page.getByRole("textbox", { name: "ブロックを編集" }).count()) > 10 &&
    (await page
      .getByRole("textbox", { name: "ブロックを編集" })
      .first()
      .getAttribute("tabindex")) === "0",
);

console.log("2. ブロック編集");
const firstPara = page.locator("[data-block-id]").nth(1);
await firstPara.click();
await page.keyboard.press("End");
await page.keyboard.press("Enter");
await page.keyboard.type("新しいテスト段落です");
await page.waitForTimeout(400);
check(
  "Enter で新ブロックを作成して入力できる",
  (await page.locator("text=新しいテスト段落です").count()) > 0,
);

console.log("3. スラッシュメニュー");
await page.keyboard.press("Enter");
await page.keyboard.type("/");
await page.waitForTimeout(300);
check("スラッシュメニューが開く", (await page.locator("text=ベーシック").count()) > 0);
await page.keyboard.type("みだし");
await page.waitForTimeout(300);
check("クエリでフィルタされる", (await page.locator("button", { hasText: "見出し1" }).count()) > 0);
await page.keyboard.press("Enter");
await page.keyboard.type("テスト見出し");
await page.waitForTimeout(400);
check(
  "見出しブロックに変換される",
  (await page.locator("[data-block-id].font-bold", { hasText: "テスト見出し" }).count()) > 0,
);

console.log("4. Markdown ショートカット");
await page.keyboard.press("Enter");
await page.keyboard.type("- ");
await page.keyboard.type("箇条書きアイテム");
await page.waitForTimeout(400);
const bulletRow = page.locator("div.group", { hasText: "箇条書きアイテム" }).last();
check("「- 」で箇条書きになる", (await bulletRow.locator("span", { hasText: "•" }).count()) > 0);

console.log("4b. リッチ編集・Undo・IME");
await page.keyboard.press("Enter");
const focused = page.locator("[data-block-id]:focus");
const composingCount = await page.locator("[data-block-id]").count();
await focused.dispatchEvent("keydown", {
  key: "Enter",
  isComposing: true,
  bubbles: true,
  cancelable: true,
});
check(
  "IME変換中のEnterはブロックを分割しない",
  (await page.locator("[data-block-id]").count()) === composingCount,
);
await page.keyboard.insertText("UndoCheck");
await page.keyboard.press("Control+z");
check("ネイティブUndoで入力を戻せる", !(await focused.textContent()).includes("UndoCheck"));
await page.keyboard.press("Control+Shift+z");
check("ネイティブRedoで入力を復元できる", (await focused.textContent()).includes("UndoCheck"));
await focused.evaluate((el) => {
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(el);
  selection.removeAllRanges();
  selection.addRange(range);
});
await page.keyboard.press("Control+b");
check("リッチHTML書式が保持される", /<(b|strong)(?:>| )/.test(await focused.innerHTML()));

console.log("5. LocalStorage 永続化");
await page.waitForTimeout(800); // デバウンス保存を待つ
const saved = await page.evaluate(() => localStorage.getItem("notion-clone:data:v1"));
check("LocalStorage に保存される", !!saved && saved.includes("新しいテスト段落です"));

await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(800);
check("リロード後もデータが残る", (await page.locator("text=新しいテスト段落です").count()) > 0);
check(
  "リッチHTML書式もリロード後に残る",
  /<(b|strong)(?:>| )/.test(
    await page.locator("[data-block-id]", { hasText: "UndoCheck" }).innerHTML(),
  ),
);

console.log("6. 新規ページ作成と検索");
await page.locator("button", { hasText: "新規ページ" }).first().click();
await page.waitForTimeout(500);
const titleInput = page.getByRole("textbox", { name: "ページタイトル" });
await titleInput.click();
await page.keyboard.type("プロジェクト計画<draft>");
await page.waitForTimeout(600);
check(
  "新規ページのタイトルを入力できる",
  (await page.locator("aside").textContent()).includes("プロジェクト計画"),
);
await page.keyboard.press("Control+k");
const searchDialog = page.getByRole("dialog", { name: "ページを検索" });
const searchInput = searchDialog.getByRole("textbox", { name: "ページを検索" });
await searchInput.waitFor();
check(
  "検索ダイアログの入力へフォーカスされる",
  await searchInput.evaluate((el) => document.activeElement === el),
);
await page.keyboard.press("Tab");
check(
  "モーダル表示中にフォーカスが外へ抜けない",
  await searchDialog.evaluate((el) => el.contains(document.activeElement)),
);
await page.keyboard.press("Escape");
check("Escapeで検索を閉じられる", (await searchDialog.count()) === 0);
await page.keyboard.press("Control+k");
await searchInput.fill("はじめに");

await page.waitForTimeout(400);
check(
  "検索モーダルでページが見つかる",
  (await searchDialog.getByRole("button", { name: /はじめに/ }).count()) > 0,
);
await page.keyboard.press("Enter");
await page.waitForTimeout(500);
check(
  "検索結果からページを開ける",
  (await page.locator("h1", { hasText: "はじめに" }).count()) > 0,
);

console.log("6b. サイドバーのキーボード操作・ハッシュ復元");
const projectButton = page
  .locator("aside")
  .getByRole("button", { name: "プロジェクト計画<draft>", exact: true })
  .first();
await projectButton.focus();
await page.keyboard.press("Enter");
await page.waitForTimeout(400);
check(
  "ページ行がキーボードで開ける",
  (await titleInput.inputValue()) === "プロジェクト計画<draft>",
);
const titleHash = new URL(page.url()).hash;
await page.reload({ waitUntil: "networkidle" });
await titleInput.waitFor();
check(
  "ハッシュを使ったページ復元とプレーンなタイトルが保持される",
  new URL(page.url()).hash === titleHash &&
    (await titleInput.inputValue()) === "プロジェクト計画<draft>",
);

console.log("7. ダークモード");
await page.locator("button", { hasText: "ダークモード" }).click();
await page.waitForTimeout(300);
check(
  "ダークモードが有効になる",
  await page.evaluate(() => document.documentElement.classList.contains("dark")),
);

console.log("8. モバイルビューポート");
const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
await mobile.goto(BASE, { waitUntil: "networkidle" });
await mobile.waitForTimeout(800);
check(
  "モバイルではサイドバーが閉じている",
  (await mobile.locator("text=マイワークスペース").count()) === 0,
);
await mobile.locator('button[aria-label="サイドバーを開く"]').click();
await mobile.waitForTimeout(300);
check(
  "ハンバーガーでサイドバーが開く",
  (await mobile.locator("text=マイワークスペース").count()) > 0,
);

await mobile.getByRole("button", { name: "モバイルサイドバーを閉じる" }).click();
check(
  "モバイルの背景ボタンでサイドバーを閉じられる",
  (await mobile.locator("text=マイワークスペース").count()) === 0,
);

await page.screenshot({ path: "/tmp/desktop.png", fullPage: false });
await mobile.screenshot({ path: "/tmp/mobile.png" });

await browser.close();
console.log(failures === 0 ? "\nすべて成功" : `\n失敗: ${failures} 件`);
process.exit(failures === 0 ? 0 : 1);
