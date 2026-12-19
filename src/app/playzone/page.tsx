"use client";

import { Suspense } from "react";
import { AuthGuard } from "@/components/AuthGuard";
import { Navbar } from "@/components/Navbar";
import { PlayZoneHub } from "@/components/playzone/PlayZoneHub";
import { PageLoader } from "@/components/ui/GlassCard";

export default function PlayZonePage() {
  return (
    <AuthGuard>
      <div className="relative min-h-screen pb-24 md:pb-10 md:pt-20">
        <Navbar />
        <Suspense fallback={<PageLoader message="Entering PlayZone..." />}>
          <PlayZoneHub />
        </Suspense>
      </div>
    </AuthGuard>
  );
}
