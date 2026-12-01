"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { CheckCircle2, Loader2 } from "lucide-react";
import type { ApprovedModel, CurrentModelChoice, GroupChoice } from "@/lib/model-choice";

type GroupKey = "simulation" | "analysis" | "consultant";

interface Props {
  choice: CurrentModelChoice;
  models: ApprovedModel[];
  /** USD за 1 милион токена, по id на модел (от таблица „model_pricing“). */
  pricing: Record<string, { input: number; output: number }>;
}

const GROUPS: { key: GroupKey; label: string; hint: string }[] = [
  {
    key: "simulation",
    label: "AI клиенти (симулации)",
    hint: "Моделът, който играе клиента във всички сценарии.",
  },
  {
    key: "analysis",
    label: "Анализ",
    hint: "Моделът, който оценява разговора след упражнението.",
  },
  { key: "consultant", label: "Роби", hint: "Моделът на помощника по базата знания." },
];

const MIXED = "__mixed__";
const NONE = "__none__";

function initialValue(c: GroupChoice): string {
  if (c.state === "single") return c.model;
  if (c.state === "mixed") return MIXED;
  return NONE;
}

function fmtUsd(n: number): string {
  return `$${n.toFixed(n < 1 ? 3 : 2).replace(/\.?0+$/, "")}`;
}

export function ModelChoiceForm({ choice, models, pricing }: Props) {
  const router = useRouter();
  const initial: Record<GroupKey, string> = {
    simulation: initialValue(choice.simulation),
    analysis: initialValue(choice.analysis),
    consultant: initialValue(choice.consultant),
  };
  const [values, setValues] = useState<Record<GroupKey, string>>(initial);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const labelOf = (id: string) => models.find((m) => m.id === id)?.label ?? id;
  const changed = GROUPS.filter((g) => values[g.key] !== initial[g.key]);

  function describeCurrent(c: GroupChoice): string | null {
    if (c.state === "mixed") {
      return `Сега: различни (${c.models.map(labelOf).join(", ")}). Изберете един модел за всички.`;
    }
    if (c.state === "none") return "Няма намерени ботове за тази настройка.";
    return null;
  }

  async function handleSave() {
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const body: Partial<Record<GroupKey, string>> = {};
      for (const g of changed) body[g.key] = values[g.key];
      const res = await fetch("/api/admin/model", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Грешка при запазване.");
        return;
      }
      setSaved(true);
      setConfirmOpen(false);
      router.refresh();
    } catch {
      setError("Грешка при запазване.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-border p-6 space-y-5">
        {GROUPS.map((g) => {
          const c = choice[g.key];
          const note = describeCurrent(c);
          const current = initial[g.key];
          // Текущ модел извън списъка (напр. стар по подразбиране) — показваме го, за да не е празно.
          const outsideList =
            c.state === "single" && !models.some((m) => m.id === c.model) ? c.model : null;
          return (
            <div key={g.key} className="space-y-1.5">
              <Label className="t-body font-medium">{g.label}</Label>
              <Select
                value={values[g.key]}
                onValueChange={(v) => {
                  if (!v) return;
                  setValues((prev) => ({ ...prev, [g.key]: v }));
                  setSaved(false);
                }}
              >
                <SelectTrigger className="w-80">
                  <SelectValue>
                    {(v: string | null) =>
                      !v || v === NONE
                        ? "—"
                        : v === MIXED
                          ? "различни"
                          : outsideList === v
                            ? `${v} (текущ)`
                            : labelOf(v)
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {current === MIXED && <SelectItem value={MIXED}>различни</SelectItem>}
                  {outsideList && (
                    <SelectItem value={outsideList}>{outsideList} (текущ, извън списъка)</SelectItem>
                  )}
                  {models.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.label}
                      {m.note ? ` — ${m.note}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="t-small text-muted-foreground">{g.hint}</p>
              {note && <p className="t-small text-amber-700">{note}</p>}
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-border p-6 space-y-3">
        <h2 className="t-subheading font-semibold">Ориентировъчна цена (USD за 1 милион токена)</h2>
        <table className="w-full text-sm">
          <thead className="border-b border-border">
            <tr>
              <th className="text-left py-2 font-semibold text-muted-foreground t-small">Модел</th>
              <th className="text-right py-2 font-semibold text-muted-foreground t-small">Вход</th>
              <th className="text-right py-2 font-semibold text-muted-foreground t-small">Изход</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {models.map((m) => {
              const p = pricing[m.id];
              return (
                <tr key={m.id}>
                  <td className="py-2">{m.label}</td>
                  <td className="py-2 text-right font-mono t-small">{p ? fmtUsd(p.input) : "—"}</td>
                  <td className="py-2 text-right font-mono t-small">{p ? fmtUsd(p.output) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="t-small text-muted-foreground">
          Цените са само за информация. Моделите, които „мислят“ (GPT-5.4, GPT-6 Sol), могат да
          използват повече токени за един отговор.
        </p>
      </div>

      {error && <p className="t-small text-destructive">{error}</p>}

      <div className="flex items-center gap-3">
        <Button onClick={() => setConfirmOpen(true)} disabled={saving || changed.length === 0}>
          Запази
        </Button>
        {saved && (
          <div className="flex items-center gap-1.5 text-green-600 t-body">
            <CheckCircle2 className="h-4 w-4" />
            Запазено — важи за новите съобщения и анализи
          </div>
        )}
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Смяна на езиковия модел</AlertDialogTitle>
            <AlertDialogDescription>
              Промяната важи веднага за новите съобщения и анализи.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="list-disc pl-5 t-body space-y-1">
            {changed.map((g) => (
              <li key={g.key}>
                <span className="font-medium">{g.label}:</span> {labelOf(values[g.key])}
              </li>
            ))}
          </ul>
          {error && <p className="t-small text-destructive">{error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Отказ</AlertDialogCancel>
            <AlertDialogAction onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Потвърди"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
