"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";
import { BookMetadata, getBookGlowColor } from "@/data/books";
import { useBookTransition } from "./BookTransitionContext";
import { Book3DModelFaces } from "./Book3DModelFaces";

interface Book3DProps {
  book: BookMetadata;
  className?: string;
}

export function Book3D({ book, className = "" }: Book3DProps) {
  const { isTransitioning } = useBookTransition();
  const [isSpinning, setIsSpinning] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const resumeTimerRef = useRef<NodeJS.Timeout | null>(null);
  const orbitStartTime = useRef<number | null>(null);

  // Rotation motion values (degrees) - Default 3/4 beauty view
  const dragRotateY = useMotionValue(-26);
  const dragRotateX = useMotionValue(10);

  // Smoothed springs for organic tactile inertia
  const smoothRotateY = useSpring(dragRotateY, { stiffness: 180, damping: 24 });
  const smoothRotateX = useSpring(dragRotateX, { stiffness: 180, damping: 24 });

  // Drag interaction tracking (disambiguates touch vertical page scroll vs horizontal 3D rotate)
  const dragStartRef = useRef<{
    x: number;
    y: number;
    startRotY: number;
    startRotX: number;
    pointerType: string;
    captured: boolean;
  } | null>(null);

  const prefersReducedMotion = useCallback(() => {
    return (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }, []);

  // Hold landing beauty pose peacefully on arrival, then smoothly ease into orbit (unless reduced motion)
  useEffect(() => {
    if (isTransitioning || prefersReducedMotion()) {
      setIsSpinning(false);
      return;
    }
    const timer = setTimeout(() => {
      orbitStartTime.current = performance.now();
      setIsSpinning(true);
    }, 800);
    return () => clearTimeout(timer);
  }, [isTransitioning, prefersReducedMotion]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    setIsSpinning(false);
    const isTouch = e.pointerType === "touch";
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startRotY: dragRotateY.get(),
      startRotX: dragRotateX.get(),
      pointerType: e.pointerType,
      captured: !isTouch,
    };
    if (!isTouch) {
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
    }
  }, [dragRotateY, dragRotateX]);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    const deltaX = e.clientX - start.x;
    const deltaY = e.clientY - start.y;

    // On touch, only lock into 3D rotation if horizontal drag wins; let vertical swipes scroll the page naturally
    if (!start.captured) {
      if (Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(deltaY) > 6) {
        dragStartRef.current = null;
        return;
      }
      if (Math.abs(deltaX) > 6) {
        start.captured = true;
        setIsDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
      } else {
        return;
      }
    }

    const newRotY = start.startRotY + deltaX * 0.65;
    const newRotX =
      start.pointerType === "touch"
        ? start.startRotX
        : Math.max(-35, Math.min(35, start.startRotX - deltaY * 0.45));

    dragRotateY.set(newRotY);
    dragRotateX.set(newRotX);
  }, [dragRotateY, dragRotateX]);

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(false);
    dragStartRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    // Resume auto-orbit smoothly after user finishes inspecting (unless reduced motion)
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    if (!prefersReducedMotion()) {
      resumeTimerRef.current = setTimeout(() => {
        orbitStartTime.current = performance.now();
        setIsSpinning(true);
      }, 800);
    }
  }, [prefersReducedMotion]);

  // Keyboard accessibility: Left / Right arrows to rotate, Home / Escape to reset
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (resumeTimerRef.current) {
        clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIsSpinning(false);
        dragRotateY.set(dragRotateY.get() - 15);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setIsSpinning(false);
        dragRotateY.set(dragRotateY.get() + 15);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setIsSpinning(false);
        dragRotateX.set(Math.min(35, dragRotateX.get() + 8));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setIsSpinning(false);
        dragRotateX.set(Math.max(-35, dragRotateX.get() - 8));
      } else if (e.key === "Home" || e.key === "Escape") {
        e.preventDefault();
        dragRotateY.set(-26);
        dragRotateX.set(10);
      }

      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = setTimeout(() => {
        orbitStartTime.current = performance.now();
        setIsSpinning(true);
      }, 1500);
    },
    [dragRotateY, dragRotateX]
  );

  // Ambient continuous orbit loop with smooth acceleration
  useEffect(() => {
    if (!isSpinning) return;
    let animId: number;
    let lastTime = performance.now();

    const loop = (time: number) => {
      const delta = (time - lastTime) / 1000;
      lastTime = time;

      // Smooth acceleration from 0 deg/s up to 20 deg/s over 1000ms
      const elapsed = orbitStartTime.current ? (time - orbitStartTime.current) / 1000 : 1;
      const progress = Math.min(1, elapsed / 1.0);
      const easeSpeed = progress * progress * 20;

      const current = dragRotateY.get();
      dragRotateY.set(current + delta * easeSpeed);
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [isSpinning, dragRotateY]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  // Book physical dimensions (reduced depth by 25% from 42px to 31.5px)
  const bookWidth = 230;
  const bookHeight = 330;
  const bookDepth = 31.5;

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col items-center justify-center select-none pt-1 pb-2 ${className} ${
        isTransitioning ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {/* 3D Scene Viewport — compact on phones so book title, description & CTA sit above the fold */}
      <div className="relative flex items-center justify-center w-[170px] h-[215px] sm:w-[270px] sm:h-[360px]">
        <div
          id="hero-book-3d-viewport"
          tabIndex={0}
          role="region"
          aria-label={`Interactive 3D model of ${book.title}. Drag horizontally or use arrow keys to rotate 360 degrees.`}
          className="relative flex items-center justify-center cursor-grab active:cursor-grabbing touch-pan-y focus:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark rounded-2xl scale-[0.62] sm:scale-100 origin-center"
          style={{
            perspective: 1200,
            width: bookWidth + 40,
            height: bookHeight + 30,
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleKeyDown}
        >
          {/* Soft Ambient Glow Halo (Strictly flat: diffuse blur, no box-shadows, deintensified in light mode) */}
          <div
            className="absolute inset-0 rounded-full blur-[70px] pointer-events-none opacity-[0.10] dark:opacity-20 transition-all duration-700"
            style={{ background: getBookGlowColor(book) }}
          />

          {/* 3D Transform Origin Rig (No CSS transition here to prevent fighting Framer Motion spring) */}
          <motion.div
            style={{
              width: bookWidth,
              height: bookHeight,
              transformStyle: "preserve-3d",
              rotateY: smoothRotateY,
              rotateX: smoothRotateX,
            }}
            className="relative pointer-events-none"
          >
            <Book3DModelFaces
              book={book}
              bookWidth={bookWidth}
              bookHeight={bookHeight}
              bookDepth={bookDepth}
            />
          </motion.div>
        </div>
      </div>
    </div>
  );
}
