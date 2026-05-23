export const SYSTEM_TOOL_NAMES = [
  "getCurrentTime",
  "calculate",
  "getWeather",
  "inspectAgentCapabilities",
] as const;

export const SKILL_TOOL_NAMES = [
  "loadSkill",
  "readSkillResource",
  "runSkillScript",
] as const;

export const MCP_TOOL_PREFIX = "mcp_";

export type ToolSource = "system" | "skill" | "mcp";

export function getToolSource(toolName: string): ToolSource {
  if ((SYSTEM_TOOL_NAMES as readonly string[]).includes(toolName)) {
    return "system";
  }

  if ((SKILL_TOOL_NAMES as readonly string[]).includes(toolName)) {
    return "skill";
  }

  if (toolName.startsWith(MCP_TOOL_PREFIX)) {
    return "mcp";
  }

  return "system";
}
