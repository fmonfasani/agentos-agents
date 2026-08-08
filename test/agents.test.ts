import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { DeterministicAgent, AgentRunContext } from "@agentos/core";
import { AGENTS, scaffoldProject, runBenchmark, generateDocs, registerAsset } from "@agentos/agents";

function ctx(workspace: string, inputs: Record<string, unknown>): AgentRunContext {
  return { inputs, workspace, env: {}, logger: { info: () => undefined, warn: () => undefined, error: () => undefined } };
}

describe("scaffold-project agent", () => {
  it("scaffolds a ts-lib project deterministically", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "agentos-agents-"));
    const result = await scaffoldProject(ctx(dir, { template: "ts-lib", name: "demo-lib", out: "demo" }));

    expect(result.status).toBe("ok");
    expect(result.outputs.template).toBe("ts-lib");
    expect(result.outputs.files).toContain("package.json");
    expect(result.outputs.files).toContain("src/index.ts");

    const pkg = JSON.parse(await readFile(path.join(dir, "demo", "package.json"), "utf8"));
    expect(pkg.name).toBe("demo-lib");
  });

  it("errors on missing inputs", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "agentos-agents-"));
    expect((await scaffoldProject(ctx(dir, {}))).status).toBe("error");
  });
});

describe("register-asset agent", () => {
  it("registers a new asset and refuses duplicates", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "agentos-agents-"));
    const reg = mkdtempSync(path.join(tmpdir(), "agentos-reg-"));
    const first = await registerAsset(ctx(dir, { registryDir: reg, type: "agent", name: "demo-agent" }));
    expect(first.status).toBe("ok");
    expect(first.outputs.id).toBe("agentos.agents.demo-agent");

    const dup = await registerAsset(ctx(dir, { registryDir: reg, type: "agent", name: "demo-agent" }));
    expect(dup.status).toBe("error");
  });
});

describe("run-benchmark agent", () => {
  it("reports determinism for scaffold-project", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "agentos-agents-"));
    const benchFile = path.join(dir, "bench.json");
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      benchFile,
      JSON.stringify({
        schemaVersion: "1.0",
        id: "bench.determinism",
        target: "agentos.agents.scaffold-project",
        cases: [
          {
            id: "scaffold",
            inputs: { template: "ts-lib", name: "demo" },
            expectedOutputs: { template: "ts-lib" },
            runs: 2,
          },
        ],
      }),
    );
    const result = await runBenchmark(ctx(dir, { benchmarkFile: "bench.json" }));
    expect(result.status).toBe("ok");
    const cases = result.outputs.cases as Array<Record<string, unknown>>;
    expect(cases[0]?.identical).toBe(true);
    expect(cases[0]?.expectedOk).toBe(true);
  });
});

describe("generate-docs agent", () => {
  it("renders markdown from a manifest", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "agentos-agents-"));
    const result = await generateDocs(
      ctx(dir, {
        manifest: {
          schemaVersion: "1.0",
          id: "agentos.agents.demo",
          type: "agent",
          name: "demo",
          version: "1.0.0",
          status: "CERTIFIED",
          description: "Demo agent",
          createdAt: "2026-08-08T00:00:00.000Z",
          updatedAt: "2026-08-08T00:00:00.000Z",
          history: [{ from: null, to: "IDEA", at: "2026-08-08T00:00:00.000Z", by: "system", reason: "created" }],
        },
      }),
    );
    expect(result.status).toBe("ok");
    expect(String(result.outputs.doc)).toContain("# agentos.agents.demo");
    expect(String(result.outputs.doc)).toContain("CERTIFIED");
  });
});
