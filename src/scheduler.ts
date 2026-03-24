import { BaseRuntimeNode, RuntimeGraph } from "./types";

// ---------------------------------------------------------------------------
// Scheduler options
// ---------------------------------------------------------------------------

export interface GetNextReadyNodesOptions<
  TNode extends BaseRuntimeNode = BaseRuntimeNode,
> {
  /**
   * Only consider inbound edges whose label/name passes this predicate.
   * Useful for multigraph consumers that need to ignore protection or nesting
   * edges during scheduling (e.g. only count `DEPENDENCY` edges).
   *
   * When omitted, all inbound edges are considered.
   */
  edgeTypeFilter?: (edge: { v: string; w: string; name?: string }) => boolean;

  /**
   * Additional filter applied after dependency readiness is confirmed.
   * Return `false` to exclude a node even if its dependencies are satisfied.
   * Useful for excluding forEach-downstream nodes, etc.
   */
  nodeFilter?: (node: TNode) => boolean;
}

// ---------------------------------------------------------------------------
// Pure scheduler function
// ---------------------------------------------------------------------------

/**
 * Returns nodes whose dependencies are all satisfied (present in
 * `executedNodeIds`) and that have not themselves been executed yet.
 *
 * This is the kernel's scheduling primitive — both the simple runtime loop and
 * the orchestrator's streaming scheduler delegate to it.
 */
export function getNextReadyNodes<
  TNode extends BaseRuntimeNode = BaseRuntimeNode,
>(
  graph: RuntimeGraph<TNode>,
  executedNodeIds: ReadonlySet<string> | string[],
  options: GetNextReadyNodesOptions<TNode> = {},
): TNode[] {
  const executed =
    executedNodeIds instanceof Set
      ? executedNodeIds
      : new Set(executedNodeIds);

  const { edgeTypeFilter, nodeFilter } = options;

  return graph
    .nodes()
    .filter(nodeId => !executed.has(nodeId))
    .filter(nodeId => {
      const inEdges = graph.inEdges(nodeId) ?? [];
      const relevantEdges = edgeTypeFilter
        ? inEdges.filter(edgeTypeFilter)
        : inEdges;
      return relevantEdges.every(edge => executed.has(edge.v));
    })
    .map(nodeId => graph.node(nodeId))
    .filter(node => (nodeFilter ? nodeFilter(node) : true));
}
