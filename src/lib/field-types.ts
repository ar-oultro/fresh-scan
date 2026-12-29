export const FIELD_TYPE_VALUES = [
  "TEXT",
  "LONG_TEXT",
  "RICH_TEXT",
  "NUMBER",
  "DATE",
  "DATETIME",
  "MFG_DURATION",
  "SELECT",
  "MULTI_SELECT",
  "BOOLEAN",
  "IMAGE",
  "MAP_ZONES",
  "CURRENCY",
  "PHONE",
  "BARCODE",
] as const;

export type FieldTypeValue = (typeof FIELD_TYPE_VALUES)[number];

export interface FieldTypeDefinition {
  value: FieldTypeValue;
  label: string;
  description: string;
  icon: string;
}

export const FIELD_TYPES: FieldTypeDefinition[] = [
  {
    value: "TEXT",
    label: "Chữ ngắn",
    description: "Văn bản một dòng như mã nội bộ, quy cách, thương hiệu",
    icon: "Type",
  },
  {
    value: "LONG_TEXT",
    label: "Đoạn văn",
    description: "Ghi chú nhiều dòng, mô tả bảo quản hoặc hướng dẫn",
    icon: "AlignLeft",
  },
  {
    value: "RICH_TEXT",
    label: "Văn bản định dạng",
    description: "Soạn thảo in đậm, nghiêng, gạch chân, danh sách, highlight",
    icon: "FileText",
  },
  {
    value: "NUMBER",
    label: "Số",
    description: "Số nguyên hoặc thập phân kèm nút tăng/giảm [-] [+]",
    icon: "Hash",
  },
  {
    value: "DATE",
    label: "Ngày",
    description: "Chọn ngày theo lịch (YYYY-MM-DD)",
    icon: "Calendar",
  },
  {
    value: "DATETIME",
    label: "Ngày & Giờ",
    description: "Mốc thời gian chính xác tới phút",
    icon: "Clock",
  },
  {
    value: "MFG_DURATION",
    label: "NSX + Hạn sử dụng",
    description: "Nhập NSX và thời hạn (ngày/tháng/năm) để tự tính HSD",
    icon: "CalendarClock",
  },
  {
    value: "SELECT",
    label: "Chọn 1 mục",
    description: "Danh sách lựa chọn đơn dạng nút chip dễ bấm",
    icon: "CircleDot",
  },
  {
    value: "MULTI_SELECT",
    label: "Chọn nhiều mục",
    description: "Gắn nhiều nhãn/thẻ cùng lúc dạng chip",
    icon: "CheckSquare",
  },
  {
    value: "BOOLEAN",
    label: "Có / Không",
    description: "Công tắc bật/tắt trạng thái nhị phân",
    icon: "ToggleLeft",
  },
  {
    value: "IMAGE",
    label: "Hình ảnh",
    description: "Chụp hoặc tải ảnh lên và tự động nén WebP siêu nhẹ",
    icon: "Image",
  },
  {
    value: "MAP_ZONES",
    label: "Vị trí Sơ đồ 2D",
    description: "Chọn nhiều tủ/kệ trên bản đồ cửa hàng",
    icon: "MapPin",
  },
  {
    value: "CURRENCY",
    label: "Tiền tệ (VNĐ)",
    description: "Giá bán, giá nhập hoặc mức giảm giá định dạng VNĐ",
    icon: "Banknote",
  },
  {
    value: "PHONE",
    label: "Số điện thoại",
    description: "Số liên hệ có nút gọi trực tiếp trên điện thoại",
    icon: "Phone",
  },
  {
    value: "BARCODE",
    label: "Mã vạch",
    description: "Chuỗi mã vạch EAN/UPC/QR hiển thị font monospace",
    icon: "ScanBarcode",
  },
];

export type FieldScope =
  | "CATALOG"
  | "PRODUCT"
  | "PENDING"
  | "SUPPLIER"
  | "HANDLING_RULE";

export interface SystemColumnDefinition {
  key: string;
  label: string;
  fieldType: FieldTypeValue;
  isSystem: true;
  isKey?: boolean;
  isRequired: boolean;
  showOnScan?: boolean;
  showInTable?: boolean;
}

