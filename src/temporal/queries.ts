import { GraphWorkflowState, WORKFLOW_QUERIES } from "@graph-compose/core";
import * as wf from "@temporalio/workflow";
import { IWorkflowStateManager } from "../state";

export function defineWorkflowQueries(
  workflowSDK: typeof wf,
  stateManager: IWorkflowStateManager,
): void {
  const executionStateQuery = workflowSDK.defineQuery<GraphWorkflowState>(
    WORKFLOW_QUERIES.EXECUTION_STATE,
  );
  const nodeResultQuery = workflowSDK.defineQuery<unknown, [string]>(
    WORKFLOW_QUERIES.NODE_RESULT,
  );
  const nodeStateQuery = workflowSDK.defineQuery<unknown, [string]>(
    WORKFLOW_QUERIES.NODE_STATE,
  );

  workflowSDK.setHandler(executionStateQuery, () => stateManager.getWorkflowState());
  workflowSDK.setHandler(nodeResultQuery, nodeId => stateManager.getNodeResult(nodeId));
  workflowSDK.setHandler(nodeStateQuery, nodeId => stateManager.getNodeState(nodeId));
}
