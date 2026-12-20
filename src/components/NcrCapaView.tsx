import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpLeft,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  EightDData,
  NcrCapaRecord,
  NcrSeverity,
  NcrStatus,
  QmsProcess,
  RootCauseCategory,
} from '../types/qms';
import { exportRowsToCsv, generateId } from '../services/qmsStore';

interface NcrCapaViewProps {
  records: NcrCapaRecord[];
  processes?: QmsProcess[];
  onAdd: (rec: NcrCapaRecord) => void;
  onUpdate: (id: string, patch: Partial<NcrCapaRecord>) => void;
  onDelete: (id: string) => void;
  onOpenProcess?: (processId: string) => void;
}

const STATUSES: NcrStatus[] = [
  'باز',
  'در حال ریشه‌یابی',
  'اقدام اصلاحی',
  'بررسی اثربخشی',
  'بسته شده',
];

const SEVERITIES: NcrSeverity[] = ['بحرانی', 'عمده', 'جزئی', 'فرصت بهبود'];

const ROOT_CAUSE_CATEGORIES: RootCauseCategory[] = [
  'روش (Method)',
  'ماشین (Machine)',
  'مواد (Material)',
  'انسان (Man)',
  'اندازه‌گیری (Measurement)',
  'محیط (Environment)',
];

const DISCIPLINE_LABELS: Array<{ key: number; code: string; title: string }> = [
  { key: 1, code: 'D1', title: 'تیم حل مسئله' },
  { key: 2, code: 'D2', title: 'شرح مسئله (5W2H)' },
  { key: 3, code: 'D3', title: 'مهار موقت (24h)' },
  { key: 4, code: 'D4', title: 'ریشه‌یابی (5-Why / 6M)' },
  { key: 5, code: 'D5', title: 'اقدام اصلاحی دائمی' },
  { key: 6, code: 'D6', title: 'اعتبارسنجی اثربخشی' },
  { key: 7, code: 'D7', title: 'پیشگیری از تکرار' },
  { key: 8, code: 'D8', title: 'درس‌آموخته و بستن' },
];

function createEmptyEightD(rec?: Partial<NcrCapaRecord>): EightDData {
  return {
    d1Team: '',
    d2Problem5w2h: rec?.description || '',
    d3Containment: '',
    d4Category: '',
    d4FiveWhy: ['', '', '', '', ''],
    d5PermanentAction: rec?.correctiveAction || '',
    d6Verification: '',
    d7Prevention: '',
    d7PfmeaUpdated: false,
    d7ControlPlanUpdated: false,
    d7WiUpdated: false,
    d8LessonsLearned: '',
    d8ClosedBy: '',
  };
}

function getEightDCompletion(rec: NcrCapaRecord): boolean[] {
  const ed = rec.eightD;
  const d1 = Boolean(ed?.d1Team?.trim());
  const d2 = Boolean(ed?.d2Problem5w2h?.trim() || rec.description.trim());
  const d3 = Boolean(ed?.d3Containment?.trim());
  const d4 = Boolean(
    ed?.d4Category ||
      ed?.d4FiveWhy?.some((w) => w.trim()) ||
      rec.rootCause.trim(),
  );
  const d5 = Boolean(ed?.d5PermanentAction?.trim() || rec.correctiveAction.trim());
  const d6 = Boolean(ed?.d6Verification?.trim());
  const d7 = Boolean(
    ed?.d7Prevention?.trim() ||
      ed?.d7PfmeaUpdated ||
      ed?.d7ControlPlanUpdated ||
      ed?.d7WiUpdated,
  );
  const d8 = Boolean(
    rec.status === 'بسته شده' || ed?.d8LessonsLearned?.trim() || ed?.d8ClosedBy?.trim(),
  );
  return [d1, d2, d3, d4, d5, d6, d7, d8];
}

function getSeverityClasses(sev: NcrSeverity): { text: string; dot: string } {
  if (sev === 'بحرانی') return { text: 'text-red-700 font-semibold', dot: 'bg-red-600' };
  if (sev === 'عمده') return { text: 'text-amber-700 font-medium', dot: 'bg-amber-500' };
  if (sev === 'جزئی') return { text: 'text-slate-700 font-medium', dot: 'bg-slate-400' };
  return { text: 'text-teal-700 font-medium', dot: 'bg-teal-600' };
}

