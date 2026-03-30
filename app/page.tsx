"use client";

import { motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  FoodCelebration,
  RiceBowlStack,
  RunEnergyBadge,
} from "@/app/components/habit-visuals";

type ItemIcon =
  | { kind: "emoji"; value: string }
  | { kind: "image"; src: string };

type ConversionItem = {
  id: string;
  name: string;
  kcal: number;
  icon: ItemIcon;
  unit: string;
};

const STORAGE_KEY_USER_ITEMS = "how-much-calorie-user-items-v1";

const DEFAULT_EMOJI = "🍽️";
const DEFAULT_UNIT = "個分";

const UNIT_OPTIONS = [
  "杯分",
  "個分",
  "人前",
  "本",
  "缶",
  "切れ",
] as const;

type RunningIntensity = {
  id: string;
  label: string;
  mets: number;
  /** METsに対応する簡易な走行速度（km/h）の想定値 */
  speedKmh: number;
};

const RUNNING_INTENSITIES: RunningIntensity[] = [
  { id: "jog-easy", label: "ジョギング（軽め）", mets: 6.0, speedKmh: 8.0 },
  { id: "run-mid", label: "ランニング（普通）", mets: 8.3, speedKmh: 10.0 },
  { id: "run-fast", label: "ランニング（速め）", mets: 11.0, speedKmh: 12.0 },
  { id: "interval", label: "インターバル（きつめ）", mets: 12.5, speedKmh: 13.5 },
];

// 京セラドーム大阪のコンコース1周の目安（約600m）
const DOME_LAP_KM = 0.6;

// 御堂筋線（箕面萱野起点の累積距離の目安）
type MidosujiStop = { name: string; kmFromMinohKayano: number };
const MIDOSUJI_STOPS: MidosujiStop[] = [
  { name: "箕面萱野", kmFromMinohKayano: 0.0 },
  { name: "箕面船場阪大前", kmFromMinohKayano: 1.1 },
  { name: "千里中央", kmFromMinohKayano: 2.5 },
  { name: "桃山台", kmFromMinohKayano: 4.5 },
  { name: "緑地公園", kmFromMinohKayano: 6.5 },
  { name: "江坂", kmFromMinohKayano: 8.4 },
  { name: "東三国", kmFromMinohKayano: 10.4 },
  { name: "新大阪", kmFromMinohKayano: 11.3 },
  { name: "西中島南方", kmFromMinohKayano: 12.0 },
  { name: "中津", kmFromMinohKayano: 13.8 },
  { name: "梅田", kmFromMinohKayano: 14.8 },
  { name: "淀屋橋", kmFromMinohKayano: 16.1 },
  { name: "本町", kmFromMinohKayano: 17.0 },
  { name: "心斎橋", kmFromMinohKayano: 18.0 },
  { name: "なんば", kmFromMinohKayano: 18.9 },
  { name: "大国町", kmFromMinohKayano: 20.1 },
  { name: "動物園前", kmFromMinohKayano: 21.3 },
  { name: "天王寺", kmFromMinohKayano: 22.3 },
  { name: "昭和町", kmFromMinohKayano: 24.1 },
  { name: "西田辺", kmFromMinohKayano: 25.4 },
  { name: "長居", kmFromMinohKayano: 26.7 },
  { name: "あびこ", kmFromMinohKayano: 27.9 },
  { name: "北花田", kmFromMinohKayano: 29.8 },
  { name: "新金岡", kmFromMinohKayano: 31.4 },
  { name: "なかもず", kmFromMinohKayano: 32.9 },
];

function midosujiPositionText(distanceKm: number): string {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return "—";
  const stops = MIDOSUJI_STOPS;
  const last = stops[stops.length - 1];
  if (!last) return "—";

  if (distanceKm >= last.kmFromMinohKayano) {
    const extra = distanceKm - last.kmFromMinohKayano;
    return extra > 0
      ? `なかもずを通過（+${extra.toFixed(1)} km）`
      : "なかもず付近";
  }

  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i]!;
    const b = stops[i + 1]!;
    if (distanceKm >= a.kmFromMinohKayano && distanceKm < b.kmFromMinohKayano) {
      const mid = (a.kmFromMinohKayano + b.kmFromMinohKayano) / 2;
      if (Math.abs(distanceKm - a.kmFromMinohKayano) <= 0.1) return `${a.name}付近`;
      if (Math.abs(distanceKm - b.kmFromMinohKayano) <= 0.1) return `${b.name}付近`;
      return distanceKm < mid ? `${a.name}〜${b.name}の間（${a.name}寄り）` : `${a.name}〜${b.name}の間（${b.name}寄り）`;
    }
  }
  return "—";
}

// ラジオ体操（目安）
const RADIO_TAISO_METS = 4.0;
const RADIO_TAISO_MIN = 3; // 1回あたり約3分として簡易計算

