import { execFileSync } from "node:child_process";

import { type FetchOptions, ofetch } from "ofetch";
import { ProxyAgent } from "undici";

const TIMEOUT = 15_000;

/**
 * Raycast 扩展跑在 Node 里，Node 不读 macOS 系统代理。
 * 不手动处理的话，需要代理的网络里 Google 系接口会一路超时。
 */
function readSystemProxy(): string | undefined {
  if (process.platform !== "darwin") return undefined;
  try {
    const output = execFileSync("/usr/sbin/scutil", ["--proxy"], {
      encoding: "utf8",
      timeout: 1000,
    });
    for (const scheme of ["HTTPS", "HTTP"] as const) {
      const enabled = new RegExp(`${scheme}Enable\\s*:\\s*1`).test(output);
      const host = output.match(
        new RegExp(`${scheme}Proxy\\s*:\\s*(\\S+)`),
      )?.[1];
      const port = output.match(
        new RegExp(`${scheme}Port\\s*:\\s*(\\d+)`),
      )?.[1];
      if (enabled && host && port && host !== "0.0.0.0")
        return `http://${host}:${port}`;
    }
  } catch {
    // scutil 不存在或超时，退回直连
  }
  return undefined;
}

const proxyUrl = readSystemProxy();
const proxyAgent = proxyUrl ? new ProxyAgent(proxyUrl) : undefined;

const baseOptions: FetchOptions = { timeout: TIMEOUT, retry: 0 };
const directFetch = ofetch.create(baseOptions);
const proxyFetch = proxyAgent
  ? ofetch.create({
      ...baseOptions,
      dispatcher: proxyAgent,
    } as unknown as FetchOptions)
  : undefined;

/** 直连必然超时的域名：先走代理，省掉一次完整超时等待 */
const proxyFirstHost = /(^|\.)google(\w+)?\.(com|cn)$/i;
const hostMode = new Map<string, "direct" | "proxy">();

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

function candidates(host: string): Array<typeof directFetch> {
  if (!proxyFetch) return [directFetch];
  const known = hostMode.get(host);
  const useProxyFirst = known ? known === "proxy" : proxyFirstHost.test(host);
  return useProxyFirst ? [proxyFetch, directFetch] : [directFetch, proxyFetch];
}

/** 带 status 的是 HTTP 错误，换条路也没用；只有连不上/超时/被重置才回退 */
function isTransportError(error: unknown): boolean {
  if (!error || typeof error !== "object") return true;
  if ((error as Error).name === "AbortError") return false;
  if ((error as { cause?: { name?: string } }).cause?.name === "AbortError")
    return false;
  return !("status" in error);
}

export async function request<T = unknown>(
  url: string,
  options: FetchOptions = {},
): Promise<T> {
  const host = hostOf(url);
  const list = candidates(host);
  let lastError: unknown;

  for (const [index, fetcher] of list.entries()) {
    try {
      const data = (await fetcher(url, options)) as T;
      hostMode.set(host, fetcher === proxyFetch ? "proxy" : "direct");
      return data;
    } catch (error) {
      lastError = error;
      if (!isTransportError(error) || index === list.length - 1) throw error;
    }
  }
  throw lastError;
}
