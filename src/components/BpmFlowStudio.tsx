import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Edit3,
  GitBranch,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BpmGapDimension,
  BpmGapItem,
  BpmProcessStep,
  BpmStageStatus,
  BpmTransformationItem,
  QmsProcess,
  StrategyStatement,
} from '../types/qms';
import { exportRowsToCsv, generateId } from '../services/qmsStore';

interface BpmFlowStudioProps {
  items: BpmTransformationItem[];
  processes: QmsProcess[];
  strategies: StrategyStatement[];
  projectCountByBpmId: Map<string, number>;
  onUpdateItems: (next: BpmTransformationItem[]) => void;
  onOpenAddModal: () => void;
  onOpenEditModal: (bpm: BpmTransformationItem) => void;
  onSendBottleneckToSwot: (bpm: BpmTransformationItem, bottleneck: string) => void;
  onCreateProjectFromBpm: (bpm: BpmTransformationItem) => void;
  onPromoteToBeToAsIs: (bpm: BpmTransformationItem) => void;
  onOpenProcess: (processId: string) => void;
}

const BPM_STAGES: BpmStageStatus[] = [
  'تحلیل AS-IS',
  'طراحی TO-BE',
  'در حال انتقال (اجرا)',
  'پیاده‌سازی‌شده (TO-BE جدید)',
];

const GAP_DIMENSIONS: BpmGapDimension[] = [
  'فرآیند و جریان کار',
  'فناوری و تجهیزات',
  'مستندات و ردیابی',
  'منابع انسانی و صلاحیت',
  'شاخص و کنترل (KPI)',
];

function computeFlowStats(steps: BpmProcessStep[]) {
  let processMin = 0;
  let waitMin = 0;
  let vaMin = 0;
  let bottlenecks = 0;
  for (const s of steps) {
    const d = Math.max(0, Number(s.durationMin) || 0);
    const w = Math.max(0, Number(s.waitMin) || 0);
    processMin += d;
    waitMin += w;
    if (s.isValueAdded) vaMin += d;
    if (s.isBottleneck) bottlenecks += 1;
  }
  const leadMin = processMin + waitMin;
  const vaPct = leadMin > 0 ? Math.round((vaMin / leadMin) * 100) : 0;
  return { count: steps.length, processMin, waitMin, leadMin, vaMin, vaPct, bottlenecks };
}

