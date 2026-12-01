export type FinancialDocumentType = "invoice" | "receipt" | "sponsorship" | "financial_report";

export type FinancialDocument = {
  amount: string | null;
  counterparty: string;
  createdAt: string;
  currency: string;
  details: string;
  documentDate: string | null;
  documentId: string | null;
  eventId: string | null;
  finalizedAt: string | null;
  id: string;
  referenceNumber: string;
  status: "draft" | "finalized";
  title: string;
  type: FinancialDocumentType;
  updatedAt: string;
};

export const financialDocumentLabels: Record<FinancialDocumentType, string> = {
  invoice: "Internal invoice",
  receipt: "Receipt",
  sponsorship: "Sponsorship document",
  financial_report: "Financial report",
};

export const financialDocumentCategories: Record<FinancialDocumentType, string> = {
  invoice: "Invoices",
  receipt: "Receipts",
  sponsorship: "Sponsorships",
  financial_report: "Financial reports",
};
