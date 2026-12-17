"use client";
import { useEffect, useRef } from "react";

export type CelebrationDetail = { intensity?: "gentle" | "full" };
const EVENT = "veildrop:celebrate";

/** Fire the confetti cannon from anywhere on the client. */
export function celebrate(intensity: "gentle" | "full" = "full") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<CelebrationDetail>(EVENT, { detail: { intensity } }));
}

const COLORS = ["#10B981", "#22D3EE", "#F3BA2F", "#F472B6", "#A78BFA", "#FFFFFF"];
const DURATION = 4000;

type P = {
  x: number; y: number; vx: number; vy: number;
  w: number; h: number; rot: number; vr: number; tilt: number; vt: number;
  color: string; shape: "ribbon" | "rect" | "spark"; delay: number; life: number;
};

function rand(a: number, b: number) { return a + Math.random() * (b - a); }

function spawn(W: number, H: number, intensity: "gentle" | "full"): P[] {
  const out: P[] = [];
  const scale = intensity === "gentle" ? 0.55 : 1;
  const mk = (x: number, y: number, angle: number, speed: number, delay: number): P => {
    const ribbon = Math.random() < 0.45;
    return {
      x, y,
      vx: Math.cos(angle) * speed + rand(-1.2, 1.2),
      vy: Math.sin(angle) * speed + rand(-1, 1),
      w: ribbon ? rand(5, 8) : rand(6, 11),
      h: ribbon ? rand(14, 24) : rand(6, 10),
      rot: rand(0, Math.PI * 2), vr: rand(-0.25, 0.25),
      tilt: rand(0, Math.PI * 2), vt: rand(0.08, 0.2),
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      shape: Math.random() < 0.18 ? "spark" : ribbon ? "ribbon" : "rect",
      delay, life: rand(0.8, 1) * DURATION,
    };
  };
  // Twin side cannons shooting up and inward
  const side = Math.round(70 * scale);
  for (let i = 0; i < side; i++) {
    out.push(mk(-10, H * 0.78, rand(-Math.PI * 0.42, -Math.PI * 0.18), rand(16, 27), rand(0, 180)));
    out.push(mk(W + 10, H * 0.78, Math.PI + rand(Math.PI * 0.18, Math.PI * 0.42), rand(16, 27), rand(0, 180)));
  }
  // Top shower
  const top = Math.round(90 * scale);
  for (let i = 0; i < top; i++) out.push(mk(rand(0, W), rand(-H * 0.25, -10), Math.PI / 2, rand(1, 4), rand(0, 900)));
  // Center pop
  if (intensity === "full") {
    for (let i = 0; i < 50; i++) out.push(mk(W / 2, H * 0.38, rand(0, Math.PI * 2), rand(5, 15), rand(0, 60)));
  }
  return out;
}

export function ConfettiCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let particles: P[] = [];
    let raf = 0;
    let start = 0;
    let last = 0;
    let W = 0, H = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const drawStatic = () => {
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < 36; i++) {
        const x = (i * 97) % W, y = ((i * 173) % Math.round(H * 0.6)) + 20;
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = COLORS[i % COLORS.length];
        ctx.beginPath();
        const r = 3 + (i % 3);
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4, rr = k % 2 ? r * 0.4 : r * 1.6;
          ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
      window.setTimeout(() => ctx.clearRect(0, 0, W, H), 3000);
    };

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 16.667, 3) || 1;
      last = now;
      const t = now - start;
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      for (const p of particles) {
        const age = t - p.delay;
        if (age < 0) { alive++; continue; }
        if (age > p.life) continue;
        alive++;
        const drag = Math.pow(0.985, dt);
        p.vx *= drag;
        p.vy = p.vy * drag + 0.32 * dt;
        p.x += p.vx * dt + Math.sin(p.tilt) * 0.6 * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        p.tilt += p.vt * dt;
        const fade = age > p.life - 1100 ? Math.max(0, (p.life - age) / 1100) : 1;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.tilt)); // flutter
        if (p.shape === "spark") {
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color; ctx.shadowBlur = 10;
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4, rr = k % 2 ? 1.6 : 4.5;
            ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath(); ctx.fill();
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }
      if (alive > 0 && t < DURATION + 1200) raf = requestAnimationFrame(frame);
      else { particles = []; ctx.clearRect(0, 0, W, H); raf = 0; }
    };

    const onCelebrate = (e: Event) => {
      const intensity = (e as CustomEvent<CelebrationDetail>).detail?.intensity ?? "full";
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { drawStatic(); return; }
      resize();
      particles = particles.concat(spawn(W, H, intensity));
      start = performance.now();
      last = start;
      if (!raf) raf = requestAnimationFrame(frame);
    };
    window.addEventListener(EVENT, onCelebrate);
    return () => {
      window.removeEventListener(EVENT, onCelebrate);
      window.removeEventListener("resize", resize);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-50 h-full w-full" />;
}
