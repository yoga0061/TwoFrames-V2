"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  delay?: number;
}

export function GlassCard({ children, className = "", delay = 0 }: GlassCardProps) {
  return (
    <div className="w-full">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{
          opacity: 1,
          y: 0,
          borderColor: [
            "rgba(255, 255, 255, 0.1)",
            "rgba(244, 63, 94, 0.15)",
            "rgba(255, 255, 255, 0.1)",
          ],
          boxShadow: [
            "0 10px 30px -15px rgba(0, 0, 0, 0.3)",
            "0 15px 30px -10px rgba(244, 63, 94, 0.05)",
            "0 10px 30px -15px rgba(0, 0, 0, 0.3)",
          ],
        }}
        transition={{
          y: { duration: 0.5, delay },
          opacity: { duration: 0.5, delay },
          borderColor: { duration: 8, repeat: Infinity, ease: "easeInOut" },
          boxShadow: { duration: 8, repeat: Infinity, ease: "easeInOut" },
        }}
        className={`rounded-2xl border bg-white/5 p-6 backdrop-blur-xl cursor-default ${className}`}
      >
        {children}
      </motion.div>
    </div>
  );
}

export function GradientBackground() {
  return (
    <div className="fixed inset-0 -z-20 bg-[#0f0a1a]" />
  );
}

export function LoadingSpinner({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "h-5 w-5", md: "h-8 w-8", lg: "h-12 w-12" };
  return (
    <div className="flex items-center justify-center">
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        className={`${sizes[size]} rounded-full border-2 border-white/20 border-t-rose-400`}
      />
    </div>
  );
}

export function PageLoader({ message = "Loading your memories..." }: { message?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <GradientBackground />
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="text-center"
      >
        <LoadingSpinner size="lg" />
        <p className="mt-4 text-sm text-white/50">{message}</p>
      </motion.div>
    </div>
  );
}
