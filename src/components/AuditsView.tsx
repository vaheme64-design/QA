import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  AUDIT_TYPE_LABELS,
  AuditFrequency,
  AuditItemResult,
  AuditRecord,
  AuditType,
  ISO_9001_CLAUSES,
  NcrCapaRecord,
  QmsDocument,
  QmsProcess,
} from '../types/qms';
import { PERSIAN_PERIOD_OPTIONS } from '../services/automotiveDefaults';
import { exportRowsToCsv, generateId } from '../services/qmsStore';

interface AuditsViewProps {
  audits: AuditRecord[];
  documents: QmsDocument[];
  processes?: QmsProcess[];
  onAddAudit: (audit: AuditRecord) => void;
  onUpdateAudit: (id: string, patch: Partial<AuditRecord>) => void;
  onDeleteAudit: (id: string) => void;
  onCreateNcrFromFinding: (ncr: NcrCapaRecord, auditId: string, itemId: string) => void;
  onOpenProcess?: (processId: string) => void;
}

const PROCESS_AUDIT_DEFAULT_ITEMS = [
  { clause: 'P1', req: 'دستورالعمل کار (WI)، نقشه و برنامه کنترل معتبر در ایستگاه' },
  { clause: 'P2', req: 'تایید راه‌اندازی اولیه (Setup Verification) و نمونه اول' },
  { clause: 'P3', req: 'اجرای صحیح خطاناپذیرساز (Poka-Yoke) و پایش پارامترهای فرآیند' },
  { clause: 'P4', req: 'وضعیت کالیبراسیون ابزارهای اندازه‌گیری ایستگاه' },
  { clause: 'P5', req: 'جداسازی و برچسب‌گذاری محصول نامنطبق و قرنطینه' },
  { clause: 'P6', req: 'آموزش و صلاحیت اپراتور مستقر مطابق ماتریس مهارت' },
];

const PRODUCT_AUDIT_DEFAULT_ITEMS = [
  { clause: 'PR1', req: 'کنترل ابعاد و ویژگی‌های خاص (SC/CC) مطابق نقشه' },
  { clause: 'PR2', req: 'بازرسی ظاهری، پوشش سطح و سلامت فیزیکی قطعه' },
  { clause: 'PR3', req: 'ردیابی بچ، برچسب‌گذاری و گواهی کیفیت (CoC/CoA)' },
  { clause: 'PR4', req: 'صحت بسته‌بندی، تعداد و محافظت در برابر آسیب حمل' },
];

const AUDIT_STATUSES: AuditRecord['status'][] = [
  'برنامه‌ریزی‌شده',
  'در حال اجرا',
  'تکمیل‌شده',
  'معوق',
];

function getStatusClasses(status: AuditRecord['status']): string {
  if (status === 'تکمیل‌شده') return 'text-emerald-700';
  if (status === 'در حال اجرا') return 'text-teal-700';
  if (status === 'معوق') return 'text-red-700';
  return 'text-slate-600';
}

