// Error and warning catalog (docs/12 §2). Codes are stable: never change or reuse a published one.

export const ERRORS = {
  VALIDATION_ERROR: 422,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  PLAN_LIMIT: 403,
  NOT_FOUND: 404,
  PAYLOAD_TOO_LARGE: 413,
  FILE_TOO_LARGE: 413,
  UNSUPPORTED_IMAGE: 415,
  RATE_LIMITED: 429,
  STORAGE_FULL: 507,
  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
  RESTORE_CONFLICT: 409,
  PRODUCT_IN_ACTIVE_ORDERS: 409,
  PRODUCT_HAS_STOCK: 409,
  PRODUCT_HAS_VARIANTS: 409,
  STOCK_TRACKING_HAS_STOCK: 409,
  COLLECTION_EMPTY: 422,
  NO_PRODUCTS: 409,
  LINE_ITEMS_REQUIRED: 422,
  CUSTOMER_REQUIRED: 422,
  INSUFFICIENT_STOCK: 409,
  PAYMENT_EXCEEDS_BALANCE: 422,
  REFUND_EXCEEDS_PAID: 422,
  SALE_ALREADY_RETURNED: 409,
  ORDER_INVALID_STATE: 409,
  ORDER_NOT_ACTIVE: 409,
  PRINTER_ASSIGNMENT_REQUIRED: 422,
  NO_PRINTERS: 409,
  CUSTOMER_NAME_EXISTS: 409,
  CUSTOMER_HAS_HISTORY: 409,
  CHANNEL_NAME_EXISTS: 409,
  CHANNEL_IN_USE: 409,
  LAST_CHANNEL: 409,
  NO_SPOOL_FOR_FILAMENT: 409,
  NO_SPOOLS: 409,
  SPOOL_INSUFFICIENT: 422,
  SPOOL_NOT_IN_FILAMENT: 422,
  SPOOL_ALREADY_EMPTY: 409,
  WEIGHT_OUT_OF_RANGE: 422,
  REFERENCE_COST_REQUIRED: 422,
  SUPPLY_NAME_EXISTS: 409,
  SUPPLY_IN_USE: 409,
  SUPPLY_INSUFFICIENT: 422,
  SUPPLY_NOT_FOR_PIECES: 422,
  SUPPLY_NOT_FOR_ORDERS: 422,
  SUPPLY_REASON_REQUIRED: 422,
  BATCH_INVALID: 422,
  ORDER_SUPPLY_INVALID: 422,
  COUNT_UNCHANGED: 422,
  PRINTER_HAS_QUEUE: 409,
  PRINT_RUN_LOCKED: 409,
  PRINT_RUN_NOT_FAILED: 422,
  CONFIRMATION_REQUIRED: 422,
  QUOTE_NOT_EDITABLE: 409,
  QUOTE_ITEM_INVALID: 422,
  QUOTE_ALREADY_ACCEPTED: 409,
  QUOTE_NEEDS_CUSTOMER: 422,
  QUOTE_ITEM_NOT_PRODUCT: 422,
  CANCEL_LOSS_NOT_APPLICABLE: 422,
  PRINT_RUN_NEEDS_PIECE_OR_LABEL: 422,
  RECALC_NOTHING_TO_DO: 409,
  SPLIT_TOTAL_MISMATCH: 422,
  SUPPLY_ARCHIVED: 409,
  ORDER_NOT_CORRECTABLE: 409,
  CORRECTION_INVALID: 422,
  CORRECTION_NOT_LAST: 409,
  CORRECTION_ALREADY_UNDONE: 409,
  IMPORT_INVALID_FILE: 422,
  IMPORT_UNSUPPORTED_VERSION: 422,
  OPTION_REQUIRED: 422,
  OPTION_OUT_OF_STOCK: 422,
  PARTS_NOT_WAITING: 409,
  OPTION_PICK_COUNT: 422,
  OPTION_NO_REPEAT: 422,
  PRODUCT_USED_AS_OPTION: 409,
} as const;

/** Reserved for phase 5 (docs/12 §2); defined in 16. */
export const RESERVED_ERRORS = ['INVALID_CREDENTIALS', 'EMAIL_TAKEN', 'TOKEN_EXPIRED', 'ACCOUNT_LOCKED', 'SUBSCRIPTION_INACTIVE'] as const;

export const WARNINGS = ['STOCK_SHORT', 'FILAMENT_SHORTFALL', 'ORDER_WAITING_OTHER_PRINTERS', 'PRODUCTS_MISSING', 'FILAMENT_NOT_RETURNED', 'BATCH_DISCARDED'] as const;

