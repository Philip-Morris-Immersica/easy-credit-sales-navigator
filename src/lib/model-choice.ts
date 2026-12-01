import db from "@/db";
import { bots } from "@/db/schema";

/**
 * Езиковите модели, между които администраторът (роля `admin` или `it`) може да
 * избира от страница „Езиков модел“. Редът е редът в падащите менюта.
 *
 * ВАЖНО: Immersica добавя модел тук САМО след като го е тествала със
 * сценариите за обучение (поведение на AI клиентите, формат на анализа, цена).
 * Сървърът отхвърля всяка стойност извън този списък (`isApprovedModel`).
 * Параметрите на повикването за всеки модел (temperature / reasoning) се
 * решават автоматично в `lib/model-params.ts`.
 */
export interface ApprovedModel {
  id: string;
  label: string;
  note?: string;
}

export const APPROVED_MODELS: readonly ApprovedModel[] = [
  {
    id: "gpt-4.1",
    label: "GPT-4.1",
    note: "текущ; доставчикът го спира на 14.01.2027",
  },
  { id: "gpt-6-sol", label: "GPT-6 Sol" },
  { id: "gpt-5.4-mini", label: "GPT-5.4 mini" },
  { id: "gpt-5.4", label: "GPT-5.4" },
];

export function isApprovedModel(id: unknown): id is string {
  return typeof id === "string" && APPROVED_MODELS.some((m) => m.id === id);
}

/** Модел за анализа, когато ботът няма зададен `analysisModel` (виж lib/analysis.ts). */
export const DEFAULT_ANALYSIS_MODEL = "gpt-4.1-mini";

/**
 * Текуща стойност на група: един модел, или `mixed` — ботовете в групата имат
 * различни модели (тогава `models` ги изброява), или `none` — няма такива ботове.
 */
export type GroupChoice =
  | { state: "single"; model: string }
  | { state: "mixed"; models: string[] }
  | { state: "none" };

export interface CurrentModelChoice {
  simulation: GroupChoice;
  analysis: GroupChoice;
  consultant: GroupChoice;
}

function summarize(models: string[]): GroupChoice {
  const unique = [...new Set(models)];
  if (unique.length === 0) return { state: "none" };
  if (unique.length === 1) return { state: "single", model: unique[0] };
  return { state: "mixed", models: unique };
}

/**
 * Чете текущия избор от ботовете:
 *  - „AI клиенти“  = `model` на всички включени симулационни ботове;
 *  - „Анализ“      = `analysisModel` (или DEFAULT_ANALYSIS_MODEL) на същите ботове;
 *  - „Роби“        = `model` на бота `consultant`.
 */
export async function getCurrentModelChoice(): Promise<CurrentModelChoice> {
  const all = await db
    .select({
      key: bots.key,
      kind: bots.kind,
      enabled: bots.enabled,
      model: bots.model,
      analysisModel: bots.analysisModel,
    })
    .from(bots);

  const sims = all.filter((b) => b.kind === "simulation" && b.enabled);
  const consultant = all.filter((b) => b.kind === "consultant" && b.key === "consultant");

  return {
    simulation: summarize(sims.map((b) => b.model)),
    analysis: summarize(sims.map((b) => b.analysisModel ?? DEFAULT_ANALYSIS_MODEL)),
    consultant: summarize(consultant.map((b) => b.model)),
  };
}
