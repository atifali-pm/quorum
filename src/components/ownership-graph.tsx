"use client";

import { useMemo } from "react";
import {
  Background,
  Controls,
  type Edge,
  Handle,
  MarkerType,
  MiniMap,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import Dagre from "@dagrejs/dagre";
import { jurisdictionColor } from "@/lib/jurisdiction-color";

export type GraphEntity = {
  id: string;
  name: string;
  entityType: string;
  jurisdiction: string;
  status: string;
};

export type GraphEdge = {
  id: string;
  parentId: string;
  childId: string;
  kind: string;
  ownershipPct: string;
};

type EntityNodeData = {
  name: string;
  jurisdiction: string;
  entityType: string;
  status: string;
};

const NODE_WIDTH = 240;
const NODE_HEIGHT = 86;

const entityTypeLabel: Record<string, string> = {
  corporation: "Corporation",
  llc: "LLC",
  lp: "LP",
  llp: "LLP",
  trust: "Trust",
  foundation: "Foundation",
  branch: "Branch",
};

function layout(
  entities: GraphEntity[],
  edges: GraphEdge[],
): { nodes: Node<EntityNodeData>[]; rfEdges: Edge[] } {
  const g = new Dagre.graphlib.Graph();
  g.setGraph({
    rankdir: "TB",
    nodesep: 60,
    ranksep: 70,
    marginx: 24,
    marginy: 24,
  });
  g.setDefaultEdgeLabel(() => ({}));

  for (const e of entities) {
    g.setNode(e.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }
  for (const r of edges) {
    g.setEdge(r.parentId, r.childId);
  }

  Dagre.layout(g);

  const nodes: Node<EntityNodeData>[] = entities.map((e) => {
    const pos = g.node(e.id);
    return {
      id: e.id,
      type: "entity",
      position: {
        x: pos.x - NODE_WIDTH / 2,
        y: pos.y - NODE_HEIGHT / 2,
      },
      data: {
        name: e.name,
        jurisdiction: e.jurisdiction,
        entityType: e.entityType,
        status: e.status,
      },
    };
  });

  const rfEdges: Edge[] = edges.map((r) => ({
    id: r.id,
    source: r.parentId,
    target: r.childId,
    label: `${formatPct(r.ownershipPct)}%`,
    labelBgPadding: [6, 3],
    labelBgBorderRadius: 4,
    labelStyle: { fill: "#0f172a", fontWeight: 600, fontSize: 11 },
    labelBgStyle: {
      fill: "#ffffff",
      stroke: "#cbd5e1",
      strokeWidth: 1,
    },
    style: {
      stroke: r.kind === "affiliate" ? "#94a3b8" : "#0f766e",
      strokeWidth: 1.5,
      strokeDasharray: r.kind === "affiliate" ? "6 4" : undefined,
    },
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: r.kind === "affiliate" ? "#94a3b8" : "#0f766e",
    },
  }));

  return { nodes, rfEdges };
}

function formatPct(value: string): string {
  const n = Number(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

function EntityNode({ data }: NodeProps) {
  const d = data as EntityNodeData;
  const color = jurisdictionColor(d.jurisdiction);
  return (
    <div
      className="rounded-lg border shadow-sm"
      style={{
        width: NODE_WIDTH,
        background: color.fill,
        borderColor: color.border,
        color: color.text,
      }}
    >
      <Handle
        type="target"
        position={Position.Top}
        style={{ background: color.border }}
      />
      <div className="px-3 py-2">
        <div className="text-[11px] uppercase tracking-wider opacity-70">
          {d.jurisdiction}
        </div>
        <div className="text-sm font-semibold leading-tight truncate">
          {d.name}
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-[11px] opacity-80">
          <span
            className="rounded-sm px-1.5 py-0.5"
            style={{
              background: "rgba(255,255,255,0.6)",
              borderColor: color.border,
            }}
          >
            {entityTypeLabel[d.entityType] ?? d.entityType}
          </span>
          {d.status !== "active" ? (
            <span className="uppercase tracking-wider opacity-70">
              · {d.status}
            </span>
          ) : null}
        </div>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        style={{ background: color.border }}
      />
    </div>
  );
}

const NODE_TYPES = { entity: EntityNode };

export function OwnershipGraph({
  entities,
  edges,
}: {
  entities: GraphEntity[];
  edges: GraphEdge[];
}) {
  const { nodes, rfEdges } = useMemo(
    () => layout(entities, edges),
    [entities, edges],
  );

  // Distinct jurisdictions for the legend.
  const jurisdictions = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const e of entities) {
      if (!seen.has(e.jurisdiction)) {
        seen.add(e.jurisdiction);
        out.push(e.jurisdiction);
      }
    }
    return out;
  }, [entities]);

  return (
    <div className="relative h-[640px] w-full overflow-hidden rounded-2xl border bg-[var(--surface)]">
      <ReactFlow
        nodes={nodes}
        edges={rfEdges}
        nodeTypes={NODE_TYPES}
        fitView
        proOptions={{ hideAttribution: true }}
        nodesDraggable
        nodesConnectable={false}
        edgesReconnectable={false}
        minZoom={0.3}
        maxZoom={1.5}
        defaultEdgeOptions={{ animated: false }}
      >
        <Background gap={20} size={1} color="#e2e8f0" />
        <MiniMap pannable zoomable className="!bg-white !border" />
        <Controls position="bottom-right" />
      </ReactFlow>

      <div className="absolute left-4 top-4 max-w-xs rounded-xl border bg-white/95 p-3 shadow-sm backdrop-blur">
        <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--foreground-muted)]">
          Jurisdictions
        </div>
        <ul className="mt-2 space-y-1.5">
          {jurisdictions.map((j) => {
            const c = jurisdictionColor(j);
            return (
              <li key={j} className="flex items-center gap-2 text-xs">
                <span
                  aria-hidden
                  className="inline-block h-3 w-3 rounded-sm border"
                  style={{ background: c.fill, borderColor: c.border }}
                />
                <span>{j}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
