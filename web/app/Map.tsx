import {
  ReactFlow,
  Background,
  Controls,
  type Node,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useState } from "react";
import { type Assessment, go, severities } from "./data";
export default function FileMap({ assessment: a }: { assessment: Assessment }) {
  const [filter, set] = useState("");
  const nodes: Node[] = [],
    edges: Edge[] = [];
  const files = new Map<string, string>();
  const list = a.findings.filter((f) => !filter || filter === f.severity);
  function add(
    id: string,
    label: string,
    x: number,
    y: number,
    parent?: string,
  ) {
    nodes.push({
      id,
      data: { label },
      position: { x, y },
      style: {
        width: 230,
        background: "var(--surface)",
        color: "var(--fg)",
        borderColor: x === 700 ? "var(--cyan)" : "var(--line)",
        overflowWrap: "anywhere",
      },
    });
    if (parent)
      edges.push({
        id: parent + "-" + id,
        source: parent,
        target: id,
        type: "smoothstep",
      });
  }
  add("revision", a.revision, 0, 120);
  list.forEach((f, i) => {
    if (!files.has(f.file)) {
      const key = "file-" + files.size;
      files.set(f.file, key);
      add(key, f.file, 350, i * 200, "revision");
    }
    add(f.id, f.severity + " · " + f.title, 700, i * 200, files.get(f.file));
  });
  return (
    <section className="stack">
      <h2>Evidence map</h2>
      <p>
        Select a finding to inspect its record. Connections show reported file
        references.
      </p>
      <select
        aria-label="Map severity"
        value={filter}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">All severities</option>
        {severities.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      {list.length ? (
        <div className="graph">
          <ReactFlow
            key={filter}
            nodes={nodes}
            edges={edges}
            fitView
            minZoom={0.02}
            nodesDraggable={false}
            nodesConnectable={false}
            onNodeClick={(_, n) => {
              if (list.some((f) => f.id === n.id)) go("finding/" + n.id);
            }}
          >
            <Background />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      ) : (
        <p>No matching records</p>
      )}
    </section>
  );
}
