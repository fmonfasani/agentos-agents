import { DeterministicAgent } from "@agentos/core";
import { scaffoldProject } from "./agents/scaffold-project.js";
import { registerAsset } from "./agents/register-asset.js";
import { runBenchmark } from "./agents/run-benchmark.js";
import { generateDocs } from "./agents/generate-docs.js";

export const AGENTS: Record<string, DeterministicAgent> = {
  "agentos.agents.scaffold-project": scaffoldProject,
  "agentos.agents.register-asset": registerAsset,
  "agentos.agents.run-benchmark": runBenchmark,
  "agentos.agents.generate-docs": generateDocs,
};

export async function resolveAgent(id: string): Promise<DeterministicAgent | null> {
  return AGENTS[id] ?? null;
}
