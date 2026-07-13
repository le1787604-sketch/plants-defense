import * as React from "react";
import { GradientShell } from "@/components/GradientShell";
import { SectionHeader } from "@/components/SectionHeader";

export default function Settings() {
  return (
    <div className="container max-w-4xl px-4 sm:px-6 py-8 animate-enter">
      <SectionHeader
        title="Cài Đặt"
        description="Tùy chỉnh giao diện và trải nghiệm của bạn."
      />
      <div className="mt-8 space-y-6">
        <GradientShell>
          <p className="text-muted-foreground text-sm">Hiện không có tùy chỉnh nào.</p>
        </GradientShell>
      </div>
    </div>
  );
}
