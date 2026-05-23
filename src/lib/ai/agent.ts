import { deepseek } from "@ai-sdk/deepseek";
import { ToolLoopAgent, stepCountIs, tool } from "ai";
import { z } from "zod";

const model = deepseek(process.env.DEEPSEEK_MODEL || "deepseek-v4-flash");

const weatherConditions: Record<number, string> = {
  0: "晴朗",
  1: "大部晴朗",
  2: "局部多云",
  3: "阴天",
  45: "有雾",
  48: "雾凇",
  51: "小毛毛雨",
  53: "中等毛毛雨",
  55: "浓毛毛雨",
  61: "小雨",
  63: "中雨",
  65: "大雨",
  71: "小雪",
  73: "中雪",
  75: "大雪",
  80: "小阵雨",
  81: "中等阵雨",
  82: "强阵雨",
  95: "雷暴",
};

async function fetchWeather(city: string) {
  const geocodeUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
  geocodeUrl.searchParams.set("name", city);
  geocodeUrl.searchParams.set("count", "1");
  geocodeUrl.searchParams.set("language", "zh");
  geocodeUrl.searchParams.set("format", "json");

  const geocodeResponse = await fetch(geocodeUrl);

  if (!geocodeResponse.ok) {
    throw new Error("Unable to geocode the requested city.");
  }

  const geocode = (await geocodeResponse.json()) as {
    results?: Array<{
      name: string;
      country?: string;
      latitude: number;
      longitude: number;
      timezone?: string;
    }>;
  };
  const location = geocode.results?.[0];

  if (!location) {
    throw new Error(`No weather location found for "${city}".`);
  }

  const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
  forecastUrl.searchParams.set("latitude", String(location.latitude));
  forecastUrl.searchParams.set("longitude", String(location.longitude));
  forecastUrl.searchParams.set(
    "current",
    "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m"
  );
  forecastUrl.searchParams.set("timezone", location.timezone || "auto");

  const forecastResponse = await fetch(forecastUrl);

  if (!forecastResponse.ok) {
    throw new Error("Unable to fetch weather for the requested city.");
  }

  const forecast = (await forecastResponse.json()) as {
    current?: {
      time: string;
      temperature_2m: number;
      apparent_temperature: number;
      relative_humidity_2m: number;
      weather_code: number;
      wind_speed_10m: number;
    };
    current_units?: {
      apparent_temperature?: string;
      relative_humidity_2m?: string;
      temperature_2m?: string;
      wind_speed_10m?: string;
    };
    timezone?: string;
  };

  if (!forecast.current) {
    throw new Error("Weather response did not include current conditions.");
  }

  return {
    city: location.name,
    country: location.country || "",
    timezone: forecast.timezone || location.timezone || "",
    observedAt: forecast.current.time,
    temperature: forecast.current.temperature_2m,
    apparentTemperature: forecast.current.apparent_temperature,
    humidity: forecast.current.relative_humidity_2m,
    windSpeed: forecast.current.wind_speed_10m,
    weatherCode: forecast.current.weather_code,
    condition:
      weatherConditions[forecast.current.weather_code] ||
      `天气代码 ${forecast.current.weather_code}`,
    units: {
      apparentTemperature: forecast.current_units?.apparent_temperature || "°C",
      humidity: forecast.current_units?.relative_humidity_2m || "%",
      temperature: forecast.current_units?.temperature_2m || "°C",
      windSpeed: forecast.current_units?.wind_speed_10m || "km/h",
    },
  };
}

export const assistantAgent = new ToolLoopAgent({
  model,
  instructions: [
    "You are a practical, concise assistant embedded in a Next.js demo app.",
    "Answer in the user's language.",
    "Use tools when they can make the answer more accurate, especially for arithmetic, current time, and weather.",
    "After using a tool, explain the result naturally and cite the relevant tool output in prose.",
  ].join("\n"),
  stopWhen: stepCountIs(8),
  tools: {
    getCurrentTime: tool({
      description: "Get the current date and time for a requested IANA timezone.",
      inputSchema: z.object({
        timezone: z
          .string()
          .default("Asia/Shanghai")
          .describe("An IANA timezone such as Asia/Shanghai or America/New_York."),
      }),
      outputSchema: z.object({
        timezone: z.string(),
        iso: z.string(),
        readable: z.string(),
      }),
      execute: async ({ timezone }) => {
        const now = new Date();

        return {
          timezone,
          iso: now.toISOString(),
          readable: new Intl.DateTimeFormat("zh-CN", {
            dateStyle: "full",
            timeStyle: "long",
            timeZone: timezone,
          }).format(now),
        };
      },
    }),
    calculate: tool({
      description:
        "Evaluate a simple arithmetic expression containing numbers, parentheses, +, -, *, /, %, and decimals.",
      inputSchema: z.object({
        expression: z
          .string()
          .describe("A simple arithmetic expression, for example (42 + 8) / 5."),
      }),
      outputSchema: z.object({
        expression: z.string(),
        result: z.number(),
      }),
      execute: async ({ expression }) => {
        if (!/^[\d\s+\-*/().%]+$/.test(expression)) {
          throw new Error("Expression contains unsupported characters.");
        }

        const value = Function(`"use strict"; return (${expression});`)();

        if (typeof value !== "number" || !Number.isFinite(value)) {
          throw new Error("Expression did not evaluate to a finite number.");
        }

        return {
          expression,
          result: value,
        };
      },
    }),
    getWeather: tool({
      description:
        "Get current weather for a city using geocoding and live weather data.",
      inputSchema: z.object({
        city: z.string().describe("The city to look up, for example 上海 or New York."),
      }),
      outputSchema: z.object({
        city: z.string(),
        country: z.string(),
        timezone: z.string(),
        observedAt: z.string(),
        temperature: z.number(),
        apparentTemperature: z.number(),
        humidity: z.number(),
        windSpeed: z.number(),
        weatherCode: z.number(),
        condition: z.string(),
        units: z.object({
          apparentTemperature: z.string(),
          humidity: z.string(),
          temperature: z.string(),
          windSpeed: z.string(),
        }),
      }),
      execute: async ({ city }) => fetchWeather(city),
    }),
    inspectAgentCapabilities: tool({
      description: "List what this demo agent can do and how the UI displays agent internals.",
      inputSchema: z.object({}),
      outputSchema: z.object({
        capabilities: z.array(z.string()),
        ui: z.array(z.string()),
      }),
      execute: async () => ({
        capabilities: [
          "Stream answers to the user",
          "Loop over multiple tool calls before producing a final answer",
          "Use a calculator tool for arithmetic",
          "Use a timezone-aware clock tool for current time",
          "Use a weather tool for live city weather",
        ],
        ui: [
          "Assistant text renders as streaming markdown",
          "Reasoning parts render in a collapsible panel when the model emits them",
          "Tool calls render with collapsible parameters, status, and output",
        ],
      }),
    }),
  },
});
