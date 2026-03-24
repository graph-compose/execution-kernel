import { WorkflowGraph } from "@graph-compose/core";
import { buildGraph } from "../graph";
import { WorkflowStateManager } from "../state";

const httpNode = (id: string, deps: string[] = []) => ({
  id,
  type: "http" as const,
  dependencies: deps,
  http: { method: "GET" as const, url: `https://example.com/${id}` },
});

function createStateManager(workflow: WorkflowGraph) {
  const graph = buildGraph(workflow);
  return new WorkflowStateManager({
    graph,
    globalContext: workflow.context ?? {},
    workflowId: "test-wf",
  });
}

describe("WorkflowStateManager", () => {
  const workflow: WorkflowGraph = {
    nodes: [httpNode("a"), httpNode("b", ["a"])],
    context: { env: "test" },
  };

  it("initializes all nodes as pending", () => {
    const sm = createStateManager(workflow);
    expect(sm.getExecutedNodeIds()).toEqual([]);
    expect(sm.flowIsFinished()).toBe(false);
  });

  it("tracks executed nodes after setExecutionResult", async () => {
    const sm = createStateManager(workflow);
    await sm.setExecutionResult("a", { data: { ok: true } as any, statusCode: 200, headers: {} });

    expect(sm.getExecutedNodeIds()).toEqual(["a"]);
    expect(sm.flowIsFinished()).toBe(false);
  });

  it("reports flow finished when all nodes are terminal", async () => {
    const sm = createStateManager(workflow);
    await sm.setExecutionResult("a", { data: {} as any, statusCode: 200, headers: {} });
    await sm.setExecutionResult("b", { data: {} as any, statusCode: 200, headers: {} });

    expect(sm.flowIsFinished()).toBe(true);
  });

  it("tracks failed nodes", () => {
    const sm = createStateManager(workflow);
    sm.setNodeFailureState("a", new Error("boom"));

    expect(sm.getExecutedNodeIds()).toEqual(["a"]);
    const state = sm.getNodeState("a");
    expect(state.executionState).toBe("executed_and_failed");
    expect(state.failureState?.message).toBe("boom");
  });

  it("returns results with context and workflowId", async () => {
    const sm = createStateManager(workflow);
    await sm.setExecutionResult("a", { data: { v: 1 } as any, statusCode: 200, headers: {} });

    const results = sm.getAllResults();
    expect(results.workflowId).toBe("test-wf");
    expect(results.context).toEqual({ env: "test" });
    expect(results.results.a.data).toEqual({ v: 1 });
  });

  it("getWorkflowState includes executed list and results", async () => {
    const sm = createStateManager(workflow);
    await sm.setExecutionResult("a", { data: {} as any, statusCode: 200, headers: {} });

    const state = sm.getWorkflowState();
    expect(state.executed).toEqual(["a"]);
    expect(state.results.a).toBeDefined();
  });

  it("getNodeResult throws for unexecuted node", () => {
    const sm = createStateManager(workflow);
    expect(() => sm.getNodeResult("a")).toThrow("has no result");
  });

  it("getNodeState throws for unknown node", () => {
    const sm = createStateManager(workflow);
    expect(() => sm.getNodeState("missing")).toThrow("not found");
  });

  it("supports custom isTerminalState predicate", async () => {
    const graph = buildGraph(workflow);
    const sm = new WorkflowStateManager({
      graph,
      globalContext: {},
      workflowId: "test-wf",
      isTerminalState: (state) => state === "executed",
    });

    sm.setNodeFailureState("a", new Error("fail"));
    // "executed_and_failed" is NOT terminal with our custom predicate
    expect(sm.flowIsFinished()).toBe(false);

    await sm.setExecutionResult("b", { data: {} as any, statusCode: 200, headers: {} });
    // "a" still not terminal, so flow not finished
    expect(sm.flowIsFinished()).toBe(false);
  });
});
