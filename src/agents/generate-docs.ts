import { AgentRunContext, AgentRunResult, AssetManifest, Err } from "@agentos/core";
import { Catalog } from "@agentos/registry";

export async function generateDocs(ctx: AgentRunContext): Promise<AgentRunResult> {
  let manifest: AssetManifest | null = null;

  if (ctx.inputs.manifest && typeof ctx.inputs.manifest === "object") {
    manifest = ctx.inputs.manifest as AssetManifest;
  } else if (ctx.inputs.id && ctx.inputs.registryDir) {
    const catalog = Catalog.filesystem(String(ctx.inputs.registryDir));
    manifest = await catalog.get(String(ctx.inputs.id)).catch(() => null);
  }

  if (!manifest) {
    return { status: "error", outputs: {}, errors: ["provide 'manifest' object or 'id'+'registryDir'"] };
  }

  const doc = renderAssetDoc(manifest);
  return {
    status: "ok",
    outputs: { id: manifest.id, doc, lines: doc.split("\n").length },
  };
}

export function renderAssetDoc(m: AssetManifest): string {
  const lines: string[] = [
    `# ${m.id}`,
    "",
    `> Status: **${m.status}** · Version: **${m.version}** · Type: \`${m.type}\``,
    "",
    m.description ?? "",
    "",
    "## Uso",
    "",
    "```bash",
    `agentos asset show ${m.id} --version ${m.version}`,
    "```",
    "",
    "## Métricas",
    "",
    `- Horas ahorradas por uso: ${m.metrics?.hoursSavedPerUse ?? 0}`,
    `- Reusos: ${m.metrics?.reuseCount ?? 0}`,
    "",
    "## Ciclo de vida",
    "",
  ];

  for (const h of m.history) {
    lines.push(`- \`${h.from ?? "∅"}\` → \`${h.to}\` (${h.at}) por \`${h.by}\`: ${h.reason || "—"}`);
  }

  if (m.dependencies && m.dependencies.length > 0) {
    lines.push("", "## Dependencias", "", ...m.dependencies.map((d) => `- \`${d}\``));
  }

  if (m.testReport) {
    lines.push("", "## Reporte de tests", "", `- Pass: ${m.testReport.pass} · Runs: ${m.testReport.runs ?? "—"} · At: ${m.testReport.at}`);
  }

  return lines.join("\n");
}
