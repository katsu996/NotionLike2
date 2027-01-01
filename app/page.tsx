"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { StoreProvider, useStore } from "@/lib/store";
import { Sidebar } from "@/components/Sidebar";
import { Topbar } from "@/components/Topbar";
import { PageHeader } from "@/components/PageHeader";
import { Editor } from "@/components/editor/Editor";
import { SearchModal } from "@/components/SearchModal";

const THEME_KEY = "notion-clone:theme";
const SIDEBAR_KEY = "notion-clone:sidebar";

function isMobile() {
  return typeof window !== "undefined" && window.innerWidth < 640;
}

function subscribeHashChange(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

function readHash() {
  try {
    return decodeURIComponent(window.location.hash.slice(1)) || null;
  } catch {
    return null;
  }
}

const emptyHash = () => null;
const subscribeHydration = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

function App() {
  const { data, createPage, restorePage, destroyPage } = useStore();
  const requestedPageId = useSyncExternalStore(subscribeHashChange, readHash, emptyHash);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => !isMobile() && localStorage.getItem(SIDEBAR_KEY) !== "closed",
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains("dark"));

  /* ---------- Ctrl/⌘+K で検索 ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openPage = useCallback((id: string) => {
    window.location.hash = id;
    if (isMobile()) setSidebarOpen(false);
  }, []);

  const toggleSidebar = useCallback(() => {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    if (!isMobile()) localStorage.setItem(SIDEBAR_KEY, next ? "open" : "closed");
  }, [sidebarOpen]);

  const toggleTheme = useCallback(() => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem(THEME_KEY, next ? "dark" : "light");
  }, [isDark]);

  /* ---------- 表示するページの決定 ---------- */
  const requestedPage = requestedPageId ? data.pages[requestedPageId] : undefined;
  const current =
    requestedPage ?? data.rootIds.map((id) => data.pages[id]).find((p) => p && !p.deletedAt);
  const currentPageId = current?.id ?? null;
  const fallbackPageId = useRef<string | null>(null);

  // URL と保存済みデータを同期する。不正なハッシュの場合も描画中の状態更新は不要。
  useEffect(() => {
    if (requestedPage) {
      fallbackPageId.current = null;
      return;
    }
    if (current) {
      window.location.hash = current.id;
      return;
    }
    // 初回の空データや最後のページを完全削除した場合のみ新規ページを作る。
    // StrictMode の Effect 再実行でも重複作成しない。
    fallbackPageId.current ??= createPage(null);
    window.location.hash = fallbackPageId.current;
  }, [requestedPage, current, createPage]);

  return (
    <div className="flex h-dvh overflow-hidden bg-bg">
      {/* サイドバー */}
      {sidebarOpen && (
        <>
          <button
            type="button"
            aria-label="モバイルサイドバーを閉じる"
            className="fixed inset-y-0 right-0 left-[272px] z-30 bg-black/40 sm:hidden"
            onClick={toggleSidebar}
          />
          <div className="fixed inset-y-0 left-0 z-40 w-[272px] border-r border-divider sm:static sm:z-auto sm:w-60 sm:flex-none">
            <Sidebar
              currentPageId={currentPageId}
              onOpenPage={openPage}
              onClose={toggleSidebar}
              onOpenSearch={() => setSearchOpen(true)}
              isDark={isDark}
              onToggleTheme={toggleTheme}
            />
          </div>
        </>
      )}

      {/* メインコンテンツ */}
      <main className="flex h-full min-w-0 flex-1 flex-col">
        <Topbar
          page={current ?? null}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={toggleSidebar}
          onOpenPage={openPage}
        />

        {current ? (
          <div className="flex-1 overflow-y-auto">
            {current.deletedAt && (
              <div className="flex flex-wrap items-center justify-center gap-3 bg-danger/90 px-4 py-2 text-sm text-white">
                このページはゴミ箱の中にあります。
                <button
                  className="rounded border border-white/60 px-2.5 py-0.5 hover:bg-white/10"
                  onClick={() => restorePage(current.id)}
                >
                  復元する
                </button>
                <button
                  className="rounded border border-white/60 px-2.5 py-0.5 hover:bg-white/10"
                  onClick={() => destroyPage(current.id)}
                >
                  完全に削除
                </button>
              </div>
            )}
            <PageHeader page={current} />
            <div className="mx-auto w-full max-w-[760px] px-12 pt-3 max-sm:px-10">
              <Editor key={current.id} page={current} onOpenPage={openPage} />
            </div>
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-faint">
            ページを読み込んでいます…
          </div>
        )}
      </main>

      {searchOpen && <SearchModal onClose={() => setSearchOpen(false)} onOpenPage={openPage} />}
    </div>
  );
}

export default function Home() {
  // 静的エクスポートは既存のローディング画面を返し、ブラウザに接続してから
  // LocalStorage を読むコンポーネントをマウントする。
  const hydrated = useSyncExternalStore(subscribeHydration, clientSnapshot, serverSnapshot);
  if (!hydrated) {
    return (
      <div className="flex h-dvh items-center justify-center bg-bg">
        <span className="flex h-10 w-10 animate-pulse items-center justify-center rounded-lg bg-ink text-lg font-bold text-bg">
          N
        </span>
      </div>
    );
  }

  return (
    <StoreProvider>
      <App />
    </StoreProvider>
  );
}
