import { WorkflowGraph } from "@graph-compose/core";
import { buildGraph } from "../graph";
import { BaseRuntimeNode } from "../types";

const httpNode = (id: string, deps: string[] = []) => ({
  id,
  type: "http" as const,
  dependencies: deps,
  http: { method: "GET" as const, url: `https://example.com/${id}` },
});

const mixedWorkflow: WorkflowGraph = {
  nodes: [
    httpNode("a"),
    httpNode("b", ["a"]),
    { id: "eb", type: "error_boundary" as any, dependencies: [], protectedNodes: ["b"] } as any,
  ],
  context: {},
};

describe("buildGraph", () => {
  it("includes all node types by default", () => {
    const graph = buildGraph(mixedWorkflow);
    expect(graph.nodes().sort()).toEqual(["a", "b", "eb"]);
  });

  it("sets dependency edges between nodes", () => {
    const graph = buildGraph(mixedWorkflow);
    const inEdges = graph.inEdges("b") ?? [];
    expect(inEdges).toHaveLength(1);
    expect(inEdges[0].v).toBe("a");
  });

  it("supports nodeFilter to exclude node types", () => {
    const graph = buildGraph(mixedWorkflow, {
      nodeFilter: (n) => n.type === "http",
    });
    expect(graph.nodes().sort()).toEqual(["a", "b"]);
  });

  it("preserves dependency edges when filtering", () => {
    const graph = buildGraph(mixedWorkflow, {
      nodeFilter: (n) => n.type === "http",
    });
    const inEdges = graph.inEdges("b") ?? [];
    expect(inEdges).toHaveLength(1);
    expect(inEdges[0].v).toBe("a");
  });

  it("supports transformNode to enrich nodes", () => {
    const graph = buildGraph<BaseRuntimeNode & { extra: boolean }>(
      { nodes: [httpNode("a")], context: {} },
      { transformNode: (raw) => ({ ...raw, extra: true }) as any },
    );
    const node = graph.node("a");
    expect((node as any).extra).toBe(true);
  });

  it("creates multigraph with labeled edges when multigraph=true", () => {
    const graph = buildGraph(mixedWorkflow, { multigraph: true });
    const inEdges = graph.inEdges("b") ?? [];
    expect(inEdges.length).toBeGreaterThanOrEqual(1);
    const depEdge = inEdges.find((e) => e.v === "a");
    expect(depEdge).toBeDefined();
  });

  it("skips dependency edges for nodes not in graph", () => {
    const workflow: WorkflowGraph = {
      nodes: [httpNode("a"), httpNode("b", ["a", "missing"])],
      context: {},
    };
    const graph = buildGraph(workflow);
    const inEdges = graph.inEdges("b") ?? [];
    expect(inEdges).toHaveLength(1);
    expect(inEdges[0].v).toBe("a");
  });
});
