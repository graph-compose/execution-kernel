import { NodeResult } from "@graph-compose/core";
import { HttpActivityInput } from "./types";

type AxiosLikeResponse = {
  data: unknown;
  status: number;
  headers?: Record<string, string | string[] | number | boolean>;
};

type AxiosLike = {
  request: (config: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    data?: unknown;
  }) => Promise<AxiosLikeResponse>;
};

async function loadAxios(): Promise<AxiosLike> {
  const mod = (await import("axios")) as unknown as { default: AxiosLike };
  if (!mod?.default) {
    throw new Error("axios is not available. Install axios to use built-in httpCall activity.");
  }
  return mod.default;
}

export async function httpCall(input: HttpActivityInput): Promise<NodeResult> {
  const axios = await loadAxios();
  const response = await axios.request({
    method: input.method,
    url: input.url,
    headers: input.headers,
    data: input.body,
  });

  return {
    data: response.data as any,
    statusCode: response.status,
    headers: Object.fromEntries(
      Object.entries(response.headers ?? {}).map(([key, value]) => [
        key,
        Array.isArray(value) ? value.join(",") : String(value),
      ]),
    ),
  };
}
