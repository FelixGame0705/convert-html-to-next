/**
 * Full-page HTML (DOCTYPE, head, external CSS) adds noise and tokens.
 * Gemini converts structure to Tailwind — we only need the body markup.
 */
export function prepareHtmlForConvert(raw: string): string {
  let s = raw.trim();
  const bodyMatch = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(s);
  if (bodyMatch) {
    s = bodyMatch[1].trim();
  }
  s = s.replace(/<script\b[\s\S]*?<\/script>/gi, "");
  return s.trim();
}
