import React, { useCallback, useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { publicApi } from "./shared/lib/api/clients";
import { DashboardShell } from "./shared/components/DashboardShell";
import type {
  AudioFileItem,
  StudioConfig,
  StudioMemory,
  StudioProject,
} from "./shared/types/studio";
import { OverviewPage } from "./features/overview";
import { VoiceStudioPage, listAudioFiles } from "./features/voice";
import { VideoStudioPage } from "./features/video";
import { ProjectsPage, listStudioProjects } from "./features/projects";
import { PublishPage } from "./features/publish";
import { MemoryPage, getStudioMemory } from "./features/memory";
import {
  AccountsPage,
  AIResearchPage,
  AnalyticsPage,
  AuditLogsPage,
  AutomationPage,
  CalendarPage,
} from "./features/hub";

export const App: React.FC = () => {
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
      onRefresh={() => void loadAll()}
      refreshing={refreshing}
      serverHealthy={healthy}
      projectCount={projects.length}
      audioCount={files.length}
      ruleCount={memory?.learnedRules.length ?? 0}
    >
      <Routes>
        <Route
          path="/"
          element={
            <OverviewPage
              config={config}
              projects={projects}
              files={files}
              memory={memory}
            />
          }
        />
        <Route
          path="/voice"
          element={
            <VoiceStudioPage
              config={config}
              files={files}
              onFilesChanged={refreshFiles}
            />
          }
        />
        <Route
          path="/video"
          element={
            <VideoStudioPage
              config={config}
              projects={projects}
              onJobDone={refreshProjects}
            />
          }
        />
        <Route path="/accounts" element={<AccountsPage />} />
        <Route path="/calendar" element={<CalendarPage projects={projects} />} />
        <Route path="/automation" element={<AutomationPage />} />
        <Route path="/research" element={<AIResearchPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/logs" element={<AuditLogsPage />} />
        <Route path="/projects" element={<ProjectsPage projects={projects} />} />
        <Route path="/projects/*" element={<ProjectsPage projects={projects} />} />
        <Route path="/publish" element={<PublishPage projects={projects} />} />
        <Route path="/facebook" element={<Navigate to="/publish?platform=facebook" replace />} />
        <Route path="/youtube" element={<Navigate to="/publish?platform=youtube" replace />} />
        <Route
          path="/memory"
          element={<MemoryPage memory={memory} onMemoryChanged={refreshMemory} />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </DashboardShell>
  );
};
