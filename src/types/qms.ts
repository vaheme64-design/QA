export type DocType =
  | 'POLICY'
  | 'MANUAL'
  | 'SOP'
  | 'WI'
  | 'FORM'
  | 'RECORD'
  | 'STANDARD'
  | 'OTHER';

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  POLICY: 'خط‌مشی و اهداف',
  MANUAL: 'نظامنامه کیفیت',
  SOP: 'روش اجرایی',
  WI: 'دستورالعمل کار',
  FORM: 'فرم و چک‌لیست',
  RECORD: 'سوابق و گزارش',
  STANDARD: 'استاندارد و مرجع',
  OTHER: 'سایر مدارک',
};

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  modifiedTime?: string;
  size?: string;
  parents?: string[];
  parentPath?: string;
  driveId?: string;
}

export type FormFieldType = 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checklist';

export interface FormFieldDef {
  id: string;
  key: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options?: string[];
  placeholder?: string;
}

export interface QmsFormTemplate {
  id: string;
  code: string;
  title: string;
  description: string;
  department: string;
  sourceDocId?: string;
  sourceDocName?: string;
  isoClauses: string[];
  fields: FormFieldDef[];
  createdAt: string;
}

export interface QmsFormSubmission {
  id: string;
  formId: string;
  formTitle: string;
  formCode: string;
  submittedBy: string;
  submittedAt: string;
  values: Record<string, string>;
  status: 'ثبت‌شده' | 'تاییدشده' | 'نیازمند اصلاح';
}

export interface QmsDocument {
  id: string;
  driveFileId: string;
  driveName: string;
  mimeType: string;
  webViewLink?: string;
  modifiedTime?: string;
  folderPath: string;
  docCode: string;
  title: string;
  docType: DocType;
  department: string;
  revision: string;
  isoClauses: string[];
  owner: string;
  summary: string;
  keyRequirements: string[];
  isFormTemplate: boolean;
  status: 'تحلیل‌شده' | 'نیاز به بازبینی' | 'مصوب' | 'در انتظار تحلیل';
  extractionMethod?: string;
  analyzedAt?: string;
  linkedFormId?: string;
}

export type NcrStatus =
  | 'باز'
  | 'در حال ریشه‌یابی'
  | 'اقدام اصلاحی'
  | 'بررسی اثربخشی'
  | 'بسته شده';

export type NcrSeverity = 'بحرانی' | 'عمده' | 'جزئی' | 'فرصت بهبود';

export type RootCauseCategory =
  | ''
  | 'روش (Method)'
  | 'ماشین (Machine)'
  | 'مواد (Material)'
  | 'انسان (Man)'
  | 'اندازه‌گیری (Measurement)'
  | 'محیط (Environment)';

export interface EightDData {
  d1Team: string;
  d2Problem5w2h: string;
  d3Containment: string;
  d3CompletedAt?: string;
  d4Category: RootCauseCategory;
  d4FiveWhy: string[];
  d5PermanentAction: string;
  d6Verification: string;
  d7Prevention: string;
  d7PfmeaUpdated: boolean;
  d7ControlPlanUpdated: boolean;
  d7WiUpdated: boolean;
  d8LessonsLearned: string;
  d8ClosedBy: string;
  d8ClosedAt?: string;
}

export interface NcrCapaRecord {
  id: string;
  code: string;
  title: string;
  description: string;
  source: string;
  department: string;
  processId?: string;
  partNumber?: string;
  lotNumber?: string;
  qtyAffected?: number;
  severity: NcrSeverity;
  status: NcrStatus;
  rootCause: string;
  correctiveAction: string;
  owner: string;
  dueDate: string;
  isoClause: string;
  eightD?: EightDData;
  createdAt: string;
  updatedAt: string;
}

export type AuditItemResult = 'منطبق' | 'عدم انطباق جزئی' | 'عدم انطباق عمده' | 'فرصت بهبود' | 'بررسی‌نشده';

export interface AuditChecklistItem {
  id: string;
  isoClause: string;
  requirement: string;
  evidenceDocCode?: string;
  result: AuditItemResult;
  notes: string;
  linkedNcrId?: string;
}

export type AuditType = 'QMS' | 'PROCESS' | 'PRODUCT' | 'LPA';

export const AUDIT_TYPE_LABELS: Record<AuditType, string> = {
  QMS: 'ممیزی سیستم (QMS)',
  PROCESS: 'ممیزی فرآیند تولید',
  PRODUCT: 'ممیزی محصول',
  LPA: 'ممیزی لایه‌ای (LPA)',
};

export type AuditFrequency = 'ماهانه' | 'فصلی' | 'شش‌ماهه' | 'سالانه';

