import { WorkflowGraph, validateNestedExpressions } from "@graph-compose/core";
import { alg } from "graphlib";
import { buildGraph } from "./graph";

// ---------------------------------------------------------------------------
// Individual validators — each is independently importable
// ---------------------------------------------------------------------------

export type WorkflowValidator = (workflow: WorkflowGraph) => void;

export function assertDependencyTargetsExist(workflow: WorkflowGraph): void {
  const knownNodeIds = new Set(workflow.nodes.map(node => node.id));
  for (const node of workflow.nodes) {
    const deps = "dependencies" in node ? node.dependencies ?? [] : [];
    for (const depId of deps) {
      if (!knownNodeIds.has(depId)) {
        throw new Error(`Node ${node.id} depends on unknown node ${depId}`);
      }
    }
  }
}

export function assertNoCycles(workflow: WorkflowGraph): void {
  const graph = buildGraph(workflow);
  const cycles = alg.findCycles(graph);
  if (cycles.length > 0) {
    throw new Error(
      `Workflow graph contains cycle(s): ${JSON.stringify(cycles)}`,
    );
  }
}

/**
 * Validates template expressions on HTTP nodes. Other node types that embed
 * expressions should provide their own validator (or extend this one).
 */
export function assertExpressionsAreValid(workflow: WorkflowGraph): void {
  for (const node of workflow.nodes) {
    if (node.type !== "http") {
      continue;
    }
    const errors = validateNestedExpressions({
      url: node.http.url,
      headers: node.http.headers,
      body: node.http.body,
    });
    if (errors.length > 0) {
      const first = errors[0];
      throw new Error(
        `Invalid template expression on node ${node.id} at ${first.path.join(".")}: ${first.error}`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Composition utility
// ---------------------------------------------------------------------------

/**
 * Combines multiple validators into a single function. Validators run in order;
 * the first to throw stops execution.
 *
 * ```ts
 * const validate = composeValidators(
 *   assertDependencyTargetsExist,
 *   assertNoCycles,
 *   assertExpressionsAreValid,
 * );
 * validate(workflow);
 * ```
 */
export function composeValidators(
  ...validators: WorkflowValidator[]
): WorkflowValidator {
  return (workflow: WorkflowGraph) => {
    for (const validator of validators) {
      validator(workflow);
    }
  };
}

// ---------------------------------------------------------------------------
// Default kernel validation pipeline (no node-type restrictions)
// ---------------------------------------------------------------------------

export const validateWorkflowGraph: WorkflowValidator = composeValidators(
  assertDependencyTargetsExist,
  assertNoCycles,
  assertExpressionsAreValid,
);
