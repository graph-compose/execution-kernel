import { WorkflowInfo } from '@graph-compose/core';
import { RuntimeActivityHandlers } from './activities/types';
import { IWorkflowStateManager } from './state';
import { BaseRuntimeNode } from './types';

// ---------------------------------------------------------------------------
// Node Handler — per-type node execution
// ---------------------------------------------------------------------------

export interface NodeExecutionContext {
  stateManager: IWorkflowStateManager;
  workflowInfo: WorkflowInfo;
  activities: RuntimeActivityHandlers;
}

export interface NodeHandler<TNode extends BaseRuntimeNode = BaseRuntimeNode> {
  /** Node type this handler is responsible for (matched against node.type). */
  readonly type: string;

  /**
   * Execute a single node. The handler is responsible for:
   * 1. Performing the node's work (HTTP call, child workflow, etc.)
   * 2. Recording the result via ctx.stateManager.setExecutionResult()
   * 3. Throwing on unrecoverable failure
   */
  execute(node: TNode, ctx: NodeExecutionContext): Promise<void>;
}

// ---------------------------------------------------------------------------
// Execution Plugin — lifecycle hooks
// ---------------------------------------------------------------------------

export interface ExecutionPluginContext {
  stateManager: IWorkflowStateManager;
  workflowInfo: WorkflowInfo;
}

export interface NodePluginContext extends ExecutionPluginContext {
  activities: RuntimeActivityHandlers;
}

export interface ExecutionPlugin {
  /** Human-readable name for debugging / logging. */
  readonly name: string;

  /** Called once before the execution loop starts. */
  onBeforeExecution?(ctx: ExecutionPluginContext): Promise<void>;

  /** Called once after the execution loop completes successfully. */
  onAfterExecution?(ctx: ExecutionPluginContext): Promise<void>;

  /** Called when the execution loop throws. May re-throw to convert the error. */
  onExecutionError?(error: unknown, ctx: ExecutionPluginContext): Promise<void>;

  /**
   * Called after each batch of nodes completes.
   * Useful for state persistence, progress reporting, etc.
   */
  onBatchComplete?(
    nodeIds: string[],
    ctx: ExecutionPluginContext,
  ): Promise<void>;

  /**
   * Called before a node handler's execute(). Can modify context or
   * short-circuit by throwing. Runs for EVERY node, in plugin order.
   */
  onBeforeNodeExecution?(node: BaseRuntimeNode, ctx: NodePluginContext): Promise<void>;

  /**
   * Called after a node handler completes successfully.
   * Receives the node (result is available via ctx.stateManager).
   */
  onAfterNodeExecution?(node: BaseRuntimeNode, ctx: NodePluginContext): Promise<void>;

  /**
   * Called when a node handler throws. All plugins with this hook run
   * in registration order (unless one re-throws). A plugin may:
   *
   * - **Observe** the error: return void/undefined. The error remains
   *   unhandled and continues to the next plugin. Useful for logging,
   *   webhooks, metrics.
   * - **Handle** (swallow) the error: return `{ handled: true }`.
   *   The error will not propagate after all plugins have run.
   * - **Convert / propagate**: throw a different error. The loop exits
   *   immediately and the new error propagates.
   */
  onNodeExecutionError?(node: BaseRuntimeNode, error: unknown, ctx: NodePluginContext): Promise<void | { handled: true }>;
}
