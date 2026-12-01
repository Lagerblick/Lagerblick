"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function articleUrl(id: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/artikel/${id}`;
}

export function QrImage({ text, size = 180 }: { text: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(text, { margin: 1, width: size * 2, errorCorrectionLevel: "M" })
      .then(setSrc)
      .catch(() => setSrc(null));
  }, [text, size]);
  if (!src) return <div style={{ width: size, height: size }} className="bg-gray-100" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} width={size} height={size} alt="QR-Code" />;
}
