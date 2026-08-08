import path from "node:path";
import { AgentRunContext, AgentRunResult, Err } from "@agentos/core";
import { scaffold } from "@agentos/templates";

export async function scaffoldProject(ctx: AgentRunContext): Promise<AgentRunResult> {
  const template = String(ctx.inputs.template ?? "");
  const name = String(ctx.inputs.name ?? "");
  if (!template) return { status: "error", outputs: {}, errors: ["input 'template' required"] };
  if (!name) return { status: "error", outputs: {}, errors: ["input 'name' required"] };

  const outRel = ctx.inputs.out !== undefined ? String(ctx.inputs.out) : name;
  const outDir = path.resolve(ctx.workspace, outRel);

  try {
    const { files, template: manifest } = await scaffold({
      template,
      name,
      outDir,
      variables: (ctx.inputs.variables as Record<string, string> | undefined) ?? {},
    });
    return {
      status: "ok",
      outputs: { template: manifest.name, name, out: outRel, files },
      artifacts: files,
      changedFiles: files,
    };
  } catch (error) {
    throw Err.agentFailed(`scaffold-project failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}
