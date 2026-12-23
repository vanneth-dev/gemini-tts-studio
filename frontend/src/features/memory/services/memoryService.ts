import { publicApi } from "../../../shared/lib/api/clients";
import type { StudioMemory } from "../../../shared/types/studio";

export async function getStudioMemory(): Promise<StudioMemory> {
  const res = await publicApi.get<StudioMemory>("/memory");
  return res.data;
}

export async function setAutoApply(enabled: boolean): Promise<void> {
  await publicApi.post("/memory/auto-apply", { autoApply: enabled });
}

export async function upsertMemoryRule(payload: {
  id?: string;
  category: string;
  rule: string;
  enabled: boolean;
}): Promise<void> {
  await publicApi.post("/memory/rules", payload);
}

export async function deleteMemoryRule(id: string): Promise<void> {
  await publicApi.delete(`/memory/rules/${encodeURIComponent(id)}`);
}
