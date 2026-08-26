export interface User {
  id: string;
  email: string;
  name?: string | null;
  role: 'EDITOR' | 'VIEWER';
  createdAt?: string;
}

export type PropertyUsage = 'SELF_OCCUPIED' | 'RENTED' | 'MIXED';

export interface Property {
  id: string;
  name: string;
  street?: string | null;
  zip?: string | null;
  city?: string | null;
  usage: PropertyUsage;
  unitNumber?: string | null;
  coOwnershipShare?: string | null;
  manager?: string | null;
  purchaseDate?: string | null;
  purchasePrice?: number | null;
  livingArea?: number | null;
  landArea?: number | null;
  yearBuilt?: number | null;
  notes?: string | null;
  _count?: Record<string, number>;
}

export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING' | 'DONE';
export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface Ticket {
  id: string;
  propertyId: string;
  property?: { id: string; name: string };
  title: string;
  description?: string | null;
  status: TicketStatus;
  priority: TicketPriority;
  category?: string | null;
  dueDate?: string | null;
  createdAt: string;
}

export interface Tenancy {
  id: string;
  propertyId: string;
  property?: { id: string; name: string };
  tenantName: string;
  startDate: string;
  endDate?: string | null;
  coldRent: number;
  additionalCosts?: number | null;
  deposit?: number | null;
  notes?: string | null;
}

export type ContractCategory =
  | 'INSURANCE'
  | 'MANAGEMENT'
  | 'UTILITY'
  | 'MAINTENANCE'
  | 'TELECOM'
  | 'OTHER';

export interface Contract {
  id: string;
  propertyId?: string | null;
  property?: { id: string; name: string } | null;
  category: ContractCategory;
  name: string;
  provider?: string | null;
  contractNumber?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  cancellationPeriod?: string | null;
  annualCost?: number | null;
  notes?: string | null;
}

export interface Loan {
  id: string;
  propertyId: string;
  property?: { id: string; name: string };
  lender: string;
  loanNumber?: string | null;
  originalAmount: number;
  interestRate?: number | null;
  fixedUntil?: string | null;
  monthlyRate?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  remainingBalance?: number | null;
  notes?: string | null;
}

export interface PropertyTax {
  id: string;
  propertyId: string;
  property?: { id: string; name: string };
  year: number;
  annualAmount: number;
  assessmentNumber?: string | null;
  notes?: string | null;
}

export type TransactionType = 'INCOME' | 'EXPENSE';

export interface Transaction {
  id: string;
  propertyId: string;
  property?: { id: string; name: string };
  type: TransactionType;
  category: string;
  amount: number;
  date: string;
  description?: string | null;
  taxRelevant: boolean;
  documentId?: string | null;
  document?: { id: string; title: string; url: string } | null;
}

export type DocumentCategory =
  | 'ANNUAL_STATEMENT'
  | 'UTILITY_BILL'
  | 'CONTRACT'
  | 'INVOICE'
  | 'PROPERTY_TAX'
  | 'LOAN'
  | 'INSURANCE'
  | 'LETTER'
  | 'OTHER';

export type ParseStatus = 'NONE' | 'PENDING' | 'DONE' | 'FAILED';

export interface ExtractedData {
  category?: string | null;
  title?: string | null;
  year?: number | null;
  documentDate?: string | null;
  sender?: string | null;
  totalAmount?: number | null;
  resultAmount?: number | null;
  apportionableCosts?: number | null;
  nonApportionableCosts?: number | null;
  keyFigures?: { label: string; amount: number | null; date: string | null }[];
  taxNotes?: string | null;
  summary?: string;
}

export interface Doc {
  id: string;
  propertyId?: string | null;
  property?: { id: string; name: string } | null;
  category: DocumentCategory;
  title: string;
  originalName: string;
  url: string;
  mimeType?: string | null;
  size?: number | null;
  year?: number | null;
  documentDate?: string | null;
  note?: string | null;
  parseStatus: ParseStatus;
  extractedData?: ExtractedData | null;
  summary?: string | null;
  createdAt: string;
}

export interface FinanceSummary {
  year: number;
  income: number;
  expense: number;
  balance: number;
  byCategory: Record<string, number>;
}

export const USAGE_LABELS: Record<PropertyUsage, string> = {
  SELF_OCCUPIED: 'Selbstgenutzt',
  RENTED: 'Vermietet',
  MIXED: 'Gemischt',
};

export const STATUS_LABELS: Record<TicketStatus, string> = {
  OPEN: 'Offen',
  IN_PROGRESS: 'In Arbeit',
  WAITING: 'Wartend',
  DONE: 'Erledigt',
};

export const STATUS_COLORS: Record<TicketStatus, string> = {
  OPEN: 'bg-red-100 text-red-700',
  IN_PROGRESS: 'bg-blue-100 text-blue-700',
  WAITING: 'bg-yellow-100 text-yellow-700',
  DONE: 'bg-green-100 text-green-700',
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  LOW: 'Niedrig',
  MEDIUM: 'Mittel',
  HIGH: 'Hoch',
  URGENT: 'Dringend',
};

export const PRIORITY_COLORS: Record<TicketPriority, string> = {
  LOW: 'bg-gray-100 text-gray-600',
  MEDIUM: 'bg-blue-100 text-blue-700',
  HIGH: 'bg-orange-100 text-orange-700',
  URGENT: 'bg-red-100 text-red-700',
};

export const CONTRACT_CATEGORY_LABELS: Record<ContractCategory, string> = {
  INSURANCE: 'Versicherung',
  MANAGEMENT: 'Verwaltung',
  UTILITY: 'Versorger',
  MAINTENANCE: 'Wartung',
  TELECOM: 'Telekommunikation',
  OTHER: 'Sonstiges',
};

export const DOC_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  ANNUAL_STATEMENT: 'Jahresabrechnung',
  UTILITY_BILL: 'Nebenkostenabrechnung',
  CONTRACT: 'Vertrag',
  INVOICE: 'Rechnung',
  PROPERTY_TAX: 'Grundsteuer',
  LOAN: 'Finanzierung',
  INSURANCE: 'Versicherung',
  LETTER: 'Schreiben',
  OTHER: 'Sonstiges',
};

export function formatEUR(value: number | null | undefined): string {
  if (value === null || value === undefined) return '–';
  return value.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '–';
  return new Date(value).toLocaleDateString('de-DE');
}
