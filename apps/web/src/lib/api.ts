import type {
  AcceptTreatmentPlanInput,
  ApiErrorShape,
  AppointmentQueryInput,
  AppointmentRecord,
  AuditLogListResponse,
  AuditLogQueryInput,
  AuthSessionItem,
  AuthSuccessResponse,
  AuthUser,
  BillingSummaryStats,
  CampaignDispatchResponse,
  ChangePasswordInput,
  ChartEntryRecord,
  ChartQueryInput,
  ClinicNotificationsDto,
  ClinicProfile,
  ClinicalReportDto,
  CloseCashRegisterInput,
  CommunicationLogQueryInput,
  CommunicationLogRecord,
  ConsentRecord,
  CreateAppointmentInput,
  CreateChartEntryInput,
  CreateConsentInput,
  CreateEquipmentInput,
  CreateExpenseInput,
  CreateInstallmentPlanInput,
  CreateInventoryItemInput,
  CreateInvoiceInput,
  CreateLabCaseInput,
  CreateMaintenanceLogInput,
  CreateMessageTemplateInput,
  CreatePatientInput,
  CreatePrescriptionInput,
  CreateProcedureInput,
  CreateRecallRuleInput,
  CreateTreatmentPlanInput,
  CreateUserInput,
  CreateVisitAddendumInput,
  CreateVisitInput,
  DailyCashClosingRecord,
  DailyCashSummaryResponse,
  DashboardSnapshotDto,
  DayQueueResponse,
  Disable2faInput,
  DuplicateCheckQuery,
  DuplicatePatientMatch,
  Enable2faInput,
  EquipmentMaintenanceLogRecord,
  EquipmentRecord,
  ExpenseListResponse,
  ExpenseQueryInput,
  ExpenseRecord,
  ExpenseSummaryResponse,
  FileKind,
  FinancialReportDto,
  ForgotPasswordInput,
  ImagingScanType,
  InventoryItemRecord,
  InvoiceListResponse,
  InvoiceQueryInput,
  InvoiceRecord,
  LabCaseRecord,
  LoginInput,
  LoginResponse,
  MedicalHistoryRecord,
  MedicalHistoryRevision,
  MessageTemplateRecord,
  OperationsAlertsSummary,
  PatientChartResponse,
  PatientDetail,
  PatientFileRecord,
  PatientListResponse,
  PatientQueryInput,
  PaymentRecord,
  Permission,
  PortalApprovePlanInput,
  PortalBookAppointmentInput,
  PortalCancelAppointmentInput,
  PortalIntakeInput,
  PortalRequestOtpInput,
  PortalRequestOtpResponse,
  PortalSendMessageInput,
  PortalSignConsentInput,
  PortalSummaryDto,
  PortalVerifyOtpInput,
  PortalVerifyOtpResponse,
  PractitionerSummary,
  PrescriptionRecord,
  ProcedureCatalogItem,
  ProcedureQueryInput,
  RecallRuleRecord,
  RecordPaymentInput,
  RecordStockMovementInput,
  RegisterClinicInput,
  ReminderRunResponse,
  ReportExportQueryInput,
  ReportsFilterInput,
  ResetPasswordInput,
  ReversePaymentInput,
  RunAppointmentRemindersInput,
  SendCampaignInput,
  SendPatientMessageInput,
  StockMovementRecord,
  SuggestedPlanItem,
  TeamMember,
  TreatmentPlanItemStatus,
  TreatmentPlanRecord,
  TransitionAppointmentStatusInput,
  TwoFactorSetupResponse,
  UpdateAppointmentInput,
  UpdateClinicInput,
  UpdateEquipmentInput,
  UpdateFileMetadataInput,
  UpdateInventoryItemInput,
  UpdateInvoiceInput,
  UpdateLabCaseInput,
  UpdateMessageTemplateInput,
  UpdatePatientInput,
  UpdateProcedureInput,
  UpdateRecallRuleInput,
  UpdateTreatmentPlanInput,
  UpdateUserInput,
  UpdateVisitInput,
  UpsertMedicalHistoryInput,
  UserRole,
  Verify2faInput,
  VisitRecord,
  VoidChartEntryInput,
  VoidInvoiceInput,
} from '@dental-crm/shared';

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return process.env.NEXT_PUBLIC_API_URL ?? '/api';
  }
  return process.env.API_URL ?? 'http://api:4000';
}

export interface ApiHealthResponse {
  status: string;
  service?: string;
  uptimeSec?: number;
  timestamp: string;
}

export class ApiClientError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown[],
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