export function BpmFlowStudio({
  items,
  processes,
  strategies,
  projectCountByBpmId,
  onUpdateItems,
  onOpenAddModal,
  onOpenEditModal,
  onSendBottleneckToSwot,
  onCreateProjectFromBpm,
  onPromoteToBeToAsIs,
  onOpenProcess,
}: BpmFlowStudioProps) {
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?.id || null);
  const [studioTab, setStudioTab] = useState<'flow' | 'gap' | 'overview'>('flow');
  const [confirmDeleteBpmId, setConfirmDeleteBpmId] = useState<string | null>(null);

  // Step Modal
  const [stepModalSide, setStepModalSide] = useState<'asIs' | 'toBe' | null>(null);
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [sTitle, setSTitle] = useState('');
  const [sRole, setSRole] = useState('');
  const [sDuration, setSDuration] = useState('15');
  const [sWait, setSWait] = useState('10');
  const [sVa, setSVa] = useState(true);
  const [sBottleneck, setSBottleneck] = useState(false);
  const [sImproved, setSImproved] = useState(false);
  const [sDoc, setSDoc] = useState('');
  const [sControl, setSControl] = useState('');
  const [sIssue, setSIssue] = useState('');

  // Gap Modal
  const [showGapModal, setShowGapModal] = useState(false);
  const [editingGapId, setEditingGapId] = useState<string | null>(null);
  const [gDim, setGDim] = useState<BpmGapDimension>('فرآیند و جریان کار');
  const [gAsIs, setGAsIs] = useState('');
  const [gToBe, setGToBe] = useState('');
  const [gSeverity, setGSeverity] = useState<BpmGapItem['severity']>('بالا');
  const [gRoot, setGRoot] = useState('');
  const [gAction, setGAction] = useState('');
  const [gOwner, setGOwner] = useState('وحید مهرپور');
  const [gDate, setGDate] = useState('2026-06-30');
  const [gStatus, setGStatus] = useState<BpmGapItem['status']>('باز');

  const activeBpm = useMemo(
    () => items.find((i) => i.id === selectedId) || items[0] || null,
    [items, selectedId],
  );

  const asIsSteps = activeBpm?.asIsSteps || [];
  const toBeSteps = activeBpm?.toBeSteps || [];
  const gapItems = activeBpm?.gapItems || [];

  const asIsStats = useMemo(() => computeFlowStats(asIsSteps), [asIsSteps]);
  const toBeStats = useMemo(() => computeFlowStats(toBeSteps), [toBeSteps]);

  const leadReductionPct =
    asIsStats.leadMin > 0 && toBeStats.leadMin > 0
      ? Math.round(((asIsStats.leadMin - toBeStats.leadMin) / asIsStats.leadMin) * 100)
      : null;

  const updateBpm = (bpmId: string, updater: (b: BpmTransformationItem) => BpmTransformationItem) => {
    onUpdateItems(items.map((b) => (b.id === bpmId ? updater(b) : b)));
  };

  // Import AS-IS steps from QmsProcess.sipoc.steps
  const handleImportFromSipoc = (bpm: BpmTransformationItem) => {
    const proc = processes.find((p) => p.id === bpm.processId);
    const sipocSteps = proc?.sipoc?.steps || [];
    if (sipocSteps.length === 0) return;
    const mapped: BpmProcessStep[] = sipocSteps.map((s, idx) => ({
      id: generateId('bstp'),
      order: idx + 1,
      title: s.title,
      role: s.owner || proc?.owner || 'صاحب فرآیند',
      durationMin: 15,
      waitMin: 15,
      isValueAdded: true,
      controlPoint: s.controlPoint || undefined,
      systemOrDoc: s.record || undefined,
    }));
    updateBpm(bpm.id, (b) => ({
      ...b,
      asIsSteps: mapped,
    }));
  };

  const openAddStep = (side: 'asIs' | 'toBe') => {
    setStepModalSide(side);
    setEditingStepId(null);
    setSTitle('');
    setSRole(activeBpm?.owner || 'صاحب فرآیند');
    setSDuration('15');
    setSWait(side === 'asIs' ? '20' : '5');
    setSVa(true);
    setSBottleneck(false);
    setSImproved(side === 'toBe');
    setSDoc('');
    setSControl('');
    setSIssue('');
  };

  const openEditStep = (side: 'asIs' | 'toBe', st: BpmProcessStep) => {
    setStepModalSide(side);
    setEditingStepId(st.id);
    setSTitle(st.title);
    setSRole(st.role);
    setSDuration(String(st.durationMin));
    setSWait(String(st.waitMin));
    setSVa(st.isValueAdded);
    setSBottleneck(Boolean(st.isBottleneck));
    setSImproved(Boolean(st.isImproved));
    setSDoc(st.systemOrDoc || '');
    setSControl(st.controlPoint || '');
    setSIssue(st.issueNote || '');
  };

  const handleSaveStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBpm || !stepModalSide || !sTitle.trim()) return;
    const key = stepModalSide === 'asIs' ? 'asIsSteps' : 'toBeSteps';
    const current = activeBpm[key] || [];
    const nextStep: BpmProcessStep = {
      id: editingStepId || generateId('bstp'),
      order: editingStepId
        ? current.find((c) => c.id === editingStepId)?.order || current.length + 1
        : current.length + 1,
      title: sTitle.trim(),
      role: sRole.trim() || activeBpm.owner,
      durationMin: Math.max(0, Number(sDuration) || 0),
      waitMin: Math.max(0, Number(sWait) || 0),
      isValueAdded: sVa,
      isBottleneck: sBottleneck,
      isImproved: sImproved,
      systemOrDoc: sDoc.trim() || undefined,
      controlPoint: sControl.trim() || undefined,
      issueNote: sIssue.trim() || undefined,
    };
    const nextList = editingStepId
      ? current.map((c) => (c.id === editingStepId ? nextStep : c))
      : [...current, nextStep];
    updateBpm(activeBpm.id, (b) => ({
      ...b,
      [key]: nextList.map((s, idx) => ({ ...s, order: idx + 1 })),
    }));
    setStepModalSide(null);
  };

  const handleDeleteStep = (side: 'asIs' | 'toBe', stepId: string) => {
    if (!activeBpm) return;
    const key = side === 'asIs' ? 'asIsSteps' : 'toBeSteps';
    const nextList = (activeBpm[key] || [])
      .filter((s) => s.id !== stepId)
      .map((s, idx) => ({ ...s, order: idx + 1 }));
    updateBpm(activeBpm.id, (b) => ({ ...b, [key]: nextList }));
  };

  const openAddGap = () => {
    setEditingGapId(null);
    setGDim('فرآیند و جریان کار');
    setGAsIs('');
    setGToBe('');
    setGSeverity('بالا');
    setGRoot('');
    setGAction('');
    setGOwner(activeBpm?.owner || 'وحید مهرپور');
    setGDate('2026-06-30');
    setGStatus('باز');
    setShowGapModal(true);
  };

  const openEditGap = (g: BpmGapItem) => {
    setEditingGapId(g.id);
    setGDim(g.dimension);
    setGAsIs(g.asIsState);
    setGToBe(g.toBeState);
    setGSeverity(g.severity);
    setGRoot(g.rootCause);
    setGAction(g.actionPlan);
    setGOwner(g.owner);
    setGDate(g.targetDate);
    setGStatus(g.status);
    setShowGapModal(true);
  };

  const handleSaveGap = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBpm || !gAsIs.trim() || !gToBe.trim()) return;
    const current = activeBpm.gapItems || [];
    const nextGap: BpmGapItem = {
      id: editingGapId || generateId('gap'),
      dimension: gDim,
      asIsState: gAsIs.trim(),
      toBeState: gToBe.trim(),
      severity: gSeverity,
      rootCause: gRoot.trim(),
      actionPlan: gAction.trim(),
      owner: gOwner.trim() || 'وحید مهرپور',
      targetDate: gDate,
      status: gStatus,
    };
    const nextList = editingGapId
      ? current.map((c) => (c.id === editingGapId ? nextGap : c))
      : [...current, nextGap];
    updateBpm(activeBpm.id, (b) => ({ ...b, gapItems: nextList }));
    setShowGapModal(false);
  };

  const handleDeleteGap = (gapId: string) => {
    if (!activeBpm) return;
    updateBpm(activeBpm.id, (b) => ({
      ...b,
      gapItems: (b.gapItems || []).filter((g) => g.id !== gapId),
    }));
  };

  const handleExportGapCsv = (bpm: BpmTransformationItem) => {
    const headers = ['بُعد', 'وضعیت موجود (AS-IS)', 'وضعیت مطلوب (TO-BE)', 'شدت فاصله', 'علت ریشه‌ای', 'اقدام اصلاحی / پروژه', 'مسئول', 'سررسید', 'وضعیت'];
    const rows = (bpm.gapItems || []).map((g) => [
      g.dimension,
      g.asIsState,
      g.toBeState,
      g.severity,
      g.rootCause,
      g.actionPlan,
      g.owner,
      g.targetDate,
      g.status,
    ]);
    exportRowsToCsv(`BPM-Gap-${bpm.code}.csv`, headers, rows);
  };

  const renderFlowLane = (
    side: 'asIs' | 'toBe',
    title: string,
    steps: BpmProcessStep[],
    stats: ReturnType<typeof computeFlowStats>,
  ) => {
    const isAsIs = side === 'asIs';
    const procHasSipoc =
      isAsIs &&
      activeBpm &&
      (processes.find((p) => p.id === activeBpm.processId)?.sipoc?.steps?.length || 0) > 0;

    return (
      <section
        className={`border rounded-xl p-4 space-y-4 ${
          isAsIs ? 'bg-slate-50/80 border-slate-200' : 'bg-teal-50/30 border-teal-200/80'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className={`text-sm font-bold ${isAsIs ? 'text-slate-900' : 'text-teal-900'}`}>
              {title}
            </h4>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-600 mt-0.5">
              <span>{stats.count} گام</span>
              <span>زمان اجرا: {stats.processMin}′</span>
              <span>زمان انتظار: {stats.waitMin}′</span>
              <span className="font-bold text-slate-900">کل (Lead): {stats.leadMin}′</span>
              <span className={stats.vaPct >= 40 ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                VA: {stats.vaPct}%
              </span>
              {stats.bottlenecks > 0 && (
                <span className="text-red-700 font-bold">{stats.bottlenecks} گلوگاه</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 print:hidden">
            {procHasSipoc && activeBpm && (
              <button
                type="button"
                onClick={() => handleImportFromSipoc(activeBpm)}
                className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                بارگذاری از SIPOC
              </button>
            )}
            <button
              type="button"
              onClick={() => openAddStep(side)}
              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              افزودن گام
            </button>
          </div>
        </div>

        {/* Visual RTL Node-and-Arrow Flowchart */}
        {steps.length === 0 ? (
          <div className="bg-white/70 border border-dashed border-slate-300 rounded-xl p-6 text-center text-xs text-slate-500">
            هنوز گامی برای نقشه فرآیند {isAsIs ? 'AS-IS' : 'TO-BE'} ثبت نشده است.
          </div>
        ) : (
          <div className="space-y-2.5">
            {steps.map((st, idx) => (
              <div key={st.id} className="space-y-2">
                <div
                  className={`bg-white border rounded-xl p-3 transition-all ${
                    st.isBottleneck
                      ? 'border-red-300 ring-1 ring-red-100'
                      : st.isImproved && !isAsIs
                      ? 'border-teal-300'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-full text-[11px] font-mono font-bold flex items-center justify-center shrink-0 ${
                          st.isBottleneck
                            ? 'bg-red-600 text-white'
                            : isAsIs
                            ? 'bg-slate-700 text-white'
                            : 'bg-teal-700 text-white'
                        }`}
                      >
                        {st.order}
                      </span>
                      <div className="min-w-0 space-y-1">
                        <div className="text-xs font-bold text-slate-900 leading-snug">
                          {st.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-500">
                          <span>نقش: {st.role}</span>
                          <span className="font-mono tabular-nums">
                            اجرا: {st.durationMin}′ · انتظار: {st.waitMin}′
                          </span>
                          <span
                            className={
                              st.isValueAdded ? 'text-emerald-700 font-semibold' : 'text-slate-400'
                            }
                          >
                            {st.isValueAdded ? 'ارزش‌آفرین (VA)' : 'غیرارزش‌آفرین (NVA)'}
                          </span>
                          {st.isBottleneck && (
                            <span className="text-red-700 font-bold">گلوگاه</span>
                          )}
                          {st.isImproved && !isAsIs && (
                            <span className="text-teal-700 font-semibold">بهینه‌شده</span>
                          )}
                        </div>
                        {(st.systemOrDoc || st.controlPoint) && (
                          <div className="text-[10px] font-mono text-teal-800/90">
                            {st.systemOrDoc ? `مدرک/سیستم: ${st.systemOrDoc}` : ''}
                            {st.systemOrDoc && st.controlPoint ? ' · ' : ''}
                            {st.controlPoint ? `کنترل: ${st.controlPoint}` : ''}
                          </div>
                        )}
                        {st.issueNote && (
                          <div className="text-[10px] text-red-700 bg-red-50/70 rounded px-2 py-1 mt-1 flex items-center justify-between gap-2">
                            <span>⚠ {st.issueNote}</span>
                            {isAsIs && activeBpm && (
                              <button
                                type="button"
                                onClick={() => onSendBottleneckToSwot(activeBpm, st.issueNote!)}
                                className="text-[10px] font-bold text-teal-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer print:hidden"
                              >
                                + ضعف SWOT
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0 print:hidden">
                      <button
                        type="button"
                        onClick={() => openEditStep(side, st)}
                        className="p-1 text-slate-400 hover:text-slate-800 rounded cursor-pointer"
                        title="ویرایش گام"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStep(side, st.id)}
                        className="p-1 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                        title="حذف گام"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {idx < steps.length - 1 && (
                  <div className="flex justify-center">
                    <span className="text-[10px] text-slate-400 font-mono">↓</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-teal-700" />
            استودیوی تفصیلی BPM: نقشه فرآیند AS-IS / TO-BE و ماتریس تحلیل فاصله (Gap Analysis)
          </h3>
          <p className="text-xs text-slate-500">
            مدل‌سازی گام‌به‌گام زمان چرخه، گلوگاه‌ها، درصد ارزش‌آفرینی (VA%) و تبدیل مستقیم شکاف‌ها به پروژه‌های MSP.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddModal}
          className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer print:hidden"
        >
          <Plus className="w-4 h-4" />
          ثبت تحول فرآیند جدید
        </button>
      </div>

      {/* Selector Strip */}
      {items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {items.map((b) => {
            const active = activeBpm?.id === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedId(b.id)}
                className={`px-3.5 py-2 rounded-xl border text-right text-xs transition-all cursor-pointer ${
                  active
                    ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-teal-400'
                }`}
              >
                <span className={`font-mono font-bold ml-1.5 ${active ? 'text-teal-100' : 'text-teal-700'}`}>
                  {b.code}
                </span>
                <span className="font-semibold">{b.processCode}</span>
                <span className={`mr-1.5 text-[11px] ${active ? 'text-teal-50/90' : 'text-slate-500'}`}>
                  {b.processName}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {!activeBpm ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-sm text-slate-500">
          هنوز مدلی برای تحلیل AS-IS / TO-BE ثبت نشده است.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Active BPM Header + Delta Summary */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono font-bold text-teal-700">{activeBpm.code}</span>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => onOpenProcess(activeBpm.processId)}
                  className="font-bold text-slate-900 hover:text-teal-700 cursor-pointer"
                >
                  {activeBpm.processCode} — {activeBpm.processName}
                </button>
                <span className="text-slate-300">·</span>
                <span className="font-mono text-slate-500">چرخه #{activeBpm.cycleNumber}</span>
                {activeBpm.linkedStrategyId && (
                  <span className="font-mono text-teal-700">
                    استراتژی: {strategies.find((s) => s.id === activeBpm.linkedStrategyId)?.code}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <select
                  value={activeBpm.status}
                  onChange={(e) =>
                    updateBpm(activeBpm.id, (b) => ({
                      ...b,
                      status: e.target.value as BpmStageStatus,
                    }))
                  }
                  className="text-xs font-semibold bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800"
                >
                  {BPM_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onCreateProjectFromBpm(activeBpm)}
                  className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg cursor-pointer"
                >
                  + پروژه MSP ({projectCountByBpmId.get(activeBpm.id) || 0})
                </button>
                {activeBpm.status === 'پیاده‌سازی‌شده (TO-BE جدید)' && (
                  <button
                    type="button"
                    onClick={() => onPromoteToBeToAsIs(activeBpm)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    تبدیل به AS-IS جدید
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenEditModal(activeBpm)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                  title="ویرایش خلاصه تحول"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                {confirmDeleteBpmId === activeBpm.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateItems(items.filter((i) => i.id !== activeBpm.id));
                      setConfirmDeleteBpmId(null);
                    }}
                    className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded cursor-pointer"
                  >
                    حذف قطعی
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteBpmId(activeBpm.id)}
                    className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                    title="حذف تحول BPM"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Lean Comparison Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3.5 py-2.5">
                <div className="text-[11px] text-slate-500">زمان کل (Lead Time) فعلی</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {asIsStats.leadMin}′
                </div>
              </div>
              <div className="bg-teal-50/60 border border-teal-200/80 rounded-lg px-3.5 py-2.5">
                <div className="text-[11px] text-teal-800">زمان کل (Lead Time) مطلوب</div>
                <div className="text-lg font-bold font-mono tabular-nums text-teal-800 mt-0.5">
                  {toBeStats.leadMin}′
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3.5 py-2.5">
                <div className="text-[11px] text-slate-500">بهبود زمان چرخه</div>
                <div
                  className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
                    leadReductionPct !== null && leadReductionPct > 0
                      ? 'text-emerald-700'
                      : 'text-slate-700'
                  }`}
                >
                  {leadReductionPct !== null
                    ? `${leadReductionPct > 0 ? '-' : '+'}${Math.abs(leadReductionPct)}%`
                    : '—'}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3.5 py-2.5">
                <div className="text-[11px] text-slate-500">نرخ ارزش‌آفرینی (VA%)</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {asIsStats.vaPct}% ← <span className="text-teal-700">{toBeStats.vaPct}%</span>
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3.5 py-2.5 col-span-2 lg:col-span-1">
                <div className="text-[11px] text-slate-500">فاصله‌های باز (Gap Matrix)</div>
                <div className="text-lg font-bold font-mono tabular-nums text-amber-700 mt-0.5">
                  {gapItems.filter((g) => g.status !== 'بسته‌شده').length} / {gapItems.length}
                </div>
              </div>
            </div>

            {/* Inner Sub-tabs */}
            <div className="flex flex-wrap items-center gap-1 pt-1 print:hidden">
              {(
                [
                  { id: 'flow', label: 'نقشه جریان فرآیند (AS-IS ↔ TO-BE)' },
                  { id: 'gap', label: `ماتریس تحلیل فاصله (${gapItems.length})` },
                  { id: 'overview', label: 'خلاصه مدیریتی و شاخص هدف' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStudioTab(t.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    studioTab === t.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </section>

          {/* Sub-tab 1: Visual Side-by-Side Flow Map */}
          {studioTab === 'flow' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              {renderFlowLane('asIs', 'نقشه وضعیت موجود (AS-IS)', asIsSteps, asIsStats)}
              {renderFlowLane('toBe', 'نقشه وضعیت مطلوب (TO-BE)', toBeSteps, toBeStats)}
            </div>
          )}

          {/* Sub-tab 2: Structured Gap Analysis Matrix */}
          {studioTab === 'gap' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    ماتریس تفصیلی تحلیل فاصله (Gap Analysis Matrix)
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    مقایسه ساختاریافته وضعیت موجود و مطلوب در ۵ بُعد فرآیند، تجهیزات، مستندات، منابع انسانی و KPI
                  </p>
                </div>
                <div className="flex items-center gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => handleExportGapCsv(activeBpm)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={openAddGap}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    افزودن ردیف تحلیل فاصله
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right min-w-[780px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 px-3 font-medium">بُعد</th>
                      <th className="py-2.5 px-3 font-medium">وضعیت موجود (AS-IS)</th>
                      <th className="py-2.5 px-3 font-medium">وضعیت مطلوب (TO-BE)</th>
                      <th className="py-2.5 px-2 font-medium">شدت</th>
                      <th className="py-2.5 px-3 font-medium">اقدام / ریشه</th>
                      <th className="py-2.5 px-2 font-medium">وضعیت</th>
                      <th className="py-2.5 px-2 font-medium text-center print:hidden">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {gapItems.map((g) => (
                      <tr key={g.id} className="hover:bg-slate-50/60 align-top">
                        <td className="py-3 px-3 font-semibold text-slate-900 whitespace-nowrap">
                          {g.dimension}
                        </td>
                        <td className="py-3 px-3 text-slate-700 leading-relaxed">{g.asIsState}</td>
                        <td className="py-3 px-3 text-teal-900 leading-relaxed font-medium">
                          {g.toBeState}
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap">
                          <span
                            className={`font-bold ${
                              g.severity === 'بحرانی'
                                ? 'text-red-700'
                                : g.severity === 'بالا'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                            }`}
                          >
                            {g.severity}
                          </span>
                        </td>
                        <td className="py-3 px-3 space-y-1 text-slate-600 leading-relaxed">
                          <div className="font-medium text-slate-800">{g.actionPlan}</div>
                          {g.rootCause && (
                            <div className="text-[10px] text-slate-500">ریشه: {g.rootCause}</div>
                          )}
                          <div className="text-[10px] font-mono text-slate-400">
                            {g.owner} · {g.targetDate}
                          </div>
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap font-medium text-slate-700">
                          {g.status}
                        </td>
                        <td className="py-3 px-2 text-center whitespace-nowrap print:hidden">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditGap(g)}
                              className="p-1 text-slate-400 hover:text-slate-800 rounded cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteGap(g.id)}
                              className="p-1 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {gapItems.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          هنوز ردیفی در ماتریس تحلیل فاصله ثبت نشده است.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Sub-tab 3: Executive Overview */}
          {studioTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">خلاصه وضعیت موجود (AS-IS)</span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {activeBpm.asIsMetricValue}
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{activeBpm.asIsSummary}</p>
                {activeBpm.asIsBottlenecks.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-bold text-red-700">گلوگاه‌های کلیدی:</div>
                    {activeBpm.asIsBottlenecks.map((bn, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 text-xs text-slate-700">
                        <span>• {bn}</span>
                        <button
                          type="button"
                          onClick={() => onSendBottleneckToSwot(activeBpm, bn)}
                          className="text-[10px] font-semibold text-teal-700 hover:underline whitespace-nowrap cursor-pointer print:hidden"
                        >
                          + ضعف SWOT
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-2 bg-amber-50/50 border border-amber-200/80 rounded-xl p-4 flex flex-col justify-center items-center text-center gap-2">
                <ArrowLeft className="w-5 h-5 text-teal-700 hidden lg:block" />
                <div className="text-[11px] font-bold text-amber-900">تحلیل شکاف</div>
                <p className="text-[11px] text-amber-950/90 leading-relaxed">
                  {activeBpm.gapSummary}
                </p>
              </div>

              <div className="lg:col-span-5 bg-teal-50/30 border border-teal-200/80 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-teal-900">خلاصه وضعیت مطلوب (TO-BE)</span>
                  <span className="text-[11px] font-mono font-bold text-teal-800">
                    هدف: {activeBpm.toBeTargetMetricValue}
                  </span>
                </div>
                <p className="text-xs text-slate-800 leading-relaxed">{activeBpm.toBeSummary}</p>
                {activeBpm.toBeImprovements.length > 0 && (
                  <ul className="space-y-1 text-xs text-teal-950 pr-4 list-disc pt-2 border-t border-teal-200/60">
                    {activeBpm.toBeImprovements.map((imp, idx) => (
                      <li key={idx}>{imp}</li>
                    ))}
                  </ul>
                )}
                <div className="text-[11px] font-mono text-teal-800 pt-1">
                  مراجع: {activeBpm.toBeProcedureRef}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Process Step Modal */}
      {stepModalSide && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveStep}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingStepId ? 'ویرایش گام' : 'افزودن گام جدید'} — نقشه{' '}
                {stepModalSide === 'asIs' ? 'AS-IS' : 'TO-BE'}
              </h3>
              <button
                type="button"
                onClick={() => setStepModalSide(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">عنوان گام *</label>
                <input
                  type="text"
                  value={sTitle}
                  onChange={(e) => setSTitle(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">نقش / مجری</label>
                <input
                  type="text"
                  value={sRole}
                  onChange={(e) => setSRole(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">مدرک / سیستم مرتبط</label>
                <input
                  type="text"
                  value={sDoc}
                  onChange={(e) => setSDoc(e.target.value)}
                  placeholder="FR-022 · مهفا"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">زمان اجرا (دقیقه)</label>
                <input
                  type="number"
                  min={0}
                  value={sDuration}
                  onChange={(e) => setSDuration(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">زمان انتظار (دقیقه)</label>
                <input
                  type="number"
                  min={0}
                  value={sWait}
                  onChange={(e) => setSWait(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">نقطه کنترل کیفی</label>
                <input
                  type="text"
                  value={sControl}
                  onChange={(e) => setSControl(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">مشکل / یادداشت گلوگاه</label>
                <input
                  type="text"
                  value={sIssue}
                  onChange={(e) => setSIssue(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sVa}
                  onChange={(e) => setSVa(e.target.checked)}
                  className="accent-emerald-600 w-4 h-4"
                />
                <span>ارزش‌آفرین (Value-Added)</span>
              </label>
              {stepModalSide === 'asIs' ? (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sBottleneck}
                    onChange={(e) => setSBottleneck(e.target.checked)}
                    className="accent-red-600 w-4 h-4"
                  />
                  <span>گلوگاه فرآیند (Bottleneck)</span>
                </label>
              ) : (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sImproved}
                    onChange={(e) => setSImproved(e.target.checked)}
                    className="accent-teal-700 w-4 h-4"
                  />
                  <span>گام جدید / بهینه‌شده</span>
                </label>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStepModalSide(null)}
                className="px-4 py-2 text-xs bg-slate-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ذخیره گام
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add/Edit Gap Matrix Row Modal */}
      {showGapModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveGap}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingGapId ? 'ویرایش ردیف تحلیل فاصله' : 'افزودن ردیف تحلیل فاصله (Gap)'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGapModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">بُعد ارزیابی</label>
                <select
                  value={gDim}
                  onChange={(e) => setGDim(e.target.value as BpmGapDimension)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  {GAP_DIMENSIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">شدت فاصله</label>
                <select
                  value={gSeverity}
                  onChange={(e) => setGSeverity(e.target.value as BpmGapItem['severity'])}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="بحرانی">بحرانی</option>
                  <option value="بالا">بالا</option>
                  <option value="متوسط">متوسط</option>
                  <option value="کم">کم</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">وضعیت موجود (AS-IS) *</label>
                <input
                  type="text"
                  value={gAsIs}
                  onChange={(e) => setGAsIs(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">وضعیت مطلوب (TO-BE) *</label>
                <input
                  type="text"
                  value={gToBe}
                  onChange={(e) => setGToBe(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">علت ریشه‌ای</label>
                <input
                  type="text"
                  value={gRoot}
                  onChange={(e) => setGRoot(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">اقدام پیشنهادی / برنامه عملیاتی</label>
                <input
                  type="text"
                  value={gAction}
                  onChange={(e) => setGAction(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">مسئول</label>
                <input
                  type="text"
                  value={gOwner}
                  onChange={(e) => setGOwner(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">سررسید</label>
                  <input
                    type="date"
                    value={gDate}
                    onChange={(e) => setGDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">وضعیت</label>
                  <select
                    value={gStatus}
                    onChange={(e) => setGStatus(e.target.value as BpmGapItem['status'])}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-2"
                  >
                    <option value="باز">باز</option>
                    <option value="در حال اقدام">در حال اقدام</option>
                    <option value="بسته‌شده">بسته‌شده</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowGapModal(false)}
                className="px-4 py-2 text-xs bg-slate-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ذخیره ردیف
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
