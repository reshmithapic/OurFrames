"use client";

import { useEffect, useRef, useState } from "react";
import { CameraOff, RefreshCw, ScanFace } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button, buttonClasses } from "@/components/ui/Button";

type CameraState = "starting" | "live" | "unavailable";
type Phase = "ready" | "scanning" | "analysing";

const FRAME_TIMES_MS = [700, 1500, 2300]; // a few frames while the person holds still: more templates = better matching
const SCAN_MS = 3000;

function grabFrame(video: HTMLVideoElement): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d")?.drawImage(video, 0, 0); // un-mirrored: the CSS mirror is only for the preview
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
}

/**
 * Live face scan: the camera preview with a face guide and a scanning animation. While the person holds
 * still, a few frames are grabbed in the browser and handed to `onScan`; the video itself never leaves the device.
 * Falls back to choosing a picture when the camera is unavailable.
 */
export function FaceScanner({ onScan, busy, maxFrames }: { onScan: (frames: Blob[]) => void; busy: boolean; maxFrames: number }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const timers = useRef<number[]>([]);
  const [state, setState] = useState<CameraState>("starting");
  const [phase, setPhase] = useState<Phase>("ready");
  const [reason, setReason] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setReason("This browser or connection doesn't allow camera access (the site must use HTTPS or localhost).");
        setState("unavailable");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setState("live");
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : "";
        setReason(
          name === "NotAllowedError"
            ? "Camera permission was denied. Allow it in your browser's address bar and try again."
            : name === "NotFoundError"
              ? "No camera was found on this device."
              : "The camera couldn't be started. Another app may be using it.",
        );
        setState("unavailable");
      }
    }
    void start();
    const pending = timers.current;
    return () => {
      cancelled = true;
      pending.forEach((t) => window.clearTimeout(t));
      stream?.getTracks().forEach((t) => t.stop()); // turns the camera light off
    };
  }, [attempt]);

  function startScan() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    setPhase("scanning");
    const frames: Blob[] = [];
    FRAME_TIMES_MS.slice(0, Math.max(1, maxFrames)).forEach((at) => {
      timers.current.push(
        window.setTimeout(async () => {
          const blob = await grabFrame(video);
          if (blob) frames.push(blob);
        }, at),
      );
    });
    timers.current.push(
      window.setTimeout(() => {
        setPhase("analysing");
        onScan(frames);
      }, SCAN_MS),
    );
  }

  function retry() {
    setState("starting");
    setReason("");
    setPhase("ready");
    setAttempt((n) => n + 1);
  }

  // After the parent finishes (success or error) the scan can be started again.
  const idle = phase === "analysing" && !busy ? "ready" : phase;

  if (state === "unavailable") {
    return (
      <div className="inset space-y-4 rounded-card p-6 text-center">
        <CameraOff className="mx-auto h-6 w-6 text-ink-muted" strokeWidth={2} aria-hidden />
        <Alert tone="warning" role="alert">{reason}</Alert>
        <div className="flex flex-wrap justify-center gap-3">
          <Button variant="secondary" onClick={retry}>
            <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden /> Try the camera again
          </Button>
          <label className={`${buttonClasses({ variant: "primary" })} focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-[3px] focus-within:outline-accent`}>
            Scan from a photo instead
            <input type="file" accept="image/jpeg,image/png,image/webp" capture="user" className="sr-only" onChange={(e) => e.target.files?.[0] && onScan([e.target.files[0]])} />
          </label>
        </div>
      </div>
    );
  }

  const scanning = idle === "scanning";
  return (
    <div className="space-y-5">
      {/* Raised ring around an inset camera well */}
      <div className="raised mx-auto w-full max-w-md rounded-card p-2.5">
        <div className="inset relative aspect-[4/3] w-full overflow-hidden rounded-panel">
          <video ref={videoRef} playsInline muted aria-label="Camera preview" className="h-full w-full -scale-x-100 object-cover" />
          {/* Dimmed surround with an oval face guide */}
          <div
            aria-hidden
            className={`pointer-events-none absolute left-1/2 top-1/2 h-[78%] w-[52%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-4 shadow-[0_0_0_999px_rgb(31_42_43/0.55)] transition-colors ${
              scanning ? "border-accent-soft" : "border-white/80"
            }`}
          >
            {scanning && <div className="absolute inset-x-2 h-1 animate-scan rounded-full bg-accent-soft shadow-[0_0_12px_3px_theme(colors.accent.soft)]" />}
          </div>
          <p aria-live="polite" className="absolute inset-x-0 bottom-3 text-center text-sm font-bold text-white drop-shadow">
            {state === "starting"
              ? "Starting camera…"
              : idle === "analysing"
                ? "Analysing your face…"
                : scanning
                  ? "Hold still, look at the camera…"
                  : "Place your face inside the oval"}
          </p>
        </div>
      </div>
      <p className="text-center text-xs font-medium text-ink-muted">Good light, face the camera, nobody else in the picture. The video never leaves your device; only a few still frames are analysed.</p>
      <div className="flex justify-center">
        <Button onClick={startScan} disabled={state !== "live" || idle !== "ready"} loading={idle === "analysing"}>
          <ScanFace className="h-4 w-4" strokeWidth={2} aria-hidden /> {scanning ? "Scanning…" : "Start scan"}
        </Button>
      </div>
    </div>
  );
}
