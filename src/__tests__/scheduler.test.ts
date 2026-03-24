import { WorkflowGraph } from "@graph-compose/core";
import { buildGraph } from "../graph";
import { getNextReadyNodes } from "../scheduler";
import { BaseRuntimeNode, GraphEdgeType } from "../types";

const httpNode = (id: string, deps: string[] = []) => ({
  id,
  type: "http" as const,
  dependencies: deps,
  http: { method: "GET" as const, url: `https://example.com/${id}` },
});

function buildSimpleGraph(workflow: WorkflowGraph) {
  return buildGraph(workflow);
}

describe("getNextReadyNodes", () => {
  const linearWorkflow: WorkflowGraph = {
    nodes: [httpNode("a"), httpNode("b", ["a"]), httpNode("c", ["b"])],
    context: {},
  };

  const diamondWorkflow: WorkflowGraph = {
    nodes: [
      httpNode("a"),
      httpNode("b", ["a"]),
      httpNode("c", ["a"]),
      httpNode("d", ["b", "c"]),
    ],
    context: {},
  };

  it("returns root nodes when nothing is executed", () => {
    const graph = buildSimpleGraph(linearWorkflow);
    const ready = getNextReadyNodes(graph, new Set());
    expect(ready.map(n => n.id)).toEqual(["a"]);
  });

  it("returns next nodes after dependencies are satisfied", () => {
    const graph = buildSimpleGraph(linearWorkflow);
    const ready = getNextReadyNodes(graph, new Set(["a"]));
    expect(ready.map(n => n.id)).toEqual(["b"]);
  });

  it("returns multiple ready nodes in a diamond", () => {
    const graph = buildSimpleGraph(diamondWorkflow);
    const ready = getNextReadyNodes(graph, new Set(["a"]));
    expect(ready.map(n => n.id).sort()).toEqual(["b", "c"]);
  });

  it("returns final node when all predecessors are done", () => {
    const graph = buildSimpleGraph(diamondWorkflow);
    const ready = getNextReadyNodes(graph, new Set(["a", "b", "c"]));
    expect(ready.map(n => n.id)).toEqual(["d"]);
  });

  it("returns empty when all nodes are executed", () => {
    const graph = buildSimpleGraph(linearWorkflow);
    const ready = getNextReadyNodes(graph, new Set(["a", "b", "c"]));
    expect(ready).toEqual([]);
  });

  it("accepts string array for executedNodeIds", () => {
    const graph = buildSimpleGraph(linearWorkflow);
    const ready = getNextReadyNodes(graph, ["a"]);
    expect(ready.map(n => n.id)).toEqual(["b"]);
  });

  it("supports edgeTypeFilter for multigraph", () => {
    const graph = buildGraph(diamondWorkflow, { multigraph: true });

    // Manually add a non-dependency edge (simulating a protection edge)
    graph.setEdge("a", "d", { type: "protects" }, "protects");

    // Without filter: d's inEdges include "a" via protects, so "a" must be executed
    // With filter: only dependency edges count
    const ready = getNextReadyNodes(graph, new Set(["a"]), {
      edgeTypeFilter: (edge) => {
        const edgeData = graph.edge(edge);
        return edgeData?.type === GraphEdgeType.DEPENDENCY;
      },
    });
    expect(ready.map(n => n.id).sort()).toEqual(["b", "c"]);
  });

  it("supports nodeFilter to exclude nodes", () => {
    const graph = buildSimpleGraph(diamondWorkflow);
    const ready = getNextReadyNodes(graph, new Set(["a"]), {
      nodeFilter: (node) => node.id !== "c",
    });
    expect(ready.map(n => n.id)).toEqual(["b"]);
  });
});
