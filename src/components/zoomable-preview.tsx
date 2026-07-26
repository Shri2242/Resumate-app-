"use client";

import { useState, useRef, useCallback, type ReactNode } from "react";
import { ZoomIn, ZoomOut, Maximize2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ZoomablePreviewProps {
  children: ReactNode;
  className?: string;
  /** initial zoom level (0.5 - 2.0), default 1 */
  initialZoom?: number;
}

/**
 * Wraps a resume preview with zoom controls.
 * Zoom persists while navigating; reset button restores 100%.
 */
export function ZoomablePreview({
  children,
  className,
  initialZoom = 1,
}: ZoomablePreviewProps) {
  const [zoom, setZoom] = useState(initialZoom);
  const containerRef = useRef<HTMLDivElement>(null);

  const zoomIn = useCallback(() => {
    setZoom((z) => Math.min(2, +(z + 0.1).toFixed(1)));
  }, []);

  const zoomOut = useCallback(() => {
    setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(1)));
  }, []);

  const reset = useCallback(() => setZoom(1), []);

  return (
    <div className={cn("relative", className)}>
      {/* Zoom controls */}
      <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-lg border bg-background/90 p-1 shadow-soft backdrop-blur no-print">
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          onClick={zoomOut}
          disabled={zoom <= 0.5}
          aria-label="Zoom out"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </Button>
        <span className="min-w-[3rem] text-center text-xs font-medium tabular-nums text-muted-foreground">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          onClick={zoomIn}
          disabled={zoom >= 2}
          aria-label="Zoom in"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          onClick={reset}
          disabled={zoom === 1}
          aria-label="Reset zoom"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* Zoomable content */}
      <div
        ref={containerRef}
        className="scroll-thin overflow-auto"
        style={{ maxHeight: "100%" }}
      >
        <div
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: "top center",
            transition: "transform 0.2s ease",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