export const SYSTEM_COLUMNS: Record<FieldScope, SystemColumnDefinition[]> = {
  CATALOG: [
    {
      key: "barcode",
      label: "Mã vạch",
      fieldType: "BARCODE",
      isSystem: true,
      isKey: true,
      isRequired: true,
      showOnScan: true,
      showInTable: true,
    },
    {
      key: "name",
      label: "Tên sản phẩm",
      fieldType: "TEXT",
      isSystem: true,
      isRequired: false,
      showOnScan: true,
      showInTable: true,
    },
    {
      key: "internalCode",
      label: "Mã nội bộ",
      fieldType: "TEXT",
      isSystem: true,
      isRequired: false,
      showOnScan: true,
      showInTable: true,
    },
    {
      key: "imageData",
      label: "Hình ảnh",
      fieldType: "IMAGE",
      isSystem: true,
      isRequired: false,
      showOnScan: true,
      showInTable: true,
    },
    {
      key: "supplierName",
      label: "Nhà cung cấp",
      fieldType: "TEXT",
      isSystem: true,
      isRequired: false,
      showOnScan: true,
      showInTable: true,
    },
    {
      key: "alertDaysBefore",
      label: "Báo date trước (ngày)",
      fieldType: "NUMBER",
      isSystem: true,
      isRequired: false,
      showOnScan: true,
      showInTable: true,
    },
    {
      key: "mapZoneIds",
      label: "Vị trí Sơ đồ 2D",
      fieldType: "MAP_ZONES",
      isSystem: true,
      isRequired: false,
      showOnScan: true,
      showInTable: true,
    },
  ],
  PRODUCT: [
    {
      key: "barcode",
      label: "Mã vạch",
      fieldType: "BARCODE",
      isSystem: true,
      isKey: true,
      isRequired: true,
      showOnScan: true,
      showInTable: true,
    },
    {
      key: "name",
      label: "Tên sản phẩm",
      fieldType: "TEXT",
      isSystem: true,
      isRequired: false,
      showOnScan: true,
      showInTable: true,
    },
    {
      key: "internalCode",
      label: "Mã nội bộ",
      fieldType: "TEXT",
      isSystem: true,
      isRequired: false,
      showOnScan: true,
      showInTable: true,
    },
    {
      key: "imageData",
      label: "Hình ảnh",
      fieldType: "IMAGE",
      isSystem: true,
      isRequired: false,
      showOnScan: true,
      showInTable: true,
    },
    {
      key: "supplierName",
      label: "Nhà cung cấp",
      fieldType: "TEXT",
      isSystem: true,
      isRequired: false,
      showOnScan: true,
      showInTable: true,
    },
    {
      key: "alertDaysBefore",
      label: "Báo date trước (ngày)",
      fieldType: "NUMBER",
      isSystem: true,
      isRequired: false,
      showOnScan: true,
      showInTable: true,
    },
    {
      key: "mapZoneIds",
      label: "Vị trí Sơ đồ 2D",
      fieldType: "MAP_ZONES",
      isSystem: true,
      isRequired: false,
      showOnScan: true,
      showInTable: true,
    },
  ],
  PENDING: [
    {
      key: "barcode",
      label: "Mã vạch",
      fieldType: "BARCODE",
      isSystem: true,
      isKey: true,
      isRequired: true,
      showInTable: true,
    },
    {
      key: "expDate",
      label: "Hạn sử dụng",
      fieldType: "DATE",
      isSystem: true,
      isRequired: true,
      showInTable: true,
    },
    {
      key: "quantity",
      label: "Số lượng thu",
      fieldType: "NUMBER",
      isSystem: true,
      isRequired: true,
      showInTable: true,
    },
    {
      key: "status",
      label: "Trạng thái",
      fieldType: "SELECT",
      isSystem: true,
      isRequired: true,
      showInTable: true,
    },
    {
      key: "note",
      label: "Ghi chú",
      fieldType: "LONG_TEXT",
      isSystem: true,
      isRequired: false,
      showInTable: true,
    },
  ],
  SUPPLIER: [
    {
      key: "code",
      label: "Mã NCC",
      fieldType: "TEXT",
      isSystem: true,
      isKey: true,
      isRequired: false,
      showInTable: true,
    },
    {
      key: "name",
      label: "Tên NCC",
      fieldType: "TEXT",
      isSystem: true,
      isRequired: true,
      showInTable: true,
    },
    {
      key: "phone",
      label: "Số điện thoại",
      fieldType: "PHONE",
      isSystem: true,
      isRequired: false,
      showInTable: true,
    },
    {
      key: "supportsReturn",
      label: "Hỗ trợ đổi trả",
      fieldType: "BOOLEAN",
      isSystem: true,
      isRequired: false,
      showInTable: true,
    },
    {
      key: "alertDaysBefore",
      label: "Báo date trước (ngày)",
      fieldType: "NUMBER",
      isSystem: true,
      isRequired: false,
      showInTable: true,
    },
    {
      key: "note",
      label: "Ghi chú",
      fieldType: "LONG_TEXT",
      isSystem: true,
      isRequired: false,
      showInTable: true,
    },
  ],
  HANDLING_RULE: [
    {
      key: "name",
      label: "Tên phương án",
      fieldType: "TEXT",
      isSystem: true,
      isKey: true,
      isRequired: true,
      showInTable: true,
    },
    {
      key: "daysBeforeExpiry",
      label: "Số ngày trước HSD",
      fieldType: "NUMBER",
      isSystem: true,
      isRequired: true,
      showInTable: true,
    },
    {
      key: "supplierName",
      label: "Áp dụng NCC",
      fieldType: "TEXT",
      isSystem: true,
      isRequired: false,
      showInTable: true,
    },
    {
      key: "description",
      label: "Mô tả",
      fieldType: "LONG_TEXT",
      isSystem: true,
      isRequired: false,
      showInTable: true,
    },
  ],
};

