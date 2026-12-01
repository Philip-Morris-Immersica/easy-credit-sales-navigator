import { getAdminApiUser } from "@/lib/auth-helpers";
import db from "@/db";
import { bots, auditLog } from "@/db/schema";
import { eq } from "drizzle-orm";
import { snapshotBot } from "@/lib/bot-versions";
import { isApprovedModel } from "@/lib/model-choice";

/**
 * Избор на езиков модел от администратор (admin или it).
 * Body: { simulation?: string, analysis?: string, consultant?: string }
 *  - simulation → `model` на всички симулационни ботове (AI клиентите);
 *  - analysis   → `analysisModel` на същите ботове;
 *  - consultant → `model` на бота „consultant“ (Роби).
 * Липсващо поле = не се променя. Всяка стойност трябва да е в APPROVED_MODELS.
 * Пипат се САМО model / analysisModel (не и промптове, температура, токени, enabled).
 */
export async function POST(req: Request) {
  const user = await getAdminApiUser();
  if (!user) {
    return Response.json({ error: "Admin access required" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Невалидна заявка." }, { status: 400 });
  }

  const simulation = body.simulation ?? null;
  const analysis = body.analysis ?? null;
  const consultant = body.consultant ?? null;

  for (const [name, value] of Object.entries({ simulation, analysis, consultant })) {
    if (value !== null && !isApprovedModel(value)) {
      return Response.json(
        { error: `Моделът за „${name}“ не е в списъка с одобрени модели.` },
        { status: 400 }
      );
    }
  }
  if (simulation === null && analysis === null && consultant === null) {
    return Response.json({ error: "Не е избран модел." }, { status: 400 });
  }

  const all = await db.select().from(bots);
  const simulations = all.filter((b) => b.kind === "simulation");
  const robi = all.find((b) => b.kind === "consultant" && b.key === "consultant");

  if (consultant !== null && !robi) {
    return Response.json({ error: "Ботът „Роби“ не е намерен." }, { status: 404 });
  }

  let botsChanged = 0;

  for (const bot of simulations) {
    const set: { model?: string; analysisModel?: string } = {};
    if (simulation !== null && bot.model !== simulation) set.model = simulation as string;
    if (analysis !== null && bot.analysisModel !== analysis) set.analysisModel = analysis as string;
    if (Object.keys(set).length === 0) continue;

    // Пазим текущото състояние ПРЕДИ промяната (история на версиите).
    await snapshotBot(bot, user.id, "model-choice");
    await db
      .update(bots)
      .set({ ...set, updatedAt: new Date() })
      .where(eq(bots.key, bot.key));
    botsChanged++;
  }

  if (robi && consultant !== null && robi.model !== consultant) {
    await snapshotBot(robi, user.id, "model-choice");
    await db
      .update(bots)
      .set({ model: consultant as string, updatedAt: new Date() })
      .where(eq(bots.key, robi.key));
    botsChanged++;
  }

  await db.insert(auditLog).values({
    actorId: user.id,
    action: "bot.model.set",
    target: "models",
    meta: { simulation, analysis, consultant, botsChanged },
  });

  return Response.json({ success: true, botsChanged });
}
