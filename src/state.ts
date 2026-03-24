import {
  GraphWorkflowState,
  NodeResult,
  WorkflowResults,
} from "@graph-compose/core";
import {
  BaseExecutionState,
  RuntimeGraph,
  RuntimeNodeState,
  RuntimeWorkflowState,
} from "./types";

// ---------------------------------------------------------------------------
// Interface — consumers implement this to plug into the kernel
// ---------------------------------------------------------------------------

export interface IWorkflowStateManager {
  getExecutedNodeIds(): string[];
  flowIsFinished(): boolean;
  setExecutionResult(nodeId: string, result: NodeResult): Promise<void>;
  getAllResults(): WorkflowResults & { workflowId: string };
  getWorkflowState(): GraphWorkflowState;
  getNodeResult(nodeId: string): NodeResult;
  getNodeState(nodeId: string): unknown;
}

// ---------------------------------------------------------------------------
// Base implementation — suitable for the runtime's simple 3-state model.
// Orchestrator provides its own implementation satisfying IWorkflowStateManager.
// ---------------------------------------------------------------------------

export interface BaseWorkflowStateManagerDeps {
  graph: RuntimeGraph;
  globalContext: Record<string, unknown>;
  workflowId: string;
  /**
   * Predicate that determines whether a given execution state is terminal
   * (i.e. the node is "done"). Defaults to `state !== "pending"`.
   */
  isTerminalState?: (state: string) => boolean;
}

const DEFAULT_IS_TERMINAL: (state: string) => boolean = (state) =>
  state !== "pending";

export class WorkflowStateManager implements IWorkflowStateManager {
  private readonly graph: RuntimeGraph;
  private readonly globalContext: Record<string, unknown>;
  private readonly workflowId: string;
  private readonly nodeState: Record<string, RuntimeNodeState>;
  private readonly isTerminalState: (state: string) => boolean;

  constructor(deps: BaseWorkflowStateManagerDeps) {
    this.graph = deps.graph;
    this.globalContext = deps.globalContext;
    this.workflowId = deps.workflowId;
    this.isTerminalState = deps.isTerminalState ?? DEFAULT_IS_TERMINAL;
    this.nodeState = Object.fromEntries(
      this.graph.nodes().map(nodeId => [
        nodeId,
        {
          executionState: "pending" as BaseExecutionState,
          result: null,
          failureState: null,
        },
      ]),
    );
  }

  public getExecutedNodeIds(): string[] {
    return Object.entries(this.nodeState)
      .filter(([, state]) => state.executionState !== "pending")
      .map(([nodeId]) => nodeId);
  }

  public getWorkflowState(): GraphWorkflowState {
    const results = Object.fromEntries(
      Object.entries(this.nodeState)
        .filter(([, state]) => state.result !== null)
        .map(([nodeId, state]) => [nodeId, state.result as NodeResult]),
    );

    return {
      context: this.globalContext,
      executed: this.getExecutedNodeIds(),
      results,
    };
  }

  public getNodeResult(nodeId: string): NodeResult {
    const state = this.nodeState[nodeId];
    if (!state || !state.result) {
      throw new Error(`Node ${nodeId} has no result`);
    }
    return state.result;
  }

  public getNodeState(nodeId: string): RuntimeNodeState {
    const state = this.nodeState[nodeId];
    if (!state) {
      throw new Error(`Node ${nodeId} not found`);
    }
    return state;
  }

  public async setExecutionResult(
    nodeId: string,
    result: NodeResult,
  ): Promise<void> {
    this.updateNodeState(nodeId, {
      executionState: "executed",
      result,
      failureState: null,
    });
  }

  public setNodeFailureState(nodeId: string, error: Error): void {
    this.updateNodeState(nodeId, {
      executionState: "executed_and_failed",
      failureState: { message: error.message },
    });
  }

  public flowIsFinished(): boolean {
    return Object.values(this.nodeState).every(state =>
      this.isTerminalState(state.executionState),
    );
  }

  public getAllResults(): WorkflowResults & { workflowId: string } {
    return {
      context: this.globalContext,
      results: this.getWorkflowState().results,
      rows: {},
      workflowId: this.workflowId,
    };
  }

  public getWorkflowRuntimeState(): RuntimeWorkflowState {
    return {
      ...this.getWorkflowState(),
      nodeState: this.nodeState,
    };
  }

  private updateNodeState(
    nodeId: string,
    updates: Partial<RuntimeNodeState>,
  ): void {
    const existing = this.nodeState[nodeId];
    if (!existing) {
      throw new Error(`Node ${nodeId} not found`);
    }
    this.nodeState[nodeId] = { ...existing, ...updates };
  }
}
