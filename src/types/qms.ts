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
  strategyData: StrategicWorkspaceData;
}

export type BscPerspective = 'مالی' | 'مشتری' | 'فرآیندهای داخلی' | 'یادگیری و رشد';

export type SwotCategory = 'S' | 'W' | 'O' | 'T';

export interface SwotItem {
  id: string;
  category: SwotCategory;
  title: string;
  impact: 'بالا' | 'متوسط' | 'کم';
  source: string; // e.g., 'تحلیل AS-IS' or 'بازنگری مدیریت'
  linkedProcessId?: string;
}

export type TowsQuadrant = 'SO' | 'WO' | 'ST' | 'WT';

export interface StrategyStatement {
  id: string;
  code: string;
  quadrant: TowsQuadrant;
  title: string;
  description: string;
  perspective: BscPerspective;
  macroGoalId: string;
  owner: string;
}

export interface MacroGoalItem {
  id: string;
  code: string;
  title: string;
  perspective: BscPerspective;
  horizon: 'بلندمدت (۳ تا ۵ ساله)' | 'کوتاه‌مدت (یک‌ساله)';
  targetSummary: string;
  owner: string;
  linkedPolicyNos: number[];
}

export interface AnnualObjectiveItem {
  id: string;
  code: string;
  title: string;
  strategyId: string;
  macroGoalId: string;
  perspective: BscPerspective;
  horizon: 'کوتاه‌مدت (یک‌ساله)' | 'بلندمدت (۳ تا ۵ ساله)';
  owner: string;
  startDate: string;
  dueDate: string;
  // Reaching Metric (شاخص رسیدن)
  metricName: string;
  unit: string;
  direction: 'higher' | 'lower';
  baselineValue: number;
  targetValue: number;
  currentValue: number | null;
  linkedKpiId?: string;
  status: 'برنامه‌ریزی‌شده' | 'در حال اجرا' | 'در معرض خطر' | 'محقق‌شده' | 'منتقل به سال بعد';
  notes?: string;
}

export type BpmStageStatus =
  | 'تحلیل AS-IS'
  | 'طراحی TO-BE'
  | 'در حال انتقال (اجرا)'
  | 'پیاده‌سازی‌شده (TO-BE جدید)';

export interface BpmProcessStep {
  id: string;
  order: number;
  title: string;
  role: string;
  durationMin: number;
  waitMin: number;
  isValueAdded: boolean;
  isBottleneck?: boolean;
  isImproved?: boolean;
  systemOrDoc?: string;
  controlPoint?: string;
  issueNote?: string;
}

export type BpmGapDimension =
  | 'فرآیند و جریان کار'
  | 'فناوری و تجهیزات'
  | 'مستندات و ردیابی'
  | 'منابع انسانی و صلاحیت'
  | 'شاخص و کنترل (KPI)';

export interface BpmGapItem {
  id: string;
  dimension: BpmGapDimension;
  asIsState: string;
  toBeState: string;
  severity: 'بحرانی' | 'بالا' | 'متوسط' | 'کم';
  rootCause: string;
  actionPlan: string;
  owner: string;
  targetDate: string;
  status: 'باز' | 'در حال اقدام' | 'بسته‌شده';
}

export interface BpmTransformationItem {
  id: string;
  code: string;
  processId: string;
  processCode: string;
  processName: string;
  linkedStrategyId?: string;
  cycleNumber: number; // increments when TO-BE becomes new AS-IS
  // AS-IS
  asIsSummary: string;
  asIsBottlenecks: string[];
  asIsWastes: string[];
  asIsMetricLabel: string;
  asIsMetricValue: string;
  asIsSteps?: BpmProcessStep[];
  // Gap
  gapSummary: string;
  gapItems?: BpmGapItem[];
  // TO-BE
  toBeSummary: string;
  toBeImprovements: string[];
  toBeTargetMetricValue: string;
  toBeProcedureRef: string;
  toBeSteps?: BpmProcessStep[];
  // Tracking
  owner: string;
  status: BpmStageStatus;
  lastPromotedAt?: string;
}

export interface MspWbsTask {
  id: string;
  wbs: string; // e.g., '1.1', '1.2', '2.1'
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  durationDays: number;
  predecessorWbs?: string; // e.g., '1.1'
  resource: string;
  percentComplete: number; // 0-100
  isMilestone?: boolean;
  isCritical?: boolean;
  deliverable?: string;
}

export type StrategicProjectType = 'پروژه جامع (MSP)' | 'برنامه عملیاتی (Action Plan)';

export interface StrategicProjectItem {
  id: string;
  code: string;
  title: string;
  projectType: StrategicProjectType;
  objectiveId?: string;
  bpmId?: string;
  processId?: string;
  owner: string;
  startDate: string;
  endDate: string;
  budgetEstimate?: string;
  status: 'تعریف‌شده' | 'در حال اجرا' | 'دارای تاخیر' | 'تکمیل‌شده' | 'منتقل به سال بعد';
  // Reaching Metric (شاخص رسیدن پروژه/اقدام)
  successMetricName: string;
  successMetricBaseline: string;
  successMetricTarget: string;
  successMetricCurrent: string;
  progressOverride?: number; // used when WBS tasks list is empty
  wbsTasks: MspWbsTask[];
  notes?: string;
}

export interface OrgIdentityConfig {
  organizationName: string;
  fundamentalGoal: string;
  aspiration: string;
  mission: string;
  visionFullText: string;
  visionFiveYearTarget: string;
  coreValues: string[];
  policyCode: string;
  policyRevision: string;
  policyDate: string;
  policyFormCode: string;
  policyApprover: string;
  policyItems: string[];
  businessPlanProcCode: string;
  businessPlanRev: string;
  businessPlanPreparedBy: string;
  businessPlanVerifiedBy: string;
  businessPlanApprovedBy: string;
  businessPlanBases: string[];
}

export interface AnnualStrategyPlan {
  year: string; // e.g. '1404', '1405'
  title: string;
  status: 'پیش‌نویس' | 'مصوب و جاری' | 'بایگانی‌شده';
  createdAt: string;
  updatedAt: string;
  reviewNote: string;
  swotItems: SwotItem[];
  macroGoals: MacroGoalItem[];
  strategies: StrategyStatement[];
  objectives: AnnualObjectiveItem[];
  bpmTransformations: BpmTransformationItem[];
  projects: StrategicProjectItem[];
}

export interface StrategicWorkspaceData {
  identity: OrgIdentityConfig;
  activeYear: string;
  plans: AnnualStrategyPlan[];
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
  | 'strategy'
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
