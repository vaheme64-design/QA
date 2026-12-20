import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpLeft,
  Check,
  Download,
  Edit3,
  Plus,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import type { KpiDirection, QmsKpi, QmsProcess } from '../types/qms';
import { PERSIAN_PERIOD_OPTIONS } from '../services/automotiveDefaults';
import { exportRowsToCsv, generateId } from '../services/qmsStore';

interface KpiDashboardViewProps {
  kpis: QmsKpi[];
  processes: QmsProcess[];
  initialSelectedKpiId?: string | null;
  initialProcessFilterId?: string | null;
  onClearInitialSelection?: () => void;
  onAddKpi: (kpi: QmsKpi) => void;
  onUpdateKpi: (id: string, patch: Partial<QmsKpi>) => void;
  onDeleteKpi: (id: string) => void;
  onSaveKpiEntry: (kpiId: string, period: string, value: number | null, note?: string) => void;
  onOpenProcess: (processId: string) => void;
}

type KpiTab = 'cards' | 'entry' | 'trend';
type StatusKind = 'on_target' | 'warning' | 'off_target' | 'no_data';

function evaluateKpiValue(
  kpi: QmsKpi,
  val: number | null,
): { kind: StatusKind; label: string; textClass: string; dotClass: string } {
  if (val === null || Number.isNaN(val)) {
    return {
      kind: 'no_data',
      label: 'بدون داده',
      textClass: 'text-slate-500',
      dotClass: 'bg-slate-300',
    };
  }
  if (kpi.direction === 'higher') {
    if (val >= kpi.target) {
      return {
        kind: 'on_target',
        label: 'منطبق با هدف',
        textClass: 'text-emerald-700',
        dotClass: 'bg-emerald-600',
      };
    }
    if (kpi.warningThreshold !== undefined && val >= kpi.warningThreshold) {
      return {
        kind: 'warning',
        label: 'نیازمند توجه',
        textClass: 'text-amber-700',
        dotClass: 'bg-amber-500',
      };
    }
    return {
      kind: 'off_target',
      label: 'خارج از هدف',
      textClass: 'text-red-700',
      dotClass: 'bg-red-600',
    };
  }
  // lower is better
  if (val <= kpi.target) {
    return {
      kind: 'on_target',
      label: 'منطبق با هدف',
      textClass: 'text-emerald-700',
      dotClass: 'bg-emerald-600',
    };
  }
  if (kpi.warningThreshold !== undefined && val <= kpi.warningThreshold) {
    return {
      kind: 'warning',
      label: 'نیازمند توجه',
      textClass: 'text-amber-700',
      dotClass: 'bg-amber-500',
    };
  }
  return {
    kind: 'off_target',
    label: 'خارج از هدف',
    textClass: 'text-red-700',
    dotClass: 'bg-red-600',
  };
}

function getLatestEntry(kpi: QmsKpi) {
  if (!kpi.entries || kpi.entries.length === 0) return null;
  const sorted = [...kpi.entries].sort((a, b) => a.period.localeCompare(b.period));
  return sorted[sorted.length - 1];
}

