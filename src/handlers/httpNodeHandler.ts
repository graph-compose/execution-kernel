import { HttpNode } from "@graph-compose/core";
import { NodeHandler, NodeExecutionContext } from "../plugins";
import { WorkflowStateManager } from "../state";
import { ActivityOptions } from "../activities/types";

export class HttpNodeHandler implements NodeHandler<HttpNode> {
  readonly type = "http";

  async execute(node: HttpNode, ctx: NodeExecutionContext): Promise<void> {
    try {
      const evaluationContext = ctx.stateManager.getAllResults();
      const expressionResult = await ctx.activities.resolveExpression({
        nodeId: node.id,
        jsonata: {
          url: node.http.url,
          headers: node.http.headers,
          body: node.http.body,
        },
        evaluationContext,
      });

      let activityOptions: ActivityOptions | undefined;
      if (node.activityConfig) {
        activityOptions = {
          retryPolicy: node.activityConfig.retryPolicy,
          startToCloseTimeout: node.activityConfig.startToCloseTimeout,
          scheduleToCloseTimeout: node.activityConfig.scheduleToCloseTimeout,
        };
      }

      const result = await ctx.activities.httpCall(
        {
          nodeId: node.id,
          method: node.http.method,
          url: expressionResult.resolved.url,
          headers: expressionResult.resolved.headers,
          body: expressionResult.resolved.body,
          workflowInfo: ctx.workflowInfo,
        },
        activityOptions,
      );

      await ctx.stateManager.setExecutionResult(node.id, result);
    } catch (error) {
      if ("setNodeFailureState" in ctx.stateManager) {
        (ctx.stateManager as WorkflowStateManager).setNodeFailureState(
          node.id,
          error as Error,
        );
      }
      throw error;
    }
  }
}
