"use client";
import { useEffect, useMemo } from "react";
import * as THREE from "three";

/** A point or direction in site metres: [east, north]. */
export type V2 = [number, number];
export type TextLine = { text: string; size: number; weight?: number; color?: string };

/** Text drawn on a canvas and laid flat on the ground, reading with its top towards `up`. */
export function FlatText({ lines, at: pos, up, width, maxHeight = Infinity, y, plate = false }: { lines: TextLine[]; at: V2; up: V2; width: number; maxHeight?: number; y: number; plate?: boolean }) {
  const key = JSON.stringify(lines);
  const { texture, aspect } = useMemo(() => {
    const lines = JSON.parse(key) as TextLine[];
    const W = 1024, pad = 48;
    const family = getComputedStyle(document.body).fontFamily || "sans-serif";
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d")!;
    // Shrink every line together until the widest fits.
    let k = 1;
    for (const l of lines) {
      ctx.font = `${l.weight ?? 600} ${l.size}px ${family}`;
      k = Math.min(k, (W - pad * 2) / Math.max(1, ctx.measureText(l.text).width));
    }
    const heights = lines.map((l) => l.size * k * 1.28);
    c.width = W;
    c.height = Math.ceil(heights.reduce((x, h) => x + h, 0) + pad * 1.2);
    if (plate) {
      ctx.fillStyle = "rgba(255,250,242,0.92)";
      ctx.beginPath();
      ctx.roundRect(0, 0, c.width, c.height, c.height / 2);
      ctx.fill();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let cy = pad * 0.6;
    lines.forEach((l, i) => {
      ctx.font = `${l.weight ?? 600} ${l.size * k}px ${family}`;
      ctx.fillStyle = l.color ?? "#2b2622";
      ctx.fillText(l.text, W / 2, cy + heights[i] / 2);
      cy += heights[i];
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return { texture: t, aspect: c.height / c.width };
  }, [key, plate]);
  useEffect(() => () => texture.dispose(), [texture]);
  // Plane lies in x/z; turn it so its top points along `up` (site [east, north]).
  const rot = Math.atan2(up[0], up[1]);
  const w = Math.min(width, maxHeight / aspect);
  return (
    <mesh position={[pos[0], y, -pos[1]]} rotation={[-Math.PI / 2, 0, -rot]} renderOrder={3}>
      <planeGeometry args={[w, w * aspect]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

