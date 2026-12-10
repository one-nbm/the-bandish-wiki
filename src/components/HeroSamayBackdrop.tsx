"use client";

import { memo } from "react";

interface HeroSamayBackdropProps {
  samay?: string | null;
}

const SAMAY_TINT_VAR: Record<string, { light: string; dark: string }> = {
  Morning: {
    light: "color-mix(in srgb, var(--color-m3-tertiary) 9%, transparent)",
    dark: "color-mix(in srgb, var(--color-m3-tertiary-dark) 11%, transparent)",
  },
  Afternoon: {
    light: "color-mix(in srgb, var(--color-m3-secondary) 8%, transparent)",
    dark: "color-mix(in srgb, var(--color-m3-secondary-dark) 10%, transparent)",
  },
  Evening: {
    light: "color-mix(in srgb, var(--color-m3-primary) 9%, transparent)",
    dark: "color-mix(in srgb, var(--color-m3-primary-dark) 11%, transparent)",
  },
  Night: {
    light: "color-mix(in srgb, var(--color-m3-primary) 8%, transparent)",
    dark: "color-mix(in srgb, var(--color-m3-primary-dark) 10%, transparent)",
  },
};

function HeroSamayBackdropImpl({ samay }: HeroSamayBackdropProps) {
  const tint = SAMAY_TINT_VAR[samay || "Evening"] || SAMAY_TINT_VAR.Evening;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute -top-[4.5rem] sm:-top-[4.75rem] inset-x-0 bottom-0 z-0 overflow-hidden"
    >
      <div
        className="absolute inset-0 dark:hidden transition-opacity duration-700"
        style={{
          background: `radial-gradient(62% 46% at 50% 0%, ${tint.light}, transparent 76%)`,
        }}
      />
      <div
        className="absolute inset-0 hidden dark:block transition-opacity duration-700"
        style={{
          background: `radial-gradient(62% 46% at 50% 0%, ${tint.dark}, transparent 76%)`,
        }}
      />
    </div>
  );
}

const HeroSamayBackdrop = memo(HeroSamayBackdropImpl);
export default HeroSamayBackdrop;