// 匍匐前進（目安）
const CRAWL_METS = 5.0;
const CRAWL_SPEED_KMH = 2.0;

function formatDurationHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return "0分";
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h <= 0) return `${m}分`;
  return `${h}時間${m}分`;
}

const INITIAL_ITEMS: ConversionItem[] = [
  {
    id: "seed-rice",
    name: "白ご飯（並）",
    kcal: 250,
    icon: { kind: "emoji", value: "🍚" },
    unit: "杯分",
  },
  {
    id: "seed-beer",
    name: "生ビール（中）",
    kcal: 200,
    icon: { kind: "emoji", value: "🍺" },
    unit: "杯分",
  },
  {
    id: "seed-cake",
    name: "ショートケーキ",
    kcal: 350,
    icon: { kind: "emoji", value: "🍰" },
    unit: "個分",
  },
  {
    id: "seed-ramen",
    name: "ラーメン",
    kcal: 450,
    icon: { kind: "emoji", value: "🍜" },
    unit: "杯分",
  },
];

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

function isItemIcon(x: unknown): x is ItemIcon {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  if (o.kind === "emoji") return typeof o.value === "string";
  if (o.kind === "image") return typeof o.src === "string";
  return false;
}

function isConversionItem(x: unknown): x is ConversionItem {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    typeof o.name === "string" &&
    typeof o.kcal === "number" &&
    typeof o.unit === "string" &&
    o.kcal > 0 &&
    isItemIcon(o.icon)
  );
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const r = reader.result;
      if (typeof r === "string") resolve(r);
      else reject(new Error("読み込みに失敗しました。"));
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error("読み込みに失敗しました。"));
    reader.readAsDataURL(file);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const r = reader.result;
      if (typeof r === "string") resolve(r);
      else reject(new Error("読み込みに失敗しました。"));
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error("読み込みに失敗しました。"));
    reader.readAsDataURL(blob);
  });
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("画像を読み込めませんでした。"));
    };
    img.src = url;
  });
}

/**
 * 2MB を超える画像を Canvas + JPEG で縮小し、maxBytes 以下になるまで品質と解像度を調整する。
 */
async function compressImageFileToDataUrl(
  file: File,
  maxBytes: number
): Promise<string> {
  const img = await loadImageFromFile(file);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("画像の加工に失敗しました。");
  }

  const origW = img.naturalWidth;
  const origH = img.naturalHeight;
  if (!origW || !origH) {
    throw new Error("画像のサイズが不正です。");
  }

  const maxLongEdge = 2048;
  const longEdge = Math.max(origW, origH);
  let scale = longEdge > maxLongEdge ? maxLongEdge / longEdge : 1;
  let w = Math.max(1, Math.round(origW * scale));
  let h = Math.max(1, Math.round(origH * scale));

  const minQuality = 0.35;
  const minEdge = 24;
  let quality = 0.92;

  for (let i = 0; i < 64; i++) {
    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(img, 0, 0, w, h);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), "image/jpeg", quality);
    });

    if (!blob) {
      throw new Error("画像のエンコードに失敗しました。");
    }

    if (blob.size <= maxBytes) {
      return blobToDataUrl(blob);
    }

    if (quality > minQuality + 0.005) {
      quality = Math.max(minQuality, quality - 0.05);
      continue;
    }

    quality = 0.88;
    const nw = Math.max(minEdge, Math.round(w * 0.82));
    const nh = Math.max(minEdge, Math.round(h * 0.82));
    if (nw >= w && nh >= h) {
      break;
    }
    w = nw;
    h = nh;
  }

  throw new Error(
    "画像を2MB以下に縮小できませんでした。別の画像を試してください。"
  );
}

