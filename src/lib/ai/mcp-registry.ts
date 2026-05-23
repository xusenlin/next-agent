import "server-only";

import { createMCPClient, type MCPClient } from "@ai-sdk/mcp";
import type { ToolSet } from "ai";

import { MCP_TOOL_PREFIX } from "./tool-sources";

type McpRuntime = {
  client: MCPClient;
  instructions?: string;
  toolNames: string[];
  tools: ToolSet;
  url: string;
};

let runtimePromise: Promise<McpRuntime> | null = null;

function getMcpUrl() {
  return process.env.MCP_HTTP_URL || process.env.NEXT_AGENT_MCP_HTTP_URL;
}

function getMcpHeaders() {
  const authorization = process.env.MCP_HTTP_AUTHORIZATION;

  if (!authorization) {
    return undefined;
  }

  return { authorization };
}

function toMcpToolName(name: string, usedNames: Set<string>) {
  const normalized = name.replaceAll(/[^a-zA-Z0-9_]/g, "_");
  const base = `${MCP_TOOL_PREFIX}${/^[a-zA-Z_]/.test(normalized) ? normalized : `tool_${normalized}`}`;
  let candidate = base;
  let suffix = 2;

  while (usedNames.has(candidate)) {
    candidate = `${base}_${suffix}`;
    suffix += 1;
  }

  usedNames.add(candidate);
  return candidate;
}

async function createRuntime(): Promise<McpRuntime> {
  const url = getMcpUrl();

  if (!url) {
    return {
      client: null as unknown as MCPClient,
      toolNames: [],
      tools: {},
      url: "",
    };
  }

  const client = await createMCPClient({
    clientName: "next-agent",
    transport: {
      headers: getMcpHeaders(),
      type: "http",
      url,
    },
  });
  const rawTools = await client.tools();
  const usedNames = new Set<string>();
  const tools: ToolSet = {};

  for (const [rawName, rawTool] of Object.entries(rawTools)) {
    const toolName = toMcpToolName(rawName, usedNames);
    const executableTool = rawTool as ToolSet[string];
    const execute = executableTool.execute;

    if (!execute) {
      console.warn(`Skipping HTTP MCP tool without execute handler: ${rawName}`);
      continue;
    }

    tools[toolName] = {
      ...executableTool,
      description: [
        `[HTTP MCP tool: ${rawName}]`,
        executableTool.description,
      ]
        .filter(Boolean)
        .join(" "),
      execute: async (...args: Parameters<typeof execute>) => {
        try {
          return await execute(...args);
        } catch (error) {
          await resetMcpRuntime();
          throw error;
        }
      },
    } as ToolSet[string];
  }

  return {
    client,
    instructions: client.instructions,
    toolNames: Object.keys(tools),
    tools,
    url,
  };
}

export async function getMcpRuntime() {
  if (!runtimePromise) {
    runtimePromise = createRuntime();
  }

  try {
    return await runtimePromise;
  } catch (error) {
    runtimePromise = null;
    console.warn("HTTP MCP tools are unavailable:", error);
    return {
      client: null as unknown as MCPClient,
      toolNames: [],
      tools: {},
      url: getMcpUrl() || "",
    };
  }
}

export async function resetMcpRuntime() {
  const runtime = await runtimePromise?.catch(() => null);
  runtimePromise = null;

  if (runtime?.client) {
    await runtime.client.close().catch((error) => {
      console.warn("Failed to close HTTP MCP client:", error);
    });
  }
}

export function buildMcpPrompt(runtime: Pick<McpRuntime, "instructions" | "toolNames" | "url">) {
  if (!runtime.url) {
    return [
      "## HTTP MCP Tools",
      "No HTTP MCP endpoint is configured. Set MCP_HTTP_URL on the server to enable external MCP tools.",
    ].join("\n");
  }

  if (runtime.toolNames.length === 0) {
    return [
      "## HTTP MCP Tools",
      `The configured HTTP MCP endpoint (${runtime.url}) did not provide tools or is currently unavailable.`,
    ].join("\n");
  }

  return [
    "## HTTP MCP Tools",
    `The app is connected to an HTTP MCP endpoint at ${runtime.url}. MCP tools are exposed with the \`${MCP_TOOL_PREFIX}\` prefix.`,
    "",
    "Available MCP tools:",
    ...runtime.toolNames.map((name) => `- ${name}`),
    runtime.instructions ? `\nServer instructions:\n${runtime.instructions}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
