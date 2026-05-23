"use client";

import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import {
  Reasoning,
  ReasoningContent,
  ReasoningTrigger,
} from "@/components/ai-elements/reasoning";
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
  type ToolPart,
} from "@/components/ai-elements/tool";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { getToolSource } from "@/lib/ai/tool-sources";
import { useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import {
  BookOpenIcon,
  BotIcon,
  CalculatorIcon,
  ClockIcon,
  CloudSunIcon,
  DropletsIcon,
  MapPinIcon,
  PlugZapIcon,
  RotateCcwIcon,
  SparklesIcon,
  ThermometerIcon,
  WindIcon,
} from "lucide-react";

const examples = [
  "先介绍一下你能调用哪些工具。",
  "帮我算一下 (128 * 7 + 39) / 5。",
  "现在上海和纽约分别是几点？",
  "查一下上海现在的天气。",
];

function isToolPart(part: UIMessage["parts"][number]): part is ToolPart {
  return part.type === "dynamic-tool" || part.type.startsWith("tool-");
}

function getToolName(part: ToolPart) {
  return part.type === "dynamic-tool"
    ? part.toolName
    : part.type.split("-").slice(1).join("-");
}

function getToolIcon(toolName: string) {
  const source = getToolSource(toolName);

  if (source === "skill") {
    return <BookOpenIcon className="size-4 text-muted-foreground" />;
  }

  if (source === "mcp") {
    return <PlugZapIcon className="size-4 text-muted-foreground" />;
  }

  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

function getNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function cityFromTimezone(timezone: string) {
  const city = timezone.split("/").at(-1)?.replaceAll("_", " ") ?? timezone;
  const flag = timezone === "Asia/Shanghai" ? "CN" : timezone === "America/New_York" ? "US" : "TZ";

  return { city, flag };
}

function formatTimeParts(iso: string, timezone: string) {
  const date = new Date(iso);
  const time = new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: timezone,
  }).format(date);
  const dateLabel = new Intl.DateTimeFormat("zh-CN", {
    day: "numeric",
    month: "long",
    weekday: "short",
    year: "numeric",
    timeZone: timezone,
  }).format(date);
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hour12: false,
      timeZone: timezone,
    }).format(date)
  );

  return {
    dateLabel,
    period: hour >= 6 && hour < 18 ? "白天" : "夜间",
    time,
  };
}

function TimeToolPreview({ output }: { output: unknown }) {
  if (!isRecord(output)) {
    return null;
  }

  const timezone = getString(output.timezone);
  const iso = getString(output.iso);

  if (!timezone || !iso) {
    return null;
  }

  const { city, flag } = cityFromTimezone(timezone);
  const { dateLabel, period, time } = formatTimeParts(iso, timezone);

  return (
    <div className="rounded-md border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-md border bg-secondary font-semibold text-xs">
            {flag}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h4 className="font-semibold text-base">{city}</h4>
              <span className="rounded-full bg-secondary px-2 py-0.5 text-muted-foreground text-xs">
                {period}
              </span>
            </div>
            <p className="truncate text-muted-foreground text-xs">
              {timezone}
            </p>
          </div>
        </div>
        <ClockIcon className="size-5 text-muted-foreground" />
      </div>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div className="font-mono font-semibold text-4xl tabular-nums">
          {time}
        </div>
        <div className="text-right text-muted-foreground text-sm">
          {dateLabel}
        </div>
      </div>
    </div>
  );
}

function CalculationToolPreview({ output }: { output: unknown }) {
  if (!isRecord(output)) {
    return null;
  }

  const expression = getString(output.expression);
  const result = getNumber(output.result);

  if (!expression || result === undefined) {
    return null;
  }

  return (
    <div className="rounded-md border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <CalculatorIcon className="size-4" />
          <span>计算结果</span>
        </div>
      </div>
      <div className="mt-3 rounded-md bg-secondary px-3 py-2 font-mono text-sm">
        {expression}
      </div>
      <div className="mt-4 flex items-end justify-between gap-4">
        <span className="text-muted-foreground text-sm">Result</span>
        <span className="font-mono font-semibold text-4xl tabular-nums">
          {result}
        </span>
      </div>
    </div>
  );
}

function WeatherToolPreview({ output }: { output: unknown }) {
  if (!isRecord(output)) {
    return null;
  }

  const city = getString(output.city);
  const country = getString(output.country);
  const timezone = getString(output.timezone);
  const condition = getString(output.condition);
  const temperature = getNumber(output.temperature);
  const apparentTemperature = getNumber(output.apparentTemperature);
  const humidity = getNumber(output.humidity);
  const windSpeed = getNumber(output.windSpeed);
  const units = isRecord(output.units) ? output.units : {};
  const tempUnit = getString(units.temperature) ?? "°C";
  const windUnit = getString(units.windSpeed) ?? "km/h";
  const humidityUnit = getString(units.humidity) ?? "%";

  if (!city || temperature === undefined) {
    return null;
  }

  return (
    <div className="rounded-md border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-muted-foreground text-xs">
            <MapPinIcon className="size-3.5" />
            <span className="truncate">
              {[city, country].filter(Boolean).join(", ")}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <h4 className="font-semibold text-base">{condition ?? "当前天气"}</h4>
            {timezone && (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-muted-foreground text-xs">
                {timezone}
              </span>
            )}
          </div>
        </div>
        <div className="flex size-11 shrink-0 items-center justify-center rounded-md border bg-secondary">
          <CloudSunIcon className="size-6 text-muted-foreground" />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
        <div className="font-mono font-semibold text-5xl tabular-nums">
          {Math.round(temperature)}
          <span className="text-2xl">{tempUnit}</span>
        </div>
        {apparentTemperature !== undefined && (
          <div className="text-muted-foreground text-sm">
            体感 {Math.round(apparentTemperature)}
            {tempUnit}
          </div>
        )}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {humidity !== undefined && (
          <div className="rounded-md bg-secondary px-3 py-2">
            <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
              <DropletsIcon className="size-3.5" />
              湿度
            </div>
            <div className="mt-1 font-mono font-semibold">
              {humidity}
              {humidityUnit}
            </div>
          </div>
        )}
        {windSpeed !== undefined && (
          <div className="rounded-md bg-secondary px-3 py-2">
            <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
              <WindIcon className="size-3.5" />
              风速
            </div>
            <div className="mt-1 font-mono font-semibold">
              {windSpeed}
              <span className="ml-1 text-xs">{windUnit}</span>
            </div>
          </div>
        )}
        <div className="rounded-md bg-secondary px-3 py-2">
          <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
            <ThermometerIcon className="size-3.5" />
            温度
          </div>
          <div className="mt-1 font-mono font-semibold">
            {temperature}
            {tempUnit}
          </div>
        </div>
      </div>
    </div>
  );
}