let currentAccessToken: string | null = null;
let refreshPromise: Promise<AuthSuccessResponse | null> | null = null;
let onAuthUpdated: ((data: AuthSuccessResponse | null) => void) | null = null;

export function setAccessToken(token: string | null): void {
  currentAccessToken = token;
}

export function getAccessToken(): string | null {
  return currentAccessToken;
}

export function registerAuthSyncHandler(handler: (data: AuthSuccessResponse | null) => void): void {
  onAuthUpdated = handler;
}

async function parseErrorResponse(res: Response): Promise<ApiClientError> {
  try {
    const body = (await res.json()) as Partial<ApiErrorShape>;
    return new ApiClientError(
      body.statusCode ?? res.status,
      body.code ?? 'INTERNAL_ERROR',
      body.message ?? `Request failed (${res.status})`,
      body.details,
    );
  } catch {
    return new ApiClientError(
      res.status,
      'INTERNAL_ERROR',
      'Could not reach the server properly. Please try again.',
    );
  }
}

export async function refreshAuthSession(): Promise<AuthSuccessResponse | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/v1/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        setAccessToken(null);
        onAuthUpdated?.(null);
        return null;
      }
      const data = (await res.json()) as AuthSuccessResponse;
      setAccessToken(data.accessToken);
      onAuthUpdated?.(data);
      return data;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  skipAuthRefresh?: boolean;
}