export function KpiDashboardView({
  kpis,
  processes,
  initialSelectedKpiId,
  initialProcessFilterId,
  onClearInitialSelection,
  onAddKpi,
  onUpdateKpi,
  onDeleteKpi,
  onSaveKpiEntry,
  onOpenProcess,
}: KpiDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<KpiTab>('cards');
  const [chartMode, setChartMode] = useState<'bar' | 'line' | 'area'>('bar');
  const [showMovingAvg, setShowMovingAvg] = useState<boolean>(true);
  const [processFilter, setProcessFilter] = useState<string>('ALL');
  const [selectedPeriod, setSelectedPeriod] = useState<string>(PERSIAN_PERIOD_OPTIONS[0]);
  const [customPeriod, setCustomPeriod] = useState<string>('');
  const [trendKpiId, setTrendKpiId] = useState<string>(kpis[0]?.id || '');

  // Entry Grid local drafts
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [savedFlash, setSavedFlash] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add / Edit KPI Modal
  const [showModal, setShowModal] = useState(false);
  const [editingKpiId, setEditingKpiId] = useState<string | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formProcessId, setFormProcessId] = useState(processes[0]?.id || '');
  const [formUnit, setFormUnit] = useState('%');
  const [formTarget, setFormTarget] = useState('95');
  const [formWarning, setFormWarning] = useState('');
  const [formDirection, setFormDirection] = useState<KpiDirection>('higher');
  const [formFrequency, setFormFrequency] = useState<QmsKpi['frequency']>('ماهانه');
  const [formOwner, setFormOwner] = useState('');
  const [formFormula, setFormFormula] = useState('');
  const [formIatfRef, setFormIatfRef] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (initialProcessFilterId) {
      setProcessFilter(initialProcessFilterId);
    }
    if (initialSelectedKpiId) {
      setTrendKpiId(initialSelectedKpiId);
      setActiveTab('trend');
    }
    if (initialSelectedKpiId || initialProcessFilterId) {
      onClearInitialSelection?.();
    }
  }, [initialSelectedKpiId, initialProcessFilterId, onClearInitialSelection]);

  const effectivePeriod = customPeriod.trim() || selectedPeriod;

  // Sync draft inputs when switching period or KPIs
  useEffect(() => {
    const nextVals: Record<string, string> = {};
    const nextNotes: Record<string, string> = {};
    for (const kpi of kpis) {
      const existing = kpi.entries.find((e) => e.period === effectivePeriod);
      nextVals[kpi.id] = existing !== undefined ? String(existing.value) : '';
      nextNotes[kpi.id] = existing?.note || '';
    }
    setDraftValues(nextVals);
    setDraftNotes(nextNotes);
  }, [effectivePeriod, kpis]);

  const processById = useMemo(
    () => new Map(processes.map((p) => [p.id, p])),
    [processes],
  );

  const filteredKpis = useMemo(() => {
    if (processFilter === 'ALL') return kpis;
    return kpis.filter((k) => k.processId === processFilter);
  }, [kpis, processFilter]);

  const summary = useMemo(() => {
    let onTarget = 0;
    let warning = 0;
    let offTarget = 0;
    let noData = 0;
    for (const kpi of filteredKpis) {
      const latest = getLatestEntry(kpi);
      const st = evaluateKpiValue(kpi, latest ? latest.value : null);
      if (st.kind === 'on_target') onTarget += 1;
      else if (st.kind === 'warning') warning += 1;
      else if (st.kind === 'off_target') offTarget += 1;
      else noData += 1;
    }
    return { total: filteredKpis.length, onTarget, warning, offTarget, noData };
  }, [filteredKpis]);

  const activeTrendKpi = useMemo(
    () => kpis.find((k) => k.id === trendKpiId) || filteredKpis[0] || kpis[0] || null,
    [kpis, filteredKpis, trendKpiId],
  );

  const trendChartData = useMemo(() => {
    if (!activeTrendKpi) return [];
    const sorted = [...activeTrendKpi.entries].sort((a, b) =>
      a.period.localeCompare(b.period),
    );
    return sorted.map((e, idx) => {
      const windowStart = Math.max(0, idx - 2);
      const slice = sorted.slice(windowStart, idx + 1);
      const movingAvg =
        slice.reduce((sum, item) => sum + item.value, 0) / slice.length;
      return {
        period: e.period,
        value: e.value,
        movingAvg: Number(movingAvg.toFixed(2)),
        note: e.note || '',
      };
    });
  }, [activeTrendKpi]);

  const trendStats = useMemo(() => {
    if (!activeTrendKpi || trendChartData.length === 0) return null;
    const values = trendChartData.map((d) => d.value);
    const latest = values[values.length - 1];
    const prev = values.length >= 2 ? values[values.length - 2] : null;
    const delta = prev !== null ? Number((latest - prev).toFixed(2)) : null;
    const isImproving =
      delta === null || delta === 0
        ? null
        : activeTrendKpi.direction === 'higher'
        ? delta > 0
        : delta < 0;
    const avg = Number(
      (values.reduce((acc, v) => acc + v, 0) / values.length).toFixed(2),
    );
    const best =
      activeTrendKpi.direction === 'higher' ? Math.max(...values) : Math.min(...values);
    const worst =
      activeTrendKpi.direction === 'higher' ? Math.min(...values) : Math.max(...values);
    const metCount = values.filter(
      (v) => evaluateKpiValue(activeTrendKpi, v).kind === 'on_target',
    ).length;
    const attainmentPct = Math.round((metCount / values.length) * 100);
    return { latest, delta, isImproving, avg, best, worst, metCount, total: values.length, attainmentPct };
  }, [activeTrendKpi, trendChartData]);

  const periodicBreakdownData = useMemo(() => {
    const periodMap = new Map<
      string,
      { period: string; onTarget: number; warning: number; offTarget: number }
    >();
    for (const kpi of filteredKpis) {
      for (const entry of kpi.entries) {
        const current = periodMap.get(entry.period) || {
          period: entry.period,
          onTarget: 0,
          warning: 0,
          offTarget: 0,
        };
        const st = evaluateKpiValue(kpi, entry.value);
        if (st.kind === 'on_target') current.onTarget += 1;
        else if (st.kind === 'warning') current.warning += 1;
        else if (st.kind === 'off_target') current.offTarget += 1;
        periodMap.set(entry.period, current);
      }
    }
    return Array.from(periodMap.values()).sort((a, b) =>
      a.period.localeCompare(b.period),
    );
  }, [filteredKpis]);

  const handleSaveRow = (kpiId: string) => {
    const raw = (draftValues[kpiId] ?? '').trim();
    const note = (draftNotes[kpiId] ?? '').trim();
    if (raw === '') {
      onSaveKpiEntry(kpiId, effectivePeriod, null, '');
    } else {
      const parsed = Number(raw);
      if (Number.isNaN(parsed)) return;
      onSaveKpiEntry(kpiId, effectivePeriod, parsed, note || undefined);
    }
    setSavedFlash((prev) => ({ ...prev, [kpiId]: true }));
    window.setTimeout(() => {
      setSavedFlash((prev) => ({ ...prev, [kpiId]: false }));
    }, 1500);
  };

  const handleSaveAllRows = () => {
    for (const kpi of filteredKpis) {
      const raw = (draftValues[kpi.id] ?? '').trim();
      const note = (draftNotes[kpi.id] ?? '').trim();
      if (raw !== '') {
        const parsed = Number(raw);
        if (!Number.isNaN(parsed)) {
          onSaveKpiEntry(kpi.id, effectivePeriod, parsed, note || undefined);
          setSavedFlash((prev) => ({ ...prev, [kpi.id]: true }));
        }
      }
    }
    window.setTimeout(() => {
      setSavedFlash({});
    }, 1500);
  };

  const handleExportCsv = () => {
    const headers = [
      'کد شاخص',
      'عنوان شاخص',
      'فرآیند مرتبط',
      'هدف',
      'واحد',
      'جهت مطلوب',
      'مرجع IATF',
      'آخرین دوره',
      'آخرین مقدار',
      'وضعیت',
      'تعداد دوره‌های ثبت‌شده',
    ];
    const rows = filteredKpis.map((k) => {
      const proc = processById.get(k.processId);
      const latest = getLatestEntry(k);
      const st = evaluateKpiValue(k, latest ? latest.value : null);
      return [
        k.code,
        k.name,
        proc ? `${proc.code} - ${proc.name}` : '',
        String(k.target),
        k.unit,
        k.direction === 'higher' ? 'بیشتر بهتر' : 'کمتر بهتر',
        k.iatfRef,
        latest?.period || '',
        latest ? String(latest.value) : '',
        st.label,
        String(k.entries.length),
      ];
    });
    exportRowsToCsv('qms-kpis-report.csv', headers, rows);
  };

  const openAddModal = () => {
    setEditingKpiId(null);
    setFormCode(`KPI-${String(kpis.length + 1).padStart(2, '0')}`);
    setFormName('');
    setFormProcessId(processFilter !== 'ALL' ? processFilter : processes[0]?.id || '');
    setFormUnit('%');
    setFormTarget('95');
    setFormWarning('');
    setFormDirection('higher');
    setFormFrequency('ماهانه');
    setFormOwner('');
    setFormFormula('');
    setFormIatfRef('ISO 9.1.1');
    setFormError('');
    setShowModal(true);
  };

  const openEditModal = (kpi: QmsKpi) => {
    setEditingKpiId(kpi.id);
    setFormCode(kpi.code);
    setFormName(kpi.name);
    setFormProcessId(kpi.processId);
    setFormUnit(kpi.unit);
    setFormTarget(String(kpi.target));
    setFormWarning(kpi.warningThreshold !== undefined ? String(kpi.warningThreshold) : '');
    setFormDirection(kpi.direction);
    setFormFrequency(kpi.frequency);
    setFormOwner(kpi.owner);
    setFormFormula(kpi.formula);
    setFormIatfRef(kpi.iatfRef);
    setFormError('');
    setShowModal(true);
  };

  const handleSubmitModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCode.trim() || !formName.trim()) {
      setFormError('کد شاخص و نام شاخص الزامی است.');
      return;
    }
    const targetNum = Number(formTarget);
    if (Number.isNaN(targetNum)) {
      setFormError('مقدار هدف باید عدد معتبر باشد.');
      return;
    }
    const warningNum =
      formWarning.trim() !== '' && !Number.isNaN(Number(formWarning))
        ? Number(formWarning)
        : undefined;

    if (editingKpiId) {
      onUpdateKpi(editingKpiId, {
        code: formCode.trim().toUpperCase(),
        name: formName.trim(),
        processId: formProcessId,
        unit: formUnit.trim() || '%',
        target: targetNum,
        warningThreshold: warningNum,
        direction: formDirection,
        frequency: formFrequency,
        owner: formOwner.trim() || 'تعیین‌نشده',
        formula: formFormula.trim(),
        iatfRef: formIatfRef.trim(),
      });
    } else {
      const created: QmsKpi = {
        id: generateId('kpi'),
        code: formCode.trim().toUpperCase(),
        name: formName.trim(),
        processId: formProcessId,
        unit: formUnit.trim() || '%',
        target: targetNum,
        warningThreshold: warningNum,
        direction: formDirection,
        frequency: formFrequency,
        owner: formOwner.trim() || 'تعیین‌نشده',
        formula: formFormula.trim(),
        iatfRef: formIatfRef.trim(),
        entries: [],
      };
      onAddKpi(created);
      setTrendKpiId(created.id);
    }
    setShowModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            داشبورد شاخص‌های کیفیت (KPI)
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            پایش عملکرد فرآیندهای تولیدی و خودرویی بر اساس اهداف ISO 9001 و IATF 16949 — مقادیر واقعی را در تب «جدول ثبت ماهانه» وارد کنید.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            خروجی CSV
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            افزودن شاخص جدید
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">کل شاخص‌ها</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-emerald-700 font-medium">منطبق با هدف</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {summary.onTarget}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-amber-700 font-medium">نیازمند توجه</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {summary.warning}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-red-700 font-medium">خارج از هدف</div>
          <div className="text-xl font-bold font-mono tabular-nums text-red-700 mt-1">
            {summary.offTarget}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500">بدون داده</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-500 mt-1">
            {summary.noData}
          </div>
        </div>
      </div>

      {/* Controls: 3-Tab Switcher + Process Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'cards', label: 'کارت‌های عملکرد' },
              { id: 'entry', label: 'جدول ثبت ماهانه' },
              { id: 'trend', label: 'روند و مقایسه' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <select
          value={processFilter}
          onChange={(e) => setProcessFilter(e.target.value)}
          className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 sm:max-w-xs"
        >
          <option value="ALL">همه فرآیندها ({kpis.length})</option>
          {processes.map((proc) => (
            <option key={proc.id} value={proc.id}>
              {proc.code} — {proc.name}
            </option>
          ))}
        </select>
      </div>

      {/* Tab 1: Performance Cards */}
      {activeTab === 'cards' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredKpis.map((kpi) => {
            const proc = processById.get(kpi.processId);
            const latest = getLatestEntry(kpi);
            const st = evaluateKpiValue(kpi, latest ? latest.value : null);

            return (
              <div
                key={kpi.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-teal-700">
                      {kpi.code}
                      {kpi.iatfRef && (
                        <span className="text-slate-400 font-normal"> · {kpi.iatfRef}</span>
                      )}
                    </span>
                    <span className={`inline-flex items-center gap-1.5 font-medium ${st.textClass}`}>
                      <span className={`w-2 h-2 rounded-full ${st.dotClass}`} />
                      {st.label}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug">
                      {kpi.name}
                    </h3>
                    {proc && (
                      <button
                        type="button"
                        onClick={() => onOpenProcess(proc.id)}
                        className="mt-1 text-xs text-slate-500 hover:text-teal-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span className="font-mono">{proc.code}</span>
                        <span>·</span>
                        <span className="truncate">{proc.name}</span>
                        <ArrowUpLeft className="w-3 h-3 shrink-0" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-baseline justify-between gap-3 pt-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                        {latest ? latest.value : '—'}
                      </span>
                      <span className="text-xs text-slate-500">{kpi.unit}</span>
                    </div>
                    <div className="text-left text-xs text-slate-500 font-mono tabular-nums">
                      <div>
                        هدف: {kpi.direction === 'higher' ? '≥' : '≤'} {kpi.target}{' '}
                        {kpi.unit}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {latest ? `دوره ${latest.period}` : 'هنوز ثبت نشده'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('entry')}
                      className="text-teal-700 hover:text-teal-800 font-medium cursor-pointer"
                    >
                      ثبت داده
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTrendKpiId(kpi.id);
                        setActiveTab('trend');
                      }}
                      className="text-slate-600 hover:text-slate-900 font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      روند
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(kpi)}
                      className="p-1.5 text-slate-400 hover:text-slate-800 rounded-md hover:bg-slate-100 cursor-pointer"
                      title="ویرایش شاخص"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === kpi.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteKpi(kpi.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 text-[11px] bg-red-600 text-white rounded cursor-pointer"
                        >
                          حذف
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-1 text-[11px] text-slate-500 cursor-pointer"
                        >
                          لغو
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(kpi.id)}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded-md hover:bg-red-50 cursor-pointer"
                        title="حذف شاخص"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 2: Monthly Entry Grid */}
      {activeTab === 'entry' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/70">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="text-xs font-semibold text-slate-700">
                انتخاب دوره ثبت:
              </label>
              <select
                value={selectedPeriod}
                onChange={(e) => {
                  setSelectedPeriod(e.target.value);
                  setCustomPeriod('');
                }}
                className="font-mono text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800"
              >
                {PERSIAN_PERIOD_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={customPeriod}
                onChange={(e) => setCustomPeriod(e.target.value)}
                placeholder="یا دوره دلخواه (مثلاً 1405-01)"
                className="font-mono text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 w-48 placeholder:font-sans placeholder:text-slate-400"
              />
            </div>

            <button
              type="button"
              onClick={handleSaveAllRows}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              ذخیره همه ردیف‌ها
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">شاخص</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">هدف</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">
                    مقدار واقعی ({effectivePeriod})
                  </th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">
                    یادداشت کوتاه
                  </th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">وضعیت</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredKpis.map((kpi) => {
                  const draftVal = draftValues[kpi.id] ?? '';
                  const parsedNum =
                    draftVal.trim() !== '' && !Number.isNaN(Number(draftVal))
                      ? Number(draftVal)
                      : null;
                  const st = evaluateKpiValue(kpi, parsedNum);
                  const isFlashed = Boolean(savedFlash[kpi.id]);

                  return (
                    <tr key={kpi.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 min-w-[220px]">
                        <div className="font-semibold text-slate-900">
                          <span className="font-mono text-teal-700 ml-1.5">
                            {kpi.code}
                          </span>
                          {kpi.name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {kpi.owner} · {kpi.frequency}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {kpi.direction === 'higher' ? '≥' : '≤'} {kpi.target}{' '}
                        <span className="text-slate-400">{kpi.unit}</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="any"
                            value={draftVal}
                            onChange={(e) =>
                              setDraftValues((prev) => ({
                                ...prev,
                                [kpi.id]: e.target.value,
                              }))
                            }
                            onBlur={() => handleSaveRow(kpi.id)}
                            placeholder="مثلاً 0"
                            className="w-28 font-mono tabular-nums text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                          />
                          <span className="text-slate-400">{kpi.unit}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 min-w-[180px]">
                        <input
                          type="text"
                          value={draftNotes[kpi.id] ?? ''}
                          onChange={(e) =>
                            setDraftNotes((prev) => ({
                              ...prev,
                              [kpi.id]: e.target.value,
                            }))
                          }
                          onBlur={() => handleSaveRow(kpi.id)}
                          placeholder="علت انحراف یا توضیح..."
                          className="w-full text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                        />
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 font-medium ${st.textClass}`}>
                          <span className={`w-2 h-2 rounded-full ${st.dotClass}`} />
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSaveRow(kpi.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            isFlashed
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 hover:bg-teal-50 hover:text-teal-800 text-slate-700'
                          }`}
                        >
                          {isFlashed ? 'ذخیره شد' : 'ذخیره'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Trend & Comparison Chart */}
      {activeTab === 'trend' && activeTrendKpi && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <label className="block text-[11px] text-slate-500">
                  انتخاب شاخص برای تحلیل روند
                </label>
                <select
                  value={activeTrendKpi.id}
                  onChange={(e) => setTrendKpiId(e.target.value)}
                  className="text-sm font-semibold bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 min-w-[260px]"
                >
                  {kpis.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.code} — {k.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center bg-slate-100 rounded-lg p-0.5 text-xs">
                  {(
                    [
                      { id: 'bar', label: 'میله‌ای' },
                      { id: 'line', label: 'خطی' },
                      { id: 'area', label: 'ناحیه‌ای' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setChartMode(m.id)}
                      className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                        chartMode === m.id
                          ? 'bg-white text-teal-800 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showMovingAvg}
                    onChange={(e) => setShowMovingAvg(e.target.checked)}
                    className="accent-teal-700 w-3.5 h-3.5"
                  />
                  خط میانگین متحرک
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <div>
                هدف:{' '}
                <span className="font-mono font-bold text-teal-700 tabular-nums">
                  {activeTrendKpi.direction === 'higher' ? '≥' : '≤'}{' '}
                  {activeTrendKpi.target} {activeTrendKpi.unit}
                </span>
              </div>
              {activeTrendKpi.warningThreshold !== undefined && (
                <>
                  <span className="text-slate-300">·</span>
                  <div>
                    آستانه هشدار:{' '}
                    <span className="font-mono font-semibold text-amber-700 tabular-nums">
                      {activeTrendKpi.warningThreshold} {activeTrendKpi.unit}
                    </span>
                  </div>
                </>
              )}
              <span className="text-slate-300">·</span>
              <div>دوره پایش: {activeTrendKpi.frequency}</div>
              <span className="text-slate-300">·</span>
              <div>مسئول: {activeTrendKpi.owner}</div>
              {processById.get(activeTrendKpi.processId) && (
                <>
                  <span className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={() => onOpenProcess(activeTrendKpi.processId)}
                    className="text-teal-700 hover:underline cursor-pointer"
                  >
                    مشاهده فرآیند ({processById.get(activeTrendKpi.processId)?.code})
                  </button>
                </>
              )}
            </div>

            {activeTrendKpi.formula && (
              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-3.5 py-2.5">
                <span className="font-semibold text-slate-800 ml-1">فرمول محاسبه:</span>
                {activeTrendKpi.formula}
              </div>
            )}

            {/* Real Statistical Summary Strip */}
            {trendStats && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-500">آخرین مقدار</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {trendStats.latest} {activeTrendKpi.unit}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-500">تغییر نسبت به دوره قبل</div>
                  <div
                    className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${
                      trendStats.isImproving === true
                        ? 'text-emerald-700'
                        : trendStats.isImproving === false
                        ? 'text-red-700'
                        : 'text-slate-700'
                    }`}
                  >
                    {trendStats.delta === null
                      ? '—'
                      : trendStats.delta === 0
                      ? 'بدون تغییر'
                      : `${trendStats.delta > 0 ? '+' : ''}${trendStats.delta} (${
                          trendStats.isImproving ? 'بهبود' : 'افت'
                        })`}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-500">میانگین دوره‌ها</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {trendStats.avg} {activeTrendKpi.unit}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-500">بهترین / بدترین</div>
                  <div className="text-xs font-bold font-mono tabular-nums text-slate-900 mt-1">
                    <span className="text-emerald-700">{trendStats.best}</span>
                    <span className="text-slate-300 mx-1">/</span>
                    <span className="text-red-700">{trendStats.worst}</span>
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 col-span-2 sm:col-span-1">
                  <div className="text-[11px] text-slate-500">نرخ تحقق هدف</div>
                  <div className="text-base font-bold font-mono tabular-nums text-teal-700 mt-0.5">
                    {trendStats.attainmentPct}%
                    <span className="text-[11px] font-normal text-slate-500 mr-1">
                      ({trendStats.metCount}/{trendStats.total})
                    </span>
                  </div>
                </div>
              </div>
            )}

            {trendChartData.length === 0 ? (
              <div className="border border-dashed border-slate-300 rounded-xl p-10 text-center space-y-3">
                <p className="text-sm font-medium text-slate-700">
                  هنوز هیچ مقداری برای «{activeTrendKpi.name}» ثبت نشده است.
                </p>
                <p className="text-xs text-slate-500">
                  برای رسم نمودار واقعی روند و مقایسه با خط هدف، داده‌های ماهانه را وارد کنید.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('entry')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                >
                  رفتن به جدول ثبت ماهانه
                </button>
              </div>
            ) : (
              <div className="h-[340px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={trendChartData}
                    margin={{ top: 18, right: 24, left: 8, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="period"
                      tick={{ fill: '#475569', fontSize: 12 }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#475569', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={({ active, payload, label }) => {
                        if (!active || !payload || !payload.length) return null;
                        const row = payload[0].payload as {
                          period: string;
                          value: number;
                          movingAvg: number;
                          note: string;
                        };
                        const st = evaluateKpiValue(activeTrendKpi, row.value);
                        return (
                          <div
                            dir="rtl"
                            className="bg-white border border-slate-200 rounded-lg shadow-md px-3 py-2 text-xs space-y-1"
                          >
                            <div className="font-mono font-bold text-slate-900">
                              دوره {label}
                            </div>
                            <div className="font-mono tabular-nums text-slate-800">
                              مقدار واقعی: {row.value} {activeTrendKpi.unit}
                            </div>
                            {showMovingAvg && trendChartData.length >= 2 && (
                              <div className="font-mono tabular-nums text-slate-500">
                                میانگین متحرک: {row.movingAvg} {activeTrendKpi.unit}
                              </div>
                            )}
                            <div className={`font-medium ${st.textClass}`}>{st.label}</div>
                            {row.note && (
                              <div className="text-slate-500 pt-1 border-t border-slate-100">
                                {row.note}
                              </div>
                            )}
                          </div>
                        );
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                      formatter={(value) =>
                        value === 'value' ? 'مقدار واقعی' : 'میانگین متحرک (۳ دوره)'
                      }
                    />
                    <ReferenceLine
                      y={activeTrendKpi.target}
                      stroke="#0F766E"
                      strokeDasharray="5 4"
                      strokeWidth={2}
                      label={{
                        value: `هدف ${activeTrendKpi.target}`,
                        position: 'insideTopRight',
                        fill: '#0F766E',
                        fontSize: 11,
                      }}
                    />
                    {activeTrendKpi.warningThreshold !== undefined && (
                      <ReferenceLine
                        y={activeTrendKpi.warningThreshold}
                        stroke="#D97706"
                        strokeDasharray="3 3"
                        strokeWidth={1.5}
                        label={{
                          value: `هشدار ${activeTrendKpi.warningThreshold}`,
                          position: 'insideBottomRight',
                          fill: '#B45309',
                          fontSize: 11,
                        }}
                      />
                    )}
                    {chartMode === 'bar' && (
                      <Bar
                        dataKey="value"
                        name="value"
                        fill="#0F766E"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={48}
                      />
                    )}
                    {chartMode === 'line' && (
                      <Line
                        type="monotone"
                        dataKey="value"
                        name="value"
                        stroke="#0F766E"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#0F766E', strokeWidth: 2, stroke: '#fff' }}
                        activeDot={{ r: 6 }}
                      />
                    )}
                    {chartMode === 'area' && (
                      <Area
                        type="monotone"
                        dataKey="value"
                        name="value"
                        stroke="#0F766E"
                        fill="#CCFBF1"
                        strokeWidth={2.5}
                      />
                    )}
                    {showMovingAvg && trendChartData.length >= 2 && (
                      <Line
                        type="monotone"
                        dataKey="movingAvg"
                        name="movingAvg"
                        stroke="#475569"
                        strokeDasharray="4 4"
                        strokeWidth={2}
                        dot={false}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Multi-KPI Periodic Status Breakdown Chart */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                تحلیل وضعیت دوره‌ای کل شاخص‌ها (مقایسه انطباق در هر دوره)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                تعداد شاخص‌های منطبق با هدف، نیازمند توجه و خارج از هدف در هر دوره ثبت‌شده
              </p>
            </div>

            {periodicBreakdownData.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                پس از ثبت اولین داده‌های ماهانه، نمودار تجمیعی وضعیت انطباق شاخص‌ها به‌طور خودکار اینجا رسم می‌شود.
              </div>
            ) : (
              <div className="h-[260px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={periodicBreakdownData}
                    margin={{ top: 12, right: 20, left: 4, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="period"
                      tick={{ fill: '#475569', fontSize: 12 }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#475569', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={({ active, payload, label }) => {
                        if (!active || !payload || !payload.length) return null;
                        const row = payload[0].payload as {
                          onTarget: number;
                          warning: number;
                          offTarget: number;
                        };
                        return (
                          <div
                            dir="rtl"
                            className="bg-white border border-slate-200 rounded-lg shadow-md px-3 py-2 text-xs space-y-1"
                          >
                            <div className="font-mono font-bold text-slate-900">
                              دوره {label}
                            </div>
                            <div className="text-emerald-700 font-medium">
                              منطبق با هدف: {row.onTarget}
                            </div>
                            <div className="text-amber-700 font-medium">
                              نیازمند توجه: {row.warning}
                            </div>
                            <div className="text-red-700 font-medium">
                              خارج از هدف: {row.offTarget}
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '12px' }}
                      formatter={(val) =>
                        val === 'onTarget'
                          ? 'منطبق با هدف'
                          : val === 'warning'
                          ? 'نیازمند توجه'
                          : 'خارج از هدف'
                      }
                    />
                    <Bar dataKey="onTarget" stackId="s" fill="#059669" maxBarSize={44} />
                    <Bar dataKey="warning" stackId="s" fill="#D97706" maxBarSize={44} />
                    <Bar
                      dataKey="offTarget"
                      stackId="s"
                      fill="#DC2626"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={44}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* History Table for Selected KPI */}
          {trendChartData.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 text-xs font-bold text-slate-900">
                سوابق ثبت‌شده ({trendChartData.length} دوره)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">دوره</th>
                      <th className="py-2.5 px-4 font-semibold">مقدار</th>
                      <th className="py-2.5 px-4 font-semibold">وضعیت</th>
                      <th className="py-2.5 px-4 font-semibold">یادداشت</th>
                      <th className="py-2.5 px-4 font-semibold">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...trendChartData].reverse().map((row) => {
                      const st = evaluateKpiValue(activeTrendKpi, row.value);
                      return (
                        <tr key={row.period}>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800">
                            {row.period}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums font-semibold text-slate-900">
                            {row.value} {activeTrendKpi.unit}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className={`inline-flex items-center gap-1.5 font-medium ${st.textClass}`}>
                              <span className={`w-2 h-2 rounded-full ${st.dotClass}`} />
                              {st.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{row.note || '—'}</td>
                          <td className="py-2.5 px-4">
                            <button
                              type="button"
                              onClick={() =>
                                onSaveKpiEntry(activeTrendKpi.id, row.period, null)
                              }
                              className="text-slate-400 hover:text-red-700 cursor-pointer"
                              title="حذف این دوره"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit KPI Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setShowModal(false)}
          />
          <form
            onSubmit={handleSubmitModal}
            className="relative z-10 w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingKpiId ? 'ویرایش شاخص کیفیت' : 'تعریف شاخص کیفیت جدید (KPI)'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  کد شاخص *
                </label>
                <input
                  type="text"
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  نام شاخص *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="مثلاً نرخ دوباره‌کاری خط مونتاژ"
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                فرآیند مالک
              </label>
              <select
                value={formProcessId}
                onChange={(e) => setFormProcessId(e.target.value)}
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
              >
                {processes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  هدف *
                </label>
                <input
                  type="number"
                  step="any"
                  value={formTarget}
                  onChange={(e) => setFormTarget(e.target.value)}
                  className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  آستانه هشدار
                </label>
                <input
                  type="number"
                  step="any"
                  value={formWarning}
                  onChange={(e) => setFormWarning(e.target.value)}
                  placeholder="اختیاری"
                  className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  واحد
                </label>
                <input
                  type="text"
                  value={formUnit}
                  onChange={(e) => setFormUnit(e.target.value)}
                  placeholder="% یا PPM"
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  جهت مطلوب
                </label>
                <select
                  value={formDirection}
                  onChange={(e) => setFormDirection(e.target.value as KpiDirection)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="higher">بیشتر بهتر (≥)</option>
                  <option value="lower">کمتر بهتر (≤)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  دوره پایش
                </label>
                <select
                  value={formFrequency}
                  onChange={(e) =>
                    setFormFrequency(e.target.value as QmsKpi['frequency'])
                  }
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="روزانه">روزانه</option>
                  <option value="هفتگی">هفتگی</option>
                  <option value="ماهانه">ماهانه</option>
                  <option value="فصلی">فصلی</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  مسئول پایش
                </label>
                <input
                  type="text"
                  value={formOwner}
                  onChange={(e) => setFormOwner(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  مرجع استاندارد
                </label>
                <input
                  type="text"
                  value={formIatfRef}
                  onChange={(e) => setFormIatfRef(e.target.value)}
                  placeholder="IATF 9.1.2.1"
                  className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                فرمول محاسبه
              </label>
              <input
                type="text"
                value={formFormula}
                onChange={(e) => setFormFormula(e.target.value)}
                placeholder="مثال: (تعداد معیوب ÷ کل تولید) × 100"
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                {editingKpiId ? 'ذخیره تغییرات' : 'ایجاد شاخص'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
