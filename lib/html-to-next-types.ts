import type { FileCategory } from "./file-category";

export type ConvertFile = {
  path: string;
  content: string;
  /** App Router / composition role */
  category: FileCategory;
};

/** Parsed model output — aligned with Level 2 / Level 3 pipeline */
export type ConvertResult = {
  component: string;
  props: Record<string, string>;
  files: ConvertFile[];
  validationNotes?: string[];
};

export type ConvertApiError = {
  error: string;
  details?: string;
};
