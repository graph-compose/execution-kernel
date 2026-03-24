import "zod-openapi/extend";

// Core domain
export type { BaseRuntimeNode, RuntimeGraph, BaseExecutionState, RuntimeNodeState } from "./types";
export { BASE_EXECUTION_STATES } from "./types";
export { buildGraph } from "./graph";
export type { BuildGraphOptions } from "./graph";
export { WorkflowOrchestrator } from "./orchestrator";
export type { WorkflowOrchestratorOptions } from "./orchestrator";
export type { IWorkflowStateManager } from "./state";

// Validation
export {
  composeValidators,
  assertDependencyTargetsExist,
  assertNoCycles,
  assertExpressionsAreValid,
} from "./validation";
export type { WorkflowValidator } from "./validation";

// Scheduling
export { getNextReadyNodes } from "./scheduler";
export type { GetNextReadyNodesOptions } from "./scheduler";

// Plugin contracts
export type {
  NodeHandler,
  NodeExecutionContext,
  ExecutionPlugin,
  ExecutionPluginContext,
  NodePluginContext,
} from "./plugins";

// Temporal binding
export { defineWorkflowQueries } from "./temporal/queries";

// Activity contracts + functions
export type {
  ExpressionResolutionInput,
  ExpressionResolutionOutput,
  HttpActivityInput,
  ResolutionWarning,
  RuntimeActivityHandlers,
  ActivityOptions,
} from "./activities/types";
export { resolveExpression } from "./activities/resolveExpression";
export { httpCall } from "./activities/httpCall";
