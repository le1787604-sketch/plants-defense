import * as React from "react";
import { useSettings } from "@/hooks/use-settings";

function hexToRGB(hex: string) {
  if (!hex) return "59, 130, 246"; // fallback blue
  const r = parseInt(hex.slice(1, 3), 16),
        g = parseInt(hex.slice(3, 5), 16),
        b = parseInt(hex.slice(5, 7), 16);
  return `${r}, ${g}, ${b}`;
}

export function MouseGlow() {
  const [pos, setPos] = React.useState({ x: -999, y: -999 });
  const [isClicking, setIsClicking] = React.useState(false);
  const [hue, setHue] = React.useState(0);
  const hueRef = React.useRef(0);
  const rafRef = React.useRef<number>();
  
  const { mouseGlowEnabled, mouseGlowMode, mouseGlowColor, mouseGlowBrightness, mouseGlowSize } = useSettings();

  // Cycle hue via rAF for smooth RGB color shift
  React.useEffect(() => {
    const tick = () => {
      hueRef.current = (hueRef.current + (mouseGlowMode === "rgb_wave" ? 2.5 : 0.7)) % 360;
      setHue(hueRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [mouseGlowMode]);

  // Track mouse position directly — no lerp, instant update
  React.useEffect(() => {
    const onMove = (e: MouseEvent) => setPos({ x: e.clientX, y: e.clientY });
    const onDown = () => setIsClicking(true);
    const onUp   = () => setIsClicking(false);
    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("mousedown", onDown);
    window.addEventListener("mouseup",   onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("mouseup",   onUp);
    };
  }, []);

  if (!mouseGlowEnabled || pos.x < 0) return null;

  const s = mouseGlowSize / 100;
  // Use a stronger exponential curve so at 100% it is extremely bright
  const b = (mouseGlowBrightness / 50) ** 2.5;

  let backgroundStyleStr = "";

  if (mouseGlowMode === "solid") {
    const rgbStr = hexToRGB(mouseGlowColor);
    backgroundStyleStr = `
      radial-gradient(circle ${(isClicking ? 100 : 130) * s}px at ${pos.x}px ${pos.y}px, rgba(${rgbStr}, ${Math.min(1, (isClicking ? 0.30 : 0.18) * b)}), transparent 70%),
      radial-gradient(circle ${(isClicking ? 220 : 270) * s}px at ${pos.x}px ${pos.y}px, rgba(${rgbStr}, ${Math.min(1, (isClicking ? 0.14 : 0.09) * b)}), transparent 70%),
      radial-gradient(circle ${(isClicking ? 350 : 420) * s}px at ${pos.x}px ${pos.y}px, rgba(${rgbStr}, ${Math.min(1, (isClicking ? 0.07 : 0.04) * b)}), transparent 70%)
    `;
  } else if (mouseGlowMode === "rgb_wave") {
    // RGB Wave mode - faster, tighter colors
    const h2 = (hue + 45) % 360;
    const h3 = (hue + 90) % 360;
    backgroundStyleStr = `
      radial-gradient(circle ${(isClicking ? 120 : 150) * s}px at ${pos.x}px ${pos.y}px, hsla(${hue}, 100%, 70%, ${Math.min(1, (isClicking ? 0.40 : 0.25) * b)}), transparent 70%),
      radial-gradient(circle ${(isClicking ? 250 : 300) * s}px at ${pos.x}px ${pos.y}px, hsla(${h2}, 90%, 65%, ${Math.min(1, (isClicking ? 0.20 : 0.12) * b)}), transparent 70%),
      radial-gradient(circle ${(isClicking ? 400 : 450) * s}px at ${pos.x}px ${pos.y}px, hsla(${h3}, 80%, 60%, ${Math.min(1, (isClicking ? 0.10 : 0.05) * b)}), transparent 70%)
    `;
  } else {
    // Default RGB Shift
    const h2 = (hue + 120) % 360;
    const h3 = (hue + 240) % 360;
    backgroundStyleStr = `
      radial-gradient(circle ${(isClicking ? 100 : 130) * s}px at ${pos.x}px ${pos.y}px, hsla(${hue}, 100%, 65%, ${Math.min(1, (isClicking ? 0.30 : 0.18) * b)}), transparent 70%),
      radial-gradient(circle ${(isClicking ? 220 : 270) * s}px at ${pos.x}px ${pos.y}px, hsla(${h2},  90%, 60%, ${Math.min(1, (isClicking ? 0.14 : 0.09) * b)}), transparent 70%),
      radial-gradient(circle ${(isClicking ? 350 : 420) * s}px at ${pos.x}px ${pos.y}px, hsla(${h3},  80%, 55%, ${Math.min(1, (isClicking ? 0.07 : 0.04) * b)}), transparent 70%)
    `;
  }

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[90] mix-blend-screen"
      style={{ background: backgroundStyleStr }}
    />
  );
}
