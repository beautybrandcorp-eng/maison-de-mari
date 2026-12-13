/**
 * Receipt Printer. Designed & built by Aakash Mehra (aakashmehra.com).
 *
 * A thermal printer seen from above, its paper slot facing up the screen. Press the red PRINT
 * button and the feed motor whirs while a receipt rises smoothly out of the slot, header first.
 * The paper is one continuous strip: press PRINT mid-print and it stops where it is; press it again
 * (or after it finishes) and a whole new receipt prints on, joined to what's already out. Pull the
 * strip (up or sideways) and it tears off along a zigzag edge and flies away.
 *
 * Every size is a multiple of --u, so the whole thing scales with the viewport. Sounds are
 * synthesized with WebAudio, so there are no asset files.
 *
 * Adapted for BeautyBrand Uz and Maison De Mari: order code and date from the real order, item variants, money
 * formatter, extra info rows, QR code (exchange / return link) instead of the barcode, localisable
 * labels, `autoPrint` to print as soon as it appears, configurable maker's mark and height.
 */
"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  MotionConfig,
  animate,
  motion,
  motionValue,
  useMotionValue,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { Volume2, VolumeX } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
/** склейка классов */
const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export type ReceiptItem = { name: string; qty: number; price: number; variant?: string };

export type ReceiptLabels = {
  order: string;
  subtotal: string;
  tax: (pct: number) => string;
  total: string;
  thanks: string;
  scan: string;
  print: string;
  printAria: string;
  hintIdle: string;
  hintPrinting: string;
  hintDone: string;
  paperAria: string;
  soundOn: string;
  soundOff: string;
};

const EN: ReceiptLabels = {
  order: "Order",
  subtotal: "Subtotal",
  tax: (pct) => `Tax ${pct}%`,
  total: "Total",
  thanks: "THANK YOU",
  scan: "Scan to exchange or return",
  print: "PRINT",
  printAria: "Print receipt",
  hintIdle: "Press print",
  hintPrinting: "Printing… press print to stop",
  hintDone: "Pull to tear it off, or print another",
  paperAria: "Receipt. Pull it, or press Enter, to tear it off.",
  soundOn: "Turn sound on",
  soundOff: "Turn sound off",
};

export type ReceiptPrinterProps = {
  store?: string;
  address?: string;
  items?: ReceiptItem[];
  currency?: string;
  /** Format a money amount; overrides `currency`. */
  formatMoney?: (n: number) => string;
  /** 0.1 = 10%; 0 hides the tax line. */
  taxRate?: number;
  /** Order code printed on the receipt (otherwise a running number). */
  orderCode?: string;
  /** Date line (otherwise now). */
  date?: string;
  /** Extra lines under the order number: pickup point, customer… */
  info?: [string, string][];
  /** Encode this in a QR code at the bottom instead of the barcode. */
  qrValue?: string;
  /** Print once as soon as it appears. */
  autoPrint?: boolean;
  /** Name moulded into the printer's case. */
  mark?: string;
  labels?: Partial<ReceiptLabels>;
  /** Height of the stage; defaults to the full viewport. */
  stageHeight?: string;
  onPrint?: (order: number) => void;
  className?: string;
};

const ITEMS: ReceiptItem[] = [
  { name: "Cola", qty: 2, price: 100 },
  { name: "Melon soda", qty: 1, price: 90 },
  { name: "Peach", qty: 1, price: 120 },
  { name: "Rice crackers", qty: 1, price: 180 },
];

/** One design unit. The stage is 440 x 930 units. */
const u = (n: number) => `calc(var(--u) * ${n})`;
const W = 440;
const H = 930;
const SLOT_Y = 690; // where the paper comes out
const PAPER_W = 300;
const PAPER_X = (W - PAPER_W) / 2;

type Receipt = {
  id: number;
  order: number;
  date: string;
  frac: MotionValue<number>;
};
type Phase = "idle" | "printing" | "stopped";

