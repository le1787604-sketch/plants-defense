import * as React from "react";
import { GradientShell } from "@/components/GradientShell";
import { SectionHeader } from "@/components/SectionHeader";
import { useLanguage } from "@/hooks/use-language";
import { useSettings } from "@/hooks/use-settings";
import { Switch } from "@/components/ui/switch";

export default function Settings() {
  const { t } = useLanguage();
  const { lowEndMode, setLowEndMode } = useSettings();

  return (
    <div className="container max-w-4xl px-4 sm:px-6 py-8 animate-enter">
      <SectionHeader
        title={t("settings.title")}
        description={t("settings.subtitle")}
      />
      <div className="mt-8 space-y-6">
        <GradientShell>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-medium">{t("settings.low_end_mode.title")}</h3>
              <p className="text-sm text-muted-foreground">
                {t("settings.low_end_mode.desc")}
              </p>
            </div>
            <Switch checked={lowEndMode} onCheckedChange={setLowEndMode} />
          </div>
        </GradientShell>
      </div>
    </div>
  );
}
