"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

export interface ZeichenfeldGriff {
  /** PNG als Data-URL, oder null, wenn nichts gezeichnet ist. */
  bild(): string | null;
  leeren(): void;
}

/**
 * Zeichenfeld für eine Unterschrift mit Finger, Stift oder Maus (Pointer Events, `touch-action: none`, damit die
 * Seite beim Zeichnen nicht scrollt). `onStrichEnde` meldet jeden fertigen Strich.
 */
export function Zeichenfeld({
  griff,
  beschriftung,
  onStrichEnde,
}: {
  griff: Ref<ZeichenfeldGriff>;
  beschriftung: string;
  onStrichEnde: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const zeichnet = useRef(false);
  const leer = useRef(true);
  const letzter = useRef<{ x: number; y: number } | null>(null);

  // Größe einmal beim Einhängen nach der angezeigten Breite setzen (scharf auf hochauflösenden Bildschirmen).
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = c.getBoundingClientRect();
    c.width = Math.round(r.width * dpr);
    c.height = Math.round(r.height * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#111827";
  }, []);

  useImperativeHandle(griff, () => ({
    bild: () => (leer.current || !canvasRef.current ? null : canvasRef.current.toDataURL("image/png")),
    leeren: () => {
      const c = canvasRef.current;
      const ctx = c?.getContext("2d");
      if (c && ctx) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.restore();
      }
      leer.current = true;
    },
  }));

  function punkt(e: React.PointerEvent<HTMLCanvasElement> | PointerEvent) {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function linie(bis: { x: number; y: number }) {
    const ctx = canvasRef.current?.getContext("2d");
    const von = letzter.current;
    if (!ctx || !von) return;
    ctx.beginPath();
    ctx.moveTo(von.x, von.y);
    ctx.lineTo(bis.x, bis.y);
    ctx.stroke();
    letzter.current = bis;
    leer.current = false;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-label={beschriftung}
      role="img"
      className="block h-48 w-full cursor-crosshair touch-none rounded-lg border border-rand-stark bg-white select-none"
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        zeichnet.current = true;
        letzter.current = punkt(e);
        // Ein Tipp ohne Bewegung ergibt einen Punkt.
        linie({ x: letzter.current.x + 0.1, y: letzter.current.y + 0.1 });
      }}
      onPointerMove={(e) => {
        if (!zeichnet.current) return;
        const ereignisse = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
        for (const ev of ereignisse.length ? ereignisse : [e.nativeEvent]) linie(punkt(ev));
      }}
      onPointerUp={() => {
        if (!zeichnet.current) return;
        zeichnet.current = false;
        letzter.current = null;
        onStrichEnde();
      }}
      onPointerCancel={() => {
        zeichnet.current = false;
        letzter.current = null;
      }}
    />
  );
}
