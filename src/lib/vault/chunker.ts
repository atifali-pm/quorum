// Clause-aware chunker for legal documents.
//
// Strategy: detect section/article/clause boundaries up front, then group
// adjacent paragraphs under the most recent heading until we hit a soft size
// ceiling. Each chunk keeps the original char offset range so the viewer
// can scroll back to the source.

export type DocumentChunk = {
  chunkIndex: number;
  content: string;
  heading: string | null;
  charStart: number;
  charEnd: number;
  pageNumber: number | null;
};

const TARGET = 900;
const HARD_MAX = 1400;
const MIN_USEFUL = 80;

// Patterns that mark a new clause/section.
const HEADING_RE =
  /^(?:#{1,4}\s.+|ARTICLE\s+[IVXLC\d]+(?:\.|\s|$).*|SECTION\s+[\d.]+(?:\.|\s|$).*|Section\s+[\d.]+(?:\.|\s|$).*|[\d]+\.[\d]+(?:\.[\d]+)?\s+[A-Z].+|[A-Z]{4,}[A-Z\s\d.]{4,}$|RESOLVED.*|WHEREAS.*)/u;

type Paragraph = {
  text: string;
  start: number;
  end: number;
  isHeading: boolean;
  page: number | null;
};

function findPage(offset: number, pageOffsets: number[] | null): number | null {
  if (!pageOffsets || pageOffsets.length === 0) return null;
  let lo = 0;
  let hi = pageOffsets.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pageOffsets[mid]! <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

function splitParagraphs(
  text: string,
  pageOffsets: number[] | null,
): Paragraph[] {
  const out: Paragraph[] = [];
  const re = /([\s\S]+?)(?:\n{2,}|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const raw = m[1] ?? "";
    const trimmed = raw.replace(/\s+$/u, "");
    if (!trimmed.trim()) continue;
    const start = m.index;
    const end = start + raw.length;
    out.push({
      text: trimmed,
      start,
      end,
      isHeading: HEADING_RE.test(trimmed.split(/\n/)[0] ?? ""),
      page: findPage(start, pageOffsets),
    });
  }
  return out;
}

export function chunkDocument(
  text: string,
  pageOffsets: number[] | null,
): DocumentChunk[] {
  const paragraphs = splitParagraphs(text, pageOffsets);
  const chunks: DocumentChunk[] = [];
  let currentHeading: string | null = null;
  let buffer: Paragraph[] = [];

  const flush = () => {
    if (buffer.length === 0) return;
    const content = buffer.map((p) => p.text).join("\n\n");
    if (content.length < MIN_USEFUL && chunks.length > 0) {
      // Append to the previous chunk rather than emitting a tiny stub.
      const prev = chunks[chunks.length - 1]!;
      prev.content = `${prev.content}\n\n${content}`;
      prev.charEnd = buffer[buffer.length - 1]!.end;
      buffer = [];
      return;
    }
    chunks.push({
      chunkIndex: chunks.length,
      content,
      heading: currentHeading,
      charStart: buffer[0]!.start,
      charEnd: buffer[buffer.length - 1]!.end,
      pageNumber: buffer[0]!.page,
    });
    buffer = [];
  };

  const splitLongParagraph = (p: Paragraph) => {
    // Sentence-level fallback for paragraphs bigger than HARD_MAX.
    const sentences = p.text.split(/(?<=[.!?])\s+(?=[A-Z\d"'(])/u);
    let cursor = p.start;
    for (const s of sentences) {
      const sStart = text.indexOf(s, cursor);
      const sEnd = sStart + s.length;
      const fakePara: Paragraph = {
        text: s,
        start: sStart >= 0 ? sStart : cursor,
        end: sStart >= 0 ? sEnd : cursor + s.length,
        isHeading: false,
        page: findPage(sStart >= 0 ? sStart : cursor, pageOffsets),
      };
      tryAdd(fakePara);
      cursor = sEnd;
    }
  };

  const tryAdd = (p: Paragraph) => {
    const projected =
      buffer.reduce((s, b) => s + b.text.length + 2, 0) + p.text.length;
    if (projected > TARGET && buffer.length > 0) flush();
    buffer.push(p);
    if (projected > HARD_MAX) flush();
  };

  for (const p of paragraphs) {
    if (p.isHeading) {
      flush();
      currentHeading = p.text.split(/\n/)[0] ?? p.text;
      buffer.push(p);
      continue;
    }
    if (p.text.length > HARD_MAX) {
      flush();
      splitLongParagraph(p);
      continue;
    }
    tryAdd(p);
  }
  flush();

  return chunks;
}
