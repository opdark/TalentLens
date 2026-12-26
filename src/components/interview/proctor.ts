"use client";
// In-browser proctoring checks. Nothing here uploads images or video: only counts and flags leave the device.
import type { FaceDetector } from "@mediapipe/tasks-vision";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const MODEL = "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

let detector: Promise<FaceDetector> | null = null;

/** Loads the MediaPipe face detector once (WASM + model from the official CDN). */
export function loadFaceDetector(): Promise<FaceDetector> {
  if (!detector) {
    detector = (async () => {
      const { FaceDetector, FilesetResolver } = await import("@mediapipe/tasks-vision");
      const files = await FilesetResolver.forVisionTasks(WASM);
      const make = (delegate: "GPU" | "CPU") => FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", minDetectionConfidence: 0.8 });
      try {
        return await make("GPU");
      } catch {
        return await make("CPU");
      }
    })();
    detector.catch(() => {
      detector = null;
    });
  }
  return detector;
}

/** Sharpness: variance of the Laplacian over a small greyscale copy of the frame (or the face box). */
export function sharpness(video: HTMLVideoElement, canvas: HTMLCanvasElement, box?: { x: number; y: number; w: number; h: number }): number {
  const W = 160;
  const H = 120;
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c || !video.videoWidth) return 0;
  if (box && box.w > 20 && box.h > 20) c.drawImage(video, box.x, box.y, box.w, box.h, 0, 0, W, H);
  else c.drawImage(video, 0, 0, W, H);
  const d = c.getImageData(0, 0, W, H).data;
  const g = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  let sum = 0;
  let sq = 0;
  let n = 0;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const lap = g[i - W] + g[i + W] + g[i - 1] + g[i + 1] - 4 * g[i];
      sum += lap;
      sq += lap * lap;
      n++;
    }
  }
  const mean = sum / n;
  return sq / n - mean * mean;
}

/** Below this the picture counts as out of focus. */
export const SHARP_MIN = 40;

export type FrameCheck = { faces: number; sharp: boolean; sharpness: number; box: { x: number; y: number; w: number; h: number } | null; lookingAway: boolean };

type Pt = { x: number; y: number };
/**
 * Head pose from the detector's keypoints (eyes, nose, mouth; normalised 0–1). A head turned to the
 * side moves the nose off the line between the eyes; a head tilted down or up moves it towards the
 * mouth or the eyes. It's a proxy for gaze (eyes alone can't be tracked by this model), tuned loose
 * so normal small movements don't count.
 */
export function headTurned(kp: Pt[] | undefined): boolean {
  if (!kp || kp.length < 4) return false;
  const [re, le, nose, mouth] = kp;
  const eyeDist = Math.hypot(le.x - re.x, le.y - re.y);
  if (eyeDist < 0.01) return false;
  const midX = (re.x + le.x) / 2;
  const midY = (re.y + le.y) / 2;
  const yaw = (nose.x - midX) / eyeDist; // ~0 facing the camera, ±0.5+ turned well aside
  const span = mouth.y - midY;
  const pitch = span > 0.005 ? (nose.y - midY) / span : 0.5; // ~0.5 level; →1 looking down, →0 looking up
  return Math.abs(yaw) > 0.38 || pitch > 0.85 || pitch < 0.18;
}

export async function checkFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): Promise<FrameCheck> {
  const fd = await loadFaceDetector();
  const res = fd.detectForVideo(video, performance.now());
  const dets = res.detections ?? [];
  const b = dets[0]?.boundingBox;
  const box = b ? { x: b.originX, y: b.originY, w: b.width, h: b.height } : null;
  const s = sharpness(video, canvas, box ?? undefined);
  const lookingAway = dets.length === 1 && headTurned(dets[0].keypoints as Pt[] | undefined);
  return { faces: dets.length, sharp: s >= SHARP_MIN, sharpness: Math.round(s), box, lookingAway };
}

/** True when the device has more than one screen attached. */
export async function screenExtended(): Promise<boolean> {
  const scr = window.screen as Screen & { isExtended?: boolean };
  if (scr.isExtended) return true;
  const w = window as unknown as { getScreenDetails?: () => Promise<{ screens: unknown[] }> };
  if (typeof w.getScreenDetails === "function" && scr.isExtended !== undefined) {
    try {
      const status = await navigator.permissions.query({ name: "window-management" as PermissionName });
      if (status.state === "granted") {
        const d = await w.getScreenDetails();
        return d.screens.length > 1;
      }
    } catch {}
  }
  return false;
}