function ToolPreview({
  output,
  toolName,
}: {
  output: unknown;
  toolName: string;
}) {
  if (toolName === "getCurrentTime") {
    return <TimeToolPreview output={output} />;
  }

  if (toolName === "calculate") {
    return <CalculationToolPreview output={output} />;
  }

  if (toolName === "getWeather") {
    return <WeatherToolPreview output={output} />;
  }

  return null;
}

function ToolPartView({ part }: { part: ToolPart }) {
  const toolName = getToolName(part);
  const icon = getToolIcon(toolName);

  return (
    <Tool defaultOpen={part.state !== "output-available"}>
      {part.type === "dynamic-tool" ? (
        <ToolHeader
          icon={icon}
          state={part.state}
          toolName={part.toolName}
          type={part.type}
        />
      ) : (
        <ToolHeader icon={icon} state={part.state} type={part.type} />
      )}
      <ToolContent>
        {part.state === "output-available" && (
          <ToolPreview output={part.output} toolName={toolName} />
        )}
        <ToolInput input={part.input} />
        <ToolOutput errorText={part.errorText} output={part.output} />
      </ToolContent>
    </Tool>
  );
}

function ChatMessage({
  message,
  isLatest,
  status,
}: {
  message: UIMessage;
  isLatest: boolean;
  status: ReturnType<typeof useChat>["status"];
}) {
  const isStreaming = isLatest && status === "streaming";

  return (
    <Message from={message.role}>
      <MessageContent>
        {message.parts.map((part, index) => {
          const key = `${message.id}-${index}`;

          if (part.type === "text") {
            return <MessageResponse key={key}>{part.text}</MessageResponse>;
          }

          if (part.type === "reasoning") {
            return (
              <Reasoning isStreaming={isStreaming} key={key}>
                <ReasoningTrigger />
                <ReasoningContent>{part.text}</ReasoningContent>
              </Reasoning>
            );
          }

          if (isToolPart(part)) {
            return <ToolPartView key={key} part={part} />;
          }

          return null;
        })}
      </MessageContent>
    </Message>
  );
}

export function AgentChat() {
  const { error, messages, sendMessage, setMessages, status, stop } = useChat();
  const isEmpty = messages.length === 0;

  const submitMessage = ({ text, files }: PromptInputMessage) => {
    const trimmed = text.trim();

    if (!trimmed && files.length === 0) {
      return;
    }

    sendMessage({ files, text: trimmed });
  };

  return (
    <main className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-secondary">
              <BotIcon className="size-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate font-semibold text-base">Loop Agent</h1>
              <p className="truncate text-muted-foreground text-xs">
                AI SDK v6 ToolLoopAgent + AI Elements
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Button
              aria-label="Clear conversation"
              disabled={messages.length === 0}
              onClick={() => setMessages([])}
              size="icon"
              type="button"
              variant="ghost"
            >
              <RotateCcwIcon className="size-4" />
            </Button>
          </div>
        </div>
      </header>

      <section className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col px-4">
        <Conversation className="min-h-0">
          <ConversationContent className="px-0 py-6">
            {isEmpty ? (
              <ConversationEmptyState
                description="Ask a question, request a calculation, or ask what tools are available."
                icon={<SparklesIcon className="size-8" />}
                title="Ready to run tools"
              />
            ) : (
              messages.map((message, index) => (
                <ChatMessage
                  isLatest={index === messages.length - 1}
                  key={message.id}
                  message={message}
                  status={status}
                />
              ))
            )}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>

        {error && (
          <div className="mb-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive text-sm">
            {error.message}
          </div>
        )}

        {isEmpty && (
          <div className="mb-3 flex flex-wrap gap-2">
            {examples.map((example) => (
              <Button
                key={example}
                onClick={() => sendMessage({ text: example })}
                size="sm"
                type="button"
                variant="outline"
              >
                {example}
              </Button>
            ))}
          </div>
        )}

        <div className="sticky bottom-0 bg-background pb-4">
          <PromptInput
            className="rounded-lg border bg-card shadow-sm"
            onSubmit={submitMessage}
          >
            <PromptInputBody>
              <PromptInputTextarea placeholder="问我任何问题，必要时我会循环调用工具..." />
            </PromptInputBody>
            <PromptInputFooter>
              <p className="text-muted-foreground text-xs">
                Enter 发送，Shift + Enter 换行
              </p>
              <PromptInputSubmit onStop={stop} status={status} />
            </PromptInputFooter>
          </PromptInput>
        </div>
      </section>
    </main>
  );
}
