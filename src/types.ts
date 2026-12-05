export type Collection = 'clients' | 'items' | 'docs' | 'payments' | 'settings';

export interface Base {
  id: string;
  updatedAt: number;
  deleted?: boolean;
  /** 1 = changed on this device and not yet sent to the server */
  dirty?: 0 | 1;
}

export interface Client extends Base {
  name: string;
  email: string;
  whatsapp: string;
  address?: string;
}

export interface Item extends Base {
  name: string;
  description?: string;
  price: number;
}

export interface Line {
  id: string;
  name: string;
  description?: string;
  qty: number;
  price: number;
}

export type DocKind = 'quote' | 'invoice';

export interface Doc extends Base {
  kind: DocKind;
  number: string;
  clientId: string;
  date: string; // YYYY-MM-DD
  dueDate: string; // quote: valid until, invoice: due date
  lines: Line[];
  discount: number;
  notes?: string;
  terms?: string;
  sentAt?: number;
  /** quote only */
  accepted?: boolean;
  declined?: boolean;
  invoiceId?: string;
  /** invoice only */
  quoteId?: string;
  publicToken: string;
}

export type PayMethod = 'mtn' | 'airtel' | 'zamtel' | 'bank' | 'cash' | 'card' | 'other';

export interface Payment extends Base {
  docId: string;
  amount: number;
  method: PayMethod;
  date: string;
  note?: string;
}

export interface Settings extends Base {
  companyName: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  branch: string;
  mobileMoney: string;
  quoteTerms: string;
  invoiceTerms: string;
  quoteValidDays: number;
  invoiceDueDays: number;
  turnoverTaxRate: number;
  /** Branding: logo as a data URL (or a path), and whether it is light enough to sit on the dark brand colour */
  logo?: string;
  logoOnDark?: boolean;
  /** width / height of the logo */
  logoRatio?: number;
  /** Main (dark) brand colour and accent colour, as #rrggbb */
  brandDark?: string;
  brandAccent?: string;
  quotePrefix?: string;
  invoicePrefix?: string;
  /** Set when the step-by-step business set-up is finished */
  setupDone?: boolean;
}
