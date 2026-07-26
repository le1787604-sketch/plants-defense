import { create } from "zustand";
import { persist } from "zustand/middleware";

export type CursorLedMode = "rgb_shift" | "rgb_wave" | "solid";

interface SettingsState {
  mouseGlowEnabled: boolean;
  mouseGlowColor: string;
  mouseGlowMode: CursorLedMode;
  mouseGlowBrightness: number;
  mouseGlowSize: number;
  sidebarCollapsed: boolean;
  lowEndMode: boolean;
  setMouseGlowEnabled: (enabled: boolean) => void;
  setMouseGlowColor: (color: string) => void;
  setMouseGlowMode: (mode: CursorLedMode) => void;
  setMouseGlowBrightness: (brightness: number) => void;
  setMouseGlowSize: (size: number) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setLowEndMode: (enabled: boolean) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      mouseGlowEnabled: true,
      mouseGlowColor: "#3b82f6", // Default blue
      mouseGlowMode: "rgb_shift",
      mouseGlowBrightness: 50,
      mouseGlowSize: 100,
      sidebarCollapsed: false,
      lowEndMode: false,
      setMouseGlowEnabled: (enabled) => set({ mouseGlowEnabled: enabled }),
      setMouseGlowColor: (color) => set({ mouseGlowColor: color }),
      setMouseGlowMode: (mode) => set({ mouseGlowMode: mode }),
      setMouseGlowBrightness: (brightness) => set({ mouseGlowBrightness: brightness }),
      setMouseGlowSize: (size) => set({ mouseGlowSize: size }),
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      setLowEndMode: (enabled) => set({ lowEndMode: enabled }),
    }),
    { name: "pvz-settings" }
  )
);
