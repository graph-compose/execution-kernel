import {
  GraphWorkflowState,
  NodeResult,
} from "@graph-compose/core";
import { Graph } from "graphlib";

// ---------------------------------------------------------------------------
// Base node contract — every runtime node must satisfy this minimum shape
// ---------------------------------------------------------------------------

export interface BaseRuntimeNode {
  id: string;
  type: string;
  dependencies?: string[];
}

// ---------------------------------------------------------------------------
// Graph
// ---------------------------------------------------------------------------

export enum GraphEdgeType {
  DEPENDENCY = "dependency",
}

export type RuntimeGraph<TNode extends BaseRuntimeNode = BaseRuntimeNode> = {
  node(id: string): TNode;
  nodes(): string[];
  setNode(id: string, node: TNode): void;
  outEdges(
    id: string,
    name?: string,
  ): { v: string; w: string; name?: string }[] | undefined;
  inEdges(
    id: string,
    name?: string,
  ): { v: string; w: string; name?: string }[] | undefined;
} & Graph;

// ---------------------------------------------------------------------------
// Execution state
// ---------------------------------------------------------------------------

export const BASE_EXECUTION_STATES = [
  "pending",
  "executed",
  "executed_and_failed",
] as const;

export type BaseExecutionState = (typeof BASE_EXECUTION_STATES)[number];

// ---------------------------------------------------------------------------
// Node state
// ---------------------------------------------------------------------------

export interface RuntimeNodeState<
  TExecState extends string = BaseExecutionState,
> {
  executionState: TExecState;
  result: NodeResult | null;
  failureState: { message: string } | null;
}

export interface RuntimeWorkflowState extends GraphWorkflowState {
  nodeState: Record<string, RuntimeNodeState>;
}
