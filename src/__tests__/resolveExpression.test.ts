import { resolveExpression } from "../activities/resolveExpression";

describe("resolveExpression", () => {
  it("resolves embedded templates in URL, headers, and body", async () => {
    const result = await resolveExpression({
      nodeId: "n1",
      jsonata: {
        url: "https://example.com/users/{{ context.userId }}?q={{ context.query }}",
        headers: { "x-user": "user-{{ context.userId }}" },
        body: {
          id: "{{ context.userId }}",
          nested: "hello {{ context.query }}",
        },
      },
      evaluationContext: {
        context: { userId: "u-1", query: "test value" },
        results: {},
        rows: {},
      },
    });

    expect(result.resolved.url).toBe("https://example.com/users/u-1?q=test%20value");
    expect(result.resolved.headers["x-user"]).toBe("user-u-1");
    expect((result.resolved.body as any).id).toBe("u-1");
    expect((result.resolved.body as any).nested).toBe("hello test value");
    expect(result.warnings ?? []).toHaveLength(0);
  });

  it("collects warnings when expression resolves to undefined", async () => {
    const result = await resolveExpression({
      nodeId: "n1",
      jsonata: { url: "https://example.com/{{ context.missing }}" },
      evaluationContext: { context: {}, results: {}, rows: {} },
    });

    expect(result.resolved.url).toBe("https://example.com/");
    expect(result.warnings ?? []).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "url.path",
          expression: "context.missing",
        }),
      ]),
    );
  });

  it("preserves secret expressions without resolving them", async () => {
    const result = await resolveExpression({
      nodeId: "n1",
      jsonata: {
        url: "https://example.com",
        headers: { Authorization: "Bearer {{ $secret('API_KEY') }}" },
      },
      evaluationContext: { context: {}, results: {}, rows: {} },
    });

    expect(result.resolved.headers["Authorization"]).toBe(
      "Bearer {{ $secret('API_KEY') }}",
    );
  });

  it("resolves full-expression templates to their native type", async () => {
    const result = await resolveExpression({
      nodeId: "n1",
      jsonata: {
        url: "https://example.com",
        body: { count: "{{ context.num }}" },
      },
      evaluationContext: {
        context: { num: 42 },
        results: {},
        rows: {},
      },
    });

    expect((result.resolved.body as any).count).toBe(42);
  });

  it("resolves array values in URL with encoding", async () => {
    const result = await resolveExpression({
      nodeId: "n1",
      jsonata: {
        url: "https://example.com?ids={{ context.ids }}",
      },
      evaluationContext: {
        context: { ids: ["a", "b", "c"] },
        results: {},
        rows: {},
      },
    });

    expect(result.resolved.url).toBe("https://example.com?ids=a,b,c");
  });
});
