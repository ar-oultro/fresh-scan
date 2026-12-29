import type { FieldScope, FieldTypeValue } from "@/lib/field-types";

export interface SupplierDto {
  id: string;
  code?: string | null;
  name: string;
  phone: string | null;
  supportsReturn: boolean;
  pullDaysBefore?: number | null;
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
  customData?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ProductScanDto {
  id: string;
  barcode: string;
  internalCode: string | null;
  name: string | null;
  imageData?: string | null;
  supplierId: string | null;
  supplierName: string | null;
  supplier: SupplierDto | null;
  pullDaysBefore?: number | null;
  alertDaysBefore: number;
  defaultHandlingRuleId: string | null;
  defaultHandlingRule: HandlingRuleDto | null;
  mapZoneId?: string | null;
  mapZoneIds?: string[];
  customData: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  batches: BatchDto[];
}

export interface CustomFieldDto {
  id: string;
  scope?: FieldScope | string;
  key: string;
  label: string;
  fieldType: FieldTypeValue | string;
  options: unknown;
  config?: Record<string, unknown> | unknown;
  defaultValue?: string | null;
  isSystem?: boolean;
  isKey?: boolean;
  isRequired?: boolean;
  showOnScan: boolean;
  showInTable: boolean;
  sortOrder?: number;
}

export interface FloorMapBlockDto {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  textColor?: string;
}

export interface FloorMapDto {
  id: string;
  name: string;
  width: number;
  height: number;
  blocks: FloorMapBlockDto[];
}

export interface ScanLookupResponse {
  found: boolean;
  barcode: string;
  product: ProductScanDto | null;
  customFields: CustomFieldDto[];
  handlingRules: HandlingRuleDto[];
  suppliers: SupplierDto[];
  offline?: boolean;
}
