import {
  Action,
  ActionPanel,
  Icon,
  Keyboard,
  LaunchProps,
  List,
  getPreferenceValues,
  getSelectedText,
  openExtensionPreferences,
} from "@raycast/api";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  EngineOutcome,
  PreferredEngine,
  detectDirection,
  engineLabel,
  engineNames,
  targetLabel,
  translateAll,
} from "./lib/engine";

interface Preferences {
  engine?: PreferredEngine;
}

export default function Command(
  props: LaunchProps<{ arguments: { queryText?: string } }>,
) {
  const initialText = props.arguments.queryText ?? "";
  const preferred: PreferredEngine =
    getPreferenceValues<Preferences>().engine ?? "auto";

  const [input, setInput] = useState(initialText);
  const [outcomes, setOutcomes] = useState<EngineOutcome[]>([]);
  const [attempt, setAttempt] = useState(0);
  const inFlight = useRef<AbortController | undefined>(undefined);

  // 没有传入文字时，取前台 App 里选中的文字
  useEffect(() => {
    if (initialText) return;
    let cancelled = false;
    getSelectedText()
      .then((text) => {
        if (!cancelled && text?.trim())
          setInput((previous) => previous || text.trim());
      })
      .catch(() => {
        // 前台 App 不支持读取选中文字，忽略
      });
    return () => {
      cancelled = true;
    };
  }, [initialText]);

  const query = input.trim();
  const direction = useMemo(
    () => (query ? targetLabel(detectDirection(query).to) : ""),
    [query],
  );

  useEffect(() => {
    if (!query) {
      setOutcomes([]);
      return;
    }

    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;

    setOutcomes([]);
    const timer = setTimeout(() => {
      translateAll(
        query,
        (outcome) => {
          if (controller.signal.aborted) return;
          setOutcomes((previous) => [
            ...previous.filter((item) => item.engine !== outcome.engine),
            outcome,
          ]);
        },
        controller.signal,
      ).catch(() => {
        // 单个接口的错误已经在 outcome 里，这里只兜底未捕获的异常
      });
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, attempt]);

  const ordered = useMemo(() => {
    const rank = (outcome: EngineOutcome) =>
      outcome.engine === preferred ? 0 : 1;
    return [...outcomes].sort(
      (a, b) => rank(a) - rank(b) || a.elapsedMs - b.elapsedMs,
    );
  }, [outcomes, preferred]);

  const fastest = useMemo(() => {
    const ok = outcomes.filter((item) => item.status === "ok");
    return ok.length
      ? ok.reduce((best, item) =>
          item.elapsedMs < best.elapsedMs ? item : best,
        )
      : undefined;
  }, [outcomes]);

  const preferredPending =
    preferred !== "auto" && !outcomes.some((item) => item.engine === preferred);
  const preferredLabel = preferred === "auto" ? "" : engineLabel(preferred);
  const pending = engineNames.filter(
    (name) =>
      name !== preferred && !outcomes.some((item) => item.engine === name),
  );
  const allFailed =
    outcomes.length === engineNames.length &&
    outcomes.every((item) => item.status === "error");

  return (
    <List
      isLoading={Boolean(query) && pending.length > 0}
      filtering={false}
      isShowingDetail
      searchText={input}
      onSearchTextChange={setInput}
      searchBarPlaceholder="选中文字后按快捷键，或直接输入要翻译的内容…"
    >
      {!query ? (
        <List.EmptyView
          icon={Icon.TextCursor}
          title="选中文字后按快捷键"
          description="也可以直接在上方输入内容，停顿片刻自动翻译"
        />
      ) : (
        <>
          {preferredPending && (
            <List.Item
              key="preferred-pending"
              id="preferred-pending"
              icon={Icon.Clock}
              title={preferredLabel}
              subtitle="翻译中…（优先接口）"
              detail={<List.Item.Detail markdown="翻译中…" />}
            />
          )}
          {ordered.map((outcome, index) => (
            <List.Item
              key={outcome.engine}
              id={outcome.engine}
              icon={
                outcome.status === "ok"
                  ? index === 0
                    ? Icon.CheckCircle
                    : Icon.Circle
                  : Icon.XMarkCircle
              }
              title={outcome.engineLabel}
              subtitle={describeOutcome(outcome, preferred, fastest)}
              detail={
                <List.Item.Detail
                  markdown={
                    outcome.status === "ok"
                      ? (outcome.text ?? "").replace(/\n/g, "\n\n")
                      : `**翻译失败**\n\n${outcome.error}`
                  }
                  metadata={
                    <List.Item.Detail.Metadata>
                      <List.Item.Detail.Metadata.Label
                        title="接口"
                        text={outcome.engineLabel}
                      />
                      <List.Item.Detail.Metadata.Label
                        title="方向"
                        text={`→ ${targetLabel(outcome.targetLang)}`}
                      />
                      <List.Item.Detail.Metadata.Label
                        title="耗时"
                        text={`${outcome.elapsedMs} ms`}
                      />
                    </List.Item.Detail.Metadata>
                  }
                />
              }
              actions={
                <ResultActions
                  outcome={outcome}
                  onRetry={() => setAttempt((value) => value + 1)}
                />
              }
            />
          ))}
          {pending.map((name) => (
            <List.Item
              key={name}
              id={name}
              icon={Icon.Clock}
              title={engineLabel(name)}
              subtitle="翻译中…"
              detail={<List.Item.Detail markdown="翻译中…" />}
            />
          ))}
          {allFailed && (
            <List.Item
              key="all-failed"
              id="all-failed"
              icon={Icon.ExclamationMark}
              title="三个接口都失败了"
              subtitle="检查网络或代理设置"
              detail={
                <List.Item.Detail
                  markdown={`**三个接口都失败了**\n\n${outcomes
                    .map((item) => `- **${item.engineLabel}**：${item.error}`)
                    .join("\n")}`}
                  metadata={
                    <List.Item.Detail.Metadata>
                      <List.Item.Detail.Metadata.Label
                        title="方向"
                        text={direction}
                      />
                    </List.Item.Detail.Metadata>
                  }
                />
              }
            />
          )}
        </>
      )}
    </List>
  );
}

function describeOutcome(
  outcome: EngineOutcome,
  preferred: PreferredEngine,
  fastest: EngineOutcome | undefined,
): string {
  if (outcome.status !== "ok") return `失败：${outcome.error}`;
  const tags = [`${outcome.elapsedMs} ms`];
  if (outcome.engine === preferred) tags.push("优先");
  else if (fastest?.engine === outcome.engine) tags.push("最快");
  return tags.join(" · ");
}

function ResultActions({
  outcome,
  onRetry,
}: {
  outcome: EngineOutcome;
  onRetry: () => void;
}) {
  return (
    <ActionPanel>
      {outcome.status === "ok" && (
        <>
          <Action.CopyToClipboard
            title="复制译文"
            content={outcome.text ?? ""}
          />
          <Action.Paste
            title="粘贴译文到前台 App"
            content={outcome.text ?? ""}
          />
        </>
      )}
      <Action
        title="重新翻译"
        icon={Icon.ArrowClockwise}
        shortcut={Keyboard.Shortcut.Common.Refresh}
        onAction={onRetry}
      />
      <Action
        title="设置"
        icon={Icon.Gear}
        onAction={openExtensionPreferences}
      />
    </ActionPanel>
  );
}
