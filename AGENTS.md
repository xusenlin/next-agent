<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This project uses Next.js 16.2.6. It may have breaking changes compared with
older App Router conventions. Before changing framework behavior, read the
relevant guide in `node_modules/next/dist/docs/` and pay attention to
deprecation notices.
<!-- END:nextjs-agent-rules -->

# Project Notes

## What This App Is

This is a Next.js App Router demo for a streaming, looping AI agent. The agent
uses Vercel AI SDK v6, AI Elements, and shadcn-style components to answer user
questions, call tools, and show reasoning/tool-call details in collapsible UI.

The model provider is DeepSeek through `@ai-sdk/deepseek`. The default model is
`deepseek-v4-flash`.

## Local Setup

Install dependencies:

```bash
npm install
```

Run the dev server:

```bash
npm run dev
```

Build and lint before handing off larger changes:

```bash
npm run lint
npm run build
```

Open the app at `http://localhost:3000`.

## Environment Variables

Use `.env.local` for real credentials. Do not commit real API keys.

Required:

```bash
DEEPSEEK_API_KEY=your_deepseek_api_key
DEEPSEEK_MODEL=deepseek-v4-flash
```

`.env.example` contains placeholders only. `.env.local` is intentionally ignored
by git.

## Main Files

- `src/lib/ai/agent.ts`: Defines the `ToolLoopAgent`, DeepSeek model, system
  instructions, and tools.
- `src/app/api/chat/route.ts`: Accepts UI messages and returns the AI SDK agent
  UI stream with `createAgentUIStreamResponse`.
- `src/components/chat/agent-chat.tsx`: Main chat UI, streaming message
  rendering, collapsible reasoning, collapsible tool calls, and custom tool
  preview cards.
- `src/components/ai-elements/*`: Local AI Elements components.
- `src/components/theme-toggle.tsx`: Light/dark theme switch.
- `src/app/layout.tsx`: Theme initialization script and global layout.
- `screenshots/`: README screenshots for custom tool-call UI examples.

## Agent Tools

The current agent tools are:

- `getCurrentTime`: Timezone-aware current time using IANA timezone names.
- `calculate`: Simple arithmetic evaluator for numbers, parentheses, `+`, `-`,
  `*`, `/`, `%`, and decimals.
- `getWeather`: Live city weather using Open-Meteo geocoding and forecast APIs.
- `inspectAgentCapabilities`: Lists the demo agent's capabilities and UI
  behavior.

The agent stops after up to 8 steps with `stepCountIs(8)`.

## UI Behavior

The client streams assistant text with AI Elements message components. Reasoning
parts render inside collapsible panels when available. Tool calls render inside
collapsible cards with status, parameters, and result JSON.

Known tools also get nicer previews:

- Time calls show a timezone card with city, day/night label, time, and date.
- Calculation calls show the expression and large numeric result.
- Weather calls show city, condition, temperature, humidity, wind, and observed
  details.

Keep raw parameters and raw result JSON visible for debugging even when a custom
preview exists.

## Migration Checklist

When moving this project to another machine or folder:

1. Copy the project files, excluding generated folders such as `node_modules`
   and `.next`.
2. Run `npm install`.
3. Create `.env.local` from `.env.example`.
4. Put the real `DEEPSEEK_API_KEY` only in `.env.local`.
5. Run `npm run lint` and `npm run build`.
6. Start with `npm run dev`.

## Safety Notes

- Never commit `.env.local` or any real `sk-...` style secret.
- `node_modules`, `.next`, and `next-env.d.ts` are generated/ignored.
- Weather requires outbound network access to Open-Meteo at runtime.
- The API route uses `runtime = "nodejs"` and `maxDuration = 60`.