export interface AuditRecord {
  id: string;
  code: string;
  title: string;
  department: string;
  auditor: string;
  auditDate: string;
  scope: string;
  auditType?: AuditType;
  processId?: string;
  frequency?: AuditFrequency;
  plannedMonth?: string; // e.g. '1404-03'
  notes?: string;
  status: 'برنامه‌ریزی‌شده' | 'در حال اجرا' | 'تکمیل‌شده' | 'معوق';
  items: AuditChecklistItem[];
  createdAt: string;
}

export type SupplierCriticality = 'بحرانی' | 'مهم' | 'عمومی';
export type SupplierStatus = 'تاییدشده' | 'مشروط' | 'در حال توسعه' | 'تعلیق‌شده';
export type SupplierGrade = 'A' | 'B' | 'C' | 'D';

export interface SupplierEvaluation {
  id: string;
  period: string;
  qualityScore: number; // 0-100 (weight 50%)
  ppm: number;
  deliveryScore: number; // 0-100 OTD (weight 30%)
  serviceScore: number; // 0-100 responsiveness / 8D (weight 20%)
  compositeScore: number; // weighted 0-100
  grade: SupplierGrade;
  notes?: string;
  evaluatedAt: string;
}

export interface SupplierRecord {
  id: string;
  code: string;
  name: string;
  commodity: string;
  criticality: SupplierCriticality;
  certification: string;
  contactPerson: string;
  phoneOrEmail: string;
  status: SupplierStatus;
  evaluations: SupplierEvaluation[];
  createdAt: string;
}

export type ScarStatus = 'باز' | 'در انتظار پاسخ 8D' | 'بررسی اثربخشی' | 'بسته‌شده';

export interface ScarRecord {
  id: string;
  code: string;
  supplierId: string;
  partNumber: string;
  lotNumber: string;
  qtyAffected?: number;
  issueTitle: string;
  description: string;
  dueDate: string;
  status: ScarStatus;
  correctiveSummary: string;
  createdAt: string;
}

export type EquipmentStatus =
  | 'معتبر'
  | 'نزدیک سررسید'
  | 'منقضی‌شده'
  | 'در حال کالیبراسیون'
  | 'خارج از سرویس';

export interface CalibrationEquipment {
  id: string;
  code: string;
  name: string;
  equipmentType: string;
  serialNumber: string;
  location: string;
  processId?: string;
  rangeAndAccuracy: string;
  calibrationLab: string;
  intervalMonths: number;
  lastCalibrationDate: string;
  nextCalibrationDate: string;
  certificateNo: string;
  status: EquipmentStatus;
  notes?: string;
  createdAt: string;
}

export type MsaStudyType =
  | 'GR&R متغیره'
  | 'MSA توصیفی (Kappa)'
  | 'Bias & Linearity'
  | 'Stability';

export type MsaResult = 'پذیرفته‌شده' | 'مشروط' | 'نامقبول';

export interface MsaStudyRecord {
  id: string;
  code: string;
  equipmentId: string;
  studyType: MsaStudyType;
  studyDate: string;
  characteristic: string;
  grrPercent?: number;
  ndc?: number;
  kappaValue?: number;
  evaluator: string;
  result: MsaResult;
  notes?: string;
  createdAt: string;
}

export interface CustomModuleRecord {
  id: string;
  createdAt: string;
  status: string;
  values: Record<string, string>;
}

export interface CustomModuleDef {
  id: string;
  code: string;
  name: string;
  description: string;
  isoClause: string;
  fields: FormFieldDef[];
  statuses: string[];
  records: CustomModuleRecord[];
  createdAt: string;
}

export interface ScannedFolderInfo {
  id: string;
  name: string;
  scannedAt: string;
  fileCount: number;
  subfolderCount: number;
}

export interface GapAnalysisClause {
  clause: string;
  title: string;
  coverage: 'کامل' | 'ناقص' | 'مفقود';
  matchedDocCodes: string[];
  gapSummary: string;
  recommendation: string;
}

export interface GapAnalysisResult {
  overallReadinessNote: string;
  analyzedAt: string;
  clauses: GapAnalysisClause[];
}

export interface ArchitectMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  proposedForm?: Omit<QmsFormTemplate, 'id' | 'createdAt'>;
  proposedModule?: Omit<CustomModuleDef, 'id' | 'records' | 'createdAt'>;
  proposedActions?: string[];
  appliedForm?: boolean;
  appliedModule?: boolean;
}

export type ProcessCategory = 'MP' | 'COP' | 'SP';

export const PROCESS_CATEGORY_LABELS: Record<ProcessCategory, string> = {
  MP: 'فرآیندهای مدیریتی (MP)',
  COP: 'فرآیندهای اصلی مشتری‌محور (COP)',
  SP: 'فرآیندهای پشتیبانی (SP)',
};

export interface SipocStep {
  id: string;
  order: number;
  title: string;
  owner: string;
  controlPoint: string;
  record: string;
}

export interface ProcessSipoc {
  suppliers: string[];
  inputs: string[];
  steps: SipocStep[];
  outputs: string[];
  customers: string[];
}

