// Naive clause-aware chunker. Splits on Markdown headings first, then on
// blank lines, and merges adjacent runs to stay under MAX_CHARS. Good enough
// for Phase 2 - the real legal chunker arrives with the document vault.

const MAX_CHARS = 900;
const MIN_CHARS = 60;

export function chunk(text: string): string[] {
  // Split on top-level headings or two-or-more newlines.
  const sections = text
    .replace(/\r\n/g, "\n")
    .split(/(?=^#{1,3}\s)|\n{2,}/m)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buffer = "";

  const flush = () => {
    const trimmed = buffer.trim();
    if (trimmed.length >= MIN_CHARS) chunks.push(trimmed);
    buffer = "";
  };

  for (const section of sections) {
    if (section.length > MAX_CHARS) {
      flush();
      // Long section: split on sentences.
      const sentences = section.split(/(?<=[.!?])\s+/);
      for (const s of sentences) {
        if (buffer.length + s.length + 1 > MAX_CHARS) flush();
        buffer = buffer ? `${buffer} ${s}` : s;
      }
      flush();
      continue;
    }
    if (buffer.length + section.length + 2 > MAX_CHARS) flush();
    buffer = buffer ? `${buffer}\n\n${section}` : section;
  }
  flush();

  return chunks;
}
