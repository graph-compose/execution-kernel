import { WorkflowGraph } from "@graph-compose/core";
import {
  assertDependencyTargetsExist,
  assertNoCycles,
  assertExpressionsAreValid,
  composeValidators,
  validateWorkflowGraph,
} from "../validation";

const httpNode = (id: string, deps: string[] = [], url?: string) => ({
  id,
  type: "http" as const,
  dependencies: deps,
  http: { method: "GET" as const, url: url ?? `https://example.com/${id}` },
});

describe("assertDependencyTargetsExist", () => {
  it("passes when all dependencies exist", () => {
    const workflow: WorkflowGraph = {
      nodes: [httpNode("a"), httpNode("b", ["a"])],
      context: {},
    };
    expect(() => assertDependencyTargetsExist(workflow)).not.toThrow();
  });

  it("throws when a dependency references an unknown node", () => {
    const workflow: WorkflowGraph = {
      nodes: [httpNode("a", ["missing"])],
      context: {},
    };
    expect(() => assertDependencyTargetsExist(workflow)).toThrow(
      "depends on unknown node missing",
    );
  });
});

describe("assertNoCycles", () => {
  it("passes for acyclic graphs", () => {
    const workflow: WorkflowGraph = {
      nodes: [httpNode("a"), httpNode("b", ["a"]), httpNode("c", ["b"])],
      context: {},
    };
    expect(() => assertNoCycles(workflow)).not.toThrow();
  });

  it("throws when graph has a cycle", () => {
    const workflow: WorkflowGraph = {
      nodes: [httpNode("a", ["b"]), httpNode("b", ["a"])],
      context: {},
    };
    expect(() => assertNoCycles(workflow)).toThrow("cycle");
  });
});

describe("assertExpressionsAreValid", () => {
  it("passes for valid expressions", () => {
    const workflow: WorkflowGraph = {
      nodes: [httpNode("a", [], "https://example.com/{{ context.id }}")],
      context: {},
    };
    expect(() => assertExpressionsAreValid(workflow)).not.toThrow();
  });

  it("throws for malformed expressions", () => {
    const workflow: WorkflowGraph = {
      nodes: [httpNode("a", [], "https://example.com/{{ invalid( }}")],
      context: {},
    };
    expect(() => assertExpressionsAreValid(workflow)).toThrow(
      "Invalid template expression",
    );
  });
});

describe("composeValidators", () => {
  it("runs validators in order and stops on first failure", () => {
    const calls: string[] = [];
    const v1 = () => { calls.push("v1"); };
    const v2 = () => { calls.push("v2"); throw new Error("fail"); };
    const v3 = () => { calls.push("v3"); };

    const composed = composeValidators(v1, v2, v3);
    const workflow: WorkflowGraph = { nodes: [], context: {} };

    expect(() => composed(workflow)).toThrow("fail");
    expect(calls).toEqual(["v1", "v2"]);
  });
});

describe("validateWorkflowGraph (default pipeline)", () => {
  it("passes for a valid workflow", () => {
    const workflow: WorkflowGraph = {
      nodes: [
        httpNode("a"),
        httpNode("b", ["a"]),
        httpNode("c", ["a"]),
        httpNode("d", ["b", "c"]),
      ],
      context: {},
    };
    expect(() => validateWorkflowGraph(workflow)).not.toThrow();
  });

  it("does not reject non-http node types (kernel has no type gate)", () => {
    const workflow = {
      nodes: [
        httpNode("a"),
        { id: "fe", type: "forEach", dependencies: ["a"], config: {} },
      ],
      context: {},
    } as unknown as WorkflowGraph;
    expect(() => assertDependencyTargetsExist(workflow)).not.toThrow();
  });
});
