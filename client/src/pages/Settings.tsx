import * as React from "react";
import { useLanguage } from "@/hooks/use-language";
import { useSettings } from "@/hooks/use-settings";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Slider } from "@/components/ui/slider";
import { GradientShell } from "@/components/GradientShell";
import { SectionHeader } from "@/components/SectionHeader";

export default function Settings() {
  const { t } = useLanguage();
  const {
    mouseGlowEnabled,
    mouseGlowColor,
    mouseGlowMode,
    mouseGlowBrightness,
    mouseGlowSize,
    setMouseGlowEnabled,
    setMouseGlowColor,
    setMouseGlowMode,
    setMouseGlowBrightness,
    setMouseGlowSize,
  } = useSettings();

  return (
    <div className="container max-w-4xl px-4 sm:px-6 py-8 animate-enter">
      <SectionHeader
        title={t("settings.title")}
        description={t("settings.subtitle")}
      />

      <div className="mt-8 space-y-6">
        <GradientShell>
          <h2 className="text-xl font-bold font-display mb-6">{t("settings.mouse_glow.title")}</h2>
          
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <Label htmlFor="mouse-glow-toggle" className="text-base text-white cursor-pointer">
                {t("settings.mouse_glow.enable")}
              </Label>
              <Switch
                id="mouse-glow-toggle"
                checked={mouseGlowEnabled}
                onCheckedChange={setMouseGlowEnabled}
              />
            </div>

            {mouseGlowEnabled && (
              <div className="space-y-6 animate-enter border-t border-white/5 pt-6">
                
                {/* Advanced Sliders */}
                <div className="space-y-6">
                  <div className="space-y-3">
                    <div className="flex justify-between">
                      <Label className="text-sm font-semibold text-white/80">{t("settings.mouse_glow.brightness")}</Label>
                      <span className="text-xs text-muted-foreground">{mouseGlowBrightness}%</span>
                    </div>
                    <Slider
                      value={[mouseGlowBrightness]}
                      onValueChange={(v: number[]) => setMouseGlowBrightness(v[0])}
                      max={100}
                      min={0}
                      step={1}
                      className="cursor-pointer"
                    />
                  </div>

                  <div className="space-y-3">
                    <div className="flex justify-between">
                      <Label className="text-sm font-semibold text-white/80">{t("settings.mouse_glow.size")}</Label>
                      <span className="text-xs text-muted-foreground">{mouseGlowSize}%</span>
                    </div>
                    <Slider
                      value={[mouseGlowSize]}
                      onValueChange={(v: number[]) => setMouseGlowSize(v[0])}
                      max={200}
                      min={50}
                      step={1}
                      className="cursor-pointer"
                    />
                  </div>
                </div>

                <div className="space-y-4 border-t border-white/5 pt-6">
                  <Label className="text-sm font-semibold text-white/80">
                    {t("settings.mouse_glow.mode")}
                  </Label>
                  <RadioGroup
                    value={mouseGlowMode}
                    onValueChange={(value: any) => setMouseGlowMode(value)}
                    className="flex flex-col space-y-3"
                  >
                    <div className="flex items-center space-x-3 cursor-pointer">
                      <RadioGroupItem value="rgb_shift" id="r1" />
                      <Label htmlFor="r1" className="cursor-pointer">{t("settings.mouse_glow.mode.rgb_shift")}</Label>
                    </div>
                    <div className="flex items-center space-x-3 cursor-pointer">
                      <RadioGroupItem value="rgb_wave" id="r2" />
                      <Label htmlFor="r2" className="cursor-pointer">{t("settings.mouse_glow.mode.rgb_wave")}</Label>
                    </div>
                    <div className="flex items-center space-x-3 cursor-pointer">
                      <RadioGroupItem value="solid" id="r3" />
                      <Label htmlFor="r3" className="cursor-pointer">{t("settings.mouse_glow.mode.solid")}</Label>
                    </div>
                  </RadioGroup>
                </div>

                {mouseGlowMode === "solid" && (
                  <div className="space-y-4 animate-enter border-t border-white/5 pt-6">
                    <Label className="text-sm font-semibold text-white/80">
                      {t("settings.mouse_glow.color")}
                    </Label>
                    <div className="flex items-center gap-4">
                      <input
                        type="color"
                        value={mouseGlowColor}
                        onChange={(e) => setMouseGlowColor(e.target.value)}
                        className="h-10 w-24 cursor-pointer rounded-md border-0 p-1 bg-white/5 hover:bg-white/10 transition-colors"
                      />
                      <span className="text-sm font-mono text-muted-foreground uppercase">
                        {mouseGlowColor}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </GradientShell>
      </div>
    </div>
  );
}
