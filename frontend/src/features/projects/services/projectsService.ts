import { publicApi } from "../../../shared/lib/api/clients";
import type { StudioProject } from "../../../shared/types/studio";

export async function listStudioProjects(): Promise<StudioProject[]> {
  const res = await publicApi.get<{ projects: StudioProject[] }>("/projects");
  return res.data.projects ?? [];
}

export async function fetchProjectTextAsset(
  slug: string,
  kind: "storyboard" | "captions"
): Promise<string> {
  const res = await publicApi.get<string>(
    `/projects/${encodeURIComponent(slug)}/media/${kind}`,
    { responseType: "text", transformResponse: [(data: string) => data] }
  );
  return res.data;
}
