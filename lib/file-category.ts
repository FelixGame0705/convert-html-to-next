export const FILE_CATEGORIES = ["layout", "page", "component"] as const;

export type FileCategory = (typeof FILE_CATEGORIES)[number];

export function isFileCategory(value: string): value is FileCategory {
  return (FILE_CATEGORIES as readonly string[]).includes(value);
}

/**
 * App Router: only `page.tsx` / `layout.tsx` (or .jsx) are route/layout files; everything else is a component.
 */
export function inferFileCategory(path: string): FileCategory {
  const normalized = path.replace(/\\/g, "/");
  const lower = normalized.toLowerCase();
  const segment = lower.split("/").pop() ?? "";

  if (segment === "layout.tsx" || segment === "layout.jsx") {
    return "layout";
  }
  if (segment === "page.tsx" || segment === "page.jsx") {
    return "page";
  }
  return "component";
}

export const FILE_CATEGORY_ORDER: FileCategory[] = ["layout", "page", "component"];

export const FILE_CATEGORY_LABEL: Record<FileCategory, string> = {
  layout: "Layout",
  page: "Page",
  component: "Component",
};

/** Short hint for UI (App Router conventions) */
export const FILE_CATEGORY_HINT_VI: Record<FileCategory, string> = {
  layout: "Khung App Router — thường là app/layout.tsx",
  page: "Route — app/page.tsx (ghép các section)",
  component: "Tái sử dụng — components/ui hoặc components/sections",
};
