import type { CustomModuleDef, QmsWorkspaceState } from '../types/qms';
import {
  DEFAULT_AUTOMOTIVE_KPIS,
  DEFAULT_AUTOMOTIVE_PROCESSES,
} from './automotiveDefaults';
import { DEFAULT_KOWSAR_DAILY_TASKS } from './kowsarQmsData';
import { DEFAULT_STRATEGIC_DATA } from './strategyDefaults';

const STORAGE_KEY = 'qms_workspace_state_v1';

export const DEFAULT_BASELINE_FOLDER = 'Mywork_Ksa';
export const DEFAULT_STANDARD_LABEL = 'ISO 9001:2015 · IATF 16949:2016';

export const EMPTY_WORKSPACE: QmsWorkspaceState = {
  organizationName: 'واحد تضمین کیفیت',
  standardLabel: DEFAULT_STANDARD_LABEL,
  setupCompleted: true,
  baselineFolderName: DEFAULT_BASELINE_FOLDER,
  baselineFolderId: null,
  pendingSetup: null,
  processes: DEFAULT_AUTOMOTIVE_PROCESSES,
  kpis: DEFAULT_AUTOMOTIVE_KPIS,
  scannedFolders: [],
  documents: [],
  forms: [],
  formSubmissions: [],
  ncrRecords: [],
  audits: [],
  suppliers: [],
  scars: [],
  calibrationEquipments: [],
  msaStudies: [],
  customModules: [],
  gapAnalysis: null,
  architectMessages: [],
  dailyTasks: DEFAULT_KOWSAR_DAILY_TASKS,
  dailyTaskLogs: {},
  strategyData: DEFAULT_STRATEGIC_DATA,
};

export function loadWorkspaceState(): QmsWorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_WORKSPACE;
    const parsed = JSON.parse(raw) as Partial<QmsWorkspaceState>;
    const docs = Array.isArray(parsed.documents) ? parsed.documents : [];
    const pendingSetup =
      parsed.pendingSetup && Array.isArray(parsed.pendingSetup.files)
        ? parsed.pendingSetup
        : null;
    const processes =
      Array.isArray(parsed.processes) && parsed.processes.length > 0
        ? parsed.processes
        : DEFAULT_AUTOMOTIVE_PROCESSES;
    const kpis =
      Array.isArray(parsed.kpis) && parsed.kpis.length > 0
        ? parsed.kpis
        : DEFAULT_AUTOMOTIVE_KPIS;
    return {
      ...EMPTY_WORKSPACE,
      ...parsed,
      standardLabel: parsed.standardLabel || DEFAULT_STANDARD_LABEL,
      setupCompleted: true,
      baselineFolderName: parsed.baselineFolderName || DEFAULT_BASELINE_FOLDER,
      baselineFolderId: parsed.baselineFolderId ?? null,
      pendingSetup,
      processes,
      kpis,
      scannedFolders: Array.isArray(parsed.scannedFolders) ? parsed.scannedFolders : [],
      documents: docs,
      forms: Array.isArray(parsed.forms) ? parsed.forms : [],
      formSubmissions: Array.isArray(parsed.formSubmissions) ? parsed.formSubmissions : [],
      ncrRecords: Array.isArray(parsed.ncrRecords) ? parsed.ncrRecords : [],
      audits: Array.isArray(parsed.audits) ? parsed.audits : [],
      suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : [],
      scars: Array.isArray(parsed.scars) ? parsed.scars : [],
      calibrationEquipments: Array.isArray(parsed.calibrationEquipments)
        ? parsed.calibrationEquipments
        : [],
      msaStudies: Array.isArray(parsed.msaStudies) ? parsed.msaStudies : [],
      customModules: Array.isArray(parsed.customModules) ? parsed.customModules : [],
      architectMessages: Array.isArray(parsed.architectMessages) ? parsed.architectMessages : [],
      dailyTasks:
        Array.isArray(parsed.dailyTasks) && parsed.dailyTasks.length > 0
          ? parsed.dailyTasks
          : DEFAULT_KOWSAR_DAILY_TASKS,
      dailyTaskLogs:
        parsed.dailyTaskLogs && typeof parsed.dailyTaskLogs === 'object'
          ? parsed.dailyTaskLogs
          : {},
      strategyData:
        parsed.strategyData &&
        parsed.strategyData.identity &&
        Array.isArray(parsed.strategyData.plans) &&
        parsed.strategyData.plans.length > 0
          ? parsed.strategyData
          : DEFAULT_STRATEGIC_DATA,
    };
  } catch {
    return EMPTY_WORKSPACE;
  }
}