function formatAmount(value: number): string {
  return value.toLocaleString("ja-JP", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
}

function newItemId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function isValidHttpUrl(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function ItemIconView({
  icon,
  size = "default",
}: {
  icon: ItemIcon;
  size?: "default" | "compact";
}) {
  if (icon.kind === "emoji") {
    return (
      <span
        className={
          size === "compact"
            ? "flex h-10 w-10 shrink-0 select-none items-center justify-center text-2xl"
            : "flex shrink-0 select-none items-center justify-center text-4xl sm:text-5xl"
        }
        aria-hidden
      >
        {icon.value}
      </span>
    );
  }
  return (
    <img
      src={icon.src}
      alt=""
      className={
        size === "compact"
          ? "h-10 w-10 shrink-0 rounded-lg border border-stone-200 object-cover"
          : "h-14 w-14 shrink-0 rounded-xl border border-stone-200 object-cover sm:h-16 sm:w-16"
      }
    />
  );
}

type IconInputMode = "emoji" | "url" | "upload";

export default function Home() {
  const [userItems, setUserItems] = useState<ConversionItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(INITIAL_ITEMS.map((i) => i.id))
  );

  const [input, setInput] = useState("");
  const [hasCalculated, setHasCalculated] = useState(false);

  type Mode = "food" | "running";
  const [mode, setMode] = useState<Mode>("food");

  // running mode inputs
  const [intakeKcalInput, setIntakeKcalInput] = useState("");
  const [weightInput, setWeightInput] = useState("");
  const [intensityId, setIntensityId] = useState(
    RUNNING_INTENSITIES[1]?.id ?? RUNNING_INTENSITIES[0]?.id ?? ""
  );
  const [hasRunCalculated, setHasRunCalculated] = useState(false);

  const [newName, setNewName] = useState("");
  const [newKcalRaw, setNewKcalRaw] = useState("");
  const [unit, setUnit] = useState<string>(DEFAULT_UNIT);
  const [iconMode, setIconMode] = useState<IconInputMode>("emoji");
  const [emojiInput, setEmojiInput] = useState(DEFAULT_EMOJI);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const [uploadCompressing, setUploadCompressing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [addError, setAddError] = useState<string | null>(null);

  const library = useMemo(
    () => [...INITIAL_ITEMS, ...userItems],
    [userItems]
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_USER_ITEMS);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(isConversionItem);
          setUserItems(valid);
          setSelectedIds((prev) => {
            const next = new Set(prev);
            valid.forEach((i) => next.add(i.id));
            return next;
          });
        }
      }
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY_USER_ITEMS, JSON.stringify(userItems));
    } catch {
      /* quota or private mode */
    }
  }, [userItems, hydrated]);

  const calories = parseFloat(input.replace(/,/g, ""));
  const isValid =
    input.trim() !== "" && !Number.isNaN(calories) && calories >= 0;

  const selectedItems = useMemo(
    () => library.filter((i) => selectedIds.has(i.id)),
    [library, selectedIds]
  );
  const hasSelection = selectedItems.length > 0;

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setHasCalculated(false);
  };

  const selectAll = () => {
    setSelectedIds(new Set(library.map((i) => i.id)));
    setHasCalculated(false);
  };

  const selectNone = () => {
    setSelectedIds(new Set());
    setHasCalculated(false);
  };

  const handleCalculate = () => {
    setHasCalculated(true);
  };

  const resetIconInputs = () => {
    setEmojiInput(DEFAULT_EMOJI);
    setImageUrlInput("");
    setUploadPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleIconModeChange = (mode: IconInputMode) => {
    setIconMode(mode);
    setAddError(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setAddError(null);
    if (!file) {
      setUploadPreview(null);
      setUploadCompressing(false);
      return;
    }
    if (!file.type.startsWith("image/")) {
      setAddError("画像ファイルを選択してください。");
      setUploadPreview(null);
      e.target.value = "";
      return;
    }

    setUploadCompressing(true);
    setUploadPreview(null);

    try {
      let dataUrl: string;
      if (file.size <= MAX_UPLOAD_BYTES) {
        dataUrl = await readFileAsDataUrl(file);
      } else {
        dataUrl = await compressImageFileToDataUrl(file, MAX_UPLOAD_BYTES);
      }
      setUploadPreview(dataUrl);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "画像の処理に失敗しました。";
      setAddError(message);
      setUploadPreview(null);
      e.target.value = "";
    } finally {
      setUploadCompressing(false);
    }
  };

  const buildIconForSubmit = (): ItemIcon | null => {
    if (iconMode === "emoji") {
      const v = emojiInput.trim();
      return { kind: "emoji", value: v || DEFAULT_EMOJI };
    }
    if (iconMode === "url") {
      const u = imageUrlInput.trim();
      if (!u) return null;
      if (!isValidHttpUrl(u)) return null;
      return { kind: "image", src: u };
    }
    if (uploadPreview) return { kind: "image", src: uploadPreview };
    return null;
  };

  const handleAddItem = () => {
    const name = newName.trim();
    const kcal = parseFloat(newKcalRaw.replace(/,/g, ""));

    if (name === "") {
      setAddError("品目名を入力してください。");
      return;
    }
    if (Number.isNaN(kcal) || kcal <= 0) {
      setAddError("カロリーは0より大きい数値を入力してください。");
      return;
    }

    if (iconMode === "url") {
      const u = imageUrlInput.trim();
      if (!u) {
        setAddError("画像のURLを入力してください。");
        return;
      }
      if (!isValidHttpUrl(u)) {
        setAddError("http または https で始まる有効なURLを入力してください。");
        return;
      }
    }
    if (iconMode === "upload" && !uploadPreview) {
      setAddError("画像をアップロードしてください。");
      return;
    }

    const icon = buildIconForSubmit();
    if (!icon) {
      setAddError("アイコンを設定してください。");
      return;
    }

    setAddError(null);
    const id = newItemId();
    const newItem: ConversionItem = {
      id,
      name,
      kcal,
      icon,
      unit,
    };
    setUserItems((prev) => [...prev, newItem]);
    setSelectedIds((prev) => new Set(prev).add(id));
    setNewName("");
    setNewKcalRaw("");
    setUnit(DEFAULT_UNIT);
    resetIconInputs();
    setIconMode("emoji");
    setHasCalculated(false);
  };

  const showCalorieError = hasCalculated && !isValid;
  const showSelectionError = hasCalculated && isValid && !hasSelection;
  const showResult = hasCalculated && isValid && hasSelection;

  // running mode
  const intakeKcal = parseFloat(intakeKcalInput.replace(/,/g, ""));
  const weightKg = parseFloat(weightInput.replace(/,/g, ""));
  const selectedIntensity =
    RUNNING_INTENSITIES.find((x) => x.id === intensityId) ??
    RUNNING_INTENSITIES[0];

  const isRunValid =
    intakeKcalInput.trim() !== "" &&
    weightInput.trim() !== "" &&
    !Number.isNaN(intakeKcal) &&
    !Number.isNaN(weightKg) &&
    intakeKcal >= 0 &&
    weightKg > 0 &&
    selectedIntensity?.mets > 0 &&
    selectedIntensity?.speedKmh > 0;

  const runHours = isRunValid
    ? intakeKcal / (selectedIntensity.mets * weightKg)
    : null;
  const runDistanceKm =
    runHours !== null ? selectedIntensity.speedKmh * runHours : null;
  const runDomeLaps =
    runDistanceKm !== null ? runDistanceKm / DOME_LAP_KM : null;
  const midosujiPosText =
    runDistanceKm !== null ? midosujiPositionText(runDistanceKm) : null;

  const radioTaisoTimes =
    isRunValid && weightKg > 0
      ? intakeKcal / (RADIO_TAISO_METS * weightKg * (RADIO_TAISO_MIN / 60))
      : null;

  const crawlHours =
    isRunValid && weightKg > 0 ? intakeKcal / (CRAWL_METS * weightKg) : null;
  const crawlDistanceKm =
    crawlHours !== null ? CRAWL_SPEED_KMH * crawlHours : null;

  const showRunResult = mode === "running" && hasRunCalculated && isRunValid;
  const showRunError = mode === "running" && hasRunCalculated && !isRunValid;

  const handleRunCalculate = () => {
    setHasRunCalculated(true);
  };

  const runMinutesTotal = runHours !== null ? runHours * 60 : 0;

  return (
    <div className="relative min-h-screen overflow-x-hidden px-4 pb-16 pt-8 font-sans text-stone-800 sm:px-6 sm:pb-20 sm:pt-10">
      <div
        className="pointer-events-none absolute -left-24 top-16 h-64 w-64 rounded-full bg-teal-300/30 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-20 top-32 h-56 w-56 rounded-full bg-orange-300/35 blur-3xl"
        aria-hidden
      />
      <main className="relative z-10 mx-auto w-full max-w-lg">
        <motion.header
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="mb-8 text-center sm:mb-10"
        >
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-teal-200/80 bg-white/70 px-3 py-1 text-xs font-semibold text-teal-800 shadow-sm backdrop-blur-sm">
            <span aria-hidden>✨</span>
            毎日ちょっと楽しく、カロリー把握
          </p>
          <h1 className="bg-gradient-to-r from-teal-700 via-teal-600 to-orange-600 bg-clip-text text-2xl font-bold tracking-tight text-transparent sm:text-3xl">
            {mode === "food"
              ? "カロリー、ごはんで味わう"
              : "食べた分、走ってチャラに"}
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            {mode === "food"
              ? "品目を選んで、消費カロリーを“食べ物の重さ”に変換"
              : "摂取カロリーが、走る時間と距離にどれくらいなるか"}
          </p>

          <div className="mt-5 flex flex-wrap justify-center gap-2 sm:mt-6">
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setMode("food");
                setHasCalculated(false);
                setHasRunCalculated(false);
              }}
              className={`rounded-2xl border px-4 py-2.5 text-sm font-bold shadow-sm transition ${
                mode === "food"
                  ? "border-orange-300 bg-gradient-to-r from-orange-400 to-amber-400 text-white shadow-orange-300/40"
                  : "border-white/70 bg-white/70 text-stone-700 backdrop-blur-sm hover:bg-white"
              }`}
            >
              食べ物に換算
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setMode("running");
                setHasCalculated(false);
                setHasRunCalculated(false);
              }}
              className={`rounded-2xl border px-4 py-2.5 text-sm font-bold shadow-sm transition ${
                mode === "running"
                  ? "border-teal-400 bg-gradient-to-r from-teal-500 to-emerald-500 text-white shadow-teal-400/35"
                  : "border-white/70 bg-white/70 text-stone-700 backdrop-blur-sm hover:bg-white"
              }`}
            >
              ランニングに換算
            </motion.button>
          </div>
        </motion.header>

        {mode === "food" && (
          <>
          <section className="rounded-3xl border border-white/70 bg-white/80 p-6 shadow-xl shadow-orange-200/20 backdrop-blur-md sm:p-8">
          <h2 className="mb-1 text-sm font-semibold text-stone-800">
            換算に使う品目
          </h2>
          <p className="mb-4 text-xs text-stone-500">
            初期の4品目に加え、下の「設定エリア」で追加した品目がここに並びます（追加した品目はブラウザに保存され、次回も使えます）。
            チェックした品目だけが結果に表示されます。
          </p>

          <div className="mb-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={selectAll}
              className="rounded-lg border border-teal-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-teal-900 hover:bg-teal-50/80"
            >
              すべて選択
            </button>
            <button
              type="button"
              onClick={selectNone}
              className="rounded-lg border border-teal-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-teal-900 hover:bg-teal-50/80"
            >
              すべて解除
            </button>
            <span className="self-center text-xs text-stone-400">
              {selectedIds.size} / {library.length} 件を選択
            </span>
          </div>

          <ul className="max-h-64 space-y-2 overflow-y-auto rounded-2xl border border-teal-100/70 bg-gradient-to-b from-teal-50/50 to-orange-50/30 p-2 sm:max-h-80">
            {library.map((item) => {
              const checked = selectedIds.has(item.id);
              const isUser = !item.id.startsWith("seed-");
              return (
                <li key={item.id}>
                  <label
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition ${
                      checked
                        ? "border-orange-200 bg-white shadow-md shadow-orange-200/30"
                        : "border-transparent bg-white/50 hover:bg-white/90"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelected(item.id)}
                      className="h-4 w-4 shrink-0 rounded border-teal-300 text-teal-600 focus:ring-teal-500"
                    />
                    <ItemIconView icon={item.icon} size="compact" />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-medium text-stone-800">
                        {item.name}
                      </span>
                      <span className="text-stone-500">
                        {" "}
                        · {item.kcal} kcal / {item.unit}
                      </span>
                      {isUser && (
                        <span className="ml-1.5 rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-medium text-teal-900">
                          追加した品目
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="mt-5 rounded-3xl border border-white/70 bg-white/80 p-6 shadow-xl shadow-teal-200/15 backdrop-blur-md sm:p-8">
          <h2 className="mb-1 text-sm font-semibold text-stone-800">
            マイ品目を追加
          </h2>
          <p className="mb-4 text-xs text-stone-500">
            名前・カロリー・アイコン・単位を決めて「追加」→ リストに仲間入り
          </p>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="new-name"
                className="mb-1.5 block text-sm font-medium text-stone-700"
              >
                品目名
              </label>
              <input
                id="new-name"
                type="text"
                autoComplete="off"
                placeholder="例: おにぎり"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setAddError(null);
                }}
                className="w-full rounded-xl border border-orange-200/70 bg-white/70 px-4 py-3 text-base text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200/80"
              />
            </div>

            <div>
              <label
                htmlFor="new-kcal"
                className="mb-1.5 block text-sm font-medium text-stone-700"
              >
                カロリー（kcal）
              </label>
              <input
                id="new-kcal"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="例: 180"
                value={newKcalRaw}
                onChange={(e) => {
                  setNewKcalRaw(e.target.value);
                  setAddError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddItem();
                }}
                className="w-full rounded-xl border border-orange-200/70 bg-white/70 px-4 py-3 text-base text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200/80"
              />
            </div>

            <div>
              <span className="mb-2 block text-sm font-medium text-stone-700">
                単位
              </span>
              <select
                id="new-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full rounded-xl border border-orange-200/70 bg-white/70 px-4 py-3 text-base text-stone-900 outline-none transition focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200/80"
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <fieldset className="rounded-xl border border-orange-100/80 bg-orange-50/40 p-4">
              <legend className="px-1 text-sm font-medium text-stone-700">
                アイコン
              </legend>
              <p className="mb-3 text-xs text-stone-500">
                絵文字・ネット上の画像URL・端末からの画像のいずれかを選べます
              </p>

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["emoji", "絵文字"],
                    ["url", "画像URL"],
                    ["upload", "アップロード"],
                  ] as const
                ).map(([value, label]) => (
                  <label
                    key={value}
                    className={`cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium transition ${
                      iconMode === value
                        ? "border-orange-400 bg-orange-50 text-orange-900"
                        : "border-stone-200 bg-white text-stone-600 hover:border-orange-200"
                    }`}
                  >
                    <input
                      type="radio"
                      name="icon-mode"
                      className="sr-only"
                      checked={iconMode === value}
                      onChange={() => handleIconModeChange(value)}
                    />
                    {label}
                  </label>
                ))}
              </div>

              <div className="mt-4">
                {iconMode === "emoji" && (
                  <div>
                    <label
                      htmlFor="new-emoji"
                      className="mb-1.5 block text-xs font-medium text-stone-600"
                    >
                      絵文字
                    </label>
                    <input
                      id="new-emoji"
                      type="text"
                      autoComplete="off"
                      placeholder={DEFAULT_EMOJI}
                      value={emojiInput}
                      onChange={(e) => {
                        setEmojiInput(e.target.value);
                        setAddError(null);
                      }}
                      className="w-full rounded-xl border border-orange-200/80 bg-white px-4 py-3 text-2xl leading-relaxed outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-200/80"
                    />
                  </div>
                )}

                {iconMode === "url" && (
                  <div>
                    <label
                      htmlFor="image-url"
                      className="mb-1.5 block text-xs font-medium text-stone-600"
                    >
                      画像のURL（http / https）
                    </label>
                    <input
                      id="image-url"
                      type="url"
                      inputMode="url"
                      autoComplete="off"
                      placeholder="https://example.com/food.png"
                      value={imageUrlInput}
                      onChange={(e) => {
                        setImageUrlInput(e.target.value);
                        setAddError(null);
                      }}
                      className="w-full rounded-xl border border-orange-200/80 bg-white px-4 py-3 text-sm text-stone-900 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-200/80"
                    />
                  </div>
                )}

                {iconMode === "upload" && (
                  <div>
                    <label
                      htmlFor="image-file"
                      className="mb-1.5 block text-xs font-medium text-stone-600"
                    >
                      画像ファイル（2MB超は自動で2MB以下に圧縮 / PNG・JPEG・WebP など）
                    </label>
                    <input
                      id="image-file"
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      disabled={uploadCompressing}
                      onChange={handleFileChange}
                      className="block w-full text-sm text-stone-600 file:mr-3 file:rounded-lg file:border-0 file:bg-orange-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-orange-900 hover:file:bg-orange-200 disabled:opacity-50"
                    />
                    {uploadCompressing && (
                      <p className="mt-2 text-xs text-orange-600">
                        2MB以下になるよう圧縮しています…
                      </p>
                    )}
                    {uploadPreview && (
                      <div className="mt-3 flex items-center gap-3">
                        <img
                          src={uploadPreview}
                          alt="プレビュー"
                          className="h-16 w-16 rounded-lg border border-orange-200/80 object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setUploadPreview(null);
                            if (fileInputRef.current)
                              fileInputRef.current.value = "";
                          }}
                          className="text-sm text-stone-500 underline hover:text-stone-800"
                        >
                          クリア
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </fieldset>
          </div>

          {addError && (
            <p className="mt-3 text-sm text-red-600" role="alert">
              {addError}
            </p>
          )}

          <button
            type="button"
            onClick={handleAddItem}
            className="mt-4 w-full rounded-2xl border-2 border-teal-400 bg-white/90 py-3 text-base font-bold text-teal-800 shadow-sm transition hover:bg-teal-50/80 active:bg-teal-100/80"
          >
            リストに追加
          </button>
        </section>

        <section className="mt-5 rounded-3xl border border-white/70 bg-gradient-to-br from-orange-50/90 to-teal-50/50 p-6 shadow-xl shadow-orange-200/30 backdrop-blur-md sm:p-8">
          <label
            htmlFor="calories"
            className="mb-2 block text-sm font-medium text-stone-700"
          >
            今日の消費カロリー（kcal）
          </label>
          <input
            id="calories"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="例: 350"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setHasCalculated(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCalculate();
            }}
            className="w-full rounded-xl border border-orange-200/80 bg-white/90 px-4 py-3 text-base text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-200/80"
          />

          <button
            type="button"
            onClick={handleCalculate}
            className="mt-5 w-full rounded-2xl bg-gradient-to-r from-orange-400 to-amber-400 py-3.5 text-base font-bold text-white shadow-lg shadow-orange-300/45 transition hover:brightness-105 active:brightness-95"
          >
            結果を見る
          </button>
        </section>

        {(showResult || showCalorieError || showSelectionError) && (
          <section className="mt-6 space-y-4" aria-live="polite">
            <h2 className="text-center text-sm font-semibold uppercase tracking-wide text-orange-600/90">
              結果
            </h2>

            {showCalorieError && (
              <div className="rounded-3xl border border-red-200/80 bg-white/90 p-6 shadow-lg backdrop-blur-md">
                <p className="text-sm text-red-600">
                  0以上の数値を入力してください。
                </p>
              </div>
            )}

            {showSelectionError && (
              <div className="rounded-3xl border border-amber-200/90 bg-white/90 p-6 shadow-lg backdrop-blur-md">
                <p className="text-sm text-amber-800">
                  まずは品目を1つ以上選んでね（チェックをオンにしてね）
                </p>
              </div>
            )}

            {showResult && (
              <>
                <FoodCelebration
                  calories={calories}
                  items={selectedItems.map((item) => ({
                    name: item.name,
                    amount: calories / item.kcal,
                    unit: item.unit,
                  }))}
                />
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.12 }}
                  className="rounded-3xl border border-orange-100/80 bg-white/85 p-5 shadow-lg shadow-orange-200/25 backdrop-blur-md"
                >
                  <RiceBowlStack calories={calories} />
                </motion.div>

                <p className="px-1 text-center text-xs font-medium text-stone-500">
                  選んだ品目ごとの「重荷」内訳
                </p>

                <ul className="space-y-3">
                  {selectedItems.map((item, idx) => {
                    const amount = calories / item.kcal;
                    return (
                      <motion.li
                        key={item.id}
                        initial={{ opacity: 0, x: -16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          delay: 0.08 + idx * 0.05,
                          type: "spring",
                          stiffness: 380,
                          damping: 26,
                        }}
                      >
                        <div className="flex items-center gap-3 rounded-2xl border border-white/80 bg-white/90 p-4 shadow-md shadow-teal-200/20 backdrop-blur-sm sm:gap-4 sm:p-5">
                          <motion.div
                            whileHover={{ scale: 1.06, rotate: [0, -4, 4, 0] }}
                            transition={{ duration: 0.35 }}
                          >
                            <ItemIconView icon={item.icon} />
                          </motion.div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-stone-700">
                              {item.name}
                              <span className="ml-1.5 font-normal text-stone-400">
                                （{item.kcal} kcal）
                              </span>
                            </p>
                            <p className="mt-1 text-lg font-semibold tabular-nums text-teal-700 sm:text-xl">
                              約 {formatAmount(amount)} {item.unit}
                            </p>
                          </div>
                        </div>
                      </motion.li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        )}
          </>
        )}

        {mode === "running" && (
          <>
            <section className="rounded-3xl border border-white/70 bg-white/80 p-6 shadow-xl shadow-teal-200/25 backdrop-blur-md sm:p-8">
              <h2 className="mb-1 text-sm font-semibold text-stone-800">入力</h2>
              <p className="mb-4 text-xs text-stone-500">
                摂取カロリーが、走る時間・距離に変わるイメージをつかもう
              </p>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="intake-kcal"
                    className="mb-1.5 block text-sm font-medium text-stone-700"
                  >
                    摂取カロリー（kcal）
                  </label>
                  <input
                    id="intake-kcal"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="例: 500"
                    value={intakeKcalInput}
                    onChange={(e) => {
                      setIntakeKcalInput(e.target.value);
                      setHasRunCalculated(false);
                    }}
                    className="w-full rounded-xl border border-teal-200/70 bg-teal-50/40 px-4 py-3 text-base text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-200/90"
                  />
                </div>

                <div>
                  <label
                    htmlFor="weight"
                    className="mb-1.5 block text-sm font-medium text-stone-700"
                  >
                    体重（kg）
                  </label>
                  <input
                    id="weight"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="例: 60"
                    value={weightInput}
                    onChange={(e) => {
                      setWeightInput(e.target.value);
                      setHasRunCalculated(false);
                    }}
                    className="w-full rounded-xl border border-teal-200/70 bg-teal-50/40 px-4 py-3 text-base text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-200/90"
                  />
                </div>

                <div>
                  <label
                    htmlFor="intensity"
                    className="mb-1.5 block text-sm font-medium text-stone-700"
                  >
                    運動強度（METs）
                  </label>
                  <select
                    id="intensity"
                    value={intensityId}
                    onChange={(e) => {
                      setIntensityId(e.target.value);
                      setHasRunCalculated(false);
                    }}
                    className="w-full rounded-xl border border-teal-200/70 bg-teal-50/40 px-4 py-3 text-base text-stone-900 outline-none transition focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-200/90"
                  >
                    {RUNNING_INTENSITIES.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}（{x.mets.toFixed(1)} METs）
                      </option>
                    ))}
                  </select>
                  <p className="mt-2 text-xs text-stone-500">
                    距離は「METsに対応する簡易速度（km/h）」の想定で計算します。
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRunCalculate}
                className="mt-5 w-full rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-500 py-3.5 text-base font-bold text-white shadow-lg shadow-teal-400/35 transition hover:brightness-105 active:brightness-95"
              >
                計算する
              </button>
            </section>

            {(showRunResult || showRunError) && (
              <section
                className="mt-6 space-y-4"
                aria-live="polite"
              >
                <h2 className="text-center text-sm font-semibold uppercase tracking-wide text-teal-600/90">
                  結果
                </h2>

                {showRunError && (
                  <div className="rounded-3xl border border-red-200/80 bg-white/90 p-6 shadow-lg backdrop-blur-md">
                    <p className="text-sm text-red-600">
                      入力を確認してください（0以上・体重は1以上推奨）。
                    </p>
                  </div>
                )}

                {showRunResult && (
                  <>
                    <RunEnergyBadge
                      intakeKcal={intakeKcal}
                      runMinutes={runMinutesTotal}
                    />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <motion.div
                        whileHover={{ y: -3 }}
                        transition={{ type: "spring", stiffness: 400, damping: 22 }}
                        className="rounded-2xl border border-white/80 bg-white/90 p-5 shadow-lg shadow-teal-200/25 backdrop-blur-sm"
                      >
                        <p className="text-sm text-stone-500">ランニング時間</p>
                        <p className="mt-2 text-2xl font-semibold tabular-nums text-stone-900 sm:text-3xl">
                          {formatDurationHours(runHours ?? 0)}
                        </p>
                        <p className="mt-1 text-xs text-stone-500">
                          METs: {selectedIntensity.mets.toFixed(1)} / 速度:{" "}
                          {selectedIntensity.speedKmh.toFixed(1)} km/h（目安）
                        </p>
                      </motion.div>

                      <motion.div
                        whileHover={{ y: -3 }}
                        transition={{ type: "spring", stiffness: 400, damping: 22 }}
                        className="rounded-2xl border border-white/80 bg-white/90 p-5 shadow-lg shadow-orange-200/30 backdrop-blur-sm"
                      >
                        <p className="text-sm text-stone-500">ランニング距離</p>
                        <p className="mt-2 text-2xl font-semibold tabular-nums text-stone-900 sm:text-3xl">
                          約 {formatAmount(runDistanceKm ?? 0)} km
                        </p>
                        <p className="mt-1 text-xs text-stone-500">
                          （時間 × 想定速度）
                        </p>
                      </motion.div>

                      <motion.div
                        whileHover={{ y: -3 }}
                        transition={{ type: "spring", stiffness: 400, damping: 22 }}
                        className="rounded-2xl border border-white/80 bg-white/90 p-5 shadow-lg shadow-orange-200/25 backdrop-blur-sm"
                      >
                        <p className="text-sm text-stone-500">京セラドーム何周</p>
                        <p className="mt-2 text-2xl font-semibold tabular-nums text-stone-900 sm:text-3xl">
                          約 {formatAmount(runDomeLaps ?? 0)} 周
                        </p>
                        <p className="mt-1 text-xs text-stone-500">
                          （1周=約 {formatAmount(DOME_LAP_KM)} km の目安）
                        </p>
                      </motion.div>

                      <motion.div
                        whileHover={{ y: -3 }}
                        transition={{ type: "spring", stiffness: 400, damping: 22 }}
                        className="rounded-2xl border border-white/80 bg-white/90 p-5 shadow-lg shadow-teal-200/20 backdrop-blur-sm"
                      >
                        <p className="text-sm text-stone-500">
                          御堂筋線（箕面萱野駅から何駅まで）
                        </p>
                        <p className="mt-2 text-lg font-semibold text-stone-900 sm:text-xl">
                          {midosujiPosText ?? "—"}
                        </p>
                        <p className="mt-1 text-xs text-stone-500">
                          （距離を御堂筋線の累積距離に当てはめた目安）
                        </p>
                      </motion.div>

                      <motion.div
                        whileHover={{ y: -3 }}
                        transition={{ type: "spring", stiffness: 400, damping: 22 }}
                        className="rounded-2xl border border-white/80 bg-white/90 p-5 shadow-lg shadow-teal-200/20 backdrop-blur-sm"
                      >
                        <p className="text-sm text-stone-500">ラジオ体操</p>
                        <p className="mt-2 text-2xl font-semibold tabular-nums text-stone-900 sm:text-3xl">
                          約 {formatAmount(radioTaisoTimes ?? 0)} 回
                        </p>
                        <p className="mt-1 text-xs text-stone-500">
                          （1回=約{RADIO_TAISO_MIN}分 / {RADIO_TAISO_METS.toFixed(1)}{" "}
                          METs の目安）
                        </p>
                      </motion.div>

                      <motion.div
                        whileHover={{ y: -3 }}
                        transition={{ type: "spring", stiffness: 400, damping: 22 }}
                        className="rounded-2xl border border-white/80 bg-white/90 p-5 shadow-lg shadow-orange-200/20 backdrop-blur-sm"
                      >
                        <p className="text-sm text-stone-500">匍匐前進</p>
                        <p className="mt-2 text-2xl font-semibold tabular-nums text-stone-900 sm:text-3xl">
                          約 {formatAmount(crawlDistanceKm ?? 0)} km
                        </p>
                        <p className="mt-1 text-xs text-stone-500">
                          （{CRAWL_METS.toFixed(1)} METs / 速度{CRAWL_SPEED_KMH.toFixed(1)}{" "}
                          km/h の目安）
                        </p>
                      </motion.div>
                    </div>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