export function NcrCapaView({
  records,
  processes = [],
  onAdd,
  onUpdate,
  onDelete,
  onOpenProcess,
}: NcrCapaViewProps) {
  const [activeTab, setActiveTab] = useState<'list' | 'analytics'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<NcrStatus | 'ALL'>('ALL');
  const [severityFilter, setSeverityFilter] = useState<NcrSeverity | 'ALL'>('ALL');
  const [processFilter, setProcessFilter] = useState<string>('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState<number>(1);
  const [isEditingMeta, setIsEditingMeta] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Create form state
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('تولید');
  const [source, setSource] = useState('کنترل کیفیت (IPQC/FQC)');
  const [processId, setProcessId] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [lotNumber, setLotNumber] = useState('');
  const [qtyAffected, setQtyAffected] = useState('');
  const [severity, setSeverity] = useState<NcrSeverity>('عمده');
  const [owner, setOwner] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [isoClause, setIsoClause] = useState('10.2 / 8.7');
  const [description, setDescription] = useState('');

  // Edit Meta draft inside drawer
  const [metaDraft, setMetaDraft] = useState<{
    code: string;
    title: string;
    severity: NcrSeverity;
    status: NcrStatus;
    department: string;
    source: string;
    processId: string;
    partNumber: string;
    lotNumber: string;
    qtyAffected: string;
    owner: string;
    dueDate: string;
    isoClause: string;
  } | null>(null);

  const processById = useMemo(
    () => new Map(processes.map((p) => [p.id, p])),
    [processes],
  );

  const selected = records.find((r) => r.id === selectedId) || null;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (severityFilter !== 'ALL' && r.severity !== severityFilter) return false;
      if (processFilter !== 'ALL' && r.processId !== processFilter) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        r.owner.toLowerCase().includes(q) ||
        (r.partNumber || '').toLowerCase().includes(q) ||
        (r.lotNumber || '').toLowerCase().includes(q)
      );
    });
  }, [records, statusFilter, severityFilter, processFilter, search]);

  const summary = useMemo(() => {
    let open = 0;
    let critical = 0;
    let closed = 0;
    let totalStepsDone = 0;
    for (const r of records) {
      if (r.status === 'بسته شده') closed += 1;
      else open += 1;
      if (r.severity === 'بحرانی' && r.status !== 'بسته شده') critical += 1;
      totalStepsDone += getEightDCompletion(r).filter(Boolean).length;
    }
    const avg8dPct =
      records.length > 0 ? Math.round((totalStepsDone / (records.length * 8)) * 100) : 0;
    return { total: records.length, open, critical, closed, avg8dPct };
  }, [records]);

  const analyticsByStatus = useMemo(
    () =>
      STATUSES.map((st) => ({
        name: st,
        count: records.filter((r) => r.status === st).length,
      })),
    [records],
  );

  const analyticsBySeverity = useMemo(
    () =>
      SEVERITIES.map((sev) => ({
        name: sev,
        count: records.filter((r) => r.severity === sev).length,
      })),
    [records],
  );

  const analyticsByRootCause = useMemo(
    () =>
      ROOT_CAUSE_CATEGORIES.map((cat) => ({
        name: cat.split(' ')[0],
        fullName: cat,
        count: records.filter((r) => r.eightD?.d4Category === cat).length,
      })).filter((item) => item.count > 0),
    [records],
  );

  const openDrawer = (rec: NcrCapaRecord) => {
    setSelectedId(rec.id);
    setActiveStep(1);
    setIsEditingMeta(false);
    setConfirmDeleteId(null);
  };

  const updateEightD = (rec: NcrCapaRecord, patch: Partial<EightDData>) => {
    const base = rec.eightD || createEmptyEightD(rec);
    const nextEightD: EightDData = { ...base, ...patch };
    const topLevelPatch: Partial<NcrCapaRecord> = {
      eightD: nextEightD,
      updatedAt: new Date().toISOString(),
    };
    if (patch.d2Problem5w2h !== undefined) {
      topLevelPatch.description = patch.d2Problem5w2h;
    }
    if (patch.d5PermanentAction !== undefined) {
      topLevelPatch.correctiveAction = patch.d5PermanentAction;
    }
    onUpdate(rec.id, topLevelPatch);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = new Date().toISOString();
    const parsedQty =
      qtyAffected.trim() !== '' && !Number.isNaN(Number(qtyAffected))
        ? Number(qtyAffected)
        : undefined;
    const created: NcrCapaRecord = {
      id: generateId('ncr'),
      code: `8D-${new Date().getFullYear()}-${String(records.length + 1).padStart(3, '0')}`,
      title: title.trim(),
      description: description.trim(),
      source: source.trim() || 'کنترل کیفیت',
      department: department.trim() || 'تولید',
      processId: processId || undefined,
      partNumber: partNumber.trim() || undefined,
      lotNumber: lotNumber.trim() || undefined,
      qtyAffected: parsedQty,
      severity,
      status: 'باز',
      rootCause: '',
      correctiveAction: '',
      owner: owner.trim() || 'تعیین‌نشده',
      dueDate,
      isoClause: isoClause.trim() || '10.2 / 8.7',
      eightD: createEmptyEightD({ description: description.trim() }),
      createdAt: now,
      updatedAt: now,
    };
    onAdd(created);
    setShowCreate(false);
    setTitle('');
    setDescription('');
    setOwner('');
    setPartNumber('');
    setLotNumber('');
    setQtyAffected('');
    setProcessId('');
    openDrawer(created);
  };

  const startEditMeta = (rec: NcrCapaRecord) => {
    setMetaDraft({
      code: rec.code,
      title: rec.title,
      severity: rec.severity,
      status: rec.status,
      department: rec.department,
      source: rec.source,
      processId: rec.processId || '',
      partNumber: rec.partNumber || '',
      lotNumber: rec.lotNumber || '',
      qtyAffected: rec.qtyAffected !== undefined ? String(rec.qtyAffected) : '',
      owner: rec.owner,
      dueDate: rec.dueDate,
      isoClause: rec.isoClause,
    });
    setIsEditingMeta(true);
  };

  const saveEditMeta = () => {
    if (!selected || !metaDraft || !metaDraft.title.trim()) return;
    const parsedQty =
      metaDraft.qtyAffected.trim() !== '' && !Number.isNaN(Number(metaDraft.qtyAffected))
        ? Number(metaDraft.qtyAffected)
        : undefined;
    onUpdate(selected.id, {
      code: metaDraft.code.trim() || selected.code,
      title: metaDraft.title.trim(),
      severity: metaDraft.severity,
      status: metaDraft.status,
      department: metaDraft.department.trim(),
      source: metaDraft.source.trim(),
      processId: metaDraft.processId || undefined,
      partNumber: metaDraft.partNumber.trim() || undefined,
      lotNumber: metaDraft.lotNumber.trim() || undefined,
      qtyAffected: parsedQty,
      owner: metaDraft.owner.trim() || 'تعیین‌نشده',
      dueDate: metaDraft.dueDate,
      isoClause: metaDraft.isoClause.trim(),
      updatedAt: new Date().toISOString(),
    });
    setIsEditingMeta(false);
  };

  const handleExport = () => {
    exportRowsToCsv(
      'ncr-8d-capa-register.csv',
      [
        'کد',
        'عنوان',
        'فرآیند',
        'کد قطعه',
        'شماره بچ',
        'تعداد نامنطبق',
        'شدت',
        'وضعیت',
        'واحد',
        'منبع',
        'مسئول',
        'سررسید',
        'پیشرفت 8D',
        'D1 تیم',
        'D3 مهار موقت',
        'D4 دسته 6M',
        'علت ریشه‌ای',
        'D5 اقدام اصلاحی',
        'D7 PFMEA',
        'D7 Control Plan',
      ],
      filtered.map((r) => {
        const proc = r.processId ? processById.get(r.processId) : undefined;
        const doneCount = getEightDCompletion(r).filter(Boolean).length;
        return [
          r.code,
          r.title,
          proc ? `${proc.code} - ${proc.name}` : '',
          r.partNumber || '',
          r.lotNumber || '',
          r.qtyAffected !== undefined ? String(r.qtyAffected) : '',
          r.severity,
          r.status,
          r.department,
          r.source,
          r.owner,
          r.dueDate,
          `${doneCount}/8`,
          r.eightD?.d1Team || '',
          r.eightD?.d3Containment || '',
          r.eightD?.d4Category || '',
          r.rootCause,
          r.eightD?.d5PermanentAction || r.correctiveAction,
          r.eightD?.d7PfmeaUpdated ? 'بله' : 'خیر',
          r.eightD?.d7ControlPlanUpdated ? 'بله' : 'خیر',
        ];
      }),
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            عدم انطباق و حل مسئله 8D / CAPA
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            مدیریت چرخه کامل عدم انطباق‌های تولید، مهار موقت ۲۴ ساعته، تحلیل 5-Why / 6M، اقدام اصلاحی دائمی و پیشگیری از تکرار مطابق IATF 16949.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {records.length > 0 && (
            <button
              onClick={handleExport}
              className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              خروجی CSV
            </button>
          )}
          <button
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            ثبت عدم انطباق / 8D جدید
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">کل پرونده‌ها</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-amber-700 font-medium">باز / در حال اقدام</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {summary.open}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-red-700 font-medium">بحرانی باز</div>
          <div className="text-xl font-bold font-mono tabular-nums text-red-700 mt-1">
            {summary.critical}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-emerald-700 font-medium">بسته‌شده</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {summary.closed}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500">میانگین پیشرفت 8D</div>
          <div className="text-xl font-bold font-mono tabular-nums text-teal-700 mt-1">
            {summary.avg8dPct}%
          </div>
        </div>
      </div>

      {/* Tabs + Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('list')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              activeTab === 'list'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            فهرست پرونده‌ها ({records.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              activeTab === 'analytics'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            تحلیل و گزارش 8D
          </button>
        </div>

        {activeTab === 'list' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجو کد، قطعه، بچ، موضوع..."
                className="pr-9 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg w-56"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as NcrStatus | 'ALL')}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="ALL">همه وضعیت‌ها</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as NcrSeverity | 'ALL')}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="ALL">همه شدت‌ها</option>
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {processes.length > 0 && (
              <select
                value={processFilter}
                onChange={(e) => setProcessFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg max-w-[180px]"
              >
                <option value="ALL">همه فرآیندها</option>
                {processes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* Tab 1: Records Table */}
      {activeTab === 'list' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-sm text-slate-600">
                {records.length === 0
                  ? 'هنوز هیچ گزارش عدم انطباق (NCR) یا پرونده 8D ثبت نشده است.'
                  : 'موردی با فیلتر انتخابی یافت نشد.'}
              </p>
              {records.length === 0 && (
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                >
                  ثبت اولین پرونده 8D
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-4 text-right font-medium">کد</th>
                    <th className="py-3 px-3 text-right font-medium">موضوع عدم انطباق</th>
                    <th className="py-3 px-3 text-right font-medium">فرآیند مرتبط</th>
                    <th className="py-3 px-3 text-right font-medium">شدت</th>
                    <th className="py-3 px-3 text-right font-medium">پیشرفت 8D</th>
                    <th className="py-3 px-3 text-right font-medium">مسئول / سررسید</th>
                    <th className="py-3 px-3 text-right font-medium">وضعیت</th>
                    <th className="py-3 px-3 text-right font-medium">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((rec) => {
                    const sev = getSeverityClasses(rec.severity);
                    const doneFlags = getEightDCompletion(rec);
                    const doneCount = doneFlags.filter(Boolean).length;
                    const proc = rec.processId ? processById.get(rec.processId) : undefined;
                    const confirmingRow = confirmDeleteId === rec.id;

                    return (
                      <tr
                        key={rec.id}
                        onClick={() => openDrawer(rec)}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono text-xs font-bold text-teal-700 whitespace-nowrap">
                          {rec.code}
                        </td>
                        <td className="py-3 px-3 max-w-xs">
                          <div className="font-medium text-slate-900 truncate">
                            {rec.title}
                          </div>
                          {(rec.partNumber || rec.lotNumber) && (
                            <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                              {rec.partNumber ? `قطعه: ${rec.partNumber}` : ''}
                              {rec.partNumber && rec.lotNumber ? ' · ' : ''}
                              {rec.lotNumber ? `بچ: ${rec.lotNumber}` : ''}
                            </div>
                          )}
                        </td>
                        <td
                          className="py-3 px-3 text-xs whitespace-nowrap"
                          onClick={(e) => {
                            if (proc && onOpenProcess) {
                              e.stopPropagation();
                              onOpenProcess(proc.id);
                            }
                          }}
                        >
                          {proc ? (
                            <span className="font-mono text-slate-700 hover:text-teal-700 inline-flex items-center gap-1">
                              {proc.code}
                              {onOpenProcess && <ArrowUpLeft className="w-3 h-3" />}
                            </span>
                          ) : (
                            <span className="text-slate-400">{rec.department}</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 ${sev.text}`}>
                            <span className={`w-2 h-2 rounded-full ${sev.dot}`} />
                            {rec.severity}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-teal-600 rounded-full"
                                style={{ width: `${(doneCount / 8) * 100}%` }}
                              />
                            </div>
                            <span className="font-mono tabular-nums text-[11px] text-slate-600">
                              {doneCount}/8
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs whitespace-nowrap">
                          <div className="text-slate-800">{rec.owner}</div>
                          <div className="font-mono tabular-nums text-[11px] text-slate-400">
                            {rec.dueDate || 'بدون سررسید'}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs font-medium text-slate-800 whitespace-nowrap">
                          {rec.status}
                        </td>
                        <td
                          className="py-3 px-3 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openDrawer(rec)}
                              className="p-1.5 text-slate-400 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                              title="باز کردن پرونده 8D"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {confirmingRow ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDelete(rec.id);
                                    if (selectedId === rec.id) setSelectedId(null);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-0.5 text-[11px] bg-red-600 text-white rounded cursor-pointer"
                                >
                                  حذف
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1.5 py-0.5 text-[11px] text-slate-500 cursor-pointer"
                                >
                                  لغو
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(rec.id)}
                                className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 cursor-pointer"
                                title="حذف پرونده"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Tab 2: Analytics with Recharts */
        <div className="space-y-4">
          {records.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700">
                هنوز پرونده‌ای برای نمایش نمودارهای تحلیل 8D ثبت نشده است.
              </p>
              <p className="text-xs text-slate-500">
                با ثبت عدم انطباق‌های واقعی، توزیع بر اساس وضعیت، شدت و دسته‌بندی علت ریشه‌ای (6M) به‌صورت زنده نمایش داده می‌شود.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  توزیع پرونده‌ها بر اساس وضعیت
                </h3>
                <div className="h-[260px]" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analyticsByStatus} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} axisLine={false} />
                      <Tooltip />
                      <Bar dataKey="count" name="تعداد" fill="#0F766E" radius={[6, 6, 0, 0]} maxBarSize={44} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  توزیع پرونده‌ها بر اساس شدت
                </h3>
                <div className="h-[260px]" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analyticsBySeverity} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} axisLine={false} />
                      <Tooltip />
                      <Bar dataKey="count" name="تعداد" fill="#334155" radius={[6, 6, 0, 0]} maxBarSize={44} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 lg:col-span-2">
                <h3 className="text-sm font-bold text-slate-900">
                  پارتو دسته‌بندی علل ریشه‌ای (6M در مرحله D4)
                </h3>
                {analyticsByRootCause.length === 0 ? (
                  <div className="text-xs text-slate-500 py-8 text-center">
                    هنوز دسته‌بندی 6M در مرحله D4 هیچ پرونده‌ای انتخاب نشده است.
                  </div>
                ) : (
                  <div className="h-[240px]" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analyticsByRootCause} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 12 }} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} axisLine={false} />
                        <Tooltip />
                        <Bar dataKey="count" name="تعداد" fill="#D97706" radius={[6, 6, 0, 0]} maxBarSize={52} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create NCR Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setShowCreate(false)}
        >
          <form
            onSubmit={handleCreate}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                ثبت عدم انطباق و ایجاد پرونده 8D جدید
              </h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">عنوان عدم انطباق *</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: خطای ابعادی در قطعه شفت ورودی ایستگاه ۳"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">شدت</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as NcrSeverity)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">فرآیند درگیر</label>
                <select
                  value={processId}
                  onChange={(e) => setProcessId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">انتخاب اختیاری فرآیند...</option>
                  {processes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">منبع شناسایی</label>
                <input
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">کد قطعه (Part No.)</label>
                <input
                  value={partNumber}
                  onChange={(e) => setPartNumber(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">شماره بچ / لات</label>
                <input
                  value={lotNumber}
                  onChange={(e) => setLotNumber(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">تعداد نامنطبق</label>
                <input
                  type="number"
                  value={qtyAffected}
                  onChange={(e) => setQtyAffected(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">واحد مرتبط</label>
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">مسئول 8D</label>
                <input
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">سررسید</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">بند استاندارد</label>
                <input
                  value={isoClause}
                  onChange={(e) => setIsoClause(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">شرح اولیه عدم انطباق</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="چه مشکلی، کجا، چه زمانی و با چه دامنه‌ای مشاهده شده است؟"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ثبت و باز کردن پرونده 8D
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full 8D Problem-Solving Slide-over Drawer */}
      {selected && (() => {
        const eightD = selected.eightD || createEmptyEightD(selected);
        const completion = getEightDCompletion(selected);
        const doneCount = completion.filter(Boolean).length;
        const linkedProc = selected.processId ? processById.get(selected.processId) : undefined;
        const sev = getSeverityClasses(selected.severity);

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end"
            onClick={() => setSelectedId(null)}
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl bg-slate-50 h-full border-r border-slate-200 shadow-2xl overflow-y-auto flex flex-col"
            >
              {/* Drawer Header */}
              <div className="sticky top-0 z-20 bg-white border-b border-slate-200 px-6 py-4 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-teal-700">{selected.code}</span>
                    <span className="text-slate-300">·</span>
                    <span className={`inline-flex items-center gap-1 ${sev.text}`}>
                      <span className={`w-2 h-2 rounded-full ${sev.dot}`} />
                      {selected.severity}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-600">{selected.status}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      پیشرفت 8D: {doneCount}/8
                    </span>
                    {linkedProc && (
                      <>
                        <span className="text-slate-300">·</span>
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenProcess) {
                              setSelectedId(null);
                              onOpenProcess(linkedProc.id);
                            }
                          }}
                          className="font-mono text-teal-700 hover:underline cursor-pointer"
                        >
                          {linkedProc.code}
                        </button>
                      </>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mt-1">{selected.title}</h3>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      isEditingMeta ? setIsEditingMeta(false) : startEditMeta(selected)
                    }
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {isEditingMeta ? 'انصراف' : 'ویرایش مشخصات'}
                  </button>
                  <button
                    onClick={() => setSelectedId(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-5 flex-1">
                {/* Inline Meta Editor */}
                {isEditingMeta && metaDraft && (
                  <div className="bg-white border border-teal-200 rounded-xl p-5 space-y-3">
                    <div className="text-sm font-bold text-slate-900">
                      ویرایش اطلاعات پایه پرونده
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        value={metaDraft.code}
                        onChange={(e) => setMetaDraft({ ...metaDraft, code: e.target.value })}
                        placeholder="کد پرونده"
                        className="font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      />
                      <select
                        value={metaDraft.severity}
                        onChange={(e) =>
                          setMetaDraft({ ...metaDraft, severity: e.target.value as NcrSeverity })
                        }
                        className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      >
                        {SEVERITIES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <select
                        value={metaDraft.status}
                        onChange={(e) =>
                          setMetaDraft({ ...metaDraft, status: e.target.value as NcrStatus })
                        }
                        className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      value={metaDraft.title}
                      onChange={(e) => setMetaDraft({ ...metaDraft, title: e.target.value })}
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                    />
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <select
                        value={metaDraft.processId}
                        onChange={(e) =>
                          setMetaDraft({ ...metaDraft, processId: e.target.value })
                        }
                        className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2"
                      >
                        <option value="">بدون فرآیند</option>
                        {processes.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code}
                          </option>
                        ))}
                      </select>
                      <input
                        value={metaDraft.partNumber}
                        onChange={(e) =>
                          setMetaDraft({ ...metaDraft, partNumber: e.target.value })
                        }
                        placeholder="کد قطعه"
                        className="font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      />
                      <input
                        value={metaDraft.lotNumber}
                        onChange={(e) =>
                          setMetaDraft({ ...metaDraft, lotNumber: e.target.value })
                        }
                        placeholder="شماره بچ"
                        className="font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      />
                      <input
                        type="number"
                        value={metaDraft.qtyAffected}
                        onChange={(e) =>
                          setMetaDraft({ ...metaDraft, qtyAffected: e.target.value })
                        }
                        placeholder="تعداد نامنطبق"
                        className="font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <input
                        value={metaDraft.department}
                        onChange={(e) =>
                          setMetaDraft({ ...metaDraft, department: e.target.value })
                        }
                        placeholder="واحد"
                        className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      />
                      <input
                        value={metaDraft.owner}
                        onChange={(e) => setMetaDraft({ ...metaDraft, owner: e.target.value })}
                        placeholder="مسئول"
                        className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      />
                      <input
                        type="date"
                        value={metaDraft.dueDate}
                        onChange={(e) => setMetaDraft({ ...metaDraft, dueDate: e.target.value })}
                        className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      />
                      <input
                        value={metaDraft.isoClause}
                        onChange={(e) =>
                          setMetaDraft({ ...metaDraft, isoClause: e.target.value })
                        }
                        placeholder="بند استاندارد"
                        className="font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditingMeta(false)}
                        className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                      >
                        انصراف
                      </button>
                      <button
                        type="button"
                        onClick={saveEditMeta}
                        className="px-4 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        ذخیره مشخصات
                      </button>
                    </div>
                  </div>
                )}

                {/* Quick Status Bar */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span>واحد: <strong className="text-slate-900">{selected.department}</strong></span>
                    <span className="text-slate-300">·</span>
                    <span>مسئول: <strong className="text-slate-900">{selected.owner}</strong></span>
                    {selected.partNumber && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono">قطعه: {selected.partNumber}</span>
                      </>
                    )}
                    {selected.qtyAffected !== undefined && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono tabular-nums">تعداد: {selected.qtyAffected}</span>
                      </>
                    )}
                  </div>
                  <select
                    value={selected.status}
                    onChange={(e) =>
                      onUpdate(selected.id, {
                        status: e.target.value as NcrStatus,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-slate-50"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {/* D1 -> D8 Stepper */}
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {DISCIPLINE_LABELS.map((step, idx) => {
                    const isDone = completion[idx];
                    const isActive = activeStep === step.key;
                    return (
                      <button
                        key={step.key}
                        type="button"
                        onClick={() => setActiveStep(step.key)}
                        className={`rounded-xl border px-2 py-2.5 text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                          isActive
                            ? 'bg-teal-700 border-teal-700 text-white shadow-sm'
                            : isDone
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:border-emerald-400'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1 font-mono text-xs font-bold">
                          {step.code}
                          {isDone && !isActive && <Check className="w-3 h-3" />}
                        </div>
                        <span className={`text-[10px] leading-tight line-clamp-1 ${isActive ? 'text-teal-50' : 'text-slate-500'}`}>
                          {step.title.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Active Discipline Editor Panel */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <div className="font-mono text-xs font-bold text-teal-700">
                        {DISCIPLINE_LABELS[activeStep - 1].code}
                      </div>
                      <h4 className="text-base font-bold text-slate-900">
                        {DISCIPLINE_LABELS[activeStep - 1].title}
                      </h4>
                    </div>
                    <span
                      className={`text-xs font-medium ${
                        completion[activeStep - 1] ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {completion[activeStep - 1] ? 'تکمیل‌شده' : 'در حال تکمیل'}
                    </span>
                  </div>

                  {activeStep === 1 && (
                    <div className="space-y-2">
                      <label className="block text-xs text-slate-600">
                        اعضای تیم چندتخصصی حل مسئله (CFT)، رهبر تیم و مسئول پیگیری
                      </label>
                      <textarea
                        rows={4}
                        value={eightD.d1Team}
                        onChange={(e) => updateEightD(selected, { d1Team: e.target.value })}
                        placeholder="مثال: رهبر تیم: مهندس تضمین کیفیت | اعضا: سرپرست تولید، مهندس فرآیند، بازرس QC..."
                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 leading-relaxed"
                      />
                    </div>
                  )}

                  {activeStep === 2 && (
                    <div className="space-y-2">
                      <label className="block text-xs text-slate-600">
                        شرح دقیق و کمی مسئله بر اساس الگوی 5W2H (چه، کجا، چه زمانی، چرا مسئله است، چطور کشف شد، چه تعداد)
                      </label>
                      <textarea
                        rows={5}
                        value={eightD.d2Problem5w2h}
                        onChange={(e) =>
                          updateEightD(selected, { d2Problem5w2h: e.target.value })
                        }
                        placeholder="جزئیات فنی، تلورانس نقشه، مقدار اندازه‌گیری‌شده و محدوده بچ‌های درگیر..."
                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 leading-relaxed"
                      />
                    </div>
                  )}

                  {activeStep === 3 && (
                    <div className="space-y-3">
                      <label className="block text-xs text-slate-600">
                        اقدام مهار موقت (Containment Action) — جداسازی قرنطینه، بازرسی ۱۰۰٪ انبار و خط مشتری طی ۲۴ ساعت
                      </label>
                      <textarea
                        rows={4}
                        value={eightD.d3Containment}
                        onChange={(e) =>
                          updateEightD(selected, { d3Containment: e.target.value })
                        }
                        placeholder="اقداماتی که برای جلوگیری از رسیدن قطعه معیوب به مشتری فوراً انجام شده است..."
                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 leading-relaxed"
                      />
                      <div className="flex items-center justify-between text-xs pt-1">
                        <span className="text-slate-500">
                          {eightD.d3CompletedAt
                            ? `زمان ثبت مهار: ${new Date(eightD.d3CompletedAt).toLocaleString('fa-IR')}`
                            : 'زمان اجرای مهار موقت هنوز تایید نشده است.'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateEightD(selected, {
                              d3CompletedAt: new Date().toISOString(),
                            })
                          }
                          className="px-3 py-1.5 bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 rounded-lg font-medium cursor-pointer"
                        >
                          ثبت زمان انجام مهار ۲۴ ساعته
                        </button>
                      </div>
                    </div>
                  )}

                  {activeStep === 4 && (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs text-slate-600 mb-1.5">
                          دسته‌بندی اصلی علت (استخوان ماهی / 6M)
                        </label>
                        <select
                          value={eightD.d4Category}
                          onChange={(e) =>
                            updateEightD(selected, {
                              d4Category: e.target.value as RootCauseCategory,
                            })
                          }
                          className="w-full sm:w-72 text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                        >
                          <option value="">انتخاب دسته 6M...</option>
                          {ROOT_CAUSE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-slate-700">
                          تحلیل زنجیره‌ای ۵ چرا (5-Why Analysis)
                        </div>
                        {[0, 1, 2, 3, 4].map((idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <span className="text-[11px] font-mono font-bold text-slate-500 w-16 shrink-0">
                              چرا {idx + 1}:
                            </span>
                            <input
                              type="text"
                              value={(eightD.d4FiveWhy || [])[idx] || ''}
                              onChange={(e) => {
                                const next = [...(eightD.d4FiveWhy || ['', '', '', '', ''])];
                                while (next.length < 5) next.push('');
                                next[idx] = e.target.value;
                                updateEightD(selected, { d4FiveWhy: next });
                              }}
                              placeholder={
                                idx === 0
                                  ? 'چرا این خطا رخ داد؟'
                                  : `چرا علت مرحله ${idx} اتفاق افتاد؟`
                              }
                              className="flex-1 text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                            />
                          </div>
                        ))}
                      </div>

                      <div>
                        <label className="block text-xs text-slate-600 mb-1">
                          جمع‌بندی علت ریشه‌ای (وقوع و عدم کشف)
                        </label>
                        <textarea
                          rows={3}
                          value={selected.rootCause}
                          onChange={(e) =>
                            onUpdate(selected.id, {
                              rootCause: e.target.value,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          placeholder="نتیجه نهایی ریشه‌یابی وقوع و دلیل عبور از سیستم کنترل کیفیت..."
                          className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5"
                        />
                      </div>
                    </div>
                  )}

                  {activeStep === 5 && (
                    <div className="space-y-2">
                      <label className="block text-xs text-slate-600">
                        انتخاب و تعریف اقدام اصلاحی دائمی (PCA) با مشخص بودن مسئول و مهلت اجرا
                      </label>
                      <textarea
                        rows={5}
                        value={eightD.d5PermanentAction}
                        onChange={(e) =>
                          updateEightD(selected, { d5PermanentAction: e.target.value })
                        }
                        placeholder="تغییر فرآیند، نصب خطاناپذیرساز (Poka-Yoke)، اصلاح ابزار یا پارامتر ماشین..."
                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 leading-relaxed"
                      />
                    </div>
                  )}

                  {activeStep === 6 && (
                    <div className="space-y-2">
                      <label className="block text-xs text-slate-600">
                        شواهد پیاده‌سازی و نتیجه اعتبارسنجی اثربخشی اقدام اصلاحی (تعداد تولید آزمایشی / کاهش PPM)
                      </label>
                      <textarea
                        rows={5}
                        value={eightD.d6Verification}
                        onChange={(e) =>
                          updateEightD(selected, { d6Verification: e.target.value })
                        }
                        placeholder="مثال: پایش ۳ بچ متوالی بدون تکرار عیب، گزارش بازرسی ابعادی ضمیمه شده است..."
                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 leading-relaxed"
                      />
                    </div>
                  )}

                  {activeStep === 7 && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-slate-700">
                          چک‌لیست به‌روزرسانی مستندات سیستمی (IATF 16949)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                          <label className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={eightD.d7PfmeaUpdated}
                              onChange={(e) =>
                                updateEightD(selected, { d7PfmeaUpdated: e.target.checked })
                              }
                              className="accent-teal-700 w-4 h-4"
                            />
                            <span>به‌روزرسانی PFMEA</span>
                          </label>
                          <label className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={eightD.d7ControlPlanUpdated}
                              onChange={(e) =>
                                updateEightD(selected, {
                                  d7ControlPlanUpdated: e.target.checked,
                                })
                              }
                              className="accent-teal-700 w-4 h-4"
                            />
                            <span>به‌روزرسانی Control Plan</span>
                          </label>
                          <label className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={eightD.d7WiUpdated}
                              onChange={(e) =>
                                updateEightD(selected, { d7WiUpdated: e.target.checked })
                              }
                              className="accent-teal-700 w-4 h-4"
                            />
                            <span>به‌روزرسانی دستورالعمل کار (WI)</span>
                          </label>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs text-slate-600 mb-1">
                          تعمیم به محصولات / خطوط مشابه و اقدامات پیشگیرانه
                        </label>
                        <textarea
                          rows={4}
                          value={eightD.d7Prevention}
                          onChange={(e) =>
                            updateEightD(selected, { d7Prevention: e.target.value })
                          }
                          placeholder="شرح اقدامات تعمیم‌یافته (Look-across / Yokoten) در سایر خطوط یا محصولات..."
                          className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5"
                        />
                      </div>
                    </div>
                  )}

                  {activeStep === 8 && (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">
                          درس‌آموخته‌ها (Lessons Learned) و قدردانی از تیم
                        </label>
                        <textarea
                          rows={4}
                          value={eightD.d8LessonsLearned}
                          onChange={(e) =>
                            updateEightD(selected, { d8LessonsLearned: e.target.value })
                          }
                          placeholder="نکات کلیدی ثبت‌شده در بانک درس‌آموخته‌ها برای جلوگیری از تکرار در پروژه‌های آتی..."
                          className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5"
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                        <div className="flex-1 max-w-xs">
                          <label className="block text-xs text-slate-600 mb-1">
                            نام تاییدکننده نهایی بستن پرونده
                          </label>
                          <input
                            type="text"
                            value={eightD.d8ClosedBy}
                            onChange={(e) =>
                              updateEightD(selected, { d8ClosedBy: e.target.value })
                            }
                            placeholder="مثال: مدیر تضمین کیفیت"
                            className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextEightD: EightDData = {
                              ...eightD,
                              d8ClosedAt: new Date().toISOString(),
                            };
                            onUpdate(selected.id, {
                              status: 'بسته شده',
                              eightD: nextEightD,
                              updatedAt: new Date().toISOString(),
                            });
                          }}
                          className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          تایید D8 و بستن پرونده
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Step Prev / Next Navigation */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <button
                      type="button"
                      disabled={activeStep === 1}
                      onClick={() => setActiveStep((s) => Math.max(1, s - 1))}
                      className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg disabled:opacity-40 cursor-pointer"
                    >
                      گام قبلی (D{Math.max(1, activeStep - 1)})
                    </button>
                    <button
                      type="button"
                      disabled={activeStep === 8}
                      onClick={() => setActiveStep((s) => Math.min(8, s + 1))}
                      className="px-3 py-1.5 text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg font-medium disabled:opacity-40 cursor-pointer"
                    >
                      گام بعدی (D{Math.min(8, activeStep + 1)})
                    </button>
                  </div>
                </div>

                {/* Footer Delete Zone */}
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                  {confirmDeleteId === selected.id ? (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-red-700 font-medium">
                        آیا از حذف این پرونده مطمئن هستید؟
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onDelete(selected.id);
                          setSelectedId(null);
                          setConfirmDeleteId(null);
                        }}
                        className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium cursor-pointer"
                      >
                        بله، حذف شود
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
                      >
                        انصراف
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selected.id)}
                      className="text-xs font-medium text-slate-500 hover:text-red-700 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      حذف پرونده
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                  >
                    بستن
                  </button>
                </div>
              </div>
            </aside>
          </div>
        );
      })()}
    </div>
  );
}
