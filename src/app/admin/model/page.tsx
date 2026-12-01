import { requireAdmin } from "@/lib/auth-helpers";
import db from "@/db";
import { modelPricing } from "@/db/schema";
import { APPROVED_MODELS, getCurrentModelChoice } from "@/lib/model-choice";
import { ModelChoiceForm } from "@/components/admin/ModelChoiceForm";

export default async function AdminModelPage() {
  await requireAdmin();

  const [choice, pricingRows] = await Promise.all([
    getCurrentModelChoice(),
    db.select().from(modelPricing),
  ]);

  // Цените в таблицата са за 1000 токена; показваме ги за 1 милион (само за четене).
  const pricing: Record<string, { input: number; output: number }> = {};
  for (const p of pricingRows) {
    pricing[p.model] = { input: p.inputPer1k * 1000, output: p.outputPer1k * 1000 };
  }

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1 className="t-heading font-bold">Езиков модел</h1>
        <p className="t-body text-muted-foreground">
          Изберете кой езиков модел на OpenAI да използва навигаторът
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-border p-6 space-y-3 t-body">
        <h2 className="t-subheading font-semibold">Какво се настройва</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <span className="font-medium">AI клиенти (симулации)</span> — моделът, който играе ролята на
            клиента в упражненията. От него зависи как „говори“ и реагира клиентът.
          </li>
          <li>
            <span className="font-medium">Анализ</span> — моделът, който оценява разговора след края на
            упражнението (оценка, силни страни, препоръки).
          </li>
          <li>
            <span className="font-medium">Роби</span> — моделът на помощника, който отговаря на въпроси
            по базата знания.
          </li>
        </ul>
        <p className="text-muted-foreground">
          В списъка има само модели, които Immersica е тествала със сценариите за обучение.
          Промяната важи веднага за новите съобщения и анализи; започнатите разговори продължават
          със следващото съобщение вече с новия модел. Може да се върнете към предишния модел,
          докато доставчикът го поддържа (GPT-4.1 ще бъде спрян на 14.01.2027).
        </p>
        <p className="text-muted-foreground">
          Моделът влияе на поведението на AI клиентите и на анализа, както и на разходите за
          изкуствен интелект. Ориентировъчните цени са показани по-долу — вижте и страница „Разходи“.
        </p>
      </div>

      <ModelChoiceForm choice={choice} models={[...APPROVED_MODELS]} pricing={pricing} />
    </div>
  );
}