export type ActionPriority = 'H' | 'M' | 'L';

export interface PfmeaItem {
  id: string;
  processStep: string;
  failureMode: string;
  failureEffect: string;
  potentialCause: string;
  currentPrevention: string;
  currentDetection: string;
  severity: number; // 1-10
  occurrence: number; // 1-10
  detection: number; // 1-10
  rpn: number; // S * O * D
  actionPriority: ActionPriority; // AIAG-VDA AP
  recommendedAction: string;
  owner: string;
  dueDate: string;
  status: 'باز' | 'در حال اقدام' | 'تکمیل‌شده';
  newSeverity?: number;
  newOccurrence?: number;
  newDetection?: number;
  newRpn?: number;
}

export interface QmsProcess {
  id: string;
  code: string;
  name: string;
  category: ProcessCategory;
  owner: string;
  isoClauses: string[];
  iatfClauses: string[];
  objective: string;
  // Turtle Diagram (نمودار لاک‌پشتی IATF 16949)
  inputs: string[];
  outputs: string[];
  resources: string[];
  competencies: string[];
  methods: string[]; // Procedures, WIs, Control Plans, Linked Drive docs
  risks: string[];
  linkedDocIds: string[];
  // Standard Execution Steps & SIPOC
  sipoc?: ProcessSipoc;
  // IATF 16949 / AIAG-VDA Process FMEA & Risk Assessment
  pfmea?: PfmeaItem[];
}

export type KpiDirection = 'higher' | 'lower';

export interface KpiEntry {
  period: string; // e.g. '1404-01' or '2026-01'
  value: number;
  note?: string;
}

export interface QmsKpi {
  id: string;
  code: string;
  name: string;
  processId: string;
  unit: string; // '%', 'PPM', 'روز', 'عدد', ...
  target: number;
  warningThreshold?: number;
  direction: KpiDirection;
  frequency: 'ماهانه' | 'فصلی' | 'هفتگی' | 'روزانه';
  owner: string;
  formula: string;
  iatfRef: string;
  entries: KpiEntry[];
}

export interface PendingSetupState {
  folder: DriveItem;
  subfolderCount: number;
  files: DriveItem[];
  updatedAt: string;
}

export interface QmsWorkspaceState {
  organizationName: string;
  standardLabel: string;
  setupCompleted: boolean;
  baselineFolderName: string;
  baselineFolderId: string | null;
  pendingSetup: PendingSetupState | null;
  processes: QmsProcess[];
  kpis: QmsKpi[];
  scannedFolders: ScannedFolderInfo[];
  documents: QmsDocument[];
  forms: QmsFormTemplate[];
  formSubmissions: QmsFormSubmission[];
  ncrRecords: NcrCapaRecord[];
  audits: AuditRecord[];
  suppliers: SupplierRecord[];
  scars: ScarRecord[];
  calibrationEquipments: CalibrationEquipment[];
  msaStudies: MsaStudyRecord[];
  customModules: CustomModuleDef[];
  gapAnalysis: GapAnalysisResult | null;
  architectMessages: ArchitectMessage[];
  dailyTasks: DailyTaskItem[];
  dailyTaskLogs: Record<string, Record<string, DailyTaskLog>>;
}

export type TaskCadence = 'روزانه' | 'هفتگی' | 'ماهانه' | 'فصلی';

export interface DailyTaskItem {
  id: string;
  code: string;
  title: string;
  description: string;
  cadence: TaskCadence;
  priority: 'بالا' | 'متوسط' | 'عادی';
  scheduledTime?: string;
  procedureRef: string;
  processId: string;
  processCode: string;
  processName: string;
  owner: string;
  targetView: 'manual' | 'processes' | 'kpis' | 'ncr' | 'sqm' | 'calibration' | 'audits' | 'documents' | 'forms' | 'reports';
  targetViewLabel: string;
  isDefault?: boolean;
}

export interface DailyTaskLog {
  completed: boolean;
  completedAt?: string;
  completedBy?: string;
  note?: string;
}

export const ISO_9001_CLAUSES = [
  { code: '4', title: 'زمینه سازمان' },
  { code: '5', title: 'رهبری و تعهد' },
  { code: '6', title: 'طرح‌ریزی و ریسک' },
  { code: '7', title: 'پشتیبانی و مستندات' },
  { code: '8', title: 'عملیات و کنترل کیفیت' },
  { code: '9', title: 'ارزیابی عملکرد و ممیزی' },
  { code: '10', title: 'بهبود و اقدام اصلاحی' },
];

export type ActiveView =
  | 'tasks'
  | 'manual'
  | 'processes'
  | 'kpis'
  | 'ncr'
  | 'sqm'
  | 'calibration'
  | 'audits'
  | 'reports'
  | 'overview'
  | 'documents'
  | 'forms'
  | 'modules'
  | 'architect'
  | `custom:${string}`;