export function AuditsView({
  audits,
  documents,
  processes = [],
  onAddAudit,
  onUpdateAudit,
  onDeleteAudit,
  onCreateNcrFromFinding,
  onOpenProcess,
}: AuditsViewProps) {
  const [activeTab, setActiveTab] = useState<'schedule' | 'execute'>('schedule');
  const [typeFilter, setTypeFilter] = useState<'ALL' | AuditType>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(audits[0]?.id || null);
  const [showCreate, setShowCreate] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Create form state
  const [title, setTitle] = useState('');
  const [auditType, setAuditType] = useState<AuditType>('PROCESS');
  const [processId, setProcessId] = useState('');
  const [frequency, setFrequency] = useState<AuditFrequency>('فصلی');
  const [plannedMonth, setPlannedMonth] = useState(PERSIAN_PERIOD_OPTIONS[0]);
  const [department, setDepartment] = useState('تولید و کنترل کیفیت');
  const [auditor, setAuditor] = useState('');
  const [auditDate, setAuditDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<AuditRecord['status']>('برنامه‌ریزی‌شده');

  const processById = useMemo(
    () => new Map(processes.map((p) => [p.id, p])),
    [processes],
  );

  const filteredAudits = useMemo(() => {
    if (typeFilter === 'ALL') return audits;
    return audits.filter((a) => (a.auditType || 'QMS') === typeFilter);
  }, [audits, typeFilter]);

  const selected = audits.find((a) => a.id === selectedId) || null;

  const summary = useMemo(() => {
    return {
      total: audits.length,
      planned: audits.filter((a) => a.status === 'برنامه‌ریزی‌شده').length,
      inProgress: audits.filter((a) => a.status === 'در حال اجرا').length,
      completed: audits.filter((a) => a.status === 'تکمیل‌شده').length,
      overdue: audits.filter((a) => a.status === 'معوق').length,
    };
  }, [audits]);

  const handleCreateAudit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const id = generateId('aud');
    const selectedProc = processId ? processById.get(processId) : undefined;

    const items =
      auditType === 'PROCESS' || auditType === 'LPA'
        ? PROCESS_AUDIT_DEFAULT_ITEMS.map((i) => ({
            id: generateId('ai'),
            isoClause: i.clause,
            requirement: i.req,
            result: 'بررسی‌نشده' as AuditItemResult,
            notes: '',
          }))
        : auditType === 'PRODUCT'
        ? PRODUCT_AUDIT_DEFAULT_ITEMS.map((i) => ({
            id: generateId('ai'),
            isoClause: i.clause,
            requirement: i.req,
            result: 'بررسی‌نشده' as AuditItemResult,
            notes: '',
          }))
        : ISO_9001_CLAUSES.map((clause) => {
            const matched = documents.find((d) =>
              d.isoClauses.some((c) => c.trim().startsWith(clause.code)),
            );
            return {
              id: generateId('ai'),
              isoClause: clause.code,
              requirement: clause.title,
              evidenceDocCode: matched?.docCode || '',
              result: 'بررسی‌نشده' as AuditItemResult,
              notes: '',
            };
          });

    const prefix =
      auditType === 'PROCESS'
        ? 'PA'
        : auditType === 'PRODUCT'
        ? 'PR'
        : auditType === 'LPA'
        ? 'LPA'
        : 'QMS';

    onAddAudit({
      id,
      code: `AUD-${prefix}-${String(audits.length + 1).padStart(2, '0')}`,
      title: title.trim(),
      auditType,
      processId: processId || undefined,
      frequency,
      plannedMonth,
      department: department.trim() || selectedProc?.owner || 'کل سازمان',
      auditor: auditor.trim() || 'سرممیز داخلی',
      auditDate,
      scope: AUDIT_TYPE_LABELS[auditType],
      status,
      items,
      createdAt: new Date().toISOString(),
    });

    setSelectedId(id);
    setShowCreate(false);
    setTitle('');
    setAuditor('');
    setProcessId('');
  };

  const updateItem = (itemId: string, result?: AuditItemResult, notes?: string) => {
    if (!selected) return;
    const nextItems = selected.items.map((item) =>
      item.id === itemId
        ? {
            ...item,
            result: result ?? item.result,
            notes: notes ?? item.notes,
          }
        : item,
    );
    onUpdateAudit(selected.id, { items: nextItems });
  };

  const handleRaiseNcr = (itemId: string) => {
    if (!selected) return;
    const item = selected.items.find((i) => i.id === itemId);
    if (!item || item.linkedNcrId) return;

    const now = new Date().toISOString();
    const ncr: NcrCapaRecord = {
      id: generateId('ncr'),
      code: `8D-AUD-${String(Math.floor(Math.random() * 900 + 100))}`,
      title: `یافته ممیزی ${item.isoClause}: ${item.requirement}`,
      description: item.notes || `عدم انطباق ثبت‌شده در ممیزی ${selected.code}`,
      source: `ممیزی ${selected.code}`,
      department: selected.department,
      processId: selected.processId,
      severity: item.result === 'عدم انطباق عمده' ? 'عمده' : 'جزئی',
      status: 'باز',
      rootCause: '',
      correctiveAction: '',
      owner: selected.auditor,
      dueDate: '',
      isoClause: item.isoClause,
      createdAt: now,
      updatedAt: now,
    };
    onCreateNcrFromFinding(ncr, selected.id, item.id);
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      'audit-schedule.csv',
      ['کد', 'عنوان', 'نوع ممیزی', 'فرآیند مرتبط', 'دوره تناوب', 'ماه برنامه‌ریزی', 'تاریخ اجرا', 'ممیز', 'وضعیت', 'بندهای منطبق'],
      filteredAudits.map((a) => {
        const proc = a.processId ? processById.get(a.processId) : undefined;
        const compliant = a.items.filter((i) => i.result === 'منطبق').length;
        return [
          a.code,
          a.title,
          AUDIT_TYPE_LABELS[a.auditType || 'QMS'],
          proc ? `${proc.code} - ${proc.name}` : a.department,
          a.frequency || 'سالانه',
          a.plannedMonth || '',
          a.auditDate,
          a.auditor,
          a.status,
          `${compliant}/${a.items.length}`,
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
            برنامه‌ریزی و اجرای ممیزی دوره‌ای
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            زمان‌بندی سالانه ممیزی سیستم (QMS)، فرآیند تولید، محصول و ممیزی لایه‌ای (LPA) مطابق الزامات IATF 16949 و تبدیل مستقیم یافته‌ها به پرونده 8D.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {audits.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              خروجی CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            برنامه‌ریزی ممیزی جدید
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">کل برنامه‌ها</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-600 font-medium">برنامه‌ریزی‌شده</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-700 mt-1">
            {summary.planned}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-teal-700 font-medium">در حال اجرا</div>
          <div className="text-xl font-bold font-mono tabular-nums text-teal-700 mt-1">
            {summary.inProgress}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-emerald-700 font-medium">تکمیل‌شده</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {summary.completed}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 col-span-2 sm:col-span-1">
          <div className="text-xs text-red-700 font-medium">معوق</div>
          <div className="text-xl font-bold font-mono tabular-nums text-red-700 mt-1">
            {summary.overdue}
          </div>
        </div>
      </div>

      {/* Tabs + Type Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'schedule'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            تقویم و زمان‌بندی دوره‌ای
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('execute')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'execute'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            چک‌لیست و اجرای ممیزی
          </button>
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'ALL' | AuditType)}
          className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800"
        >
          <option value="ALL">همه انواع ممیزی ({audits.length})</option>
          {(Object.keys(AUDIT_TYPE_LABELS) as AuditType[]).map((t) => (
            <option key={t} value={t}>
              {AUDIT_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setShowCreate(false)}
        >
          <form
            onSubmit={handleCreateAudit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                ثبت برنامه ممیزی دوره‌ای جدید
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
              <label className="block text-xs text-slate-600 mb-1">عنوان ممیزی *</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: ممیزی فرآیند خط ماشین‌کاری فصل بهار"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">نوع ممیزی</label>
                <select
                  value={auditType}
                  onChange={(e) => setAuditType(e.target.value as AuditType)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {(Object.keys(AUDIT_TYPE_LABELS) as AuditType[]).map((t) => (
                    <option key={t} value={t}>
                      {AUDIT_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">فرآیند مرتبط</label>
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">دوره تناوب</label>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as AuditFrequency)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ماهانه">ماهانه</option>
                  <option value="فصلی">فصلی</option>
                  <option value="شش‌ماهه">شش‌ماهه</option>
                  <option value="سالانه">سالانه</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">ماه برنامه‌ریزی</label>
                <select
                  value={plannedMonth}
                  onChange={(e) => setPlannedMonth(e.target.value)}
                  className="w-full font-mono px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {PERSIAN_PERIOD_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">وضعیت اولیه</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AuditRecord['status'])}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {AUDIT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">واحد تحت ممیزی</label>
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">سرممیز / ممیز</label>
                <input
                  value={auditor}
                  onChange={(e) => setAuditor(e.target.value)}
                  placeholder="نام ممیز"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">تاریخ اجرا</label>
                <input
                  type="date"
                  value={auditDate}
                  onChange={(e) => setAuditDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ثبت در برنامه سالانه
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Content */}
      {filteredAudits.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center space-y-3">
          <p className="text-sm text-slate-600">
            هنوز برنامه ممیزی دوره‌ای ثبت نشده است.
          </p>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
          >
            ایجاد اولین برنامه ممیزی
          </button>
        </div>
      ) : activeTab === 'schedule' ? (
        /* Annual 12-Month Schedule Matrix */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap min-w-[210px]">
                    برنامه / فرآیند
                  </th>
                  <th className="py-3 px-2 font-semibold whitespace-nowrap">نوع</th>
                  <th className="py-3 px-2 font-semibold whitespace-nowrap">تناوب</th>
                  {PERSIAN_PERIOD_OPTIONS.map((m) => (
                    <th
                      key={m}
                      className="py-3 px-1.5 font-mono font-semibold text-center text-[11px] whitespace-nowrap"
                    >
                      {m.slice(5)}
                    </th>
                  ))}
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">وضعیت</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">اقدام</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAudits.map((a) => {
                  const proc = a.processId ? processById.get(a.processId) : undefined;
                  const typeKey = a.auditType || 'QMS';
                  const confirming = confirmDeleteId === a.id;

                  return (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          <span className="font-mono text-teal-700 ml-1.5">{a.code}</span>
                          {a.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                          {proc ? (
                            <button
                              type="button"
                              onClick={() => onOpenProcess?.(proc.id)}
                              className="font-mono text-teal-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              {proc.code}
                              <ArrowUpLeft className="w-3 h-3" />
                            </button>
                          ) : (
                            <span>{a.department}</span>
                          )}
                          <span>·</span>
                          <span>ممیز: {a.auditor}</span>
                        </div>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap text-slate-600">
                        {typeKey}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap text-slate-600">
                        {a.frequency || 'سالانه'}
                      </td>
                      {PERSIAN_PERIOD_OPTIONS.map((m) => {
                        const isPlanned = a.plannedMonth === m;
                        return (
                          <td key={m} className="py-3 px-1.5 text-center">
                            {isPlanned ? (
                              <span
                                title={`${m} · ${a.status}`}
                                className={`inline-block w-3 h-3 rounded-full ${
                                  a.status === 'تکمیل‌شده'
                                    ? 'bg-emerald-600'
                                    : a.status === 'در حال اجرا'
                                    ? 'bg-teal-600'
                                    : a.status === 'معوق'
                                    ? 'bg-red-600'
                                    : 'bg-slate-400'
                                }`}
                              />
                            ) : (
                              <span className="text-slate-200">·</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <select
                          value={a.status}
                          onChange={(e) =>
                            onUpdateAudit(a.id, {
                              status: e.target.value as AuditRecord['status'],
                            })
                          }
                          className={`text-xs font-medium bg-transparent border border-slate-200 rounded-md px-2 py-1 ${getStatusClasses(
                            a.status,
                          )}`}
                        >
                          {AUDIT_STATUSES.map((st) => (
                            <option key={st} value={st} className="text-slate-800">
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedId(a.id);
                              setActiveTab('execute');
                            }}
                            className="text-teal-700 hover:text-teal-800 font-medium cursor-pointer"
                          >
                            چک‌لیست
                          </button>
                          {confirming ? (
                            <div className="flex items-center gap-1 mr-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteAudit(a.id);
                                  if (selectedId === a.id) setSelectedId(null);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-0.5 bg-red-600 text-white rounded text-[11px] cursor-pointer"
                              >
                                حذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-slate-500 text-[11px] cursor-pointer"
                              >
                                لغو
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(a.id)}
                              className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                              title="حذف برنامه"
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
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> برنامه‌ریزی‌شده
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-600" /> در حال اجرا
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> تکمیل‌شده
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600" /> معوق
            </span>
          </div>
        </div>
      ) : (
        /* Execution & Checklist Tab */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-2.5">
            {filteredAudits.map((a) => {
              const compliant = a.items.filter((i) => i.result === 'منطبق').length;
              return (
                <button
                  key={a.id}
                  onClick={() => setSelectedId(a.id)}
                  className={`w-full text-right p-4 rounded-xl border transition-colors cursor-pointer ${
                    selectedId === a.id
                      ? 'bg-teal-50/60 border-teal-600'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono text-slate-500 mb-1">
                    <span>{a.code}</span>
                    <span>{a.plannedMonth || a.auditDate}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-900">{a.title}</div>
                  <div className="text-xs text-slate-600 mt-1">
                    {AUDIT_TYPE_LABELS[a.auditType || 'QMS']} · {compliant}/{a.items.length} بند منطبق
                  </div>
                </button>
              );
            })}
          </div>

          {selected && (
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-teal-700">
                    {selected.code} · {AUDIT_TYPE_LABELS[selected.auditType || 'QMS']}
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{selected.title}</h3>
                  <div className="text-xs text-slate-500 mt-0.5">
                    ممیز: {selected.auditor} · واحد: {selected.department} · ماه:{' '}
                    {selected.plannedMonth || '—'}
                  </div>
                </div>
                <select
                  value={selected.status}
                  onChange={(e) =>
                    onUpdateAudit(selected.id, {
                      status: e.target.value as AuditRecord['status'],
                    })
                  }
                  className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-slate-50"
                >
                  {AUDIT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="divide-y divide-slate-100">
                {selected.items.map((item) => {
                  const isFinding =
                    item.result === 'عدم انطباق جزئی' || item.result === 'عدم انطباق عمده';
                  return (
                    <div key={item.id} className="p-4 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs text-teal-700 ml-2">
                            {item.isoClause}
                          </span>
                          <span className="text-sm font-semibold text-slate-900">
                            {item.requirement}
                          </span>
                          {item.evidenceDocCode && (
                            <span className="mr-2 text-xs font-mono text-slate-500">
                              (شاهد: {item.evidenceDocCode})
                            </span>
                          )}
                        </div>
                        <select
                          value={item.result}
                          onChange={(e) =>
                            updateItem(item.id, e.target.value as AuditItemResult)
                          }
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="بررسی‌نشده">بررسی‌نشده</option>
                          <option value="منطبق">منطبق</option>
                          <option value="فرصت بهبود">فرصت بهبود</option>
                          <option value="عدم انطباق جزئی">عدم انطباق جزئی</option>
                          <option value="عدم انطباق عمده">عدم انطباق عمده</option>
                        </select>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          value={item.notes}
                          onChange={(e) => updateItem(item.id, undefined, e.target.value)}
                          placeholder="ثبت شواهد، مشاهدات یا توضیحات ممیز..."
                          className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                        />
                        {isFinding && !item.linkedNcrId && (
                          <button
                            onClick={() => handleRaiseNcr(item.id)}
                            className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            ایجاد پرونده 8D
                          </button>
                        )}
                        {item.linkedNcrId && (
                          <span className="text-xs text-emerald-700 inline-flex items-center gap-1 px-2 whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            8D ثبت شد
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
