import { AgentRunContext, AgentRunResult, AssetType, ASSET_TYPES, createManifest, Err } from "@agentos/core";
import { Catalog } from "@agentos/registry";

export async function registerAsset(ctx: AgentRunContext): Promise<AgentRunResult> {
  const type = String(ctx.inputs.type ?? "");
  const name = String(ctx.inputs.name ?? "");
  const registryDir = String(ctx.inputs.registryDir ?? ctx.env.AGENTOS_REGISTRY_DIR ?? "");

  if (!registryDir) return { status: "error", outputs: {}, errors: ["input 'registryDir' (or AGENTOS_REGISTRY_DIR) required"] };
  if (!(ASSET_TYPES as readonly string[]).includes(type)) {
    return { status: "error", outputs: {}, errors: [`type must be one of: ${ASSET_TYPES.join(", ")}`] };
  }
  if (!name) return { status: "error", outputs: {}, errors: ["input 'name' required"] };

  try {
    const catalog = Catalog.filesystem(registryDir);
    const manifest = createManifest({
      type: type as AssetType,
      name,
      version: ctx.inputs.version !== undefined ? String(ctx.inputs.version) : undefined,
      description: ctx.inputs.description !== undefined ? String(ctx.inputs.description) : undefined,
      entry: ctx.inputs.entry !== undefined ? String(ctx.inputs.entry) : undefined,
      author: ctx.inputs.author !== undefined ? String(ctx.inputs.author) : undefined,
      by: ctx.inputs.by !== undefined ? String(ctx.inputs.by) : "agentos.register-asset",
    });
    await catalog.register(manifest);
    return {
      status: "ok",
      outputs: { id: manifest.id, version: manifest.version, status: manifest.status, type: manifest.type },
    };
  } catch (error) {
    if (error instanceof Error && typeof (error as { code?: unknown }).code === "string") {
      return { status: "error", outputs: {}, errors: [error.message] };
    }
    throw Err.agentFailed(`register-asset failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}
