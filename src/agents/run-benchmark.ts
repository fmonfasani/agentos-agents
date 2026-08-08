import { readFile } from "node:fs/promises";
import path from "node:path";
import { AgentRunContext, AgentRunResult, DeterministicAgent, Err, determinismReport, fingerprint } from "@agentos/core";
import { AGENTS } from "../registry.js";

export interface BenchmarkCase {
  id: string;
  inputs: Record<string, unknown>;
  expectedOutputs?: Record<string, unknown>;
  runs?: number;
}

export interface BenchmarkSuite {
  schemaVersion: string;
  id: string;
  target: string;
  cases: BenchmarkCase[];
  runs?: number;
}

export async function runBenchmark(ctx: AgentRunContext): Promise<AgentRunResult> {
  const file = String(ctx.inputs.benchmarkFile ?? "");
  if (!file) return { status: "error", outputs: {}, errors: ["input 'benchmarkFile' required"] };

  let suite: BenchmarkSuite;
  try {
    const raw = await readFile(path.resolve(ctx.workspace, file), "utf8");
    suite = JSON.parse(raw) as BenchmarkSuite;
  } catch (error) {
    return { status: "error", outputs: {}, errors: [`cannot load benchmark '${file}': ${error instanceof Error ? error.message : String(error)}`] };
  }

  const target: DeterministicAgent | null =
    AGENTS[suite.target] ??
    (await importFromWorkspace(ctx, suite.target)) ??
    (ctx.inputs.resolveTarget ? ((ctx.inputs.resolveTarget as unknown) as DeterministicAgent | null) : null);

  if (!target) {
    return { status: "error", outputs: {}, errors: [`benchmark target not resolvable: ${suite.target}`] };
  }

  const caseResults: Array<Record<string, unknown>> = [];
  let allDeterministic = true;

  for (const c of suite.cases) {
    const runs = c.runs ?? suite.runs ?? 3;
    const samples: Record<string, unknown>[] = [];
    const report = await determinismReport(async () => {
      const runDir = path.join("bench-out", suite.id, c.id);
      const result = await target({
        inputs: { ...c.inputs, out: path.join(runDir, "run") },
        workspace: ctx.workspace,
        env: ctx.env,
        logger: ctx.logger,
      });
      const outputs = result.status === "ok" ? result.outputs : { error: result.errors ?? "agent failed" };
      samples.push(outputs);
      return outputs;
    }, runs);

    let expectedOk = true;
    if (c.expectedOutputs) {
      const sample = samples[0];
      if (!sample) {
        expectedOk = false;
      } else {
        for (const [k, v] of Object.entries(c.expectedOutputs)) {
          if (sample[k] !== v) {
            expectedOk = false;
            break;
          }
        }
      }
    }

    const caseFp = fingerprint({ id: c.id, outputs: report.fingerprints[0] });
    caseResults.push({
      id: c.id,
      runs,
      identical: report.identical,
      fingerprint: caseFp,
      expectedOk,
    });
    if (!report.identical || !expectedOk) allDeterministic = false;
  }

  return {
    status: allDeterministic ? "ok" : "error",
    outputs: {
      benchmarkId: suite.id,
      target: suite.target,
      ok: allDeterministic,
      determinismPassed: allDeterministic,
      cases: caseResults,
      finalFingerprint: fingerprint({ suite: suite.id, cases: caseResults }),
    },
  };
}

async function importFromWorkspace(ctx: AgentRunContext, ref: string): Promise<DeterministicAgent | null> {
  try {
    const mod = await import(path.resolve(ctx.workspace, ref));
    const fn = (mod as { default?: DeterministicAgent }).default ?? (mod as { run?: DeterministicAgent }).run;
    return typeof fn === "function" ? fn : null;
  } catch {
    return null;
  }
}
