import { GoogleGenerativeAI } from "@google/generative-ai";

import type { ConvertResult } from "./html-to-next-types";
import { inferFileCategory } from "./file-category";
import { prepareHtmlForConvert } from "./prepare-html";

const SYSTEM_PROMPT = `You convert HTML into production-ready Next.js (App Router) React components.

Stack: Next.js 16+, React 19, TypeScript, Tailwind CSS v4 (utility classes only).

Rules:
1. Functional components only. Add "use client" at the top of a file ONLY if you use hooks, browser APIs, or event handlers that require client components. Pure presentation can stay as Server Components (no directive).
2. JSX: class → className, for → htmlFor, tabindex → tabIndex, readonly → readOnly, etc.
3. Styling: Tailwind classes only. Do NOT use inline style={{}} or <style> tags.
4. Make the UI dynamic: extract visible text, image URLs, hrefs, alt text, prices, labels, and lists into typed props. Export a clear Props type (e.g. export type HeroProps = { ... }).
5. Avoid hardcoded user-facing strings in the main markup — they should come from props (defaults in destructuring are OK for optional pieces).
6. Composition: split into smaller named components when it improves reuse. Use path conventions so each file can be classified:
   - layout → app/layout.tsx (root or route group): html/body shell, fonts, shared chrome only when the HTML implies a full document.
   - page → app/page.tsx or app/(group)/page.tsx: the route view that composes sections (thin file, imports from components/).
   - component → components/ui/*, components/sections/*, etc.: reusable UI and section blocks.
   Full landing pages: prefer app/layout.tsx + app/page.tsx + multiple components/sections/*.tsx.
7. Images: use <img src={...} alt={...} /> with props unless using static known paths; do not import next/image unless src is clearly a static app asset.
8. Each file path must use forward slashes, e.g. components/ui/ProductCard.tsx
9. The main exported component name must match the "component" field exactly (default export).
10. "props" must be a JSON object mapping prop names to short example string values (for documentation and Level-3 tooling), not TypeScript types.
11. If the input was a full document, you receive body inner HTML only (no head, no external CSS links). Recreate layout with Tailwind; map old class names to sensible utilities. Preserve data-i18n keys as props or data attributes if useful for i18n.
12. For large pages, split into multiple files under components/sections/ (e.g. HeroSection, MenuSection) plus a thin page-level composer — keep each file focused so the full JSON response stays valid.

Respond with a single JSON object ONLY (no markdown), shape:
{
  "component": "PascalCaseName",
  "props": { "propName": "example value", ... },
  "files": [ { "path": "app/page.tsx | app/layout.tsx | components/...", "content": "full file source" } ],
  "validationNotes": ["optional strings"]
}

Do not wrap file content in markdown code fences. Escape newlines in JSON strings properly.`;

function coerceResult(raw: unknown): ConvertResult {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid model output: not an object");
  }
  const o = raw as Record<string, unknown>;
  const component = o.component;
  if (typeof component !== "string" || !component.trim()) {
    throw new Error("Invalid model output: missing component name");
  }
  const propsRaw = o.props;
  const props: Record<string, string> = {};
  if (propsRaw && typeof propsRaw === "object" && !Array.isArray(propsRaw)) {
    for (const [k, v] of Object.entries(propsRaw)) {
      props[k] = v === undefined || v === null ? "" : String(v);
    }
  }
  const filesRaw = o.files;
  if (!Array.isArray(filesRaw) || filesRaw.length === 0) {
    throw new Error("Invalid model output: files must be a non-empty array");
  }
  const files: ConvertResult["files"] = [];
  for (const item of filesRaw) {
    if (!item || typeof item !== "object") continue;
    const f = item as Record<string, unknown>;
    if (typeof f.path !== "string" || typeof f.content !== "string") continue;
    const path = f.path.replace(/\\/g, "/");
    files.push({
      path,
      content: f.content,
      category: inferFileCategory(path),
    });
  }
  if (files.length === 0) {
    throw new Error("Invalid model output: no valid files");
  }
  let validationNotes: string[] | undefined;
  if (Array.isArray(o.validationNotes)) {
    validationNotes = o.validationNotes.map((n) => String(n));
  }
  return {
    component: component.trim(),
    props,
    files,
    validationNotes,
  };
}

function parseModelJson(text: string): unknown {
  const trimmed = text.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)```$/m.exec(trimmed);
  const body = fence ? fence[1].trim() : trimmed;
  return JSON.parse(body);
}

/** gemini-2.0-flash: 8192 max output; gemini-2.5-flash: up to 65536 — full pages need headroom */
function maxOutputTokensForModel(modelName: string): number {
  if (/gemini-2\.5|gemini-3/i.test(modelName)) {
    return 32768;
  }
  return 8192;
}

export async function convertHtmlWithGemini(
  html: string,
  options: { apiKey: string; model?: string; suggestedName?: string },
): Promise<ConvertResult> {
  const modelName = options.model?.trim() || "gemini-2.5-flash";
  const genAI = new GoogleGenerativeAI(options.apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    systemInstruction: SYSTEM_PROMPT,
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: maxOutputTokensForModel(modelName),
      responseMimeType: "application/json",
    },
  });

  const nameHint = options.suggestedName?.trim()
    ? `Preferred main component name (PascalCase): ${options.suggestedName.trim()}`
    : "Infer a sensible PascalCase name from the HTML.";

  const prepared = prepareHtmlForConvert(html);

  const userPrompt = `${nameHint}

Convert this HTML to Next.js components (Tailwind, typed props, composition as needed):

"""
${prepared}
"""`;

  const result = await model.generateContent(userPrompt);
  const text = result.response.text();
  if (!text) {
    throw new Error("Empty response from Gemini");
  }
  let parsed: unknown;
  try {
    parsed = parseModelJson(text);
  } catch {
    throw new Error("Model returned non-JSON output");
  }
  return coerceResult(parsed);
}
