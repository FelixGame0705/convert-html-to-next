import { NextResponse } from "next/server";

import { convertHtmlWithGemini } from "@/lib/gemini-convert";

export const runtime = "nodejs";

const MAX_HTML_CHARS = 200_000;

type Body = {
  html?: unknown;
  componentName?: unknown;
  model?: unknown;
};

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Missing GEMINI_API_KEY. Add it to .env.local (from Google AI Studio).",
      },
      { status: 500 },
    );
  }

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const html = typeof body.html === "string" ? body.html : "";
  if (!html.trim()) {
    return NextResponse.json({ error: "Field `html` is required" }, { status: 400 });
  }
  if (html.length > MAX_HTML_CHARS) {
    return NextResponse.json(
      { error: `HTML exceeds max length (${MAX_HTML_CHARS} characters)` },
      { status: 400 },
    );
  }

  const suggestedName =
    typeof body.componentName === "string" ? body.componentName : undefined;
  const modelFromBody = typeof body.model === "string" ? body.model : undefined;
  const model = modelFromBody?.trim() || process.env.GEMINI_MODEL?.trim() || undefined;

  try {
    const result = await convertHtmlWithGemini(html, {
      apiKey,
      model,
      suggestedName,
    });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Conversion failed";
    console.error("[convert]", err);
    const payload: { error: string; details?: string } = { error: message };
    if (process.env.NODE_ENV === "development" && err instanceof Error) {
      payload.details = err.stack;
    }
    return NextResponse.json(payload, { status: 502 });
  }
}
