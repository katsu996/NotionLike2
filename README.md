# Notion クローン

Notion 風のドキュメント作成アプリです。Next.js(静的エクスポート)で構築されており、データはすべてブラウザの **LocalStorage** に保存されます。ログインやサーバーは不要です。

## 主な機能

- **ブロックエディタ**
  - テキスト / 見出し1〜3 / ToDoリスト / 箇条書き / 番号付きリスト / トグル / 引用 / コールアウト / コード / 区切り線 / サブページ
  - `/` でスラッシュコマンドメニュー
  - Markdown ショートカット(`#`、`-`、`1.`、`[]`、`>`、`"`、` ``` `、`---` など)
  - `Ctrl/⌘ + B / I / U / Shift+S` でインライン書式(太字・斜体・下線・取り消し線)
  - ドラッグ&ドロップによるブロックの並べ替え、`Tab` / `Shift+Tab` でインデント
  - ブロックメニュー(削除・複製・移動・タイプ変更)
- **ページ管理**
  - ネスト可能なページツリー、サブページ
  - ページアイコン(絵文字)とカバー(グラデーション)
  - お気に入り、ゴミ箱(復元・完全削除)、ページ複製
  - `Ctrl/⌘ + K` で全ページ検索(タイトル・本文)
- **UI**
  - ダークモード対応
  - モバイル対応(ドロワー式サイドバー、タッチ操作)
  - データは LocalStorage に自動保存

## 開発

Node.js 26.15.1 と pnpm 12.30.0 を使用します。mise を使う場合は `mise.toml` で指定したバージョンを `mise install` でインストールできます。

```bash
pnpm install --frozen-lockfile
pnpm run dev
```

<http://localhost:3000> で起動します。

## ビルド(静的エクスポート)

```bash
pnpm run build
```

`out/` ディレクトリに静的ファイルが生成されます。サブパスに配置する場合は `NEXT_PUBLIC_BASE_PATH` を指定してください:

```bash
NEXT_PUBLIC_BASE_PATH=/NotionLike2 pnpm run build
```

## GitHub Pages へのデプロイ

`main` ブランチへ push すると、GitHub Actions(`.github/workflows/deploy.yml`)が自動でビルドして GitHub Pages にデプロイします。

**初回のみ**、リポジトリの設定が必要です:

1. GitHub のリポジトリページで **Settings → Pages** を開く
2. **Build and deployment → Source** を **GitHub Actions** に変更する

以後、`https://<ユーザー名>.github.io/<リポジトリ名>/` で公開されます。

## 技術スタック

- [Next.js](https://nextjs.org/)(App Router、`output: "export"` による静的エクスポート)
- React 19 / TypeScript
- Tailwind CSS v4
- LocalStorage(永続化)

## 開発者向けドキュメント

アーキテクチャ・データモデル・コンポーネント構成・拡張ガイドは [docs/](docs/README.md) を参照してください。

## 品質チェック

Oxlint と Oxfmt を使用します。Oxlint は標準の correctness ルールとネイティブの TypeScript・React・Next.js・JSX アクセシビリティプラグインを使用し、外部の ESLint プラグイン、プロジェクト固有のルール設定は使用しません。Oxfmt は標準のフォーマット設定を使用します。

```sh
pnpm lint
pnpm format
pnpm format:check
pnpm type-check
pnpm build
```

本文のリッチテキスト編集欄は `contentEditable` に `role="textbox"` を明示しています。`jsx-a11y/prefer-tag-over-role` は現行 Oxlint 1.100.0 でここにも警告しますが、ネイティブの `textarea` ではリッチ HTML を編集できません。実 Chromium で、明示しない場合は generic、明示した場合は textbox としてアクセシビリティツリーに現れることを確認しています。この誤警告のみ、該当の `role="textbox"` 行に理由付きの `oxlint-disable-next-line jsx-a11y/prefer-tag-over-role` を記載しています。他のルールやファイルには影響せず、lint はエラー・警告ともに 0 件です。[MDN のリッチテキスト入力のガイド](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/User_input_methods) に沿って役割と編集機能を維持します。

ブラウザ確認は静的エクスポート out をローカル HTTP サーバーで公開し、`pnpm exec playwright install chromium` の後 `SMOKE_BASE_URL=http://localhost:3100 pnpm test:e2e` を実行します。
