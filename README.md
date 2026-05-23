# Loop Agent

A Next.js App Router demo for a streaming, tool-calling agent.

## What It Includes

- AI SDK v6 `ToolLoopAgent` with multi-step tool calling
- `/api/chat` route using `createAgentUIStreamResponse`
- AI Elements chat UI with streaming markdown, collapsible reasoning, and collapsible tool details
- Example tools for current time, arithmetic, live weather, and agent capability inspection

## Tool Result UI

Tool calls render as expandable panels. Each panel keeps the raw parameters and JSON result for debugging, while known tools can add a polished preview at the top.

### Calculation Tool

The calculator tool shows the expression and large numeric result first, then keeps the raw tool input/output below it.

![Calculation tool result card](./screenshots/calculate-tool-card.jpg)

### Weather Tool

The weather tool displays current conditions, temperature, humidity, wind speed, and the original API-shaped result.

![Weather tool result card](./screenshots/weather-tool-card.jpg)

## Local Setup

Install dependencies and start the dev server:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Model Credentials

The agent uses DeepSeek directly through `@ai-sdk/deepseek`. Put your local key in `.env.local`:

```bash
DEEPSEEK_API_KEY=your_deepseek_api_key
DEEPSEEK_MODEL=deepseek-v4-flash
```

You can override the model with:

```bash
DEEPSEEK_MODEL=deepseek-chat
```
