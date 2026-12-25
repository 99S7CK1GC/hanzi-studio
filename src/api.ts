import { invoke } from "@tauri-apps/api/core";
import type {
  Curriculum,
  DailyChallengeResponse,
  PackStatusResponse,
  PackUpdateResponse,
  ReviewResponse,
  StrokeResult,
  UserProgress,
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
  completeDailyChallenge: (score: number) =>
    invoke<UserProgress>("complete_daily_challenge", { score }),
  checkStroke: (hanzi: string, strokeIndex: number, points: [number, number][]) =>
    invoke<StrokeResult>("check_stroke", { hanzi, strokeIndex, points }),
  updateDailyGoal: (goalXp: number) =>
    invoke<UserProgress>("update_daily_goal", { goalXp }),
  resetProgress: () => invoke<UserProgress>("reset_progress"),
  synthesizeTts: (text: string) =>
    invoke<number[] | null>("synthesize_tts", { text }),
};
