"use client";

import { Suspense } from "react";
import { AuthGuard } from "@/components/AuthGuard";
import { Navbar } from "@/components/Navbar";
import { VoiceRoomsHub } from "@/components/voice/VoiceRoomsHub";
import { PageLoader } from "@/components/ui/GlassCard";

export default function VoiceRoomsPage() {
  return (
    <AuthGuard>
      <div className="relative min-h-screen pb-24 md:pb-10 md:pt-20">
        <Navbar />
        <Suspense fallback={<PageLoader message="Opening Our Voice Rooms..." />}>
          <VoiceRoomsHub />
        </Suspense>
      </div>
    </AuthGuard>
  );
}
