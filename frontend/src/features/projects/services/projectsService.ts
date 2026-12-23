import { publicApi } from "../../../shared/lib/api/clients";
import type { StudioProject } from "../../../shared/types/studio";

export type ProjectMediaKind = "video" | "thumbnail" | "storyboard" | "captions";

function encodeSlugPath(slug: string): string {
  return slug.split("/").map(encodeURIComponent).join("/");
}

export function projectMediaUrl(slug: string, kind: ProjectMediaKind): string {
  return `/api/projects/media/${kind}/${encodeSlugPath(slug)}`;
}

export async function listStudioProjects(): Promise<StudioProject[]> {
  const res = await publicApi.get<{ projects: StudioProject[] }>("/projects");
  return res.data.projects ?? [];
}

export async function fetchProjectTextAsset(
  slug: string,
  kind: "storyboard" | "captions"
): Promise<string> {
  const res = await publicApi.get<string>(
    `/projects/media/${kind}/${encodeSlugPath(slug)}`,
    { responseType: "text", transformResponse: [(data: string) => data] }
  );
  return res.data;
}
