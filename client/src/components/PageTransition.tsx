import * as React from "react";
import { useLocation } from "wouter";

interface PageTransitionProps {
  children: React.ReactNode;
}

/**
 * Smooth page transition — purely CSS-driven, no exit delay.
 * When the location changes, we bump the `animKey` which remounts
 * the wrapper div, replaying the @keyframes page-enter animation
 * immediately with zero "blank gap" between pages.
 */
export function PageTransition({ children }: PageTransitionProps) {
  const [loc] = useLocation();
  const [animKey, setAnimKey] = React.useState(0);
  const prevLoc = React.useRef(loc);

  if (loc !== prevLoc.current) {
    prevLoc.current = loc;
    setAnimKey((k) => k + 1);
  }

  return (
    <div
      key={animKey}
      style={{
        animation: "page-enter 450ms cubic-bezier(0.22, 1, 0.36, 1) both",
      }}
    >
      {children}
    </div>
  );
}
