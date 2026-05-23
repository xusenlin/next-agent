import { deepseek } from "@ai-sdk/deepseek";
import { stepCountIs, ToolLoopAgent, type ToolSet } from "ai";

import { buildMcpPrompt, getMcpRuntime } from "./mcp-registry";
import {
  buildSkillCatalogPrompt,
  createSkillRuntimeTools,
  discoverSkills,
} from "./skill-runtime";
import { createSystemTools } from "./system-tools";

const model = deepseek(process.env.DEEPSEEK_MODEL || "deepseek-v4-flash");

function mergeTools(...toolSets: ToolSet[]) {
  const tools: ToolSet = {};

  for (const toolSet of toolSets) {
    for (const [name, tool] of Object.entries(toolSet)) {
      if (tools[name]) {
        console.warn(`Skipping duplicate tool name: ${name}`);
        continue;
      }

      tools[name] = tool;
    }
  }

  return tools;
}

export async function createAssistantAgent() {
  const [skills, mcpRuntime] = await Promise.all([
    discoverSkills(),
    getMcpRuntime(),
  ]);
  const tools = mergeTools(
    createSystemTools(),
    createSkillRuntimeTools(),
    mcpRuntime.tools
  );

  return new ToolLoopAgent({
    model,
    instructions: [
      "You are a practical, concise assistant embedded in a Next.js demo app.",
      "Answer in the user's language.",
      "Use tools when they can make the answer more accurate, especially for arithmetic, current time, weather, loaded Agent Skills, and configured HTTP MCP tools.",
      "After using a tool, explain the result naturally and cite the relevant tool output in prose.",
      "Tool sources are separate: System Tools are built into the app, Agent Skills are disk packages that must be loaded on demand, and HTTP MCP Tools come from configured MCP endpoints.",
      buildSkillCatalogPrompt(skills),
      buildMcpPrompt(mcpRuntime),
    ].join("\n\n"),
    stopWhen: stepCountIs(8),
    tools,
  });
}
