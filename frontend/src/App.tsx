import React, { useCallback, useEffect, useState } from "react";
import { publicApi } from "./shared/lib/api/clients";
import { DashboardShell } from "./shared/components/DashboardShell";
import type {
  AudioFileItem,
  DashboardSection,
  StudioConfig,
  StudioMemory,
  StudioProject,
} from "./shared/types/studio";
import { OverviewPage } from "./features/overview";
import { VoiceStudioPage, listAudioFiles } from "./features/voice";
import { VideoStudioPage } from "./features/video";
import { ProjectsPage, listStudioProjects } from "./features/projects";
import { MemoryPage, getStudioMemory } from "./features/memory";

export const App: React.FC = () => {
  const [section, setSection] = useState<DashboardSection>("overview");
  const [config, setConfig] = useState<StudioConfig | null>(null);
  const [files, setFiles] = useState<AudioFileItem[]>([]);
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [memory, setMemory] = useState<StudioMemory | null>(null);
  const [healthy, setHealthy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const [cfgRes, fileList, projectList, memData] = await Promise.all([
        publicApi.get<StudioConfig>("/config"),
        listAudioFiles(),
        listStudioProjects().catch(() => [] as StudioProject[]),
        getStudioMemory().catch(() => null),
      ]);
      setConfig(cfgRes.data);
      setFiles(fileList);
      setProjects(projectList);
      setMemory(memData);
      setHealthy(true);
    } catch {
      setHealthy(false);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const refreshFiles = useCallback(async () => {
    const next = await listAudioFiles();
    setFiles(next);
  }, []);

  const refreshProjects = useCallback(async () => {
    const next = await listStudioProjects();
    setProjects(next);
  }, []);

  const refreshMemory = useCallback(async () => {
    const next = await getStudioMemory();
    setMemory(next);
  }, []);

  return (
    <DashboardShell
      active={section}
      onSelect={setSection}
      onRefresh={() => void loadAll()}
      refreshing={refreshing}
      serverHealthy={healthy}
      projectCount={projects.length}
      audioCount={files.length}
      ruleCount={memory?.learnedRules.length ?? 0}
    >
      {section === "overview" && (
        <OverviewPage
          config={config}
          projects={projects}
          files={files}
          memory={memory}
          onNavigate={setSection}
        />
      )}
      {section === "voice" && (
        <VoiceStudioPage
          config={config}
          files={files}
          onFilesChanged={refreshFiles}
        />
      )}
      {section === "video" && (
        <VideoStudioPage config={config} onJobDone={refreshProjects} />
      )}
      {section === "projects" && <ProjectsPage projects={projects} />}
      {section === "memory" && (
        <MemoryPage memory={memory} onMemoryChanged={refreshMemory} />
      )}
    </DashboardShell>
  );
};
