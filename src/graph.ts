import { WorkflowGraph } from "@graph-compose/core";
import { Graph } from "graphlib";
import {
  BaseRuntimeNode,
  GraphEdgeType,
  RuntimeGraph,
} from "./types";

// ---------------------------------------------------------------------------
// Build options
// ---------------------------------------------------------------------------

export interface BuildGraphOptions<TNode extends BaseRuntimeNode = BaseRuntimeNode> {
  multigraph?: boolean;
  /**
   * Optional transform applied to each workflow node before it is added to the
   * graph. Consumers can use this to parse / enrich nodes (e.g. Zod `.parse`).
   * When omitted, nodes are cast to `TNode` as-is.
   */
  transformNode?: (raw: WorkflowGraph["nodes"][number]) => TNode;
  /**
   * Optional filter — return `false` to exclude a node from the graph.
   * When omitted, all nodes are included.
   */
  nodeFilter?: (node: WorkflowGraph["nodes"][number]) => boolean;
}

// ---------------------------------------------------------------------------
// Graph builder
// ---------------------------------------------------------------------------

export function buildGraph<TNode extends BaseRuntimeNode = BaseRuntimeNode>(
  workflow: WorkflowGraph,
  options: BuildGraphOptions<TNode> = {},
): RuntimeGraph<TNode> {
  const graph = new Graph({
    directed: true,
    multigraph: options.multigraph ?? false,
  }) as RuntimeGraph<TNode>;

  const transform = options.transformNode ?? ((n: unknown) => n as TNode);
  const filter = options.nodeFilter ?? (() => true);

  for (const node of workflow.nodes) {
    if (!filter(node)) continue;
    graph.setNode(node.id, transform(node));
  }

  const nodeIds = new Set(graph.nodes());

  for (const node of workflow.nodes) {
    if (!nodeIds.has(node.id)) continue;

    const deps =
      "dependencies" in node ? (node.dependencies as string[] | undefined) ?? [] : [];

    for (const depId of deps) {
      if (!nodeIds.has(depId)) continue;

      if (options.multigraph) {
        graph.setEdge(
          depId,
          node.id,
          { type: GraphEdgeType.DEPENDENCY },
          GraphEdgeType.DEPENDENCY,
        );
      } else {
        graph.setEdge(depId, node.id);
      }
    }
  }

  return graph;
}