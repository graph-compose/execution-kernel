import {
  HttpNode,
  WorkflowGraph,
  WorkflowInfo,
  WorkflowResults,
} from '@graph-compose/core';
import { RuntimeActivityHandlers } from './activities/types';
import { buildGraph } from './graph';
import { HttpNodeHandler } from './handlers/httpNodeHandler';
import {
  ExecutionPlugin,
  ExecutionPluginContext,
  NodeExecutionContext,
  NodeHandler,
  NodePluginContext,
} from './plugins';
import { getNextReadyNodes } from './scheduler';
import { IWorkflowStateManager, WorkflowStateManager } from './state';
import { BaseRuntimeNode, RuntimeGraph } from './types';
import { validateWorkflowGraph, WorkflowValidator } from './validation';

export interface WorkflowOrchestratorOptions {
  context?: Record<string, unknown>;
  validate?: WorkflowValidator;
  nodeHandlers?: NodeHandler[];
  plugins?: ExecutionPlugin[];
}

/**
 * Extensible batch orchestrator for DAG execution.
 *
 * Provides two extension models:
 * - **Plugins** (composition): NodeHandler for per-type execution,
 *   ExecutionPlugin for lifecycle hooks. Community-friendly, no subclassing.
 * - **Template Methods** (inheritance): protected overrides for graph building,
 *   state management, scheduling, and execution loop shape.
 *
 * The runtime uses this class directly. The platform subclasses it.
 */
export class WorkflowOrchestrator<TNode extends BaseRuntimeNode = HttpNode> {
  protected readonly graph: RuntimeGraph<TNode>;
  protected stateManager: IWorkflowStateManager;
  protected readonly workflowInfo: WorkflowInfo;
  protected readonly activities: RuntimeActivityHandlers;
  private readonly nodeHandlers: Map<string, NodeHandler>;
  private readonly plugins: ExecutionPlugin[];

  constructor(
    workflow: WorkflowGraph,
    workflowInfo: WorkflowInfo,
    activities: RuntimeActivityHandlers,
    options: WorkflowOrchestratorOptions = {},
  ) {
    const validate = options.validate ?? validateWorkflowGraph;
    validate(workflow);
    this.graph = this.buildGraph(workflow);
    this.workflowInfo = workflowInfo;
    this.activities = activities;
    this.stateManager = this.createStateManager(this.graph, {
      context: options.context ?? workflow.context ?? {},
      workflowId: workflowInfo.workflowId,
    });

    this.nodeHandlers = new Map();
    this.registerNodeHandler(new HttpNodeHandler());
    for (const handler of options.nodeHandlers ?? []) {
      this.registerNodeHandler(handler);
    }

    this.plugins = options.plugins ?? [];
  }

  // ── Public API ────────────────────────────────────────────────

  public async buildWorkflow(): Promise<
    WorkflowResults & { workflowId: string }
  > {
    const pluginCtx = this.getPluginContext();
    await this.runPluginHook('onBeforeExecution', pluginCtx);

    try {
      await this.runExecutionLoop();

      if (!this.stateManager.flowIsFinished()) {
        throw new Error(
          'Workflow incomplete but no nodes ready - check for cycles or invalid dependencies',
        );
      }

      await this.runPluginHook('onAfterExecution', pluginCtx);
      return this.stateManager.getAllResults();
    } catch (error) {
      await this.runPluginErrorHook(error, pluginCtx);
      throw error;
    }
  }

  public getStateManager(): IWorkflowStateManager {
    return this.stateManager;
  }

  public registerNodeHandler(
    handler: NodeHandler,
    typeOverride?: string,
  ): void {
    this.nodeHandlers.set(typeOverride ?? handler.type, handler);
  }

  public registerPlugin(plugin: ExecutionPlugin): void {
    this.plugins.push(plugin);
  }

  // ── Template Method overrides (protected, sensible defaults) ──

  protected buildGraph(workflow: WorkflowGraph): RuntimeGraph<TNode> {
    return buildGraph(workflow) as RuntimeGraph<TNode>;
  }

  protected createStateManager(
    graph: RuntimeGraph<TNode>,
    options: { context: Record<string, unknown>; workflowId: string },
  ): IWorkflowStateManager {
    return new WorkflowStateManager({
      graph: graph as RuntimeGraph,
      globalContext: options.context,
      workflowId: options.workflowId,
    });
  }

  protected getNextNodes(): TNode[] | Promise<TNode[]> {
    return getNextReadyNodes<TNode>(
      this.graph,
      new Set(this.stateManager.getExecutedNodeIds()),
    );
  }

  protected async executeNodes(nodes: TNode[]): Promise<void> {
    const ctx: NodeExecutionContext = {
      stateManager: this.stateManager,
      workflowInfo: this.workflowInfo,
      activities: this.activities,
    };

    const nodePluginCtx: NodePluginContext = {
      stateManager: this.stateManager,
      workflowInfo: this.workflowInfo,
      activities: this.activities,
    };

    await Promise.all(
      nodes.map(async node => {
        try {
          for (const plugin of this.plugins) {
            if (plugin.onBeforeNodeExecution) {
              await plugin.onBeforeNodeExecution(node, nodePluginCtx);
            }
          }

          const handler = this.nodeHandlers.get(node.type);
          if (!handler) {
            throw new Error(`No handler registered for node type "${node.type}"`);
          }
          await handler.execute(node, ctx);

          for (const plugin of this.plugins) {
            if (plugin.onAfterNodeExecution) {
              await plugin.onAfterNodeExecution(node, nodePluginCtx);
            }
          }
        } catch (error) {
          let handled = false;
          for (const plugin of this.plugins) {
            if (plugin.onNodeExecutionError) {
              try {
                const result = await plugin.onNodeExecutionError(node, error, nodePluginCtx);
                if (result?.handled) {
                  handled = true;
                }
              } catch (e) {
                throw e;
              }
            }
          }
          if (!handled) throw error;
        }
      }),
    );

    const pluginCtx = this.getPluginContext();
    const nodeIds = nodes.map(n => n.id);
    for (const plugin of this.plugins) {
      if (plugin.onBatchComplete) {
        await plugin.onBatchComplete(nodeIds, pluginCtx);
      }
    }
  }

  protected async runExecutionLoop(): Promise<void> {
    while (!this.stateManager.flowIsFinished()) {
      const currentNodes = await this.getNextNodes();
      if (currentNodes.length === 0) {
        throw new Error(
          'Workflow incomplete but no nodes ready - check for cycles or invalid dependencies',
        );
      }
      await this.executeNodes(currentNodes);
    }
  }

  // ── Plugin infrastructure (private) ──────────────────────────

  private getPluginContext(): ExecutionPluginContext {
    return {
      stateManager: this.stateManager,
      workflowInfo: this.workflowInfo,
    };
  }

  private async runPluginHook(
    hook: 'onBeforeExecution' | 'onAfterExecution',
    ctx: ExecutionPluginContext,
  ): Promise<void> {
    for (const plugin of this.plugins) {
      const fn = plugin[hook];
      if (fn) await fn.call(plugin, ctx);
    }
  }

  private async runPluginErrorHook(
    error: unknown,
    ctx: ExecutionPluginContext,
  ): Promise<void> {
    for (const plugin of this.plugins) {
      if (plugin.onExecutionError) {
        await plugin.onExecutionError(error, ctx);
      }
    }
  }
}
