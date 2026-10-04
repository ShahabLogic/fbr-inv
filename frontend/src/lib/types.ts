export type Company = { id: number; name: string; abbr: string; currency: string; logo_text?: string; role: string; is_default?: boolean; plain_invoice_default?: boolean; letterhead_text?: string; bank_details?: string };
export type Me = { user: { id: number; username: string; email: string; is_staff?: boolean; is_superuser?: boolean }; companies: Company[] };

export type Ref = { id: number; name: string };
export type HSCode = { id: number; code: string; detail: string };
export type Scenario = { id: number; scenario_id: string; detail: string; guidance?: string; sale_types?: string[] };

export type FBRMasters = {
  hs_codes: HSCode[]; hs_total: number; uoms: Ref[]; buyer_provinces: Ref[];
  scenarios: Scenario[]; sale_types: Ref[]; sro_schedule_nos: Ref[]; sro_item_snos: Ref[];
  tax_payer_types: Ref[]; invoice_types: Ref[];
};

export type Item = {
  id: number; code: string; name: string; group?: number | null; group_name?: string;
  uom?: number | null; uom_name?: string; hs_code?: number | null; hs_code_name?: string;
  barcode?: string; is_stock: boolean; sale_price: string; cost_price: string;
  retail_price: string; tax_profile?: number | null; tax_profile_name?: string; profile_desc?: string;
  st_rate: number; ft_rate: number; et_rate: number; fed_rate?: number; basis?: string;
  sale_type_name?: string; sale_type_id_from_profile?: number | null;
  default_sro_schedule?: number | null; default_sro_item?: number | null;
  image_emoji?: string; is_active: boolean; stock_qty: number;
};

export type Customer = {
  id: number; name: string; tax_id?: string; tax_payer_type?: number | null;
  tax_payer_type_name?: string; buyer_province?: number | null; buyer_province_name?: string;
  address?: string; phone?: string; email?: string; opening_balance: string; is_active: boolean;
};

export type InvoiceItem = {
  id?: number; item: number; item_code?: string; item_name?: string; description?: string;
  qty: string; rate: string; uom?: number | null; hs_code?: number | null;
  sale_type?: number | null; sro_schedule_no?: number | null; sro_item_sno?: number | null;
  tax_basis?: string; retail_price?: string; sales_tax_rate: number; further_tax_rate: number; extra_tax_rate: number;
  custom_tax_label?: string; custom_tax_rate?: number | string; custom_tax?: string;
  net_amount?: string; sales_tax?: string; further_tax?: string; extra_tax?: string; total_tax?: string; gross_amount?: string;
  warranty_terms?: string;
};

export type Invoice = {
  id: number; name: string; kind: string; customer: number; customer_name: string;
  posting_date: string; due_date?: string; currency: string; status: string; status_display: string;
  is_pos: boolean; ref_invoice?: number | null;
  invoice_type_fbr?: number | null; scenario?: number | null; tax_payer_type?: number | null; buyer_province?: number | null;
  buyer_ntn_cnic?: string; seller_ntn_cnic?: string;
  fbr_invoice_number: string; fbr_status: string; fbr_sent_at?: string; fbr_error: string; fbr_response?: any;
  net_total: string; discount_amount: string; tax_breakdown: { label: string; amount: number }[];
  total_tax: string; grand_total: string; paid_amount: string; outstanding: string;
  public_token: string; remarks?: string; items: InvoiceItem[]; created_at: string; submitted_at?: string;
  tax_mode: string;
};

export type FBRSettings = {
  enabled: boolean; integration_type: string; sandbox_api_url: string; production_api_url: string;
  auto_send_on_submit: boolean; seller_business_name: string;
  sandbox_token_set: boolean; production_token_set: boolean;
};

export type TaxProfile = {
  id: number; name: string; sale_type?: number | null; sale_type_name?: string;
  basis: string; sales_tax_rate: number; further_tax_rate: number; extra_tax_rate: number;
  requires_retail_price: boolean; description: string;
};

export type Account = { id: number; name: string; code: string; account_type: string; parent?: number | null; is_group: boolean; balance: number };
export type GLEntry = { id: number; posting_date: string; account: number; account_name: string; account_type: string; debit: string; credit: string; voucher_type: string; voucher_id: number; party: string; remarks: string };
export type Warehouse = { id: number; name: string; abbr: string };

export type Dashboard = {
  company: { id: number; name: string; abbr: string; currency: string };
  kpis: { sales_today: number; invoices_today: number; sales_month: number; invoices_month: number; receivables: number; customers: number; items: number; fbr_sent: number };
  sales_series: { date: string; total: number; count: number }[];
  top_items: { items__item__name: string; qty: number; amount: number }[];
  low_stock: { item__code: string; item__name: string; qty: number }[];
  recent_invoices: Invoice[];
};

export const statusColor: Record<string, string> = {
  draft: "text-[var(--muted)] border-[var(--border)] bg-[var(--bg-soft)]",
  submitted: "text-[var(--accent)] border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]",
  paid: "text-[var(--ok)] border-[color-mix(in_srgb,var(--ok)_40%,transparent)] bg-[color-mix(in_srgb,var(--ok)_12%,transparent)]",
  partly_paid: "text-[var(--warn)] border-[color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color-mix(in_srgb,var(--warn)_12%,transparent)]",
  cancelled: "text-[var(--danger)] border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)]",
};

export const STATUS_LABEL: Record<string, string> = {
  draft: "Draft", submitted: "Submitted", paid: "Paid", partly_paid: "Partly Paid", cancelled: "Cancelled",
};
export type Supplier = {
  id: number; name: string; contact_person: string; phone: string; email: string;
  address: string; ntn: string; opening_balance: string; is_active: boolean;
  created_at: string; outstanding: number;
};
export type PurchaseInvoiceItem = {
  id?: number; item: number | ""; item_code?: string; item_name?: string; is_stock?: boolean;
  description: string; qty: string; rate: string; tax_rate: number;
  net_amount?: string; tax_amount?: string; total_amount?: string;
};
export type PurchaseInvoice = {
  id: number; name: string; supplier: number; supplier_name: string; supplier_invoice_no: string;
  posting_date: string; due_date?: string | null; currency: string;
  warehouse?: number | null; warehouse_name?: string;
  status: "draft" | "submitted" | "partly_paid" | "paid" | "cancelled"; status_display: string;
  net_total: string; tax_amount: string; grand_total: string; paid_amount: string; outstanding: string;
  remarks: string; items: PurchaseInvoiceItem[]; created_at: string; submitted_at?: string | null;
};
export type PurchasePayment = {
  id: number; purchase: number; purchase_name: string; supplier_name: string;
  posting_date: string; mode: string; amount: string; reference: string; created_at: string;
};
