"use client";
import { useEffect, useRef } from "react";

// Parametric relief. Paint the far rows first so the ridge hides the grid behind it.
export default function Terrain() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!,
      ctx = c.getContext("2d")!;
    const sq = (n: number) => n * n;
    const hill = (x: number, y: number) => Math.exp(-sq(x) - sq(y));
    function project(u: number, v: number) {
      const h =
        263 * hill((u - 570 + 80 * v) / 138, (v - 0.32) / 0.24) +
        124 * hill((u - 285 - 100 * v) / 136, (v - 0.5) / 0.25) +
        155 * hill((u - 829 - 80 * v) / 160, (v - 0.44) / 0.3) +
        83 * hill((u - 625) / 180, (v - 0.8) / 0.16) +
        29 * Math.sin(u / 79 + v * 8) +
        15 * Math.sin(u / 39 - v * 9) +
        8 * Math.cos(u / 23 + v * 5);
      return [u + 120 * (v - 0.5), 357 + v * 234 - h, h];
    }
    function draw() {
      let w = c.clientWidth,
        h = c.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio, 2);
      c.width = w * dpr;
      c.height = h * dpr;
      ctx.setTransform(c.width / 900, 0, 0, c.height / 680, 0, 0);
      ctx.lineWidth = 0.7;
      for (let y = 15; y < 675; y += 60)
        for (let x = 0; x < 910; x += 60) {
          ctx.fillStyle = "#3b9dd118";
          ctx.fillRect(x, y, 60, 0.8);
          ctx.fillRect(x, y, 0.8, 60);
          ctx.fillStyle = "#82c8ee42";
          ctx.fillRect(x - 2, y, 5, 1);
          ctx.fillRect(x, y - 2, 1, 5);
        }
      let seed = 79;
      function random() {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      }
      for (let i = 0; i < 850; i++) {
        ctx.fillStyle = "rgba(126,202,255," + random() * 0.52 + ")";
        const r = random() * 1.7;
        ctx.fillRect(random() * 900, random() * 640, r, r);
      }
      const rows = 108;
      for (let i = 0; i <= rows; i++) {
        const v = i / rows,
          path = new Path2D();
        for (let u = -90; u <= 990; u += 3) {
          const [x, y] = project(u, v);
          path.lineTo(x, y);
        }
        const fill = new Path2D(path);
        fill.lineTo(1040, 710);
        fill.lineTo(-95, 710);
        fill.closePath();
        ctx.fillStyle = "#071424";
        ctx.fill(fill);
        const a = Math.min(1, Math.max(0.08, (1.12 - v) * 1.15));
        const grad = ctx.createLinearGradient(0, 100, 0, 605);
        grad.addColorStop(0, "#b6fbff");
        grad.addColorStop(0.28, "#4de4ff");
        grad.addColorStop(0.55, "#178ce3");
        grad.addColorStop(0.8, "#1266b3");
        grad.addColorStop(1, "#0a3553");
        ctx.globalAlpha = a;
        ctx.strokeStyle = grad;
        ctx.lineWidth = i % 10 === 0 ? 1.35 : 0.82;
        ctx.stroke(path);
        for (let u = -60; u < 965; u += 9) {
          const [x, y, z] = project(u, v),
            [px, py] = project(u, v - 1 / rows);
          ctx.globalAlpha = a * 0.43;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(px, py);
          ctx.lineWidth = 0.65;
          ctx.stroke();
          ctx.globalAlpha = Math.min(1, a * (random() * 0.9 + 0.32));
          ctx.fillStyle = z > 125 ? "#a0faff" : "#55ceff";
          const r = random() * 1.5 + 0.6;
          ctx.fillRect(x - r / 2, y - r / 2, r, r);
        }
        ctx.globalAlpha = 1;
      }
      for (const [u, v, len] of [
        [335, 0.47, 91],
        [541, 0.31, 67],
        [718, 0.64, 124],
        [470, 0.74, 81],
        [846, 0.41, 59],
      ]) {
        let [x, y] = project(u, v);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y - len);
        ctx.strokeStyle = "#79deff99";
        ctx.lineWidth = 1;
        ctx.stroke();
        const glow = ctx.createRadialGradient(x, y, 1, x, y, 40);
        glow.addColorStop(0, "#30dcffaf");
        glow.addColorStop(1, "#0099ff00");
        ctx.fillStyle = glow;
        ctx.fillRect(x - 40, y - 40, 80, 80);
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        ctx.strokeStyle = "#6bdcff";
        ctx.stroke();
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.arc(x, y, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#76e7ff";
        ctx.fillRect(x - 2, y - len - 2, 4, 4);
      }
    }
    const observer = new ResizeObserver(draw);
    observer.observe(c);
    return () => observer.disconnect();
  }, []);
  return <canvas aria-hidden="true" className="terrain" ref={ref} />;
}
