import {
  NodeResult,
  WorkflowInfo,
  WorkflowResults,
} from "@graph-compose/core";

export interface ExpressionResolutionInput {
  nodeId: string;
  jsonata: {
    url: string;
    headers?: Record<string, string | Record<string, unknown>>;
    body?: unknown;
  };
  evaluationContext: WorkflowResults;
}

export interface ExpressionResolutionOutput {
  nodeId: string;
  resolved: {
    url: string;
    headers: Record<string, string>;
    body: unknown;
  };
  warnings?: ResolutionWarning[];
}

export interface ResolutionWarning {
  path: string;
  expression: string;
  error: string;
}

export interface HttpActivityInput {
  nodeId: string;
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
  workflowInfo?: WorkflowInfo;
}

/**
 * Per-node activity options that control Temporal retry/timeout behavior.
 * Mirrors the shape of `activityConfig` on core's BaseNode but as a
 * plain interface (no zod dependency in the kernel).
 */
export interface ActivityOptions {
  retryPolicy?: {
    backoffCoefficient?: number;
    initialInterval?: string;
    maximumAttempts?: number;
    maximumInterval?: string;
  };
  startToCloseTimeout?: string;
  scheduleToCloseTimeout?: string;
}

export interface RuntimeActivityHandlers {
  resolveExpression: (
    input: ExpressionResolutionInput,
  ) => Promise<ExpressionResolutionOutput>;
  httpCall: (input: HttpActivityInput, options?: ActivityOptions) => Promise<NodeResult>;
}
