import { invoke } from "@tauri-apps/api/core";
import type {
  AnalyticsSnapshot,
  Curriculum,
  DailyChallengeResponse,
  ExerciseStat,
  PackStatusResponse,
  PackUpdateResponse,
  ReviewResponse,
  StrokeResult,
  UserProgress,
  UserSettings,
} from "./types";

export const api = {
  getCurriculum: () => invoke<Curriculum>("get_curriculum"),
  reloadCurriculum: () => invoke<Curriculum>("reload_curriculum"),
  getPackStatus: () => invoke<PackStatusResponse>("get_pack_status"),
  installContentPack: (payload: {
    id: string;
    version: string;
    filename: string;
    rawJson: string;
    expectedSha256?: string;
  }) =>
    invoke<PackUpdateResponse>("install_content_pack", {
      id: payload.id,
      version: payload.version,
      filename: payload.filename,
      rawJson: payload.rawJson,
      expectedSha256: payload.expectedSha256 ?? null,
    }),
  removeContentPack: (id: string) =>
    invoke<PackUpdateResponse>("remove_content_pack", { id }),
  getProgress: () => invoke<UserProgress>("get_progress"),
  getDailyChallenge: () => invoke<DailyChallengeResponse>("get_daily_challenge"),
  submitReview: (id: string, quality: number) =>
    invoke<ReviewResponse>("submit_review", { id, quality }),
  completeLesson: (unitId: number, score: number) =>
    invoke<UserProgress>("complete_lesson", { unitId, score }),
  completeSublesson: (lessonId: string, unitId: number, score: number) =>
    invoke<UserProgress>("complete_sublesson", { lessonId, unitId, score }),
  completeDailyChallenge: (score: number) =>
    invoke<UserProgress>("complete_daily_challenge", { score }),
  checkStroke: (hanzi: string, strokeIndex: number, points: [number, number][]) =>
    invoke<StrokeResult>("check_stroke", { hanzi, strokeIndex, points }),
  updateDailyGoal: (goalXp: number) =>
    invoke<UserProgress>("update_daily_goal", { goalXp }),
  resetProgress: () => invoke<UserProgress>("reset_progress"),
  synthesizeTts: (text: string) =>
    invoke<number[] | null>("synthesize_tts", { text }),
  getSettings: () => invoke<UserSettings>("get_settings"),
  updateSettings: (settings: UserSettings) =>
    invoke<UserSettings>("update_settings", { settings }),
  getAnalytics: () => invoke<AnalyticsSnapshot>("get_analytics"),
  recordStudySession: (payload: {
    mode: string;
    unitId?: number;
    durationSecs: number;
    itemsSeen: number;
    correctCount: number;
    totalCount: number;
    exerciseBreakdown?: ExerciseStat[];
  }) =>
    invoke<AnalyticsSnapshot>("record_study_session", {
      mode: payload.mode,
      unitId: payload.unitId ?? null,
      durationSecs: payload.durationSecs,
      itemsSeen: payload.itemsSeen,
      correctCount: payload.correctCount,
      totalCount: payload.totalCount,
      exerciseBreakdown: payload.exerciseBreakdown ?? null,
    }),
};
