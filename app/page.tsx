"use client";

import { useCallback, useMemo, useState } from "react";

import {
  FILE_CATEGORY_HINT_VI,
  FILE_CATEGORY_LABEL,
  FILE_CATEGORY_ORDER,
} from "@/lib/file-category";
import type { ConvertResult } from "@/lib/html-to-next-types";

const SAMPLE_HTML = `<div class="product-card">
  <img src="iphone.jpg" alt="iPhone" />
  <h1>iPhone 15</h1>
  <p>20.000.000đ</p>
  <button type="button">Mua ngay</button>
</div>`;

function pickMainFile(result: ConvertResult) {
  const { component, files } = result;
  const pageFile = files.find((f) => f.category === "page");
  if (pageFile) return pageFile;
  return (
    files.find(
      (f) =>
        f.content.includes(`export default function ${component}`) ||
        f.content.includes(`export default ${component}`),
    ) ?? files[0]
  );
}

function buildImportSnippet(result: ConvertResult): string {
  const file = pickMainFile(result);
  if (!file) return "";
  if (file.category === "layout") {
    return `// Dán/ghép vào ${file.path} (root hoặc nested layout — không import như module thường).`;
  }
  if (file.category === "page") {
    return `// Dán/ghép vào ${file.path} (route page — không import page.tsx từ component khác).`;
  }
  const aliasPath = file.path.replace(/^components\//, "@/components/");
  const mod = aliasPath.replace(/\.tsx?$/, "");
  return `import ${result.component} from "${mod}";`;
}

function categoryCounts(files: ConvertResult["files"]) {
  const c = { layout: 0, page: 0, component: 0 };
  for (const f of files) c[f.category]++;
  return c;
}

export default function Home() {
  const [html, setHtml] = useState(SAMPLE_HTML);
  const [componentName, setComponentName] = useState("");
  const [model, setModel] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [activeFile, setActiveFile] = useState(0);

  const pipelineJson = useMemo(() => {
    if (!result) return "";
    return JSON.stringify(
      {
        component: result.component,
        props: result.props,
        files: result.files.map(({ path, category }) => ({ path, category })),
      },
      null,
      2,
    );
  }, [result]);

  const counts = useMemo(
    () => (result ? categoryCounts(result.files) : null),
    [result],
  );

  const runConvert = useCallback(async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          html,
          ...(componentName.trim() ? { componentName: componentName.trim() } : {}),
          ...(model.trim() ? { model: model.trim() } : {}),
        }),
      });
      const data = (await res.json()) as ConvertResult & { error?: string };
      if (!res.ok) {
        setError(data.error ?? `HTTP ${res.status}`);
        return;
      }
      if ("error" in data && data.error) {
        setError(data.error);
        return;
      }
      setResult(data as ConvertResult);
      setActiveFile(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }, [html, componentName, model]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setError("Could not copy to clipboard");
    }
  };

  return (
    <div className="mx-auto flex min-h-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6">
      <header className="space-y-2 border-b border-zinc-200 pb-8 dark:border-zinc-800">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          HTML → Next.js (Tailwind + Gemini)
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          Dán HTML, gọi Gemini (Google AI Studio), nhận component có props, có thể tách file —
          đúng hướng Level 2 (JSX + component hóa + composition). Cần{" "}
          <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs dark:bg-zinc-900">
            GEMINI_API_KEY
          </code>{" "}
          trong{" "}
          <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs dark:bg-zinc-900">
            .env.local
          </code>
          .
        </p>
      </header>

      <div className="grid flex-1 gap-8 lg:grid-cols-2">
        <section className="flex flex-col gap-4">
          <label className="text-sm font-medium text-foreground">HTML gốc</label>
          <textarea
            value={html}
            onChange={(e) => setHtml(e.target.value)}
            spellCheck={false}
            className="min-h-[280px] w-full resize-y rounded-lg border border-zinc-200 bg-white p-3 font-mono text-sm text-zinc-900 shadow-sm outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            placeholder="Paste HTML..."
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Tên component (tuỳ chọn)
              </label>
              <input
                value={componentName}
                onChange={(e) => setComponentName(e.target.value)}
                placeholder="ProductCard"
                className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Model (tuỳ chọn)
              </label>
              <input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="gemini-2.5-flash"
                className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => void runConvert()}
            disabled={loading || !html.trim()}
            className="inline-flex h-11 items-center justify-center rounded-lg bg-foreground px-4 text-sm font-medium text-background transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Đang gọi Gemini…" : "Chuyển sang Next.js"}
          </button>
          {error ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
              {error}
            </p>
          ) : null}
        </section>

        <section className="flex flex-col gap-4">
          {!result ? (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50/50 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900/30 dark:text-zinc-400">
              Kết quả sẽ hiện ở đây: props mẫu, gợi ý import, và từng file TSX.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">
                    {result.component}
                  </h2>
                  {counts ? (
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Phân loại:{" "}
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {FILE_CATEGORY_LABEL.layout} {counts.layout}
                      </span>
                      {" · "}
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {FILE_CATEGORY_LABEL.page} {counts.page}
                      </span>
                      {" · "}
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {FILE_CATEGORY_LABEL.component} {counts.component}
                      </span>
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => void copy(pipelineJson)}
                  className="rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-medium text-foreground hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
                >
                  Copy pipeline JSON
                </button>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Level 3: dùng object{" "}
                <code className="font-mono">component + props</code> để map sang CMS / AI
                builder.
              </p>
              <pre className="max-h-40 overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
                {pipelineJson}
              </pre>
              {result.validationNotes && result.validationNotes.length > 0 ? (
                <ul className="list-inside list-disc text-xs text-zinc-600 dark:text-zinc-400">
                  {result.validationNotes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              ) : null}
              <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/50">
                <div className="mb-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Gợi ý import (page)
                </div>
                <pre className="overflow-x-auto font-mono text-xs text-zinc-800 dark:text-zinc-200">
                  {buildImportSnippet(result)}
                </pre>
                <button
                  type="button"
                  onClick={() => void copy(buildImportSnippet(result))}
                  className="mt-2 text-xs font-medium text-zinc-700 underline dark:text-zinc-300"
                >
                  Copy
                </button>
              </div>
              <div className="space-y-3 border-b border-zinc-200 pb-3 dark:border-zinc-800">
                {FILE_CATEGORY_ORDER.map((cat) => {
                  const items = result.files
                    .map((f, i) => ({ f, i }))
                    .filter(({ f }) => f.category === cat);
                  if (items.length === 0) return null;
                  return (
                    <div key={cat}>
                      <div className="mb-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-xs font-semibold uppercase tracking-wide text-zinc-700 dark:text-zinc-200">
                          {FILE_CATEGORY_LABEL[cat]}
                        </span>
                        <span className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                          {FILE_CATEGORY_HINT_VI[cat]}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {items.map(({ f, i }) => (
                          <button
                            key={`${f.path}-${i}`}
                            type="button"
                            onClick={() => setActiveFile(i)}
                            title={f.path}
                            className={`max-w-full truncate rounded-md px-2.5 py-1 text-xs font-medium ${
                              i === activeFile
                                ? "bg-foreground text-background"
                                : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                            }`}
                          >
                            {f.path.split("/").pop()}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="relative flex flex-1 flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs text-zinc-500">
                    <span className="mr-2 inline-flex shrink-0 rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                      {result.files[activeFile]?.category ?? "—"}
                    </span>
                    {result.files[activeFile]?.path}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      result.files[activeFile] &&
                      void copy(result.files[activeFile].content)
                    }
                    className="shrink-0 rounded-md border border-zinc-200 px-2 py-1 text-xs font-medium dark:border-zinc-700"
                  >
                    Copy file
                  </button>
                </div>
                <pre className="max-h-[min(480px,50vh)] flex-1 overflow-auto rounded-lg border border-zinc-200 bg-white p-3 font-mono text-xs leading-relaxed text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
                  {result.files[activeFile]?.content ?? ""}
                </pre>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
