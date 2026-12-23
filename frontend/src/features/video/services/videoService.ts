import { publicApi } from "../../../shared/lib/api/clients";
import type { VideoJob } from "../../../shared/types/studio";

export interface StartVideoPayload {
  voiceStyle: string;
  topic: string;
  script: string;
  sourceBaseName: string;
  format: "9:16" | "16:9";
  duration: string;
  visualStyle: string;
  theme: string;
  voice: string;
  model: string;
  agent: string;
  projectName: string;
}

export async function startVideoJob(payload: StartVideoPayload): Promise<VideoJob> {
  const res = await publicApi.post<{ ok: boolean; job: VideoJob }>("/video/generate", payload);
  return res.data.job;
}

export async function getVideoJob(id: string): Promise<VideoJob> {
  const res = await publicApi.get<{ ok: boolean; job: VideoJob }>(
    `/video/jobs/${encodeURIComponent(id)}`
  );
  return res.data.job;
}

export async function cancelVideoJob(id: string): Promise<void> {
  await publicApi.post(`/video/jobs/${encodeURIComponent(id)}/cancel`);
}
