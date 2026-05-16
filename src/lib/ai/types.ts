export type EntityContext = {
  id: string;
  name: string;
  jurisdiction: string;
  entityType: string;
  status: string;
  formedAt: string | null;
  parents: { name: string; ownershipPct: string }[];
  children: { name: string; ownershipPct: string }[];
  officers: { name: string; title: string }[];
  directors: { name: string; isChair: boolean }[];
};

export type RetrievedClause = {
  resolutionId: string;
  resolutionTitle: string;
  snippet: string;
  similarity: number;
};

export type TemplateContext = {
  id: string | null;
  kind: string;
  name: string;
  body: string;
  systemPrompt: string;
};

export type DraftInput = {
  template: TemplateContext;
  entity: EntityContext;
  prompt: string;
  kind: string;
  retrieved: RetrievedClause[];
};

export type DraftResult = {
  title: string;
  body: string;
  model: string;
};