export function getFieldTypeDefinition(fieldType: string): FieldTypeDefinition {
  return (
    FIELD_TYPES.find((f) => f.value === fieldType) ?? FIELD_TYPES[0]
  );
}

/**
 * Tính HSD (YYYY-MM-DD) từ NSX + số lượng + đơn vị (days | months | years).
 * Tính toán theo ngày lịch (tránh lệch múi giờ).
 */
export function calcExpFromMfg(
  mfgDateStr: string,
  amount: number,
  unit: "days" | "months" | "years"
): string {
  if (!mfgDateStr || !Number.isFinite(amount) || amount < 0) {
    return "";
  }

  let year: number;
  let month: number;
  let day: number;

  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(mfgDateStr.trim());
  if (ymdMatch) {
    year = Number(ymdMatch[1]);
    month = Number(ymdMatch[2]);
    day = Number(ymdMatch[3]);
  } else {
    const parsed = new Date(mfgDateStr);
    if (Number.isNaN(parsed.getTime())) return "";
    year = parsed.getFullYear();
    month = parsed.getMonth() + 1;
    day = parsed.getDate();
  }

  const whole = Math.floor(amount);
  const target = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(target.getTime())) return "";

  if (unit === "days") {
    target.setUTCDate(target.getUTCDate() + whole);
  } else if (unit === "months") {
    const origDay = target.getUTCDate();
    target.setUTCDate(1);
    target.setUTCMonth(target.getUTCMonth() + whole);
    const maxDay = new Date(
      Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
    ).getUTCDate();
    target.setUTCDate(Math.min(origDay, maxDay));
  } else if (unit === "years") {
    const origDay = target.getUTCDate();
    target.setUTCDate(1);
    target.setUTCFullYear(target.getUTCFullYear() + whole);
    const maxDay = new Date(
      Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
    ).getUTCDate();
    target.setUTCDate(Math.min(origDay, maxDay));
  }

  const outY = target.getUTCFullYear();
  const outM = String(target.getUTCMonth() + 1).padStart(2, "0");
  const outD = String(target.getUTCDate()).padStart(2, "0");
  return `${outY}-${outM}-${outD}`;
}
