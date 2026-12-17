import { request } from "./http";

export type EngineName = "google" | "bing" | "youdao";
export type PreferredEngine = EngineName | "auto";

interface EngineSpec {
  name: EngineName;
  label: string;
  /** 单次请求的字符上限，超出则分段拼回 */
  chunk: number;
  run: (
    text: string,
    from: string,
    to: string,
    signal?: AbortSignal,
  ) => Promise<string>;
}

export interface EngineOutcome {
  engine: EngineName;
  engineLabel: string;
  status: "ok" | "error";
  /** 成功时的译文 */
  text?: string;
  /** 失败时的原因 */
  error?: string;
  elapsedMs: number;
  targetLang: "zh" | "en";
}

const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;

/**
 * 极简语向判断：中文占多数就译成英文，否则译成中文。
 * 不做语言识别接口调用，省一次往返。
 */
export function detectDirection(text: string): {
  from: string;
  to: "zh" | "en";
} {
  const letters = (text.match(/\p{L}/gu) ?? []).length;
  const cjk = (text.match(CJK) ?? []).length;
  const isChinese = letters > 0 && cjk / letters > 0.3;
  return isChinese ? { from: "zh", to: "en" } : { from: "auto", to: "zh" };
}

export function targetLabel(target: "zh" | "en"): string {
  return target === "zh" ? "简体中文" : "English";
}

const ZH_CODES: Record<EngineName, string> = {
  google: "zh-CN",
  bing: "zh-Hans",
  youdao: "zh-CHS",
};
const EN_CODES: Record<EngineName, string> = {
  google: "en",
  bing: "en",
  youdao: "en",
};

function langCode(engine: EngineName, lang: string): string {
  if (lang === "zh") return ZH_CODES[engine];
  if (lang === "en") return EN_CODES[engine];
  return lang; // "auto" 由各引擎自己识别
}

const engines: EngineSpec[] = [
  {
    name: "google",
    label: "Google",
    chunk: 1200,
    run: async (text, from, to, signal) => {
      const url =
        `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${langCode("google", from)}` +
        `&tl=${langCode("google", to)}&dt=t&q=${encodeURIComponent(text)}`;
      const data = await request<unknown>(url, { signal });
      const segments = (Array.isArray(data) ? data[0] : undefined) as
        Array<[string | null]> | undefined;
      return (segments ?? []).map((segment) => segment?.[0] ?? "").join("");
    },
  },
  {
    name: "bing",
    label: "Bing",
    chunk: 8000,
    run: async (text, from, to, signal) => {
      const params = new URLSearchParams({
        isEnterpriseClient: "false",
        to: langCode("bing", to),
      });
      if (from !== "auto") params.set("from", langCode("bing", from));
      const data = await request<
        Array<{ translations?: Array<{ text?: string }> }>
      >(
        `https://edge.microsoft.com/translate/translatetext?${params.toString()}`,
        {
          method: "POST",
          body: JSON.stringify([text]),
          headers: { "Content-Type": "application/json" },
          // 这个端点回的是 text/plain，必须强制按 JSON 解析
          responseType: "json",
          signal,
        },
      );
      return data?.[0]?.translations?.[0]?.text ?? "";
    },
  },
  {
    name: "youdao",
    label: "有道",
    chunk: 800,
    run: async (text, from, to, signal) => {
      const body = new URLSearchParams({
        q: text,
        from: from === "auto" ? "Auto" : from,
        to: langCode("youdao", to),
      });
      const data = await request<{
        errorCode?: string | number;
        translation?: string[];
      }>("https://aidemo.youdao.com/trans", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
        signal,
      });
      // 有道成功时 errorCode 是字符串 "0"
      if (data?.errorCode != null && String(data.errorCode) !== "0") {
        throw new Error(`errorCode ${data.errorCode}`);
      }
      return (data?.translation ?? []).join("");
    },
  },
];

export const engineLabel = (name: EngineName): string =>
  engines.find((e) => e.name === name)?.label ?? name;

export const engineNames = engines.map((e) => e.name);

/**
 * 三个接口同时发，各自结算后立即回调（谁快谁先回来）。
 * 全部结束（无论成功失败）后 resolve，方便调用方判断是否全军覆没。
 */
export function translateAll(
  text: string,
  onSettle: (outcome: EngineOutcome) => void,
  signal?: AbortSignal,
): Promise<EngineOutcome[]> {
  const body = text.trim();
  if (!body) return Promise.resolve([]);

  const { from, to } = detectDirection(body);
  const startedAt = Date.now();

  return Promise.all(
    engines.map(async (engine): Promise<EngineOutcome> => {
      const settle = (outcome: EngineOutcome) => {
        onSettle(outcome);
        return outcome;
      };
      try {
        const output = await runEngine(engine, body, from, to, signal);
        if (!output.trim()) throw new Error("返回空结果");
        return settle({
          engine: engine.name,
          engineLabel: engine.label,
          status: "ok",
          text: output.trim(),
          elapsedMs: Date.now() - startedAt,
          targetLang: to,
        });
      } catch (error) {
        return settle({
          engine: engine.name,
          engineLabel: engine.label,
          status: "error",
          error: error instanceof Error ? error.message : String(error),
          elapsedMs: Date.now() - startedAt,
          targetLang: to,
        });
      }
    }),
  );
}

async function runEngine(
  engine: EngineSpec,
  text: string,
  from: string,
  to: "zh" | "en",
  signal?: AbortSignal,
): Promise<string> {
  let output = "";
  for (const part of splitText(text, engine.chunk)) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    output += (await engine.run(part.text, from, to, signal)) + part.sep;
  }
  return output;
}

/**
 * 按行切块；单行超长时在标点或空格处切。
 * sep 记录切点后的分隔符，拼回时补上，避免把长句粘在一起。
 */
export function splitText(
  text: string,
  size: number,
): Array<{ text: string; sep: string }> {
  const parts: Array<{ text: string; sep: string }> = [];
  let current = "";

  const flush = (sep: string) => {
    if (current) {
      parts.push({ text: current, sep });
      current = "";
    }
  };

  for (const line of text.split("\n")) {
    if (line.length > size) {
      flush("\n");
      let rest = line;
      while (rest.length > size) {
        const window = rest.slice(0, size);
        const cut = Math.max(
          window.lastIndexOf("。"),
          window.lastIndexOf("！"),
          window.lastIndexOf("？"),
          window.lastIndexOf("；"),
          window.lastIndexOf(". "),
          window.lastIndexOf(", "),
          window.lastIndexOf(" "),
        );
        const end = cut > size * 0.5 ? cut + 1 : size;
        parts.push({ text: rest.slice(0, end).trim(), sep: "" });
        rest = rest.slice(end).trim();
      }
      current = rest;
      continue;
    }
    if (current && current.length + line.length + 1 > size) flush("\n");
    current = current ? `${current}\n${line}` : line;
  }
  flush("");

  const kept = parts.filter((part) => part.text);
  return kept.length ? kept : [{ text, sep: "" }];
}
