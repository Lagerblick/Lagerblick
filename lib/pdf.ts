import { fmtDateTime } from "./format";

/** Neues PDF im LagerBlick-Stil (A4) mit Kopfzeile, Logo und Streifen */
export async function newPdf(title: string, sub?: string, landscape = false) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "mm", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  // Kopf
  doc.setFillColor(0, 30, 80);
  doc.rect(0, 0, w, 22, "F");
  drawLogo(doc, 8, 4, 21);
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("LagerBlick", 35, 11);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Halle 53B · Kunststofflackiererei", 35, 16.5);
  doc.setFontSize(9);
  doc.text(`Erstellt: ${fmtDateTime(new Date())}`, w - 8, 16.5, { align: "right" });
  doc.setFillColor(0, 114, 206);
  doc.rect(0, 22, w, 1.5, "F");
  doc.setFillColor(227, 6, 19);
  doc.rect(0, 24.2, w, 1.5, "F");
  // Titel
  doc.setTextColor(0, 30, 80);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(title, 10, 35);
  let y = 35;
  if (sub) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(60, 60, 60);
    doc.text(sub, 10, 41);
    y = 41;
  }
  doc.setTextColor(0, 0, 0);
  return { doc, y: y + 5 };
}

/** 53B-Logo (weiße Fläche, schwarze Schrift, blauer + roter Streifen). Breite = 1.5 × Höhe */
export function drawLogo(doc: any, x: number, y: number, h: number) {
  const w = h * 1.5;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x, y - 1, w, h, 1.5, 1.5, "F");
  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(h * 1.45);
  doc.text("53B", x + w / 2, y + h * 0.5, { align: "center" });
  const sx = x + w * 0.12;
  const sw = w * 0.76;
  doc.setFillColor(0, 114, 206);
  doc.rect(sx, y + h * 0.6, sw, h * 0.09, "F");
  doc.setFillColor(227, 6, 19);
  doc.rect(sx, y + h * 0.73, sw, h * 0.09, "F");
}

export async function table(doc: any, startY: number, head: string[], body: (string | number)[][], opts: any = {}) {
  const autoTable = (await import("jspdf-autotable")).default;
  autoTable(doc, {
    startY,
    head: [head],
    body,
    theme: "grid",
    styles: { font: "helvetica", fontSize: 8.5, cellPadding: 1.6, overflow: "linebreak" },
    headStyles: { fillColor: [0, 30, 80], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [244, 246, 250] },
    margin: { left: 10, right: 10 },
    ...opts,
  });
  return (doc as any).lastAutoTable.finalY as number;
}

export function addPageNumbers(doc: any) {
  const n = doc.getNumberOfPages();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text(`Seite ${i} von ${n}`, w - 10, h - 6, { align: "right" });
  }
}

/** PDF teilen (Handy) oder herunterladen (PC) */
export async function sharePdf(doc: any, filename: string, title: string) {
  const blob: Blob = doc.output("blob");
  const file = new File([blob], filename, { type: "application/pdf" });
  const nav: any = navigator;
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return;
    } catch (e: any) {
      if (e?.name === "AbortError") return;
    }
  }
  doc.save(filename);
}

export function downloadPdf(doc: any, filename: string) {
  doc.save(filename);
}