export function saveWorkspaceState(state: QmsWorkspaceState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: string[][]) {
  const escape = (val: string) => {
    const safe = String(val ?? '').replace(/"/g, '""');
    return `"${safe}"`;
  };
  const bom = '\uFEFF';
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const MODULE_TEMPLATES: Array<Omit<CustomModuleDef, 'id' | 'records' | 'createdAt'>> = [
  {
    code: 'CAL',
    name: 'کالیبراسیون تجهیزات اندازه‌گیری',
    description: 'ثبت، پیگیری دوره‌های کالیبراسیون، گواهینامه‌ها و وضعیت اعتبار ابزارهای کنترل کیفیت.',
    isoClause: '7.1.5',
    statuses: ['معتبر', 'نزدیک سررسید', 'منقضی‌شده', 'در حال کالیبراسیون'],
    fields: [
      { id: 'f1', key: 'equipmentCode', label: 'کد تجهیز', type: 'text', required: true },
      { id: 'f2', key: 'equipmentName', label: 'نام دستگاه / ابزار', type: 'text', required: true },
      { id: 'f3', key: 'location', label: 'محل استقرار', type: 'text', required: false },
      { id: 'f4', key: 'lastCalibration', label: 'تاریخ آخرین کالیبراسیون', type: 'date', required: false },
      { id: 'f5', key: 'nextCalibration', label: 'سررسید بعدی', type: 'date', required: true },
      { id: 'f6', key: 'labName', label: 'آزمایشگاه مرجع', type: 'text', required: false },
      { id: 'f7', key: 'notes', label: 'گزارش / محدوده مجاز', type: 'textarea', required: false },
    ],
  },
  {
    code: 'SUP',
    name: 'ارزیابی تامین‌کنندگان',
    description: 'بانک اطلاعات و امتیازدهی دوره‌ای به تامین‌کنندگان مواد اولیه و خدمات بر اساس کیفیت و تحویل.',
    isoClause: '8.4',
    statuses: ['تاییدشده', 'مشروط', 'در حال ارزیابی', 'تعلیق‌شده'],
    fields: [
      { id: 'f1', key: 'supplierName', label: 'نام تامین‌کننده', type: 'text', required: true },
      { id: 'f2', key: 'category', label: 'نوع کالا / خدمت', type: 'text', required: true },
      { id: 'f3', key: 'qualityScore', label: 'امتیاز کیفیت (۰ تا ۱۰۰)', type: 'number', required: true },
      { id: 'f4', key: 'deliveryScore', label: 'امتیاز تحویل به‌موقع', type: 'number', required: false },
      { id: 'f5', key: 'evalDate', label: 'تاریخ ارزیابی', type: 'date', required: true },
      { id: 'f6', key: 'remarks', label: 'جمع‌بندی و ملاحظات', type: 'textarea', required: false },
    ],
  },
  {
    code: 'RSK',
    name: 'مدیریت ریسک و فرصت‌ها',
    description: 'شناسایی، ارزیابی شدت و احتمال ریسک‌های فرآیندی و تعیین اقدامات کنترلی.',
    isoClause: '6.1',
    statuses: ['تحت کنترل', 'نیازمند اقدام', 'بحرانی', 'بسته‌شده'],
    fields: [
      { id: 'f1', key: 'process', label: 'فرآیند مرتبط', type: 'text', required: true },
      { id: 'f2', key: 'riskTitle', label: 'شرح ریسک یا فرصت', type: 'text', required: true },
      { id: 'f3', key: 'severity', label: 'شدت (۱ تا ۵)', type: 'number', required: true },
      { id: 'f4', key: 'probability', label: 'احتمال (۱ تا ۵)', type: 'number', required: true },
      { id: 'f5', key: 'mitigation', label: 'اقدام کنترلی پیشنهادی', type: 'textarea', required: true },
      { id: 'f6', key: 'owner', label: 'مسئول پیگیری', type: 'text', required: false },
    ],
  },
  {
    code: 'TRN',
    name: 'آموزش و صلاحیت کارکنان',
    description: 'برنامه‌ریزی دوره‌های آموزشی تضمین کیفیت و ثبت ارزیابی اثربخشی آموزش‌ها.',
    isoClause: '7.2',
    statuses: ['برنامه‌ریزی‌شده', 'برگزارشده', 'ارزیابی‌شده'],
    fields: [
      { id: 'f1', key: 'courseTitle', label: 'عنوان دوره آموزشی', type: 'text', required: true },
      { id: 'f2', key: 'trainee', label: 'نام پرسنل / واحد', type: 'text', required: true },
      { id: 'f3', key: 'instructor', label: 'مدرس', type: 'text', required: false },
      { id: 'f4', key: 'courseDate', label: 'تاریخ برگزاری', type: 'date', required: true },
      { id: 'f5', key: 'effectiveness', label: 'نتیجه ارزیابی اثربخشی', type: 'select', required: false, options: ['عالی', 'قابل قبول', 'نیاز به تکرار'] },
    ],
  },
  {
    code: 'CUS',
    name: 'شکایات و رضایت مشتریان',
    description: 'ثبت بازخورد و شکایت مشتریان، پیگیری پاسخ‌دهی و اتصال به فرآیند اقدام اصلاحی.',
    isoClause: '9.1.2',
    statuses: ['جدید', 'در حال بررسی', 'پاسخ‌داده‌شده', 'بسته‌شده'],
    fields: [
      { id: 'f1', key: 'customer', label: 'نام مشتری', type: 'text', required: true },
      { id: 'f2', key: 'subject', label: 'موضوع بازخورد / شکایت', type: 'text', required: true },
      { id: 'f3', key: 'dateReceived', label: 'تاریخ دریافت', type: 'date', required: true },
      { id: 'f4', key: 'severity', label: 'اولویت', type: 'select', required: true, options: ['بالا', 'متوسط', 'کم'] },
      { id: 'f5', key: 'response', label: 'پاسخ / اقدام انجام‌شده', type: 'textarea', required: false },
    ],
  },
];
