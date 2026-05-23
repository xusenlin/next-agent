# Next Agent Architecture

This demo is a Next.js App Router application with a server-side AI agent and a
client-side streaming chat UI.

- `src/app/api/chat/route.ts` accepts UI messages and returns an AI SDK UI
  stream.
- `src/lib/ai/agent.ts` assembles the ToolLoopAgent per request.
- `src/lib/ai/system-tools.ts` defines built-in system tools.
- `src/lib/ai/skill-runtime.ts` discovers disk skills and exposes skill runtime
  tools.
- `src/lib/ai/mcp-registry.ts` lazily connects to a configured HTTP MCP server
  and adapts MCP tools into AI SDK tools.
- `src/components/chat/agent-chat.tsx` renders streamed messages, reasoning, and
  tool cards.
