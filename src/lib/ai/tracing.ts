// Thin Langfuse wrapper. Logs to console when keys are absent so the trace
// shape is visible during development, but does not call the SDK.

import { hasLangfuse } from "./config";

type LangfuseClient = {
  trace: (input: { name: string; metadata?: Record<string, unknown> }) => {
    id: string;
    generation: (input: {
      name: string;
      model: string;
      input: unknown;
      metadata?: Record<string, unknown>;
    }) => {
      end: (output: { output: unknown }) => void;
    };
    update: (input: { output?: unknown; metadata?: Record<string, unknown> }) => void;
  };
  shutdownAsync: () => Promise<void>;
};

let _client: LangfuseClient | null = null;

async function getClient(): Promise<LangfuseClient | null> {
  if (!hasLangfuse()) return null;
  if (_client) return _client;
  // Lazy import so installs without the package still typecheck.
  const mod = await import("langfuse");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Langfuse = (mod as any).Langfuse;
  _client = new Langfuse({
    publicKey: process.env.LANGFUSE_PUBLIC_KEY,
    secretKey: process.env.LANGFUSE_SECRET_KEY,
    baseUrl: process.env.LANGFUSE_HOST,
  });
  return _client;
}

export type TraceHandle = {
  generation: (g: {
    name: string;
    model: string;
    input: unknown;
    metadata?: Record<string, unknown>;
  }) => {
    end: (e: { output: unknown }) => void;
  };
  end: (e: { output?: unknown; metadata?: Record<string, unknown> }) => Promise<void>;
};

export async function startTrace(input: {
  name: string;
  metadata?: Record<string, unknown>;
}): Promise<TraceHandle> {
  const client = await getClient();

  if (!client) {
    // Mock trace. Logs to stderr so the dev terminal shows the call shape.
    const id = `mock-${Math.random().toString(36).slice(2, 10)}`;
    const stamp = new Date().toISOString();
    console.log(`[trace ${stamp}] start ${input.name} (${id})`, input.metadata);
    return {
      generation(g) {
        const gStart = Date.now();
        console.log(`[trace ${stamp}]   gen ${g.name} model=${g.model}`);
        return {
          end({ output }) {
            const ms = Date.now() - gStart;
            console.log(
              `[trace ${stamp}]   gen ${g.name} done in ${ms}ms, output bytes=${typeof output === "string" ? output.length : JSON.stringify(output).length}`,
            );
          },
        };
      },
      async end({ metadata }) {
        console.log(`[trace ${stamp}] end ${input.name} (${id})`, metadata);
      },
    };
  }

  const trace = client.trace({ name: input.name, metadata: input.metadata });
  return {
    generation(g) {
      const gen = trace.generation(g);
      return {
        end({ output }) {
          gen.end({ output });
        },
      };
    },
    async end({ output, metadata }) {
      trace.update({ output, metadata });
      // Best-effort flush. shutdownAsync would terminate the client.
    },
  };
}
