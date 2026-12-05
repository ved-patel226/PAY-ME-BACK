import { readFileSync } from "node:fs";

/** Prompts live in services/agent/PROMPT.md (one `## name` section each). Nothing else in the code should hold prompt text. */
const sections = new Map<string, string>();
let name: string | null = null;
for (const line of readFileSync(new URL("../PROMPT.md", import.meta.url), "utf8").split("\n")) {
  const h = /^## (\w+)\s*$/.exec(line);
  if (h) { name = h[1]; sections.set(name, ""); } else if (name) sections.set(name, sections.get(name)! + line + "\n");
}

export function prompt(section: string, vars: Record<string, string | number> = {}): string {
  const raw = sections.get(section)?.trim();
  if (raw === undefined) throw new Error(`PROMPT.md has no "## ${section}" section`);
  const fill = (s: string): string => s.replace(/\{\{(\w+)\}\}/g, (_, k) => (k === "style" ? fill(prompt("style")) : String(vars[k] ?? "")));
  return fill(raw);
}