/** `details` fields of each code (docs/12 §2); the interface builds its Spanish text from them (docs/13). */
export const ERROR_DETAILS: Record<ErrorCode, readonly string[]> = {
  VALIDATION_ERROR: ['fields'], UNAUTHENTICATED: [], FORBIDDEN: ['capability'], PLAN_LIMIT: ['capability', 'limit'],
  NOT_FOUND: ['entity'], PAYLOAD_TOO_LARGE: ['maxBytes'], FILE_TOO_LARGE: ['maxMb'], UNSUPPORTED_IMAGE: ['accepted'],
  RATE_LIMITED: ['retryAfterSec'], STORAGE_FULL: [], INTERNAL_ERROR: ['errorId'], SERVICE_UNAVAILABLE: [],
  RESTORE_CONFLICT: ['entity', 'reason'], PRODUCT_IN_ACTIVE_ORDERS: ['count', 'folios'], PRODUCT_HAS_STOCK: ['onHand'], PRODUCT_HAS_VARIANTS: ['count'],
  STOCK_TRACKING_HAS_STOCK: ['onHand'], COLLECTION_EMPTY: [], NO_PRODUCTS: [], LINE_ITEMS_REQUIRED: [], CUSTOMER_REQUIRED: [],
  INSUFFICIENT_STOCK: ['items', 'productId', 'name', 'requested', 'free'], PAYMENT_EXCEEDS_BALANCE: ['balanceCents'],
  REFUND_EXCEEDS_PAID: ['paidCents'], SALE_ALREADY_RETURNED: [], ORDER_INVALID_STATE: ['status', 'expected'],
  ORDER_NOT_ACTIVE: ['status'], PRINTER_ASSIGNMENT_REQUIRED: ['count', 'lineItemIds'], NO_PRINTERS: [],
  CUSTOMER_NAME_EXISTS: ['name'], CUSTOMER_HAS_HISTORY: ['orders', 'sales'], CHANNEL_NAME_EXISTS: ['name'],
  CHANNEL_IN_USE: ['name', 'sales', 'orders'], LAST_CHANNEL: [], NO_SPOOL_FOR_FILAMENT: [], NO_SPOOLS: [],
  SPOOL_INSUFFICIENT: ['availableGrams'], SPOOL_NOT_IN_FILAMENT: ['spoolId'], SPOOL_ALREADY_EMPTY: [], WEIGHT_OUT_OF_RANGE: ['maxGrams'],
  REFERENCE_COST_REQUIRED: [], SUPPLY_NAME_EXISTS: ['name'], SUPPLY_IN_USE: ['products', 'orders'],
  SUPPLY_INSUFFICIENT: ['available'], SUPPLY_NOT_FOR_PIECES: ['supplyId'], SUPPLY_NOT_FOR_ORDERS: ['supplyId'], SUPPLY_REASON_REQUIRED: [],
  BATCH_INVALID: ['productId', 'field'], ORDER_SUPPLY_INVALID: ['supplyId', 'field'], COUNT_UNCHANGED: [], PRINTER_HAS_QUEUE: ['name', 'jobs'],
  PRINT_RUN_LOCKED: ['reason', 'pieces'], PRINT_RUN_NOT_FAILED: ['runId'], CONFIRMATION_REQUIRED: [], IMPORT_INVALID_FILE: ['reason'],
  QUOTE_NOT_EDITABLE: ['folio'], QUOTE_ITEM_INVALID: ['index', 'field'], QUOTE_ALREADY_ACCEPTED: ['folio'], QUOTE_NEEDS_CUSTOMER: [], QUOTE_ITEM_NOT_PRODUCT: ['itemId'],
  CANCEL_LOSS_NOT_APPLICABLE: [], PRINT_RUN_NEEDS_PIECE_OR_LABEL: [],
  RECALC_NOTHING_TO_DO: [],
  SPLIT_TOTAL_MISMATCH: ['purchaseId', 'diffCents'], SUPPLY_ARCHIVED: ['supplyId'], ORDER_NOT_CORRECTABLE: ['status'], CORRECTION_INVALID: ['supplyId', 'field'],
  CORRECTION_NOT_LAST: ['blockedBy'], CORRECTION_ALREADY_UNDONE: [],
  IMPORT_UNSUPPORTED_VERSION: ['found', 'supported'],
  OPTION_REQUIRED: ['productId', 'group'], OPTION_OUT_OF_STOCK: ['optionId', 'option', 'available'], PARTS_NOT_WAITING: ['waiting'],
  OPTION_PICK_COUNT: ['productId', 'group', 'pickCount', 'picked'], OPTION_NO_REPEAT: ['productId', 'group', 'option'], PRODUCT_USED_AS_OPTION: ['name', 'usedIn'],
};

export const WARNING_DETAILS: Record<WarningCode, readonly string[]> = {
  STOCK_SHORT: ['missing'],
  FILAMENT_SHORTFALL: ['items', 'filamentId', 'name', 'missingGrams'],
  ORDER_WAITING_OTHER_PRINTERS: ['orderNumber', 'printerNames'],
  PRODUCTS_MISSING: ['count'],
  FILAMENT_NOT_RETURNED: [],
  BATCH_DISCARDED: ['productId', 'name', 'from', 'to'],
};

export type ErrorCode = keyof typeof ERRORS;
export type WarningCode = (typeof WARNINGS)[number];

export interface FieldError {
  path: string;
  rule: 'required' | 'too_long' | 'too_small' | 'too_big' | 'not_integer' | 'invalid_format' | 'invalid_date' | 'invalid_email' | string;
  params?: Record<string, number | string>;
}

export interface Warning { code: WarningCode; details?: Record<string, unknown> }
export interface ErrorBody { code: ErrorCode; message: string; details?: Record<string, unknown>; errorId?: string }

export function httpStatus(code: ErrorCode): number {
  return ERRORS[code];
}

/** A business rule said no. Thrown by use cases; the error middleware turns it into `{ code, message, details }`. */
export class BusinessError extends Error {
  readonly code: ErrorCode;
  readonly details: Record<string, unknown> | undefined;
  constructor(code: ErrorCode, details?: Record<string, unknown>, message?: string) {
    super(message ?? code);
    this.name = 'BusinessError';
    this.code = code;
    this.details = details;
  }
  get status(): number {
    return httpStatus(this.code);
  }
}
