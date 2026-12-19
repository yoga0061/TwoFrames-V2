"use client";

import { Suspense } from "react";
import { AuthGuard } from "@/components/AuthGuard";
import { Navbar } from "@/components/Navbar";
import { RoomsWorkspace } from "@/components/rooms/RoomsWorkspace";
import { PageLoader } from "@/components/ui/GlassCard";

export default function RoomsPage() {
  return (
    <AuthGuard>
      <div className="relative min-h-screen pb-24 md:pb-6 md:pt-16">
        <Navbar />
        <Suspense fallback={<PageLoader message="Opening Private Rooms..." />}>
          <RoomsWorkspace />
        </Suspense>
      </div>
    </AuthGuard>
  );
}
