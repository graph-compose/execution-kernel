import { evaluateTemplate, extractTemplateExpressions } from "@graph-compose/core";
import {
  ExpressionResolutionInput,
  ExpressionResolutionOutput,
  ResolutionWarning,
} from "./types";

function isSecretExpression(expr: string): boolean {
  return expr.trim().startsWith("$secret(");
}

export async function resolveTemplateString(
  template: string,
  evaluationContext: ExpressionResolutionInput["evaluationContext"],
  options: {
    encode: boolean;
    path: string;
    warnings: ResolutionWarning[];
  },
): Promise<unknown> {
  const matches = extractTemplateExpressions(template);
  if (matches.length === 0) {
    return template;
  }

  if (
    matches.length === 1 &&
    matches[0].start === 0 &&
    matches[0].end === template.length &&
    !isSecretExpression(matches[0].expression)
  ) {
    try {
      const value = await evaluateTemplate(`{{${matches[0].expression}}}`, evaluationContext);
      if (value === undefined) {
        options.warnings.push({
          path: options.path,
          expression: matches[0].expression,
          error: "resolved to undefined",
        });
      }
      return value;
    } catch (error: any) {
      options.warnings.push({
        path: options.path,
        expression: matches[0].expression,
        error: error?.message ?? "evaluation failed",
      });
      return undefined;
    }
  }

  let result = template;
  for (let idx = matches.length - 1; idx >= 0; idx--) {
    const match = matches[idx];
    let resolvedValue: unknown;

    try {
      if (isSecretExpression(match.expression)) {
        resolvedValue = match.fullMatch;
      } else {
        resolvedValue = await evaluateTemplate(`{{${match.expression}}}`, evaluationContext);
        if (resolvedValue === undefined) {
          options.warnings.push({
            path: options.path,
            expression: match.expression,
            error: "resolved to undefined",
          });
        }
      }
    } catch (error: any) {
      if (isSecretExpression(match.expression)) {
        resolvedValue = match.fullMatch;
      } else {
        resolvedValue = undefined;
        options.warnings.push({
          path: options.path,
          expression: match.expression,
          error: error?.message ?? "evaluation failed",
        });
      }
    }

    let replacement = "";
    if (isSecretExpression(match.expression)) {
      replacement = String(resolvedValue ?? match.fullMatch);
    } else if (Array.isArray(resolvedValue)) {
      replacement = options.encode
        ? resolvedValue
            .map(value => (value == null ? "" : encodeURIComponent(String(value))))
            .join(",")
        : resolvedValue.map(value => (value == null ? "" : String(value))).join(",");
    } else if (resolvedValue != null) {
      replacement = options.encode
        ? encodeURIComponent(String(resolvedValue))
        : String(resolvedValue);
    }

    result = result.slice(0, match.start) + replacement + result.slice(match.end);
  }

  return result;
}

export async function resolveBodyValue(
  value: unknown,
  evaluationContext: ExpressionResolutionInput["evaluationContext"],
  path: string,
  warnings: ResolutionWarning[],
): Promise<unknown> {
  if (typeof value === "string") {
    return resolveTemplateString(value, evaluationContext, {
      encode: false,
      path,
      warnings,
    });
  }
  if (Array.isArray(value)) {
    return Promise.all(
      value.map((item, index) =>
        resolveBodyValue(item, evaluationContext, `${path}[${index}]`, warnings),
      ),
    );
  }
  if (value && typeof value === "object") {
    const resolvedEntries = await Promise.all(
      Object.entries(value as Record<string, unknown>).map(async ([key, inner]) => [
        key,
        await resolveBodyValue(inner, evaluationContext, `${path}.${key}`, warnings),
      ]),
    );
    return Object.fromEntries(resolvedEntries);
  }
  return value;
}

export async function resolveExpression(
  input: ExpressionResolutionInput,
): Promise<ExpressionResolutionOutput> {
  const warnings: ResolutionWarning[] = [];

  const [basePath, queryString = ""] = input.jsonata.url.split("?");
  const resolvedBase = await resolveTemplateString(basePath, input.evaluationContext, {
    encode: true,
    path: "url.path",
    warnings,
  });
  const resolvedQuery = await resolveTemplateString(queryString, input.evaluationContext, {
    encode: true,
    path: "url.query",
    warnings,
  });

  const resolvedUrl = queryString
    ? `${String(resolvedBase ?? "")}?${String(resolvedQuery ?? "")}`
    : String(resolvedBase ?? "");

  const headerEntries = Object.entries(input.jsonata.headers ?? {});
  const resolvedHeadersEntries = await Promise.all(
    headerEntries.map(async ([key, value]) => {
      if (typeof value === "string") {
        const resolved = await resolveTemplateString(value, input.evaluationContext, {
          encode: false,
          path: `headers.${key}`,
          warnings,
        });
        return [key, resolved == null ? "" : String(resolved)];
      }
      try {
        const resolved = await evaluateTemplate(value, input.evaluationContext);
        return [key, resolved == null ? "" : String(resolved)];
      } catch (error: any) {
        warnings.push({
          path: `headers.${key}`,
          expression: JSON.stringify(value),
          error: error?.message ?? "evaluation failed",
        });
        return [key, ""];
      }
    }),
  );
  const resolvedHeaders = Object.fromEntries(resolvedHeadersEntries);

  const resolvedBody = await resolveBodyValue(
    input.jsonata.body,
    input.evaluationContext,
    "body",
    warnings,
  );

  return {
    nodeId: input.nodeId,
    resolved: {
      url: String(resolvedUrl),
      headers: Object.fromEntries(
        Object.entries(resolvedHeaders).map(([key, value]) => [
          key,
          typeof value === "string" ? value : JSON.stringify(value),
        ]),
      ),
      body: resolvedBody,
    },
    warnings,
  };
}
