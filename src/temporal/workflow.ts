import { WorkflowGraph, WorkflowInfo } from "@graph-compose/core";
import * as wf from "@temporalio/workflow";
import { WorkflowOrchestrator } from "../orchestrator";
import { defineWorkflowQueries } from "./queries";
import { RuntimeActivityHandlers } from "../activities/types";

export interface RuntimeWorkflowInput {
  workflowGraph: WorkflowGraph;
  context?: Record<string, unknown>;
  workflowInfo?: WorkflowInfo;
}

export async function runtimeWorkflow(
  input: RuntimeWorkflowInput | WorkflowGraph,
): Promise<unknown> {
  const temporalInfo = wf.workflowInfo();

  const workflowGraph =
    "workflowGraph" in input ? input.workflowGraph : (input as WorkflowGraph);
  const context = "workflowGraph" in input ? input.context : workflowGraph.context;

  const explicitWorkflowInfo = "workflowGraph" in input ? input.workflowInfo : undefined;
  const metaInfo = workflowGraph.meta as Partial<WorkflowInfo> | undefined;
  const workflowInfo: WorkflowInfo = explicitWorkflowInfo ?? {
    workflowId: metaInfo?.workflowId ?? temporalInfo.workflowId,
    orgId: metaInfo?.orgId ?? "runtime",
    rootParentWorkflowId: metaInfo?.rootParentWorkflowId,
  };

  const activities = wf.proxyActivities<RuntimeActivityHandlers>({
    startToCloseTimeout: "30 seconds",
  });

  const orchestrator = new WorkflowOrchestrator(workflowGraph, workflowInfo, activities, {
    context: context ?? {},
  });

  defineWorkflowQueries(wf, orchestrator.getStateManager());
  return orchestrator.buildWorkflow();
}

export const httpWorkflow = runtimeWorkflow;
