import { publicApi } from "../../../shared/lib/api/clients";
import type { StudioProject } from "../../../shared/types/studio";

export type ProjectMediaKind =
  | "video"
  | "thumbnail"
  | "storyboard"
  | "captions"
  | "post";

export interface OpenFolderResult {
  ok: boolean;
  folderPath?: string;
  openCommand?: string;
  error?: string;
}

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
  kind: "storyboard" | "captions" | "post"
): Promise<string> {
  const res = await publicApi.get<string>(
    `/projects/media/${kind}/${encodeSlugPath(slug)}`,
    { responseType: "text", transformResponse: [(data: string) => data] }
  );
  return res.data;
}

export async function openProjectFolder(slug: string): Promise<OpenFolderResult> {
  try {
    const res = await publicApi.post<OpenFolderResult>(
      `/projects/open-folder/${encodeSlugPath(slug)}`
    );
    return res.data;
  } catch (err: unknown) {
    if (typeof err === "object" && err !== null && "response" in err) {
      const resp = (err as { response?: { data?: OpenFolderResult } }).response;
      if (resp?.data) {
        return {
          ok: false,
          error: resp.data.error ?? "Unable to open folder.",
          openCommand: resp.data.openCommand,
          folderPath: resp.data.folderPath,
        };
      }
    }
    if (err instanceof Error) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: "Unable to open folder." };
  }
}
