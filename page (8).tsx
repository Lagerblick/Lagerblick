"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import { useLager } from "@/lib/lager-context";
import { useQuery } from "@/lib/useQuery";
import { ArticleSearch } from "@/components/ArticleSearch";
import { ErrorBox, PageTitle } from "@/components/ui";

const UUID = /artikel\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

export default function ScannenPage() {
  const router = useRouter();
  const { lager } = useLager();
  const { params } = useQuery();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [aktiv, setAktiv] = useState(false);
  const doneRef = useRef(false);
  const lagerRef = useRef(lager);
  lagerRef.current = lager;
  const zurueckRef = useRef<string | null>(null);
  zurueckRef.current = params.get("zurueck");

  function gehe(id: string) {
    doneRef.current = true;
    const z = zurueckRef.current;
    if (z && z.startsWith("/") && !z.startsWith("//")) router.push(`${z}?artikel=${id}`);
    else router.push(`/artikel/${id}`);
  }

  function auswerten(text: string) {
    const m = text.match(UUID);
    if (m) return gehe(m[1].toLowerCase());
    const l = lagerRef.current;
    const t = text.trim().toLowerCase();
    const a = l?.articles.find((x) => x.article_no.toLowerCase() === t);
    if (a) return gehe(a.id);
    setHinweis(`Unbekannter Code: „${text.slice(0, 60)}“`);
  }

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErr("Die Kamera kann in diesem Browser nicht geöffnet werden. Bitte die normale Kamera-App verwenden.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (stopped) return;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        setAktiv(true);
        tick();
      } catch (e: any) {
        setErr(
          e?.name === "NotAllowedError"
            ? "Kamera-Zugriff wurde nicht erlaubt. Bitte in den Browser-Einstellungen die Kamera für diese Seite erlauben."
            : "Kamera konnte nicht gestartet werden."
        );
      }
    }

    function tick() {
      if (stopped || doneRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2 && video.videoWidth) {
        const w = 640;
        const h = Math.round((video.videoHeight / video.videoWidth) * w);
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, w, h);
          const img = ctx.getImageData(0, 0, w, h);
          const code = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" });
          if (code?.data) {
            if (navigator.vibrate) navigator.vibrate(80);
            auswerten(code.data);
            if (doneRef.current) return;
          }
        }
      }
      raf = requestAnimationFrame(tick);
    }

    start();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="QR-Code scannen" sub="Kamera auf das Etikett am Regal halten." />
      <ErrorBox text={err} />
      <div className="relative overflow-hidden rounded-2xl bg-black">
        <video ref={videoRef} className="block aspect-[3/4] w-full object-cover md:aspect-video" playsInline muted />
        {aktiv && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-56 w-56 rounded-2xl border-4 border-white/90 shadow-[0_0_0_2000px_rgba(0,0,0,0.35)]" />
          </div>
        )}
        {!aktiv && !err && <div className="absolute inset-0 flex items-center justify-center text-white">Kamera startet …</div>}
      </div>
      <canvas ref={canvasRef} className="hidden" />
      {hinweis && <p className="mt-2 font-semibold text-[#7d1414]">{hinweis}</p>}

      <div className="mt-6">
        <span className="label">Oder Artikel suchen</span>
        <ArticleSearch onPick={(a) => gehe(a.id)} />
      </div>
    </div>
  );
}
