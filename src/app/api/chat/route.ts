import { createAssistantAgent } from "@/lib/ai/agent";
import { createAgentUIStreamResponse } from "ai";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const { messages } = await request.json();
  const agent = await createAssistantAgent();

  return createAgentUIStreamResponse({
    agent,
    uiMessages: messages,
  });
}
