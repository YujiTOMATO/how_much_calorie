"use client";

import { motion } from "framer-motion";
import { useMemo } from "react";

/** 白ご飯（並）250kcal を1杯のビジュアル基準 */
const KCAL_PER_RICE_BOWL = 250;

const bowlSpring = { type: "spring" as const, stiffness: 420, damping: 22 };

export function RiceBowlStack({ calories }: { calories: number }) {
  const units = Math.max(0, calories / KCAL_PER_RICE_BOWL);
  const maxDisplay = 6;
  const full = Math.min(Math.floor(units), maxDisplay);
  const hasPartial = units > full && full < maxDisplay;
  const partialOpacity = hasPartial
    ? Math.min(1, 0.35 + (units - full) * 0.65)
    : 0;
  const overflow = units > maxDisplay ? units - maxDisplay : 0;

  return (
    <div className="flex flex-col items-center gap-3">
      <p className="text-center text-sm font-medium text-teal-800/90">
        ごはん換算{" "}
        <span className="text-lg font-bold tabular-nums text-orange-600">
          {units.toFixed(2)}
        </span>{" "}
        杯ぶん
      </p>
      <div className="relative flex min-h-[9rem] flex-col-reverse items-center justify-end gap-1">
        {Array.from({ length: full }).map((_, i) => (
          <motion.div
            key={`bowl-${i}`}
            layout
            initial={{ opacity: 0, y: 20, scale: 0.75, rotate: -4 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
            transition={{ ...bowlSpring, delay: i * 0.07 }}
            className="flex h-9 w-[5.25rem] items-center justify-center rounded-[999px] border-2 border-amber-200/90 bg-gradient-to-b from-white to-amber-50 shadow-md shadow-orange-200/50"
          >
            <span className="text-xl leading-none" aria-hidden>
              🍚
            </span>
          </motion.div>
        ))}
        {hasPartial && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.85 }}
            animate={{ opacity: partialOpacity, y: 0, scale: 1 }}
            transition={bowlSpring}
            className="flex h-9 w-[5.25rem] items-center justify-center rounded-[999px] border-2 border-dashed border-orange-300/80 bg-gradient-to-b from-white to-amber-50/80"
          >
            <span className="text-xl leading-none" aria-hidden>
              🍚
            </span>
          </motion.div>
        )}
        {overflow > 0 && (
          <motion.p
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="absolute -bottom-1 right-0 rounded-full bg-orange-500 px-2.5 py-px text-[11px] font-bold text-white shadow"
          >
            +{overflow.toFixed(1)}杯
          </motion.p>
        )}
      </div>
    </div>
  );
}

type FoodItemLine = { name: string; amount: number; unit: string };

export function FoodCelebration({
  calories,
  items,
}: {
  calories: number;
  items: FoodItemLine[];
}) {
  const line = useMemo(() => {
    if (items.length === 0) {
      return "今日もひとつ、軽くなったよ！";
    }
    const top = items[0]!;
    const amt = top.amount;
    if (amt >= 1) {
      const n = amt >= 10 ? amt.toFixed(0) : amt.toFixed(1);
      return `${top.name}を${n}${top.unit}、肩からおろしたよ！`;
    }
    return `ちょっとした「${top.name}」の重荷、手放したよ！`;
  }, [items]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-2xl border border-teal-200/60 bg-gradient-to-br from-teal-50/90 to-orange-50/80 px-4 py-4 text-center shadow-inner shadow-white/60"
    >
      <p className="text-base font-bold leading-snug text-teal-900 sm:text-lg">
        {line}
      </p>
      <p className="mt-2 text-sm text-teal-700/80">
        あなたの消費は{" "}
        <span className="font-semibold tabular-nums text-orange-600">
          {calories.toLocaleString("ja-JP", { maximumFractionDigits: 1 })} kcal
        </span>
        。えらい！
      </p>
    </motion.div>
  );
}

export function RunEnergyBadge({
  intakeKcal,
  runMinutes,
}: {
  intakeKcal: number;
  runMinutes: number;
}) {
  const line =
    runMinutes >= 60
      ? "この分、ちゃんと燃やしにいこう！"
      : "サクッと動けば、今日の分はチャラにできる！";
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-orange-200/70 bg-gradient-to-r from-orange-50 to-teal-50 px-4 py-3 text-center"
    >
      <p className="text-sm font-semibold text-teal-900">
        {intakeKcal.toLocaleString("ja-JP", { maximumFractionDigits: 0 })} kcal
        の食事、走りで相殺するなら…
      </p>
      <p className="mt-1 text-xs text-teal-700/85">{line}</p>
    </motion.div>
  );
}
