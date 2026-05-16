// Plain-text extraction. Branches on MIME type.
import { extractText, getDocumentProxy } from "unpdf";

export type Extracted = {
  text: string;
  pageCount: number | null;
  /** Char offset where each page starts in `text`. Length === pageCount. */
  pageOffsets: number[] | null;
};

export async function extractContent(
  bytes: Uint8Array,
  mimeType: string,
  filename: string,
): Promise<Extracted> {
  if (
    mimeType === "application/pdf" ||
    filename.toLowerCase().endsWith(".pdf")
  ) {
    return extractPdf(bytes);
  }
  // Treat anything else as UTF-8 text. Phase 3 accepts .md, .txt, .html.
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  return { text: stripHtml(text), pageCount: null, pageOffsets: null };
}

async function extractPdf(bytes: Uint8Array): Promise<Extracted> {
  const doc = await getDocumentProxy(bytes);
  const result = await extractText(doc, { mergePages: false });
  const pages = Array.isArray(result.text) ? result.text : [result.text];

  const pageOffsets: number[] = [];
  let combined = "";
  for (let i = 0; i < pages.length; i++) {
    pageOffsets.push(combined.length);
    combined += pages[i] ?? "";
    if (i < pages.length - 1) combined += "\n\n";
  }
  return {
    text: combined,
    pageCount: pages.length,
    pageOffsets,
  };
}

function stripHtml(s: string): string {
  // Cheap HTML pass for the rare uploaded .html file. Real sanitisation
  // would use a parser; not worth it for Phase 3 demo input.
  return s
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
