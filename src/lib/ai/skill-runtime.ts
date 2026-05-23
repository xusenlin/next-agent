import "server-only";

import { spawn } from "node:child_process";
import { constants, type Dirent } from "node:fs";
import { access, readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { tool } from "ai";
import { parse as parseYaml } from "yaml";
import { z } from "zod";

const SKILLS_ROOT = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  "skills"
);
const SKILL_FILE = "SKILL.md";
const MAX_RESOURCE_BYTES = 64 * 1024;
const MAX_STDIO_CHARS = 20 * 1024;
const SCRIPT_TIMEOUT_MS = 30_000;

type SkillMetadata = {
  description: string;
  directory: string;
  name: string;
};

type ParsedSkill = {
  body: string;
  description: string;
  name: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSkillFile(content: string): ParsedSkill {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);

  if (!match) {
    throw new Error("SKILL.md must start with YAML frontmatter.");
  }

  const frontmatter = parseYaml(match[1]) as unknown;

  if (!isRecord(frontmatter)) {
    throw new Error("SKILL.md frontmatter must be an object.");
  }

  const name = frontmatter.name;
  const description = frontmatter.description;

  if (typeof name !== "string" || typeof description !== "string") {
    throw new Error("SKILL.md frontmatter requires name and description.");
  }

  return {
    body: content.slice(match[0].length).trim(),
    description,
    name,
  };
}

function isSafeRelativePath(value: string) {
  return (
    value.length > 0 &&
    !path.isAbsolute(value) &&
    !value.split(/[\\/]/).includes("..")
  );
}

function resolveInside(base: string, requestedPath: string) {
  if (!isSafeRelativePath(requestedPath)) {
    throw new Error(`Path is not allowed: ${requestedPath}`);
  }

  const target = path.resolve(/*turbopackIgnore: true*/ base, requestedPath);
  const relative = path.relative(base, target);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`Path escapes allowed directory: ${requestedPath}`);
  }

  return target;
}

async function listFiles(directory: string, base = directory): Promise<string[]> {
  let entries: Dirent[];

  try {
    entries = await readdir(/*turbopackIgnore: true*/ directory, {
      withFileTypes: true,
    });
  } catch {
    return [];
  }

  const files = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(/*turbopackIgnore: true*/ directory, entry.name);

      if (entry.isDirectory()) {
        return listFiles(fullPath, base);
      }

      if (entry.isFile()) {
        return [path.relative(base, fullPath)];
      }

      return [];
    })
  );

  return files.flat().sort();
}

async function getSkillByName(name: string) {
  const skills = await discoverSkills();
  return skills.find((skill) => skill.name.toLowerCase() === name.toLowerCase());
}

async function getSkillResources(skillDirectory: string) {
  const scripts = await listFiles(
    path.join(/*turbopackIgnore: true*/ skillDirectory, "scripts")
  );
  const references = await listFiles(
    path.join(/*turbopackIgnore: true*/ skillDirectory, "references")
  );
  const assets = await listFiles(
    path.join(/*turbopackIgnore: true*/ skillDirectory, "assets")
  );

  return { assets, references, scripts };
}

export async function discoverSkills(): Promise<SkillMetadata[]> {
  let entries: Dirent[];

  try {
    entries = await readdir(/*turbopackIgnore: true*/ SKILLS_ROOT, {
      withFileTypes: true,
    });
  } catch {
    return [];
  }

  const seenNames = new Set<string>();
  const skills: SkillMetadata[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }

    const directory = path.join(/*turbopackIgnore: true*/ SKILLS_ROOT, entry.name);
    const skillPath = path.join(/*turbopackIgnore: true*/ directory, SKILL_FILE);

    try {
      const parsed = parseSkillFile(
        await readFile(/*turbopackIgnore: true*/ skillPath, "utf-8")
      );
      const normalizedName = parsed.name.toLowerCase();

      if (seenNames.has(normalizedName)) {
        console.warn(`Skipping duplicate skill name: ${parsed.name}`);
        continue;
      }

      seenNames.add(normalizedName);
      skills.push({
        description: parsed.description,
        directory,
        name: parsed.name,
      });
    } catch (error) {
      console.warn(`Skipping invalid skill at ${skillPath}:`, error);
    }
  }

  return skills.sort((a, b) => a.name.localeCompare(b.name));
}

export function buildSkillCatalogPrompt(skills: SkillMetadata[]) {
  if (skills.length === 0) {
    return [
      "## Agent Skills",
      "No disk skills are currently available.",
    ].join("\n");
  }

  return [
    "## Agent Skills",
    "Only the skill names and descriptions are loaded initially. When a request would benefit from specialized instructions, call `loadSkill` with the skill name before continuing.",
    "",
    ...skills.map((skill) => `- ${skill.name}: ${skill.description}`),
  ].join("\n");
}