export function ReceiptPrinter({
  store = "Fizz & Co.",
  address = "12 Harbor Street, Lisbon",
  items = ITEMS,
  currency = "¥",
  formatMoney,
  taxRate = 0.1,
  orderCode,
  date,
  info,
  qrValue,
  autoPrint,
  mark = "skyrmo",
  labels,
  stageHeight = "100dvh",
  onPrint,
  className,
}: ReceiptPrinterProps) {
  const L: ReceiptLabels = { ...EN, ...labels };
  // The paper is one continuous strip: every print joins a new receipt onto the end of it.
  const [strip, setStrip] = useState([] as Receipt[]);
  const [flying, setFlying] = useState(
    null as null | {
      strip: Receipt[];
      x: number;
      y: number;
      vx: number;
      vy: number;
    },
  );
  const [phase, setPhase] = useState("idle" as Phase);
  const [pressed, setPressed] = useState(false);
  const [soundOff, setSoundOff] = useState(false);
  const order = useRef(426);
  const nextId = useRef(0);
  const feeding = useRef(null as null | { stop: () => void });

  const pullX = useMotionValue(0);
  const pullY = useMotionValue(0);
  const pullR = useTransform(pullX, (x) => x * 0.04);
  const drag = useRef(
    null as null | {
      x0: number;
      y0: number;
      lx: number;
      ly: number;
      lt: number;
      vx: number;
      vy: number;
    },
  );

  const lines = 22 + items.length + (info?.length ?? 0); // roughly how long one receipt takes

  useEffect(() => () => feeding.current?.stop(), []);

  /** Print a whole new receipt onto the end of the strip. */
  const printOne = () => {
    order.current += 1;
    const r: Receipt = {
      id: nextId.current++,
      order: order.current,
      date:
        date ??
        new Date().toLocaleString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
      frac: motionValue(0),
    };
    setStrip((s) => [...s, r]);
    setPhase("printing");
    onPrint?.(order.current);

    const dur = 0.9 + lines * 0.1;
    const stopSound = sfx.feed(dur);
    // a steady feed: it eases off the line for a beat, runs at an even speed, then stops
    const a = animate(r.frac, 1, { duration: dur, ease: [0.4, 0, 0.9, 1] });
    feeding.current = {
      stop: () => {
        a.stop();
        stopSound();
      },
    };
    a.then(() => {
      if (r.frac.get() < 0.999) return; // stopped early
      feeding.current = null;
      setPhase("stopped");
      sfx.done();
    });
  };

  // print once on arrival (the click that placed the order has already unlocked the audio)
  useEffect(() => {
    if (!autoPrint) return;
    const id = setTimeout(() => {
      sfx.unlock();
      printOne();
    }, 450);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPrint]);

  const stopFeed = () => {
    feeding.current?.stop();
    feeding.current = null;
    setPhase("stopped");
  };

  /** Rip the whole strip off at the slot; it flies away with the given velocity. */
  const tear = (vx: number, vy: number) => {
    if (!strip.length) return;
    feeding.current?.stop();
    feeding.current = null;
    sfx.rip();
    setFlying({ strip, x: pullX.get(), y: pullY.get(), vx, vy });
    setStrip([]);
    setPhase("idle");
    pullX.set(0);
    pullY.set(0);
  };

  // PRINT: stops the feed if it's running, otherwise prints another receipt onto the strip.
  const print = () => {
    sfx.unlock();
    sfx.button();
    setPressed(true);
    setTimeout(() => setPressed(false), 140);
    if (phase === "printing") stopFeed();
    else setTimeout(printOne, 160);
  };

  /* Pulling the strip: it gives a little (it's still attached), then rips. */
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    sfx.unlock();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      x0: e.clientX,
      y0: e.clientY,
      lx: e.clientX,
      ly: e.clientY,
      lt: e.timeStamp,
      vx: 0,
      vy: 0,
    };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dt = Math.max(1, e.timeStamp - d.lt);
    d.vx = ((e.clientX - d.lx) / dt) * 1000;
    d.vy = ((e.clientY - d.ly) / dt) * 1000;
    d.lx = e.clientX;
    d.ly = e.clientY;
    d.lt = e.timeStamp;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    // stretch with resistance; pushing it back into the printer does nothing
    pullX.set(dx * 0.3);
    pullY.set(Math.min(0, dy) * 0.3);
    if (Math.hypot(dx, Math.min(0, dy)) > 80) {
      drag.current = null;
      tear(d.vx || dx * 8, Math.min(d.vy, -300));
    }
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    animate(pullX, 0, { type: "spring", stiffness: 500, damping: 22 });
    animate(pullY, 0, { type: "spring", stiffness: 500, damping: 22 });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      tear(0, -900);
    }
  };

  const total = items.reduce((t, i) => t + i.qty * i.price, 0);
  const tax = Math.round(total * taxRate);
  const money = formatMoney ?? ((n: number) => `${currency}${n.toLocaleString("en-US")}`);
  const paper: PaperProps = { store, address, items, money, total, tax, taxRate, orderCode, info, qrValue, L };
  const hint = phase === "printing" ? L.hintPrinting : strip.length ? L.hintDone : L.hintIdle;

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={cn(
          "relative grid w-full place-items-center overflow-hidden font-sans text-[#2b2a27]",
          className,
        )}
        style={
          {
            minHeight: stageHeight,
            "--u": `min((100vw - 32px) / 440, (${stageHeight} - 24px) / 930)`,
            background:
              "radial-gradient(80% 70% at 50% 35%, #f3ece3 0%, #e6dacb 55%, #d9cab8 100%)",
          } as CSSProperties
        }
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35] mix-blend-multiply"
          style={{ backgroundImage: GRAIN }}
        />

        {/* sound on / off */}
        <button
          type="button"
          onClick={() => {
            const next = !soundOff;
            setSoundOff(next);
            setMuted(next);
            if (!next) {
              sfx.unlock();
              sfx.button();
            }
          }}
          aria-label={soundOff ? L.soundOn : L.soundOff}
          aria-pressed={soundOff}
          className="absolute right-4 bottom-4 z-40 grid size-10 cursor-pointer place-items-center rounded-full bg-white/70 text-[#2b2a27] shadow-[0_1px_2px_rgb(0_0_0/0.08),0_6px_16px_-8px_rgb(0_0_0/0.3)] ring-1 ring-black/5 backdrop-blur transition-[transform,background-color] duration-200 hover:bg-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b9895a]"
        >
          {soundOff ? (
            <VolumeX className="size-[18px]" strokeWidth={2} />
          ) : (
            <Volume2 className="size-[18px]" strokeWidth={2} />
          )}
        </button>

        <div className="relative" style={{ width: u(W), height: u(H) }}>
          {/* the strip, rising out of the slot; clipped at the slot so it comes from inside, free to run off the top */}
          <div
            className="pointer-events-none absolute z-10 overflow-hidden"
            style={{
              left: u(PAPER_X - 40),
              width: u(PAPER_W + 80),
              top: u(-3000),
              height: u(SLOT_Y + 3000),
            }}
          >
            {strip.length > 0 && (
              <motion.div
                role="button"
                tabIndex={0}
                aria-label={L.paperAria}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                onKeyDown={onKey}
                className="pointer-events-auto absolute bottom-0 cursor-grab touch-none outline-none focus-visible:ring-2 focus-visible:ring-[#b9895a]/60 active:cursor-grabbing"
                style={{
                  left: u(40),
                  width: u(PAPER_W),
                  x: pullX,
                  y: pullY,
                  rotate: pullR,
                  transformOrigin: "50% 100%",
                }}
              >
                <Strip strip={strip} paper={paper} />
              </motion.div>
            )}
          </div>

          {/* the strip that got torn off */}
          {flying && (
            <motion.div
              className="pointer-events-none absolute z-30"
              style={{
                left: u(PAPER_X),
                width: u(PAPER_W),
                bottom: u(H - SLOT_Y),
                transformOrigin: "50% 100%",
                WebkitMask: ZIGZAG_BOTTOM,
                mask: ZIGZAG_BOTTOM,
              }}
              initial={{
                x: flying.x,
                y: flying.y,
                rotate: flying.x * 0.04,
                opacity: 1,
              }}
              animate={{
                x: flying.x + flying.vx * 0.55,
                y: flying.y + flying.vy * 0.55 - 120,
                rotate:
                  flying.x * 0.04 +
                  flying.vx * 0.03 +
                  (flying.vx >= 0 ? 14 : -14),
                opacity: 0,
              }}
              transition={{
                duration: 0.85,
                ease: [0.2, 0.7, 0.3, 1],
                opacity: { duration: 0.85, ease: "easeIn" },
              }}
              onAnimationComplete={() => setFlying(null)}
            >
              <Strip strip={flying.strip} paper={paper} />
            </motion.div>
          )}

          {/* ---- the printer (PRINTER-DESIGN.md): ivory body in a rose-gold rim, espresso control panel, one red key ---- */}
          <div
            className="absolute"
            style={{ left: u(20), top: u(640), width: u(400), height: u(240) }}
          >
            {/* the object on the table: long soft shadow and a tight contact shadow */}
            <div
              aria-hidden
              className="absolute"
              style={{ inset: `${u(30)} ${u(16)} ${u(-20)} ${u(16)}`, borderRadius: u(60), background: "rgb(70 45 25 / 0.42)", filter: `blur(${u(22)})`, transform: `translateY(${u(16)})` }}
            />
            <div
              aria-hidden
              className="absolute"
              style={{ inset: `${u(8)} ${u(12)} ${u(-3)}`, borderRadius: u(54), background: "rgb(60 38 20 / 0.45)", filter: `blur(${u(4)})` }}
            />

            {/* rose-gold rim */}
            <div className="absolute inset-0" style={{ borderRadius: u(52), background: GOLD, boxShadow: `inset 0 ${u(1)} 0 rgb(255 255 255 / 0.6)` }} />
            {/* ivory body */}
            <div
              className="absolute overflow-hidden"
              style={{
                inset: u(2.5),
                borderRadius: u(50),
                background: "linear-gradient(180deg, #fbf7f1 0%, #f4ede3 30%, #efe6da 60%, #e6dacb 100%)",
                boxShadow: `inset 0 ${u(2)} ${u(1)} rgb(255 255 255 / 0.9), inset 0 ${u(-4)} ${u(6)} rgb(150 120 90 / 0.25)`,
              }}
            >
              <div className="absolute inset-0 opacity-[0.18] mix-blend-multiply" style={{ backgroundImage: GRAIN }} />
              <div aria-hidden className="absolute" style={{ left: "8%", right: "8%", top: u(-60), height: u(140), background: "radial-gradient(closest-side, rgb(255 255 255 / 0.7), transparent)" }} />
            </div>

            {/* cover: a separate moulding over the paper bay, closed by a gold seam */}
            <div
              aria-hidden
              className="absolute"
              style={{
                left: u(10),
                right: u(10),
                top: u(8),
                height: u(84),
                borderRadius: `${u(42)} ${u(42)} ${u(8)} ${u(8)}`,
                background: "linear-gradient(180deg, #fdfaf5 0%, #f5eee4 60%, #eee5d8 100%)",
                boxShadow: `inset 0 ${u(1.5)} 0 rgb(255 255 255), 0 ${u(2)} ${u(4)} rgb(120 90 60 / 0.18)`,
              }}
            />
            <div
              aria-hidden
              className="absolute"
              style={{ left: u(12), right: u(12), top: u(93), height: u(2), borderRadius: u(2), background: GOLD, boxShadow: `0 ${u(1)} ${u(2)} rgb(120 80 40 / 0.35)` }}
            />

            {/* paper slot with a warm glow underneath */}
            <div
              className="absolute overflow-hidden"
              style={{
                left: u(PAPER_X - 20 - 20),
                width: u(PAPER_W + 40),
                top: u(SLOT_Y - 640 - 8),
                height: u(16),
                borderRadius: u(8),
                background: "linear-gradient(180deg, #0c0907 0%, #1b1411 60%, #2a201b 100%)",
                boxShadow: `inset 0 ${u(3)} ${u(4)} rgb(0 0 0 / 0.95), 0 0 0 ${u(1.2)} rgb(185 137 90 / 0.8), 0 ${u(1.5)} 0 ${u(1.2)} rgb(255 255 255 / 0.85)`,
              }}
            />
            <div
              aria-hidden
              className="absolute"
              style={{ left: u(PAPER_X - 20 - 6), width: u(PAPER_W + 12), top: u(SLOT_Y - 640 + 10), height: u(3), borderRadius: u(3), background: "#ffd9a0", filter: `blur(${u(2.5)})`, opacity: 0.85 }}
            />
            {/* paper lip waiting in the slot */}
            {!strip.length && (
              <div
                className="absolute bg-[#fbfaf6]"
                style={{
                  left: u(PAPER_X - 20),
                  width: u(PAPER_W),
                  top: u(SLOT_Y - 640 - 9),
                  height: u(9),
                  WebkitMask: ZIGZAG_TOP,
                  mask: ZIGZAG_TOP,
                }}
              />
            )}

            {/* gold screws on the cover */}
            {[30, 370].map((x) => (
              <span
                key={x}
                aria-hidden
                className="absolute rounded-full"
                style={{
                  left: u(x - 6),
                  top: u(70),
                  width: u(12),
                  height: u(12),
                  background: "radial-gradient(circle at 35% 30%, #fff3dc, #d9b083 50%, #8c6239)",
                  boxShadow: `inset 0 0 0 ${u(0.6)} rgb(90 60 30 / 0.35), 0 ${u(1)} ${u(1)} rgb(90 60 30 / 0.3)`,
                }}
              >
                <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-[35deg] bg-[#7a5530]" style={{ width: u(7), height: u(1.2) }} />
              </span>
            ))}

            {/* left column: speaker grille with the monogram, the brand in script, the spec between hairlines */}
            <div
              aria-hidden
              className="absolute"
              style={{
                left: u(30),
                top: u(110),
                width: u(150),
                height: u(54),
                borderRadius: u(27),
                backgroundImage: "radial-gradient(circle, rgb(110 80 55 / 0.6) 0 30%, rgb(255 255 255 / 0.7) 38%, transparent 46%)",
                backgroundSize: `${u(8)} ${u(8)}`,
                backgroundPosition: "center",
                WebkitMask: "radial-gradient(ellipse 50% 50% at 50% 50%, #000 70%, transparent 100%)",
                mask: "radial-gradient(ellipse 50% 50% at 50% 50%, #000 70%, transparent 100%)",
              }}
            />
            {/* the monogram sits on a clear patch of the grille */}
            <span
              aria-hidden
              className="absolute"
              style={{ left: u(80), top: u(114), width: u(50), height: u(46), borderRadius: "50%", background: "radial-gradient(closest-side, #f1e9de 72%, rgb(241 233 222 / 0))" }}
            />
            <span
              aria-hidden
              className="font-script absolute select-none text-center"
              style={{ left: u(30), width: u(150), top: u(118), fontSize: u(30), lineHeight: 1.2, ...ENGRAVED_GOLD }}
            >
              M
            </span>
            <span
              aria-hidden
              className="font-script absolute select-none whitespace-nowrap text-center"
              style={{ left: u(14), width: u(182), top: u(170), fontSize: u(24), lineHeight: 1.2, ...ENGRAVED_GOLD }}
            >
              {mark}
            </span>
            <span
              aria-hidden
              className="absolute flex select-none items-center justify-center font-medium uppercase"
              style={{ left: u(30), width: u(150), top: u(206), gap: u(7), fontSize: u(6.5), letterSpacing: "0.26em", color: "#6f5f52", textShadow: `0 ${u(0.8)} 0 rgb(255 255 255 / 0.9)` }}
            >
              <span className="block flex-1" style={{ height: u(0.8), background: "rgb(111 95 82 / 0.4)" }} />
              Thermal · 80 mm
              <span className="block flex-1" style={{ height: u(0.8), background: "rgb(111 95 82 / 0.4)" }} />
            </span>

            {/* right column: espresso control panel in a rose-gold rim */}
            <div className="absolute" style={{ left: u(196), top: u(108), width: u(184), height: u(116), borderRadius: u(27.5), background: GOLD, boxShadow: `0 ${u(2)} ${u(5)} rgb(90 60 30 / 0.3)` }} />
            <div
              className="absolute"
              style={{
                left: u(197.5),
                top: u(109.5),
                width: u(181),
                height: u(113),
                borderRadius: u(26),
                background: "linear-gradient(160deg, #3a2e28 0%, #2a211c 40%, #1c1512 75%, #16110e 100%)",
                boxShadow: `inset 0 ${u(1.5)} 0 rgb(255 236 210 / 0.12), inset 0 ${u(-3)} ${u(6)} rgb(0 0 0 / 0.55)`,
              }}
            >
              {/* LEDs with their labels */}
              <div className="absolute flex flex-col" style={{ left: u(16), top: u(20), gap: u(13) }}>
                <span className="flex items-center" style={{ gap: u(8) }}>
                  <span className="block rounded-full" style={{ width: u(7), height: u(7), background: "#6ff08a", boxShadow: `0 0 ${u(7)} rgb(111 240 138 / 0.9), inset 0 ${u(-1)} ${u(1)} rgb(0 70 20 / 0.5)` }} />
                  <span className="font-semibold uppercase" style={{ fontSize: u(7), letterSpacing: "0.2em", color: "#e9dccb" }}>Power</span>
                </span>
                <span className="flex items-center" style={{ gap: u(8) }}>
                  <motion.span
                    className="block rounded-full"
                    style={{ width: u(7), height: u(7) }}
                    animate={
                      phase === "printing"
                        ? { backgroundColor: ["#ffb347", "#5c3c10", "#ffb347"], boxShadow: [`0 0 ${u(7)} #ffb347`, "0 0 0px #ffb347", `0 0 ${u(7)} #ffb347`] }
                        : { backgroundColor: "#ffb347", boxShadow: `0 0 ${u(5)} rgb(255 179 71 / 0.7)` }
                    }
                    transition={phase === "printing" ? { duration: 0.5, repeat: Infinity } : { duration: 0.3 }}
                  />
                  <span className="font-semibold uppercase" style={{ fontSize: u(7), letterSpacing: "0.2em", color: "#e9dccb" }}>Paper</span>
                </span>
              </div>
              <span aria-hidden className="absolute block" style={{ left: u(16), top: u(66), width: u(62), height: u(0.8), background: "rgb(233 220 203 / 0.25)" }} />
              {/* FEED: a small pill that also prints */}
              <button
                type="button"
                onClick={print}
                tabIndex={-1}
                aria-hidden
                className="absolute grid cursor-pointer place-items-center rounded-full font-semibold uppercase transition-transform active:scale-95"
                style={{
                  left: u(14),
                  top: u(76),
                  width: u(62),
                  height: u(22),
                  fontSize: u(7),
                  letterSpacing: "0.2em",
                  color: "#e9dccb",
                  background: "linear-gradient(180deg, #4a3c35, #2a211c)",
                  boxShadow: `inset 0 ${u(1)} 0 rgb(255 236 210 / 0.18), 0 ${u(1.5)} ${u(3)} rgb(0 0 0 / 0.6)`,
                }}
              >
                Feed
              </button>

              {/* PRINT: knurled rose-gold bezel, glossy red cap */}
              <button
                type="button"
                onClick={print}
                aria-label={L.printAria}
                className="absolute grid cursor-pointer place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9b083]"
                style={{
                  left: u(87),
                  top: u(12.5),
                  width: u(88),
                  height: u(88),
                  background: `repeating-conic-gradient(from 0deg, rgb(255 244 225 / 0.55) 0deg 2deg, rgb(110 70 35 / 0.35) 2deg 4deg), conic-gradient(from 210deg, #f6e1c4, #b9895a, #f2d6ae, #8c6239, #e8c393, #b08048, #f6e1c4)`,
                  boxShadow: `inset 0 0 0 ${u(1)} rgb(255 255 255 / 0.5), 0 ${u(3)} ${u(8)} rgb(0 0 0 / 0.6)`,
                }}
              >
                <span aria-hidden className="absolute rounded-full" style={{ inset: u(6), background: GOLD, boxShadow: `inset 0 ${u(1)} ${u(2)} rgb(0 0 0 / 0.4)` }} />
                <span aria-hidden className="absolute rounded-full" style={{ inset: u(8.5), background: "#120c09", boxShadow: `inset 0 ${u(2)} ${u(3)} rgb(0 0 0 / 0.9)` }} />
                <span
                  className="relative grid place-items-center rounded-full font-bold uppercase text-white transition-[transform,box-shadow,filter] duration-100"
                  style={{
                    width: u(66),
                    height: u(66),
                    fontSize: u(11),
                    letterSpacing: "0.06em",
                    background: "radial-gradient(circle at 40% 28%, #ff9a8c 0%, #ff5a48 16%, #ef3a2c 40%, #c71f14 70%, #7e0c07 100%)",
                    boxShadow: pressed
                      ? `inset 0 ${u(3)} ${u(6)} rgb(80 0 0 / 0.6)`
                      : `inset 0 ${u(-4)} ${u(6)} rgb(80 0 0 / 0.5), inset 0 ${u(2)} ${u(2)} rgb(255 210 200 / 0.7), 0 ${u(4)} ${u(6)} rgb(0 0 0 / 0.55)`,
                    transform: pressed ? `translateY(${u(2)}) scale(0.96)` : "none",
                    filter: pressed ? "brightness(0.92)" : "none",
                    textShadow: `0 ${u(1)} ${u(1)} rgb(100 0 0 / 0.6)`,
                  }}
                >
                  <span aria-hidden className="pointer-events-none absolute rounded-full" style={{ left: u(13), top: u(7), width: u(30), height: u(14), background: "radial-gradient(closest-side, rgb(255 255 255 / 0.8), transparent)" }} />
                  <span className="relative">{L.print}</span>
                </span>
              </button>
            </div>
          </div>

          {/* tear bar: a brass rod with ball ends across the slot (the paper runs in front of it) */}
          <div
            aria-hidden
            className="absolute z-[5]"
            style={{
              left: u(PAPER_X - 34),
              width: u(PAPER_W + 68),
              top: u(SLOT_Y - 15),
              height: u(5),
              borderRadius: u(3),
              background: "linear-gradient(180deg, #fff1d8 0%, #e2bd8b 40%, #a9784a 80%, #7d5530 100%)",
              boxShadow: `0 ${u(1.5)} ${u(2)} rgb(60 35 15 / 0.45)`,
            }}
          />
          {[PAPER_X - 40, PAPER_X + PAPER_W + 30].map((x) => (
            <span
              key={x}
              aria-hidden
              className="absolute z-[5] rounded-full"
              style={{
                left: u(x),
                top: u(SLOT_Y - 18.5),
                width: u(10),
                height: u(12),
                background: "radial-gradient(circle at 38% 30%, #fff4e0, #d9b083 50%, #7d5530)",
                boxShadow: `0 ${u(1.5)} ${u(2)} rgb(60 35 15 / 0.45)`,
              }}
            />
          ))}

          {/* hint between hairlines */}
          <motion.p
            key={hint}
            aria-live="polite"
            initial={{ opacity: 0, y: 4, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            className="absolute inset-x-0 flex items-center justify-center text-center text-[#7d6e61]"
            style={{ top: u(898), fontSize: u(11.5), letterSpacing: "0.08em", gap: u(10), whiteSpace: "nowrap" }}
          >
            <span aria-hidden className="block shrink-0" style={{ width: u(24), height: u(0.8), background: "rgb(125 110 97 / 0.45)" }} />
            {hint}
            <span aria-hidden className="block shrink-0" style={{ width: u(24), height: u(0.8), background: "rgb(125 110 97 / 0.45)" }} />
          </motion.p>
        </div>
      </div>
    </MotionConfig>
  );
}

/* ---------------------------------------------------------------------------
 * The paper
 * ------------------------------------------------------------------------- */

const ZIGZAG_TOP =
  "conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) 50% / calc(var(--u) * 12) 100%";
const ZIGZAG_BOTTOM =
  "conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% / calc(var(--u) * 12) 100%";

function Row({ l, r, strong }: { l: string; r: string; strong?: boolean }) {
  return (
    <div
      className={cn("flex justify-between gap-3", strong && "font-bold")}
      style={{ fontSize: u(strong ? 14 : 11.5) }}
    >
      <span className="min-w-0 break-words">{l}</span>
      <span className="shrink-0 tabular-nums">{r}</span>
    </div>
  );
}

function Rule() {
  return (
    <div
      className="border-t border-dashed border-[#2a2a2a]/50"
      style={{ margin: `${u(9)} 0` }}
    />
  );
}

type PaperProps = {
  store: string;
  address: string;
  items: ReceiptItem[];
  money: (n: number) => string;
  total: number;
  tax: number;
  taxRate: number;
  orderCode?: string;
  info?: [string, string][];
  qrValue?: string;
  L: ReceiptLabels;
};

/** The strip: receipts joined end to end, each shown as far as it has printed. */
function Strip({ strip, paper }: { strip: Receipt[]; paper: PaperProps }) {
  return (
    <div
      style={{ boxShadow: `0 ${u(10)} ${u(24)} ${u(-6)} rgb(40 35 25 / 0.35)` }}
    >
      {strip.map((r, i) => (
        <Segment key={r.id} receipt={r} first={i === 0} paper={paper} />
      ))}
    </div>
  );
}

function Segment({
  receipt,
  first,
  paper,
}: {
  receipt: Receipt;
  first: boolean;
  paper: PaperProps;
}) {
  const inner = useRef(null as HTMLDivElement | null);
  const full = useMotionValue(0); // the whole receipt's height, measured
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    full.set(el.offsetHeight);
    const ro = new ResizeObserver(() => full.set(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [full]);
  // only the printed part exists yet; as it grows, everything above it rises out of the slot
  const height = useTransform(() => receipt.frac.get() * full.get());
  return (
    <motion.div className="relative overflow-hidden" style={{ height }}>
      <div ref={inner}>
        <Paper receipt={receipt} first={first} {...paper} />
      </div>
    </motion.div>
  );
}

function Paper({
  receipt,
  first,
  store,
  address,
  items,
  money,
  total,
  tax,
  taxRate,
  orderCode,
  info,
  qrValue,
  L,
}: PaperProps & { receipt: Receipt; first?: boolean }) {
  const code = orderCode ?? String(receipt.order).padStart(4, "0");
  const bars = Array.from(
    { length: 46 },
    (_, i) => ((receipt.order * (i + 7) * 31 + i * i) % 3) + 1,
  );

  return (
    <div
      className="relative font-mono text-[#262624]"
      style={{
        padding: `${u(22)} ${u(22)} ${u(30)}`,
        lineHeight: 1.55,
        background:
          "linear-gradient(90deg, #f1f0eb 0%, #fdfdfa 6%, #fdfdfa 94%, #eeede8 100%)",
      }}
    >
      {/* thermal print is never quite black */}
      <div style={{ opacity: 0.88, filter: "blur(0.15px)" }}>
        <div className="text-center">
          <div
            className="font-bold tracking-[0.08em] uppercase"
            style={{ fontSize: u(17) }}
          >
            {store}
          </div>
          <div style={{ fontSize: u(10.5) }}>{address}</div>
        </div>
        <Rule />
        <Row l={`${L.order} #${code}`} r="" />
        <Row l={receipt.date} r="" />
        {info?.map(([k, v]) => <Row key={k} l={`${k}: ${v}`} r="" />)}
        <Rule />
        {items.map((it, i) => (
          <Row
            key={`${it.name}-${it.variant ?? ""}-${i}`}
            l={`${it.qty} x ${it.name}${it.variant ? ` (${it.variant})` : ""}`}
            r={money(it.qty * it.price)}
          />
        ))}
        <Rule />
        {taxRate > 0 && (
          <>
            <Row l={L.subtotal} r={money(total)} />
            <Row l={L.tax(Math.round(taxRate * 100))} r={money(tax)} />
            <div style={{ height: u(6) }} />
          </>
        )}
        <Row l={L.total} r={money(total + tax)} strong />
        <Rule />
        {qrValue ? (
          <div className="flex flex-col items-center" style={{ marginTop: u(6), gap: u(6) }}>
            <QRCodeSVG
              value={qrValue}
              level="M"
              marginSize={0}
              bgColor="transparent"
              fgColor="#262624"
              style={{ width: u(116), height: u(116) }}
            />
            <div className="text-center" style={{ fontSize: u(9.5) }}>
              {L.scan}
            </div>
          </div>
        ) : (
          <div
            className="flex items-stretch justify-center"
            style={{ height: u(46), gap: u(1.5), marginTop: u(6) }}
          >
            {bars.map((w, i) => (
              <span
                key={i}
                className="bg-[#262624]"
                style={{ width: u(w * 1.4), opacity: i % 5 === 0 ? 0.85 : 1 }}
              />
            ))}
          </div>
        )}
        <div
          className="text-center tracking-[0.3em]"
          style={{ fontSize: u(9.5), marginTop: u(4) }}
        >
          {code}
        </div>
        {/* монограмма между волосяными линиями (PRINTER-DESIGN.md) */}
        <div className="flex items-center justify-center" style={{ gap: u(10), marginTop: u(12) }}>
          <span className="block flex-1 bg-[#262624]/40" style={{ height: u(0.8) }} />
          <span className="font-script" style={{ fontSize: u(18), lineHeight: 1 }}>M</span>
          <span className="block flex-1 bg-[#262624]/40" style={{ height: u(0.8) }} />
        </div>
        <div
          className="text-center font-semibold tracking-[0.24em]"
          style={{ fontSize: u(12), marginTop: u(8) }}
        >
          {L.thanks}
        </div>
      </div>
      {/* the top end of the strip curls a touch */}
      {first && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0"
          style={{
            height: u(26),
            background:
              "linear-gradient(180deg, rgb(0 0 0 / 0.07), transparent)",
          }}
        />
      )}
    </div>
  );
}

/** розовое золото (PRINTER-DESIGN.md): всегда градиент, свет сверху */
const GOLD = "linear-gradient(180deg, #f6e1c4 0%, #d9b083 35%, #b9895a 70%, #8c6239 100%)";
/** рукописная подпись бренда: золото с гравировкой */
const ENGRAVED_GOLD: CSSProperties = {
  backgroundImage: "linear-gradient(180deg, #d9b083 0%, #b9895a 50%, #8c6239 100%)",
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
  filter: "drop-shadow(0 1px 0 rgb(255 255 255 / 0.9)) drop-shadow(0 -0.5px 0 rgb(90 60 30 / 0.35))",
};

const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .45 0 0 0 0 .4 0 0 0 .5 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/* ---------------------------------------------------------------------------
 * Sound: tiny WebAudio synth, created on the first touch
 * ------------------------------------------------------------------------- */

let audio: AudioContext | null = null;
const ac = () => (audio ??= new AudioContext());
let master: GainNode | null = null;
let muted = false;
/** Where every sound goes: one gain node, so muting silences everything at once. */
const globalOut = () => {
  const c = ac();
  if (!master) {
    master = c.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(c.destination);
  }
  return master;
};
const setMuted = (m: boolean) => {
  muted = m;
  if (master) master.gain.value = m ? 0 : 1;
};

function tone(
  freq: number,
  dur: number,
  o: { type?: OscillatorType; gain?: number; at?: number; to?: number } = {},
) {
  const c = ac();
  const t = c.currentTime + (o.at ?? 0);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.15, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(globalOut());
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(
  dur: number,
  o: {
    at?: number;
    gain?: number;
    freq?: number;
    type?: BiquadFilterType;
  } = {},
) {
  const c = ac();
  const t = c.currentTime + (o.at ?? 0);
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = o.type ?? "lowpass";
  f.frequency.value = o.freq ?? 800;
  const g = c.createGain();
  g.gain.setValueAtTime(o.gain ?? 0.3, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(globalOut());
  src.start(t);
}

const sfx = {
  unlock: () => void ac().resume(),
  button: () => {
    noise(0.02, { freq: 1300, type: "bandpass", gain: 0.6 });
    tone(230, 0.05, { gain: 0.08, to: 160 });
  },
  /**
   * The feed motor: a filtered sawtooth whine, chopped fast like a stepper advancing line by line,
   * with a little paper hiss on top. Fades in and out. Returns a stop for when the feed is cut short.
   */
  feed: (dur: number) => {
    const c = ac();
    const t = c.currentTime;
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.06, t + 0.06);
    out.gain.setValueAtTime(0.06, t + Math.max(0.07, dur - 0.1));
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    out.connect(globalOut());

    const chop = c.createGain(); // swings 0.16..1 at the line rate
    chop.gain.value = 0.58;
    const lfo = c.createOscillator();
    lfo.type = "square";
    lfo.frequency.value = 34;
    const depth = c.createGain();
    depth.gain.value = 0.42;
    lfo.connect(depth).connect(chop.gain);
    chop.connect(out);

    const motor = c.createOscillator();
    motor.type = "sawtooth";
    motor.frequency.setValueAtTime(290, t);
    motor.frequency.linearRampToValueAtTime(320, t + dur);
    const body = c.createBiquadFilter();
    body.type = "bandpass";
    body.frequency.value = 1300;
    body.Q.value = 1.4;
    motor.connect(body).connect(chop);

    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const hiss = c.createBufferSource();
    hiss.buffer = buf;
    const air = c.createBiquadFilter();
    air.type = "bandpass";
    air.frequency.value = 5200;
    air.Q.value = 0.8;
    const hissGain = c.createGain();
    hissGain.gain.value = 0.35;
    hiss.connect(air).connect(hissGain).connect(chop);

    for (const n of [lfo, motor, hiss]) {
      n.start(t);
      n.stop(t + dur + 0.05);
    }
    return () => {
      const now = c.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), now);
      out.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    };
  },
  done: () => {
    tone(1568, 0.09, { gain: 0.03 });
    tone(2093, 0.14, { at: 0.08, gain: 0.025 });
  },
  /** Paper tearing across the serrated bar: a quick run of uneven crackles. */
  rip: () => {
    for (let i = 0; i < 12; i++)
      noise(0.018 + Math.random() * 0.02, {
        at: i * 0.02 + Math.random() * 0.01,
        freq: 2200 + Math.random() * 3000,
        type: "highpass",
        gain: 0.25 + Math.random() * 0.3,
      });
  },
  cut: () => {
    noise(0.04, { freq: 3000, type: "highpass", gain: 0.5 });
    tone(900, 0.04, { gain: 0.05 });
  },
};
