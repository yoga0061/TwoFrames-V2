"use client";

import { Suspense } from "react";
import { AuthGuard } from "@/components/AuthGuard";
import { Navbar } from "@/components/Navbar";
import { LiveSpacesHub } from "@/components/live/LiveSpacesHub";
import { PageLoader } from "@/components/ui/GlassCard";

export default function LiveSpacesPage() {
  return (
    <AuthGuard>
      <div className="relative min-h-screen pb-24 md:pb-10 md:pt-20">
        <Navbar />
        <Suspense fallback={<PageLoader message="Entering Live Spaces..." />}>
          <LiveSpacesHub />
        </Suspense>
      </div>
    </AuthGuard>
  );
}