export function createSkillRuntimeTools() {
  return {
    loadSkill: tool({
      description:
        "Load a disk Agent Skill by name to get its full instructions and bundled resource list.",
      inputSchema: z.object({
        name: z.string().describe("The skill name from the Agent Skills catalog."),
      }),
      outputSchema: z.object({
        directory: z.string(),
        instructions: z.string(),
        name: z.string(),
        resources: z.object({
          assets: z.array(z.string()),
          references: z.array(z.string()),
          scripts: z.array(z.string()),
        }),
      }),
      execute: async ({ name }) => {
        const skill = await getSkillByName(name);

        if (!skill) {
          throw new Error(`Skill not found: ${name}`);
        }

        const parsed = parseSkillFile(
          await readFile(
            /*turbopackIgnore: true*/ path.join(
              /*turbopackIgnore: true*/ skill.directory,
              SKILL_FILE
            ),
            "utf-8"
          )
        );

        return {
          directory: skill.directory,
          instructions: parsed.body,
          name: parsed.name,
          resources: await getSkillResources(skill.directory),
        };
      },
    }),
    readSkillResource: tool({
      description:
        "Read a text reference resource from a loaded skill, or return metadata for an asset resource.",
      inputSchema: z.object({
        skillName: z.string().describe("The skill name from the Agent Skills catalog."),
        type: z.enum(["references", "assets"]),
        path: z.string().describe("Path relative to the selected resource directory."),
      }),
      outputSchema: z.object({
        assetPath: z.string().optional(),
        content: z.string().optional(),
        path: z.string(),
        sizeBytes: z.number(),
        skillName: z.string(),
        type: z.enum(["references", "assets"]),
      }),
      execute: async ({ path: resourcePath, skillName, type }) => {
        const skill = await getSkillByName(skillName);

        if (!skill) {
          throw new Error(`Skill not found: ${skillName}`);
        }

        const resourceRoot = path.join(
          /*turbopackIgnore: true*/ skill.directory,
          type
        );
        const target = resolveInside(resourceRoot, resourcePath);
        const info = await stat(/*turbopackIgnore: true*/ target);

        if (!info.isFile()) {
          throw new Error(`Skill resource is not a file: ${resourcePath}`);
        }

        if (type === "assets") {
          return {
            assetPath: target,
            path: resourcePath,
            sizeBytes: info.size,
            skillName: skill.name,
            type,
          };
        }

        if (info.size > MAX_RESOURCE_BYTES) {
          throw new Error(
            `Skill reference is too large to read: ${resourcePath}`
          );
        }

        return {
          content: await readFile(/*turbopackIgnore: true*/ target, "utf-8"),
          path: resourcePath,
          sizeBytes: info.size,
          skillName: skill.name,
          type,
        };
      },
    }),
    runSkillScript: tool({
      description:
        "Run a script bundled with a loaded skill. The script path is relative to that skill's scripts directory.",
      inputSchema: z.object({
        skillName: z.string().describe("The skill name from the Agent Skills catalog."),
        script: z
          .string()
          .describe("Path relative to this skill's scripts directory."),
        args: z.array(z.string()).default([]),
      }),
      outputSchema: z.object({
        exitCode: z.number().nullable(),
        script: z.string(),
        skillName: z.string(),
        stderr: z.string(),
        stdout: z.string(),
        timedOut: z.boolean(),
      }),
      execute: async ({ args, script, skillName }) => {
        const skill = await getSkillByName(skillName);

        if (!skill) {
          throw new Error(`Skill not found: ${skillName}`);
        }

        const scriptsRoot = path.join(
          /*turbopackIgnore: true*/ skill.directory,
          "scripts"
        );
        const scriptPath = resolveInside(scriptsRoot, script);
        const info = await stat(/*turbopackIgnore: true*/ scriptPath).catch(
          () => null
        );

        if (!info?.isFile()) {
          throw new Error(`Script not found: ${script}`);
        }

        const extension = path.extname(scriptPath);
        let command = scriptPath;
        let commandArgs = args;

        if (extension === ".py") {
          command = "python3";
          commandArgs = [scriptPath, ...args];
        } else if (extension === ".js" || extension === ".mjs") {
          command = process.execPath;
          commandArgs = [scriptPath, ...args];
        } else {
          await access(
            /*turbopackIgnore: true*/ scriptPath,
            constants.X_OK
          ).catch(() => {
            throw new Error(`Script is not executable: ${script}`);
          });
        }

        return new Promise<{
          exitCode: number | null;
          script: string;
          skillName: string;
          stderr: string;
          stdout: string;
          timedOut: boolean;
        }>((resolve, reject) => {
          let stdout = "";
          let stderr = "";
          let timedOut = false;

          const child = spawn(command, commandArgs, {
            cwd: skill.directory,
            env: {
              HOME: process.env.HOME,
              NODE_ENV: process.env.NODE_ENV,
              PATH: process.env.PATH,
              TMPDIR: process.env.TMPDIR,
            },
            shell: false,
          });

          const timer = setTimeout(() => {
            timedOut = true;
            child.kill("SIGTERM");
          }, SCRIPT_TIMEOUT_MS);

          child.stdout.on("data", (chunk: Buffer) => {
            stdout = (stdout + chunk.toString()).slice(-MAX_STDIO_CHARS);
          });

          child.stderr.on("data", (chunk: Buffer) => {
            stderr = (stderr + chunk.toString()).slice(-MAX_STDIO_CHARS);
          });

          child.on("error", (error) => {
            clearTimeout(timer);
            reject(error);
          });

          child.on("close", (exitCode) => {
            clearTimeout(timer);
            resolve({
              exitCode,
              script,
              skillName: skill.name,
              stderr,
              stdout,
              timedOut,
            });
          });
        });
      },
    }),
  };
}