async function parseJsonBodyOrNull<T>(res: Response): Promise<T> {
  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  if (!text.trim()) {
    return null as T;
  }
  return JSON.parse(text) as T;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, skipAuthRefresh = false } = options;

  const makeFetch = (token: string | null) =>
    fetch(`${getApiBaseUrl()}${path}`, {
      method,
      credentials: 'include',
      cache: 'no-store',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

  let res = await makeFetch(currentAccessToken);

  if (res.status === 401 && !skipAuthRefresh) {
    const refreshed = await refreshAuthSession();
    if (refreshed?.accessToken) {
      res = await makeFetch(refreshed.accessToken);
    }
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  return parseJsonBodyOrNull<T>(res);
}

export async function fetchApiHealth(): Promise<ApiHealthResponse> {
  const base = getApiBaseUrl();
  const res = await fetch(`${base}/health`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Health check returned ${res.status}`);
  }
  return parseJsonBodyOrNull<ApiHealthResponse>(res);
}

export interface MeResponse {
  user: AuthUser;
  clinic: ClinicProfile;
  permissions: readonly Permission[];
}

export const authApi = {
  register: (input: RegisterClinicInput) =>
    apiRequest<AuthSuccessResponse>('/v1/auth/register', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
    }),
  login: (input: LoginInput) =>
    apiRequest<LoginResponse>('/v1/auth/login', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
    }),
  verify2fa: (input: Verify2faInput) =>
    apiRequest<AuthSuccessResponse>('/v1/auth/2fa/verify', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
    }),
  logout: async (): Promise<void> => {
    await apiRequest<unknown>('/v1/auth/logout', {
      method: 'POST',
      skipAuthRefresh: true,
    });
  },
  logoutAll: async (): Promise<void> => {
    await apiRequest<unknown>('/v1/auth/logout-all', { method: 'POST' });
  },
  me: () => apiRequest<MeResponse>('/v1/auth/me'),
  listSessions: () => apiRequest<AuthSessionItem[]>('/v1/auth/sessions'),
  revokeSession: async (id: string): Promise<void> => {
    await apiRequest<unknown>(`/v1/auth/sessions/${id}`, { method: 'DELETE' });
  },
  setup2fa: () =>
    apiRequest<TwoFactorSetupResponse>('/v1/auth/2fa/setup', {
      method: 'POST',
    }),
  enable2fa: (input: Enable2faInput) =>
    apiRequest<{ totpEnabled: true }>('/v1/auth/2fa/enable', {
      method: 'POST',
      body: input,
    }),
  disable2fa: (input: Disable2faInput) =>
    apiRequest<{ totpEnabled: false }>('/v1/auth/2fa/disable', {
      method: 'POST',
      body: input,
    }),
  changePassword: (input: ChangePasswordInput) =>
    apiRequest<{ ok: true }>('/v1/auth/change-password', {
      method: 'POST',
      body: input,
    }),
  forgotPassword: (input: ForgotPasswordInput) =>
    apiRequest<{ ok: true; message: string }>('/v1/auth/forgot-password', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
    }),
  resetPassword: (input: ResetPasswordInput) =>
    apiRequest<{ ok: true; message: string }>('/v1/auth/reset-password', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
    }),
};

export const clinicApi = {
  getClinic: () => apiRequest<ClinicProfile>('/v1/clinic'),
  updateClinic: (input: UpdateClinicInput) =>
    apiRequest<ClinicProfile>('/v1/clinic', { method: 'PATCH', body: input }),
};

export const usersApi = {
  listUsers: () => apiRequest<TeamMember[]>('/v1/users'),
  listPractitioners: () => apiRequest<PractitionerSummary[]>('/v1/users/practitioners'),
  createUser: (input: CreateUserInput) =>
    apiRequest<TeamMember>('/v1/users', { method: 'POST', body: input }),
  updateUser: (id: string, input: UpdateUserInput) =>
    apiRequest<TeamMember>(`/v1/users/${id}`, { method: 'PATCH', body: input }),
  deleteUser: async (id: string): Promise<void> => {
    await apiRequest<unknown>(`/v1/users/${id}`, { method: 'DELETE' });
  },
};

export const auditApi = {
  listAuditLogs: (query: Partial<AuditLogQueryInput> = {}) => {
    const params = new URLSearchParams();
    if (query.entity) params.set('entity', query.entity);
    if (query.action) params.set('action', query.action);
    if (query.userId) params.set('userId', query.userId);
    if (query.limit !== undefined) params.set('limit', String(query.limit));
    if (query.offset !== undefined) params.set('offset', String(query.offset));
    const qs = params.toString();
    return apiRequest<AuditLogListResponse>(`/v1/audit-logs${qs ? `?${qs}` : ''}`);
  },
};

export const patientsApi = {
  list: (query: Partial<PatientQueryInput> = {}) => {
    const params = new URLSearchParams();
    if (query.query) params.set('query', query.query);
    if (query.tag) params.set('tag', query.tag);
    if (query.includeArchived !== undefined) {
      params.set('includeArchived', String(query.includeArchived));
    }
    if (query.limit !== undefined) params.set('limit', String(query.limit));
    if (query.offset !== undefined) params.set('offset', String(query.offset));
    const qs = params.toString();
    return apiRequest<PatientListResponse>(`/v1/patients${qs ? `?${qs}` : ''}`);
  },
  checkDuplicates: (query: DuplicateCheckQuery) => {
    const params = new URLSearchParams();
    if (query.phone) params.set('phone', query.phone);
    if (query.name) params.set('name', query.name);
    if (query.dob) params.set('dob', query.dob);
    if (query.excludeId) params.set('excludeId', query.excludeId);
    return apiRequest<DuplicatePatientMatch[]>(
      `/v1/patients/check-duplicates?${params.toString()}`,
    );
  },
  create: (input: CreatePatientInput) =>
    apiRequest<PatientDetail>('/v1/patients', { method: 'POST', body: input }),
  get: (id: string) => apiRequest<PatientDetail>(`/v1/patients/${id}`),
  update: (id: string, input: UpdatePatientInput) =>
    apiRequest<PatientDetail>(`/v1/patients/${id}`, {
      method: 'PATCH',
      body: input,
    }),
  archive: (id: string) =>
    apiRequest<PatientDetail>(`/v1/patients/${id}/archive`, { method: 'POST' }),
  restore: (id: string) =>
    apiRequest<PatientDetail>(`/v1/patients/${id}/restore`, { method: 'POST' }),
  getMedicalHistory: (id: string) =>
    apiRequest<MedicalHistoryRecord | null>(`/v1/patients/${id}/medical-history`),
  upsertMedicalHistory: (id: string, input: UpsertMedicalHistoryInput) =>
    apiRequest<MedicalHistoryRecord>(`/v1/patients/${id}/medical-history`, {
      method: 'PUT',
      body: input,
    }),
  listMedicalHistoryRevisions: (id: string) =>
    apiRequest<MedicalHistoryRevision[]>(`/v1/patients/${id}/medical-history/revisions`),
  listConsents: (id: string) => apiRequest<ConsentRecord[]>(`/v1/patients/${id}/consents`),
  createConsent: (id: string, input: CreateConsentInput) =>
    apiRequest<ConsentRecord>(`/v1/patients/${id}/consents`, {
      method: 'POST',
      body: input,
    }),
  exportPatient: (id: string) => apiRequest<Record<string, unknown>>(`/v1/patients/${id}/export`),
};

async function fetchAuthorizedWithRefresh(url: string, init: RequestInit): Promise<Response> {
  const send = (token: string | null) =>
    fetch(url, {
      ...init,
      credentials: 'include',
      headers: {
        ...(init.headers ?? {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

  let res = await send(currentAccessToken);
  if (res.status === 401) {
    const refreshed = await refreshAuthSession();
    if (refreshed?.accessToken) {
      res = await send(refreshed.accessToken);
    }
  }
  return res;
}

export const filesApi = {
  listPatientFiles: (patientId: string) =>
    apiRequest<PatientFileRecord[]>(`/v1/patients/${patientId}/files`),
  uploadFile: async (params: {
    patientId: string;
    kind: Exclude<FileKind, 'consent'>;
    file: File;
    toothCode?: string;
    scanType?: ImagingScanType;
    capturedDate?: string;
    notes?: string;
  }): Promise<PatientFileRecord> => {
    const formData = new FormData();
    formData.append('patientId', params.patientId);
    formData.append('kind', params.kind);
    if (params.toothCode?.trim()) {
      formData.append('toothCode', params.toothCode.trim());
    }
    if (params.scanType) {
      formData.append('scanType', params.scanType);
    }
    if (params.capturedDate) {
      formData.append('capturedDate', params.capturedDate);
    }
    if (params.notes?.trim()) {
      formData.append('notes', params.notes.trim());
    }
    formData.append('file', params.file);

    const res = await fetchAuthorizedWithRefresh(`${getApiBaseUrl()}/v1/files/upload`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      throw await parseErrorResponse(res);
    }
    return parseJsonBodyOrNull<PatientFileRecord>(res);
  },
  updateMetadata: (fileId: string, input: UpdateFileMetadataInput) =>
    apiRequest<PatientFileRecord>(`/v1/files/${fileId}`, { method: 'PATCH', body: input }),
  fetchFileBlobUrl: async (fileId: string): Promise<string> => {
    const res = await fetchAuthorizedWithRefresh(`${getApiBaseUrl()}/v1/files/${fileId}/content`, {
      method: 'GET',
    });
    if (!res.ok) {
      throw await parseErrorResponse(res);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },
  deleteFile: async (fileId: string): Promise<void> => {
    await apiRequest<unknown>(`/v1/files/${fileId}`, { method: 'DELETE' });
  },
};

export const proceduresApi = {
  list: (query: Partial<ProcedureQueryInput> = {}) => {
    const params = new URLSearchParams();
    if (query.query) params.set('query', query.query);
    if (query.category) params.set('category', query.category);
    if (query.includeInactive !== undefined) {
      params.set('includeInactive', String(query.includeInactive));
    }
    const qs = params.toString();
    return apiRequest<ProcedureCatalogItem[]>(`/v1/procedures${qs ? `?${qs}` : ''}`);
  },
  create: (input: CreateProcedureInput) =>
    apiRequest<ProcedureCatalogItem>('/v1/procedures', {
      method: 'POST',
      body: input,
    }),
  update: (id: string, input: UpdateProcedureInput) =>
    apiRequest<ProcedureCatalogItem>(`/v1/procedures/${id}`, {
      method: 'PATCH',
      body: input,
    }),
  archive: async (id: string): Promise<void> => {
    await apiRequest<unknown>(`/v1/procedures/${id}`, { method: 'DELETE' });
  },
};

export const chartApi = {
  getChart: (patientId: string, query: ChartQueryInput = {}) => {
    const params = new URLSearchParams();
    if (query.asOf) params.set('asOf', query.asOf);
    const qs = params.toString();
    return apiRequest<PatientChartResponse>(`/v1/patients/${patientId}/chart${qs ? `?${qs}` : ''}`);
  },
  createEntries: (patientId: string, input: CreateChartEntryInput) =>
    apiRequest<ChartEntryRecord[]>(`/v1/patients/${patientId}/chart-entries`, {
      method: 'POST',
      body: input,
    }),
  voidEntry: (patientId: string, entryId: string, input: VoidChartEntryInput) =>
    apiRequest<ChartEntryRecord>(`/v1/patients/${patientId}/chart-entries/${entryId}/void`, {
      method: 'POST',
      body: input,
    }),
};

export const treatmentPlansApi = {
  listPatientPlans: (patientId: string) =>
    apiRequest<TreatmentPlanRecord[]>(`/v1/patients/${patientId}/treatment-plans`),
  getSuggestions: (patientId: string) =>
    apiRequest<SuggestedPlanItem[]>(`/v1/patients/${patientId}/treatment-plans/suggestions`),
  createPlan: (patientId: string, input: CreateTreatmentPlanInput) =>
    apiRequest<TreatmentPlanRecord>(`/v1/patients/${patientId}/treatment-plans`, {
      method: 'POST',
      body: input,
    }),
  getPlan: (planId: string) => apiRequest<TreatmentPlanRecord>(`/v1/treatment-plans/${planId}`),
  updatePlan: (planId: string, input: UpdateTreatmentPlanInput) =>
    apiRequest<TreatmentPlanRecord>(`/v1/treatment-plans/${planId}`, {
      method: 'PATCH',
      body: input,
    }),
  acceptPlan: (planId: string, input: AcceptTreatmentPlanInput) =>
    apiRequest<TreatmentPlanRecord>(`/v1/treatment-plans/${planId}/accept`, {
      method: 'POST',
      body: input,
    }),
  updateItemStatus: (planId: string, itemId: string, status: TreatmentPlanItemStatus) =>
    apiRequest<TreatmentPlanRecord>(`/v1/treatment-plans/${planId}/items/${itemId}`, {
      method: 'PATCH',
      body: { status },
    }),
};

export const appointmentsApi = {
  list: (query: Partial<AppointmentQueryInput> = {}) => {
    const params = new URLSearchParams();
    if (query.from) params.set('from', query.from);
    if (query.to) params.set('to', query.to);
    if (query.dentistId) params.set('dentistId', query.dentistId);
    if (query.chairId) params.set('chairId', query.chairId);
    if (query.status) params.set('status', query.status);
    if (query.patientId) params.set('patientId', query.patientId);
    const qs = params.toString();
    return apiRequest<AppointmentRecord[]>(`/v1/appointments${qs ? `?${qs}` : ''}`);
  },
  queue: (date?: string) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return apiRequest<DayQueueResponse>(`/v1/appointments/queue${qs}`);
  },
  get: (id: string) => apiRequest<AppointmentRecord>(`/v1/appointments/${id}`),
  create: (input: CreateAppointmentInput) =>
    apiRequest<{ appointment: AppointmentRecord; items: AppointmentRecord[] }>('/v1/appointments', {
      method: 'POST',
      body: input,
    }),
  update: (id: string, input: Partial<UpdateAppointmentInput>) =>
    apiRequest<AppointmentRecord>(`/v1/appointments/${id}`, {
      method: 'PATCH',
      body: input,
    }),
  transitionStatus: (id: string, input: TransitionAppointmentStatusInput) =>
    apiRequest<AppointmentRecord>(`/v1/appointments/${id}/status`, {
      method: 'POST',
      body: input,
    }),
};

export const visitsApi = {
  listPatientVisits: (patientId: string) =>
    apiRequest<VisitRecord[]>(`/v1/patients/${patientId}/visits`),
  get: (id: string) => apiRequest<VisitRecord>(`/v1/visits/${id}`),
  create: (patientId: string, input: CreateVisitInput) =>
    apiRequest<VisitRecord>(`/v1/patients/${patientId}/visits`, {
      method: 'POST',
      body: input,
    }),
  update: (id: string, input: UpdateVisitInput) =>
    apiRequest<VisitRecord>(`/v1/visits/${id}`, {
      method: 'PATCH',
      body: input,
    }),
  finalize: (id: string) =>
    apiRequest<VisitRecord>(`/v1/visits/${id}/finalize`, { method: 'POST' }),
  addAddendum: (id: string, input: CreateVisitAddendumInput) =>
    apiRequest<VisitRecord>(`/v1/visits/${id}/addendums`, {
      method: 'POST',
      body: input,
    }),
};

export const billingApi = {
  summary: () => apiRequest<BillingSummaryStats>('/v1/billing/summary'),
  getCashClosing: (date?: string) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return apiRequest<DailyCashSummaryResponse>(`/v1/billing/cash-closing${qs}`);
  },
  closeCashRegister: (input: CloseCashRegisterInput) =>
    apiRequest<DailyCashClosingRecord>('/v1/billing/cash-closing', {
      method: 'POST',
      body: input,
    }),
  listInvoices: (query: Partial<InvoiceQueryInput> = {}) => {
    const params = new URLSearchParams();
    if (query.patientId) params.set('patientId', query.patientId);
    if (query.status) params.set('status', query.status);
    if (query.overdueOnly !== undefined) params.set('overdueOnly', String(query.overdueOnly));
    if (query.query) params.set('query', query.query);
    if (query.from) params.set('from', query.from);
    if (query.to) params.set('to', query.to);
    if (query.limit !== undefined) params.set('limit', String(query.limit));
    if (query.offset !== undefined) params.set('offset', String(query.offset));
    const qs = params.toString();
    return apiRequest<InvoiceListResponse>(`/v1/invoices${qs ? `?${qs}` : ''}`);
  },
  listPatientInvoices: (patientId: string) =>
    apiRequest<InvoiceRecord[]>(`/v1/patients/${patientId}/invoices`),
  getInvoice: (id: string) => apiRequest<InvoiceRecord>(`/v1/invoices/${id}`),
  createInvoice: (input: CreateInvoiceInput) =>
    apiRequest<InvoiceRecord>('/v1/invoices', { method: 'POST', body: input }),
  updateDraftInvoice: (id: string, input: UpdateInvoiceInput) =>
    apiRequest<InvoiceRecord>(`/v1/invoices/${id}`, {
      method: 'PATCH',
      body: input,
    }),
  issueInvoice: (id: string) =>
    apiRequest<InvoiceRecord>(`/v1/invoices/${id}/issue`, { method: 'POST' }),
  voidInvoice: (id: string, input: VoidInvoiceInput) =>
    apiRequest<InvoiceRecord>(`/v1/invoices/${id}/void`, {
      method: 'POST',
      body: input,
    }),
  recordPayment: (invoiceId: string, input: RecordPaymentInput) =>
    apiRequest<{ payment: PaymentRecord; invoice: InvoiceRecord }>(
      `/v1/invoices/${invoiceId}/payments`,
      {
        method: 'POST',
        body: input,
      },
    ),
  reversePayment: (paymentId: string, input: ReversePaymentInput) =>
    apiRequest<{ reversal: PaymentRecord; invoice: InvoiceRecord }>(
      `/v1/payments/${paymentId}/reverse`,
      {
        method: 'POST',
        body: input,
      },
    ),
  createInstallmentPlan: (invoiceId: string, input: CreateInstallmentPlanInput) =>
    apiRequest<InvoiceRecord>(`/v1/invoices/${invoiceId}/installments`, {
      method: 'POST',
      body: input,
    }),
};

export const operationsApi = {
  getAlerts: () => apiRequest<OperationsAlertsSummary>('/v1/operations/alerts'),

  // Expenses
  expenseSummary: () => apiRequest<ExpenseSummaryResponse>('/v1/expenses/summary'),
  listExpenses: (query: Partial<ExpenseQueryInput> = {}) => {
    const params = new URLSearchParams();
    if (query.category) params.set('category', query.category);
    if (query.from) params.set('from', query.from);
    if (query.to) params.set('to', query.to);
    if (query.query) params.set('query', query.query);
    if (query.limit !== undefined) params.set('limit', String(query.limit));
    if (query.offset !== undefined) params.set('offset', String(query.offset));
    const qs = params.toString();
    return apiRequest<ExpenseListResponse>(`/v1/expenses${qs ? `?${qs}` : ''}`);
  },
  createExpense: (input: CreateExpenseInput) =>
    apiRequest<ExpenseRecord>('/v1/expenses', { method: 'POST', body: input }),
  deleteExpense: async (id: string): Promise<void> => {
    await apiRequest<unknown>(`/v1/expenses/${id}`, { method: 'DELETE' });
  },
  uploadExpenseReceipt: async (file: File): Promise<PatientFileRecord> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetchAuthorizedWithRefresh(`${getApiBaseUrl()}/v1/expenses/receipt`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      throw await parseErrorResponse(res);
    }
    return parseJsonBodyOrNull<PatientFileRecord>(res);
  },
  fetchReceiptBlobUrl: async (fileId: string): Promise<string> => {
    const res = await fetchAuthorizedWithRefresh(
      `${getApiBaseUrl()}/v1/expenses/receipts/${fileId}/content`,
      { method: 'GET' },
    );
    if (!res.ok) {
      throw await parseErrorResponse(res);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  // Equipment
  listEquipment: () => apiRequest<EquipmentRecord[]>('/v1/equipment'),
  createEquipment: (input: CreateEquipmentInput) =>
    apiRequest<EquipmentRecord>('/v1/equipment', {
      method: 'POST',
      body: input,
    }),
  updateEquipment: (id: string, input: UpdateEquipmentInput) =>
    apiRequest<EquipmentRecord>(`/v1/equipment/${id}`, {
      method: 'PATCH',
      body: input,
    }),
  listMaintenanceLogs: (equipmentId: string) =>
    apiRequest<EquipmentMaintenanceLogRecord[]>(`/v1/equipment/${equipmentId}/logs`),
  recordMaintenance: (equipmentId: string, input: CreateMaintenanceLogInput) =>
    apiRequest<{
      equipment: EquipmentRecord;
      log: EquipmentMaintenanceLogRecord;
    }>(`/v1/equipment/${equipmentId}/maintenance`, {
      method: 'POST',
      body: input,
    }),

  // Inventory
  listInventory: () => apiRequest<InventoryItemRecord[]>('/v1/inventory'),
  createInventoryItem: (input: CreateInventoryItemInput) =>
    apiRequest<InventoryItemRecord>('/v1/inventory', {
      method: 'POST',
      body: input,
    }),
  updateInventoryItem: (id: string, input: UpdateInventoryItemInput) =>
    apiRequest<InventoryItemRecord>(`/v1/inventory/${id}`, {
      method: 'PATCH',
      body: input,
    }),
  listStockMovements: (itemId: string) =>
    apiRequest<StockMovementRecord[]>(`/v1/inventory/${itemId}/movements`),
  recordStockMovement: (itemId: string, input: RecordStockMovementInput) =>
    apiRequest<{ item: InventoryItemRecord; movement: StockMovementRecord }>(
      `/v1/inventory/${itemId}/movements`,
      { method: 'POST', body: input },
    ),

  // Lab Cases
  listLabCases: () => apiRequest<LabCaseRecord[]>('/v1/lab-cases'),
  createLabCase: (input: CreateLabCaseInput) =>
    apiRequest<LabCaseRecord>('/v1/lab-cases', { method: 'POST', body: input }),
  updateLabCase: (id: string, input: UpdateLabCaseInput) =>
    apiRequest<LabCaseRecord>(`/v1/lab-cases/${id}`, {
      method: 'PATCH',
      body: input,
    }),
};

function buildReportQueryString(filter: Partial<ReportsFilterInput>): string {
  const params = new URLSearchParams();
  if (filter.preset) params.set('preset', filter.preset);
  if (filter.dateFrom) params.set('dateFrom', filter.dateFrom);
  if (filter.dateTo) params.set('dateTo', filter.dateTo);
  if (filter.dentistId) params.set('dentistId', filter.dentistId);
  if (filter.groupBy) params.set('groupBy', filter.groupBy);
  return params.toString();
}

export const reportsApi = {
  getDashboardSnapshot: () => apiRequest<DashboardSnapshotDto>('/v1/reports/dashboard'),
  getNotifications: () => apiRequest<ClinicNotificationsDto>('/v1/reports/notifications'),
  getFinancial: (filter: Partial<ReportsFilterInput>) => {
    const qs = buildReportQueryString(filter);
    return apiRequest<FinancialReportDto>(`/v1/reports/financial${qs ? `?${qs}` : ''}`);
  },
  getClinical: (filter: Partial<ReportsFilterInput>) => {
    const qs = buildReportQueryString(filter);
    return apiRequest<ClinicalReportDto>(`/v1/reports/clinical${qs ? `?${qs}` : ''}`);
  },
  downloadCsv: async (query: Partial<ReportExportQueryInput>): Promise<void> => {
    const params = new URLSearchParams(buildReportQueryString(query));
    if (query.dataset) params.set('dataset', query.dataset);
    const res = await fetchAuthorizedWithRefresh(
      `${getApiBaseUrl()}/v1/reports/export?${params.toString()}`,
      { method: 'GET' },
    );
    if (!res.ok) {
      throw await parseErrorResponse(res);
    }
    const disposition = res.headers.get('content-disposition') ?? '';
    const match = /filename="([^"]+)"/.exec(disposition);
    const filename = match?.[1] ?? `dental-crm-${query.dataset ?? 'revenue'}.csv`;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      URL.revokeObjectURL(url);
    }
  },
};

export const communicationsApi = {
  listTemplates: () => apiRequest<MessageTemplateRecord[]>('/v1/communications/templates'),
  createTemplate: (input: CreateMessageTemplateInput) =>
    apiRequest<MessageTemplateRecord>('/v1/communications/templates', {
      method: 'POST',
      body: input,
    }),
  updateTemplate: (id: string, input: UpdateMessageTemplateInput) =>
    apiRequest<MessageTemplateRecord>(`/v1/communications/templates/${id}`, {
      method: 'PATCH',
      body: input,
    }),
  deleteTemplate: async (id: string): Promise<void> => {
    await apiRequest<unknown>(`/v1/communications/templates/${id}`, { method: 'DELETE' });
  },
  listLogs: (query: Partial<CommunicationLogQueryInput> = {}) => {
    const params = new URLSearchParams();
    if (query.patientId) params.set('patientId', query.patientId);
    if (query.channel) params.set('channel', query.channel);
    if (query.category) params.set('category', query.category);
    if (query.limit !== undefined) params.set('limit', String(query.limit));
    const qs = params.toString();
    return apiRequest<CommunicationLogRecord[]>(`/v1/communications/logs${qs ? `?${qs}` : ''}`);
  },
  sendMessage: (input: SendPatientMessageInput) =>
    apiRequest<CommunicationLogRecord>('/v1/communications/send', {
      method: 'POST',
      body: input,
    }),
  runReminders: (input: Partial<RunAppointmentRemindersInput> = {}) =>
    apiRequest<ReminderRunResponse>('/v1/communications/reminders/run', {
      method: 'POST',
      body: input,
    }),
  sendCampaign: (input: SendCampaignInput) =>
    apiRequest<CampaignDispatchResponse>('/v1/communications/campaigns', {
      method: 'POST',
      body: input,
    }),
  listRecalls: () => apiRequest<RecallRuleRecord[]>('/v1/communications/recalls'),
  createRecall: (input: CreateRecallRuleInput) =>
    apiRequest<RecallRuleRecord>('/v1/communications/recalls', {
      method: 'POST',
      body: input,
    }),
  updateRecall: (id: string, input: UpdateRecallRuleInput) =>
    apiRequest<RecallRuleRecord>(`/v1/communications/recalls/${id}`, {
      method: 'PATCH',
      body: input,
    }),
};

const PORTAL_TOKEN_KEY = 'dental_crm_portal_token';

export function getPortalToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(PORTAL_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setPortalToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.localStorage.setItem(PORTAL_TOKEN_KEY, token);
    else window.localStorage.removeItem(PORTAL_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function portalRequest<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown } = {},
): Promise<T> {
  const token = getPortalToken();
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return parseJsonBodyOrNull<T>(res);
}

export const portalApi = {
  requestOtp: (input: PortalRequestOtpInput) =>
    portalRequest<PortalRequestOtpResponse>('/v1/portal/auth/request-otp', {
      method: 'POST',
      body: input,
    }),
  verifyOtp: (input: PortalVerifyOtpInput) =>
    portalRequest<PortalVerifyOtpResponse>('/v1/portal/auth/verify-otp', {
      method: 'POST',
      body: input,
    }),
  logout: async (): Promise<void> => {
    await portalRequest<unknown>('/v1/portal/auth/logout', { method: 'POST' });
  },
  getSummary: () => portalRequest<PortalSummaryDto>('/v1/portal/me'),
  bookAppointment: (input: PortalBookAppointmentInput) =>
    portalRequest<{ appointment: AppointmentRecord }>('/v1/portal/appointments/request', {
      method: 'POST',
      body: input,
    }),
  confirmAppointment: (id: string) =>
    portalRequest<AppointmentRecord>(`/v1/portal/appointments/${id}/confirm`, {
      method: 'POST',
    }),
  cancelAppointment: (id: string, input: PortalCancelAppointmentInput) =>
    portalRequest<AppointmentRecord>(`/v1/portal/appointments/${id}/cancel`, {
      method: 'POST',
      body: input,
    }),
  approvePlan: (id: string, input: PortalApprovePlanInput) =>
    portalRequest<TreatmentPlanRecord>(`/v1/portal/treatment-plans/${id}/approve`, {
      method: 'POST',
      body: input,
    }),
  signConsent: (input: PortalSignConsentInput) =>
    portalRequest<ConsentRecord>('/v1/portal/consents', {
      method: 'POST',
      body: input,
    }),
  submitIntake: (input: PortalIntakeInput) =>
    portalRequest<MedicalHistoryRecord>('/v1/portal/intake', {
      method: 'POST',
      body: input,
    }),
  sendMessage: (input: PortalSendMessageInput) =>
    portalRequest<CommunicationLogRecord>('/v1/portal/messages', {
      method: 'POST',
      body: input,
    }),
  fetchSharedFileBlobUrl: async (fileId: string): Promise<string> => {
    const token = getPortalToken();
    const res = await fetch(`${getApiBaseUrl()}/v1/portal/files/${fileId}/content`, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw await parseErrorResponse(res);
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },
};

export const prescriptionsApi = {
  listPatientPrescriptions: (patientId: string) =>
    apiRequest<PrescriptionRecord[]>(`/v1/patients/${patientId}/prescriptions`),
  createPrescription: (patientId: string, input: CreatePrescriptionInput) =>
    apiRequest<PrescriptionRecord>(`/v1/patients/${patientId}/prescriptions`, {
      method: 'POST',
      body: input,
    }),
  deletePrescription: async (id: string): Promise<void> => {
    await apiRequest<unknown>(`/v1/prescriptions/${id}`, { method: 'DELETE' });
  },
};

export type { UserRole };
