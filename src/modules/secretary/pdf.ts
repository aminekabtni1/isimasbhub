import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export type MeetingPvContent = {
  actionItems: string;
  agenda: string;
  decisions: string;
  discussion: string;
  location: string;
  meetingDate: string;
  participants: string;
  title: string;
  unitCode: string;
};

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 54;

function wrap(text: string, font: PDFFont, size: number, maxWidth: number) {
  const paragraphs = text.replace(/\r/g, "").split("\n");
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) line = candidate;
      else {
        if (line) lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export async function generateMeetingPvPdf(content: MeetingPvContent) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pages: PDFPage[] = [];
  let page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  pages.push(page);
  let y = PAGE_HEIGHT - MARGIN;

  const addPage = () => {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    pages.push(page);
    y = PAGE_HEIGHT - MARGIN;
  };
  const ensure = (height: number) => {
    if (y - height < MARGIN) addPage();
  };
  const line = (text: string, font: PDFFont, size: number, color = rgb(0.12, 0.12, 0.12), gap = 16) => {
    ensure(gap);
    page.drawText(text, { x: MARGIN, y, font, size, color });
    y -= gap;
  };
  const section = (label: string, value: string) => {
    ensure(42);
    y -= 8;
    line(label.toUpperCase(), bold, 9, rgb(0.35, 0.35, 0.35), 18);
    for (const wrapped of wrap(value || "-", regular, 10.5, PAGE_WIDTH - MARGIN * 2)) {
      ensure(15);
      if (wrapped) page.drawText(wrapped, { x: MARGIN, y, font: regular, size: 10.5, color: rgb(0.12, 0.12, 0.12) });
      y -= 15;
    }
  };

  line("ISIMA IEEE STUDENT BRANCH", bold, 11, rgb(0.08, 0.08, 0.08), 22);
  line("MEETING PROCES-VERBAL", bold, 20, rgb(0, 0, 0), 30);
  line(content.title, bold, 14, rgb(0.1, 0.1, 0.1), 24);
  line(`${content.unitCode}  |  ${content.meetingDate}  |  ${content.location}`, regular, 10, rgb(0.35, 0.35, 0.35), 24);
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_WIDTH - MARGIN, y }, thickness: 0.7, color: rgb(0.75, 0.75, 0.75) });
  y -= 8;
  section("Participants", content.participants);
  section("Agenda", content.agenda);
  section("Discussion", content.discussion);
  section("Decisions", content.decisions);
  section("Action items", content.actionItems);

  const count = pages.length;
  pages.forEach((item, index) => {
    item.drawText(`ISIMA SBHub - ${content.unitCode} Secretary`, { x: MARGIN, y: 28, font: regular, size: 8, color: rgb(0.5, 0.5, 0.5) });
    item.drawText(`Page ${index + 1} / ${count}`, { x: PAGE_WIDTH - MARGIN - 45, y: 28, font: regular, size: 8, color: rgb(0.5, 0.5, 0.5) });
  });
  pdf.setTitle(content.title);
  pdf.setAuthor("IEEE ISIMA Student Branch");
  pdf.setSubject("Meeting proces-verbal");
  return pdf.save();
}
