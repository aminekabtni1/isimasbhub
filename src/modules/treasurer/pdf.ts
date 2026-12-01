import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

import { financialDocumentLabels, type FinancialDocumentType } from "@/modules/treasurer/types";

export type FinancialPdfContent = {
  amount: string;
  counterparty: string;
  currency: string;
  details: string;
  documentDate: string;
  eventName: string;
  referenceNumber: string;
  title: string;
  type: FinancialDocumentType;
  unitCode: string;
};

const width = 595.28;
const height = 841.89;
const margin = 54;

function wrap(text: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r/g, "").split("\n")) {
    if (!paragraph.trim()) { lines.push(""); continue; }
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) line = next;
      else { if (line) lines.push(line); line = word; }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export async function generateFinancialDocumentPdf(content: FinancialPdfContent) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pages: PDFPage[] = [];
  let page = pdf.addPage([width, height]);
  pages.push(page);
  let y = height - margin;
  const addPage = () => { page = pdf.addPage([width, height]); pages.push(page); y = height - margin; };
  const ensure = (space: number) => { if (y - space < margin) addPage(); };
  const text = (value: string, font: PDFFont, size: number, gap = 17, color = rgb(0.12, 0.12, 0.12)) => { ensure(gap); page.drawText(value, { x: margin, y, font, size, color }); y -= gap; };
  const field = (label: string, value: string) => { ensure(40); y -= 8; text(label.toUpperCase(), bold, 9, 18, rgb(0.4, 0.4, 0.4)); for (const line of wrap(value || "-", regular, 10.5, width - margin * 2)) { ensure(15); if (line) page.drawText(line, { x: margin, y, font: regular, size: 10.5, color: rgb(0.12, 0.12, 0.12) }); y -= 15; } };

  text("ISIMA IEEE STUDENT BRANCH", bold, 11, 22);
  text(financialDocumentLabels[content.type].toUpperCase(), bold, 20, 30, rgb(0, 0, 0));
  text(content.title, bold, 14, 24);
  text(`${content.unitCode}  |  ${content.documentDate}`, regular, 10, 24, rgb(0.4, 0.4, 0.4));
  page.drawLine({ start: { x: margin, y }, end: { x: width - margin, y }, thickness: 0.7, color: rgb(0.75, 0.75, 0.75) });
  y -= 8;
  field(content.type === "sponsorship" ? "Sponsor / partner" : "Counterparty", content.counterparty);
  field("Reference", content.referenceNumber);
  field("Event reference", content.eventName);
  field("Financial details", content.amount ? `${content.amount} ${content.currency}` : "No amount specified");
  field(content.type === "financial_report" ? "Report content" : "Details", content.details);
  const count = pages.length;
  pages.forEach((item, index) => { item.drawText(`ISIMA SBHub - ${content.unitCode} Treasurer`, { x: margin, y: 28, font: regular, size: 8, color: rgb(0.5, 0.5, 0.5) }); item.drawText(`Page ${index + 1} / ${count}`, { x: width - margin - 45, y: 28, font: regular, size: 8, color: rgb(0.5, 0.5, 0.5) }); });
  pdf.setTitle(content.title);
  pdf.setAuthor("IEEE ISIMA Student Branch");
  pdf.setSubject(financialDocumentLabels[content.type]);
  return pdf.save();
}
