export interface SupplierDto {
  id: string;
  name: string;
  phone: string | null;
  supportsReturn: boolean;
  alertDaysBefore: number;
  note: string | null;
}

export interface HandlingRuleDto {
  id: string;
  name: string;
  supplierName: string | null;
  daysBeforeExpiry: number;
  color: string;
  description: string | null;
}

export interface BatchDto {
  id: string;
  productId: string;
  mfgDate: string | null;
  expDate: string;
  quantity: number;
  status: string;
  handlingRuleId: string | null;
  handlingRule: HandlingRuleDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductScanDto {
  id: string;
  barcode: string;
  internalCode: string | null;
  name: string;
  supplierId: string | null;
  supplierName: string | null;
  supplier: SupplierDto | null;
  alertDaysBefore: number;
  defaultHandlingRuleId: string | null;
  defaultHandlingRule: HandlingRuleDto | null;
  customData: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  batches: BatchDto[];
}

export interface CustomFieldDto {
  id: string;
  key: string;
  label: string;
  fieldType: string;
  options: unknown;
  showOnScan: boolean;
  showInTable: boolean;
}

export interface ScanLookupResponse {
  found: boolean;
  barcode: string;
  product: ProductScanDto | null;
  customFields: CustomFieldDto[];
  handlingRules: HandlingRuleDto[];
  suppliers: SupplierDto[];
}
