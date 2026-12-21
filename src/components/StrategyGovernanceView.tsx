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
  CalendarPlus,
  Check,
  CheckCircle2,
  Compass,
  Download,
  Edit3,
  Plus,
  Printer,
  ShieldCheck,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AnnualObjectiveItem,
  AnnualStrategyPlan,
  BpmStageStatus,
  BpmTransformationItem,
  BscPerspective,
  MacroGoalItem,
  OrgIdentityConfig,
  QmsKpi,
  QmsProcess,
  StrategicProjectItem,
  StrategicWorkspaceData,
  StrategyStatement,
  SwotCategory,
  SwotItem,
  TowsQuadrant,
} from '../types/qms';
import { exportRowsToCsv, generateId } from '../services/qmsStore';
import { computeProjectProgress, MspGanttSection } from './MspGanttSection';
import { BpmFlowStudio } from './BpmFlowStudio';

interface StrategyGovernanceViewProps {
  strategyData: StrategicWorkspaceData;
  processes: QmsProcess[];
  kpis: QmsKpi[];
  onUpdateStrategyData: (next: StrategicWorkspaceData) => void;
  onOpenProcess: (processId: string) => void;
  onOpenKpi: (kpiId?: string) => void;
}

type StrategyTab = 'identity' | 'swot' | 'cascade' | 'bpm' | 'projects';

const BSC_PERSPECTIVES: BscPerspective[] = [
  'مالی',
  'مشتری',
  'فرآیندهای داخلی',
  'یادگیری و رشد',
];

const SWOT_META: Record<
  SwotCategory,
  { title: string; subtitle: string; code: string; dot: string; headingClass: string }
> = {
  S: {
    title: 'نقاط قوت (Strengths)',
    subtitle: 'توانمندی‌های داخلی قابل اتکا',
    code: 'S',
    dot: 'bg-emerald-600',
    headingClass: 'text-emerald-800',
  },
  W: {
    title: 'نقاط ضعف (Weaknesses)',
    subtitle: 'گلوگاه‌های داخلی (ورودی از تحلیل AS-IS)',
    code: 'W',
    dot: 'bg-red-600',
    headingClass: 'text-red-800',
  },
  O: {
    title: 'فرصت‌ها (Opportunities)',
    subtitle: 'ظرفیت‌های بیرونی بازار و صنعت',
    code: 'O',
    dot: 'bg-teal-600',
    headingClass: 'text-teal-800',
  },
  T: {
    title: 'تهدیدها (Threats)',
    subtitle: 'ریسک‌های محیطی، انرژی و رقبا',
    code: 'T',
    dot: 'bg-amber-500',
    headingClass: 'text-amber-800',
  },
};

const TOWS_LABELS: Record<TowsQuadrant, string> = {
  SO: 'تهاجمی (SO · قوت + فرصت)',
  WO: 'بازنگری (WO · رفع ضعف با فرصت)',
  ST: 'رقابتی (ST · قوت در برابر تهدید)',
  WT: 'تدافعی (WT · کاهش ضعف و تهدید)',
};

const BPM_STAGES: BpmStageStatus[] = [
  'تحلیل AS-IS',
  'طراحی TO-BE',
  'در حال انتقال (اجرا)',
  'پیاده‌سازی‌شده (TO-BE جدید)',
];

function computeObjectiveAttainment(obj: AnnualObjectiveItem, kpis: QmsKpi[]): number | null {
  let current = obj.currentValue;
  if (current === null && obj.linkedKpiId) {
    const kpi = kpis.find((k) => k.id === obj.linkedKpiId);
    if (kpi && kpi.entries.length > 0) {
      const sorted = [...kpi.entries].sort((a, b) => a.period.localeCompare(b.period));
      current = sorted[sorted.length - 1].value;
    }
  }
  if (current === null) return null;
  if (obj.direction === 'higher') {
    if (obj.targetValue === obj.baselineValue) return current >= obj.targetValue ? 100 : 0;
    const raw = ((current - obj.baselineValue) / (obj.targetValue - obj.baselineValue)) * 100;
    return Math.round(Math.min(120, Math.max(0, raw)));
  }
  // lower is better
  if (obj.baselineValue === obj.targetValue) return current <= obj.targetValue ? 100 : 0;
  const raw = ((obj.baselineValue - current) / (obj.baselineValue - obj.targetValue)) * 100;
  return Math.round(Math.min(120, Math.max(0, raw)));
}

export function StrategyGovernanceView({
  strategyData,
  processes,
  kpis,
  onUpdateStrategyData,
  onOpenProcess,
  onOpenKpi,
}: StrategyGovernanceViewProps) {
  const [activeTab, setActiveTab] = useState<StrategyTab>('identity');
  const [notice, setNotice] = useState<string | null>(null);

  // Rollover Modal
  const [showRolloverModal, setShowRolloverModal] = useState(false);
  const [nextYearInput, setNextYearInput] = useState('');
  const [carryPendingObjectives, setCarryPendingObjectives] = useState(true);
  const [carryPendingProjects, setCarryPendingProjects] = useState(true);
  const [promoteCompletedBpm, setPromoteCompletedBpm] = useState(true);

  // Identity Edit state
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [idDraft, setIdDraft] = useState<OrgIdentityConfig>(strategyData.identity);
  const [newPolicyText, setNewPolicyText] = useState('');

  // SWOT quick add
  const [swotCat, setSwotCat] = useState<SwotCategory>('S');
  const [swotTitle, setSwotTitle] = useState('');
  const [swotImpact, setSwotImpact] = useState<SwotItem['impact']>('بالا');
  const [swotSource, setSwotSource] = useState('');

  // Strategy add/edit modal
  const [showStrategyModal, setShowStrategyModal] = useState(false);
  const [editingStrategyId, setEditingStrategyId] = useState<string | null>(null);
  const [strTitle, setStrTitle] = useState('');
  const [strDesc, setStrDesc] = useState('');
  const [strQuad, setStrQuad] = useState<TowsQuadrant>('SO');
  const [strPersp, setStrPersp] = useState<BscPerspective>('فرآیندهای داخلی');
  const [strMacroId, setStrMacroId] = useState('');
  const [strOwner, setStrOwner] = useState('وحید مهرپور');

  // Macro Goal add/edit modal
  const [showMacroModal, setShowMacroModal] = useState(false);
  const [editingMacroId, setEditingMacroId] = useState<string | null>(null);
  const [mCode, setMCode] = useState('');
  const [mTitle, setMTitle] = useState('');
  const [mPersp, setMPersp] = useState<BscPerspective>('فرآیندهای داخلی');
  const [mHorizon, setMHorizon] = useState<MacroGoalItem['horizon']>('بلندمدت (۳ تا ۵ ساله)');
  const [mOwner, setMOwner] = useState('وحید مهرپور');
  const [mTargetSummary, setMTargetSummary] = useState('');
  const [mPolicyNos, setMPolicyNos] = useState('');
  const [confirmDeleteMacroId, setConfirmDeleteMacroId] = useState<string | null>(null);

  // Cascade sub-view (overview vs X-Matrix traceability)
  const [cascadeSubView, setCascadeSubView] = useState<'cascade' | 'xmatrix'>('cascade');

  // Objective add/edit modal
  const [showObjModal, setShowObjModal] = useState(false);
  const [editingObjId, setEditingObjId] = useState<string | null>(null);
  const [oTitle, setOTitle] = useState('');
  const [oStrategyId, setOStrategyId] = useState('');
  const [oMacroId, setOMacroId] = useState('');
  const [oPersp, setOPersp] = useState<BscPerspective>('مشتری');
  const [oHorizon, setOHorizon] = useState<AnnualObjectiveItem['horizon']>('کوتاه‌مدت (یک‌ساله)');
  const [oOwner, setOOwner] = useState('وحید مهرپور');
  const [oStart, setOStart] = useState('2026-03-21');
  const [oDue, setODue] = useState('2027-03-20');
  const [oMetricName, setOMetricName] = useState('');
  const [oUnit, setOUnit] = useState('%');
  const [oDirection, setODirection] = useState<'higher' | 'lower'>('higher');
  const [oBaseline, setOBaseline] = useState('0');
  const [oTarget, setOTarget] = useState('100');
  const [oCurrent, setOCurrent] = useState('');
  const [oLinkedKpi, setOLinkedKpi] = useState('');
  const [oStatus, setOStatus] = useState<AnnualObjectiveItem['status']>('در حال اجرا');

  // BPM add/edit modal
  const [showBpmModal, setShowBpmModal] = useState(false);
  const [editingBpmId, setEditingBpmId] = useState<string | null>(null);
  const [bProcessId, setBProcessId] = useState(processes[0]?.id || '');
  const [bStrategyId, setBStrategyId] = useState('');
  const [bAsIsSummary, setBAsIsSummary] = useState('');
  const [bBottlenecks, setBBottlenecks] = useState('');
  const [bWastes, setBWastes] = useState('');
  const [bAsIsMetricLabel, setBAsIsMetricLabel] = useState('');
  const [bAsIsMetricVal, setBAsIsMetricVal] = useState('');
  const [bGapSummary, setBGapSummary] = useState('');
  const [bToBeSummary, setBToBeSummary] = useState('');
  const [bImprovements, setBImprovements] = useState('');
  const [bToBeTargetVal, setBToBeTargetVal] = useState('');
  const [bProcRef, setBProcRef] = useState('');
  const [bOwner, setBOwner] = useState('وحید مهرپور');
  const [bStatus, setBStatus] = useState<BpmStageStatus>('تحلیل AS-IS');

  const activePlan = useMemo(() => {
    return (
      strategyData.plans.find((p) => p.year === strategyData.activeYear) ||
      strategyData.plans[0]
    );
  }, [strategyData]);

  const updateActivePlan = (updater: (plan: AnnualStrategyPlan) => AnnualStrategyPlan) => {
    const nextPlans = strategyData.plans.map((p) =>
      p.year === activePlan.year
        ? { ...updater(p), updatedAt: new Date().toISOString() }
        : p,
    );
    onUpdateStrategyData({ ...strategyData, plans: nextPlans });
  };

  // Summary metrics across active year
  const summary = useMemo(() => {
    const totalObjs = activePlan.objectives.length;
    const achievedObjs = activePlan.objectives.filter((o) => o.status === 'محقق‌شده').length;
    const totalBpm = activePlan.bpmTransformations.length;
    const implementedBpm = activePlan.bpmTransformations.filter(
      (b) => b.status === 'پیاده‌سازی‌شده (TO-BE جدید)',
    ).length;
    const totalProjects = activePlan.projects.length;
    const avgProjectPct =
      totalProjects > 0
        ? Math.round(
            activePlan.projects.reduce((acc, p) => acc + computeProjectProgress(p), 0) /
              totalProjects,
          )
        : 0;
    return {
      totalObjs,
      achievedObjs,
      totalBpm,
      implementedBpm,
      totalProjects,
      avgProjectPct,
    };
  }, [activePlan]);

  const projectCountByBpmId = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of activePlan.projects) {
      if (p.bpmId) {
        map.set(p.bpmId, (map.get(p.bpmId) || 0) + 1);
      }
    }
    return map;
  }, [activePlan.projects]);

  // BSC Chart Data
  const bscChartData = useMemo(() => {
    return BSC_PERSPECTIVES.map((persp) => {
      const objs = activePlan.objectives.filter((o) => o.perspective === persp);
      const scored = objs
        .map((o) => computeObjectiveAttainment(o, kpis))
        .filter((v): v is number => v !== null);
      const avgAttainment =
        scored.length > 0 ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : 0;
      return {
        perspective: persp,
        count: objs.length,
        avgAttainment,
      };
    });
  }, [activePlan.objectives, kpis]);

  // Year Rollover (Hansei)
  const openRollover = () => {
    const numericYear = Number(activePlan.year);
    const suggested = Number.isNaN(numericYear) ? '1406' : String(numericYear + 1);
    setNextYearInput(suggested);
    setCarryPendingObjectives(true);
    setCarryPendingProjects(true);
    setPromoteCompletedBpm(true);
    setShowRolloverModal(true);
  };

  const handleCreateNextYear = (e: React.FormEvent) => {
    e.preventDefault();
    const y = nextYearInput.trim();
    if (!y) return;
    if (strategyData.plans.some((p) => p.year === y)) {
      onUpdateStrategyData({ ...strategyData, activeYear: y });
      setShowRolloverModal(false);
      setNotice(`طرح تجاری سال ${y} قبلاً وجود داشت و اکنون فعال شد.`);
      return;
    }

    const carriedObjectives = carryPendingObjectives
      ? activePlan.objectives
          .filter((o) => o.status !== 'محقق‌شده')
          .map((o) => ({
            ...o,
            id: generateId('obj'),
            code: o.code.replace(activePlan.year, y),
            status: 'برنامه‌ریزی‌شده' as const,
            notes: `منتقل‌شده از سال ${activePlan.year}${o.notes ? ` · ${o.notes}` : ''}`,
          }))
      : [];

    const carriedProjects = carryPendingProjects
      ? activePlan.projects
          .filter((p) => p.status !== 'تکمیل‌شده')
          .map((p) => ({
            ...p,
            id: generateId('prj'),
            code: p.code.replace(activePlan.year, y),
            status: 'در حال اجرا' as const,
            wbsTasks: p.wbsTasks.map((t) => ({ ...t, id: generateId('wbs') })),
          }))
      : [];

    // Continuous improvement cycle: Implemented TO-BE automatically becomes new AS-IS!
    const nextBpm: BpmTransformationItem[] = activePlan.bpmTransformations.map((b) => {
      if (promoteCompletedBpm && b.status === 'پیاده‌سازی‌شده (TO-BE جدید)') {
        return {
          ...b,
          id: generateId('bpm'),
          cycleNumber: b.cycleNumber + 1,
          asIsSummary: b.toBeSummary,
          asIsBottlenecks: [],
          asIsWastes: [],
          asIsMetricValue: b.toBeTargetMetricValue,
          gapSummary: `چرخه بهبود ${b.cycleNumber + 1} — وضعیت TO-BE سال ${activePlan.year} به AS-IS جدید تبدیل شد.`,
          toBeSummary: '',
          toBeImprovements: [],
          toBeTargetMetricValue: '',
          status: 'تحلیل AS-IS',
          lastPromotedAt: new Date().toLocaleDateString('fa-IR'),
        };
      }
      return { ...b, id: generateId('bpm') };
    });

    const newPlan: AnnualStrategyPlan = {
      year: y,
      title: `طرح تجاری، برنامه استراتژیک و تحول فرآیندی سال ${y}`,
      status: 'پیش‌نویس',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      reviewNote: `انتقال هوشمند از طرح سال ${activePlan.year} مطابق بند بازنگری طرح تجاری PS-005-02.`,
      swotItems: activePlan.swotItems.map((s) => ({ ...s, id: generateId('sw') })),
      macroGoals: activePlan.macroGoals.map((m) => ({ ...m })),
      strategies: activePlan.strategies.map((st) => ({ ...st })),
      objectives: carriedObjectives,
      bpmTransformations: nextBpm,
      projects: carriedProjects,
    };

    onUpdateStrategyData({
      ...strategyData,
      activeYear: y,
      plans: [newPlan, ...strategyData.plans],
    });
    setShowRolloverModal(false);
    setNotice(
      `طرح تجاری سال ${y} ساخته شد (${carriedObjectives.length} هدف و ${carriedProjects.length} پروژه منتقل و فرآیندهای تکمیل‌شده TO-BE به AS-IS جدید ارتقاء یافتند).`,
    );
  };

  // Identity handlers
  const handleSaveIdentity = () => {
    onUpdateStrategyData({ ...strategyData, identity: idDraft });
    setEditingIdentity(false);
    setNotice('هویت سازمانی، چشم‌انداز، مأموریت و خط‌مشی کیفیت ذخیره شد.');
  };

  const handleAddPolicyItem = () => {
    const t = newPolicyText.trim();
    if (!t) return;
    const updated = { ...strategyData.identity, policyItems: [...strategyData.identity.policyItems, t] };
    onUpdateStrategyData({ ...strategyData, identity: updated });
    setIdDraft(updated);
    setNewPolicyText('');
  };

  // SWOT handlers
  const handleAddSwot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!swotTitle.trim()) return;
    const item: SwotItem = {
      id: generateId('sw'),
      category: swotCat,
      title: swotTitle.trim(),
      impact: swotImpact,
      source: swotSource.trim() || 'تحلیل وضعیت سالانه',
    };
    updateActivePlan((p) => ({ ...p, swotItems: [item, ...p.swotItems] }));
    setSwotTitle('');
    setSwotSource('');
  };

  const handleDeleteSwot = (id: string) => {
    updateActivePlan((p) => ({ ...p, swotItems: p.swotItems.filter((s) => s.id !== id) }));
  };

  // Strategy handlers
  const openAddStrategy = () => {
    setEditingStrategyId(null);
    setStrTitle('');
    setStrDesc('');
    setStrQuad('SO');
    setStrPersp('فرآیندهای داخلی');
    setStrMacroId(activePlan.macroGoals[0]?.id || '');
    setStrOwner('وحید مهرپور');
    setShowStrategyModal(true);
  };

  const openEditStrategy = (st: StrategyStatement) => {
    setEditingStrategyId(st.id);
    setStrTitle(st.title);
    setStrDesc(st.description);
    setStrQuad(st.quadrant);
    setStrPersp(st.perspective);
    setStrMacroId(st.macroGoalId);
    setStrOwner(st.owner);
    setShowStrategyModal(true);
  };

  const handleSaveStrategy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!strTitle.trim()) return;
    if (editingStrategyId) {
      updateActivePlan((p) => ({
        ...p,
        strategies: p.strategies.map((s) =>
          s.id === editingStrategyId
            ? {
                ...s,
                quadrant: strQuad,
                title: strTitle.trim(),
                description: strDesc.trim(),
                perspective: strPersp,
                macroGoalId: strMacroId || s.macroGoalId,
                owner: strOwner.trim() || 'وحید مهرپور',
              }
            : s,
        ),
      }));
      setNotice('استراتژی انتخاب‌شده به‌روزرسانی شد.');
    } else {
      const st: StrategyStatement = {
        id: generateId('str'),
        code: `STR-${String(activePlan.strategies.length + 1).padStart(2, '0')}`,
        quadrant: strQuad,
        title: strTitle.trim(),
        description: strDesc.trim(),
        perspective: strPersp,
        macroGoalId: strMacroId || activePlan.macroGoals[0]?.id || '',
        owner: strOwner.trim() || 'وحید مهرپور',
      };
      updateActivePlan((p) => ({ ...p, strategies: [...p.strategies, st] }));
      setNotice(`استراتژی جدید (${st.code}) اضافه شد.`);
    }
    setShowStrategyModal(false);
    setEditingStrategyId(null);
    setStrTitle('');
    setStrDesc('');
  };

  const handleDeleteStrategy = (id: string) => {
    updateActivePlan((p) => ({ ...p, strategies: p.strategies.filter((s) => s.id !== id) }));
  };

  // Macro Goal CRUD handlers
  const openAddMacro = () => {
    setEditingMacroId(null);
    setMCode(`MG-${String(activePlan.macroGoals.length + 1).padStart(2, '0')}`);
    setMTitle('');
    setMPersp('فرآیندهای داخلی');
    setMHorizon('بلندمدت (۳ تا ۵ ساله)');
    setMOwner('وحید مهرپور');
    setMTargetSummary('');
    setMPolicyNos('1, 2');
    setShowMacroModal(true);
  };

  const openEditMacro = (mg: MacroGoalItem) => {
    setEditingMacroId(mg.id);
    setMCode(mg.code);
    setMTitle(mg.title);
    setMPersp(mg.perspective);
    setMHorizon(mg.horizon);
    setMOwner(mg.owner);
    setMTargetSummary(mg.targetSummary);
    setMPolicyNos(mg.linkedPolicyNos.join(', '));
    setShowMacroModal(true);
  };

  const handleSaveMacro = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mTitle.trim()) return;
    const policyNos = mPolicyNos
      .split(/[,،\s]+/)
      .map((x) => Number(x.trim()))
      .filter((n) => !Number.isNaN(n) && n > 0);
    if (editingMacroId) {
      updateActivePlan((p) => ({
        ...p,
        macroGoals: p.macroGoals.map((mg) =>
          mg.id === editingMacroId
            ? {
                ...mg,
                code: mCode.trim() || mg.code,
                title: mTitle.trim(),
                perspective: mPersp,
                horizon: mHorizon,
                owner: mOwner.trim() || 'وحید مهرپور',
                targetSummary: mTargetSummary.trim(),
                linkedPolicyNos: policyNos,
              }
            : mg,
        ),
      }));
      setNotice('هدف کلان با موفقیت ویرایش شد.');
    } else {
      const created: MacroGoalItem = {
        id: generateId('mg'),
        code: mCode.trim() || `MG-${String(activePlan.macroGoals.length + 1).padStart(2, '0')}`,
        title: mTitle.trim(),
        perspective: mPersp,
        horizon: mHorizon,
        owner: mOwner.trim() || 'وحید مهرپور',
        targetSummary: mTargetSummary.trim(),
        linkedPolicyNos: policyNos,
      };
      updateActivePlan((p) => ({ ...p, macroGoals: [...p.macroGoals, created] }));
      setNotice(`هدف کلان جدید (${created.code}) ثبت شد.`);
    }
    setShowMacroModal(false);
    setEditingMacroId(null);
  };

  const handleDeleteMacro = (id: string) => {
    updateActivePlan((p) => ({
      ...p,
      macroGoals: p.macroGoals.filter((mg) => mg.id !== id),
    }));
    setConfirmDeleteMacroId(null);
    setNotice('هدف کلان حذف شد.');
  };

  const handleExportXMatrixCsv = () => {
    const headers = [
      'هدف کلان',
      'منظر BSC',
      'استراتژی (TOWS)',
      'هدف جزئی',
      'شاخص رسیدن / KPI',
      'تحقق %',
      'تحول BPM مرتبط',
      'پروژه MSP / برنامه عملیاتی',
      'مسئول',
    ];
    const rows: string[][] = [];
    for (const mg of activePlan.macroGoals) {
      const mgStrs = activePlan.strategies.filter((s) => s.macroGoalId === mg.id);
      const mgObjs = activePlan.objectives.filter((o) => o.macroGoalId === mg.id);
      if (mgStrs.length === 0 && mgObjs.length === 0) {
        rows.push([`${mg.code} - ${mg.title}`, mg.perspective, '—', '—', mg.targetSummary, '—', '—', '—', mg.owner]);
        continue;
      }
      const listedObjIds = new Set<string>();
      for (const st of mgStrs) {
        const stObjs = activePlan.objectives.filter((o) => o.strategyId === st.id);
        const stBpms = activePlan.bpmTransformations.filter((b) => b.linkedStrategyId === st.id);
        const bpmLabel = stBpms.map((b) => `${b.code} (${b.processCode})`).join(' | ') || '—';
        if (stObjs.length === 0) {
          const bpmProjs = activePlan.projects.filter((p) => stBpms.some((b) => b.id === p.bpmId));
          rows.push([
            `${mg.code} - ${mg.title}`,
            mg.perspective,
            `${st.code} - ${st.title}`,
            '—',
            '—',
            '—',
            bpmLabel,
            bpmProjs.map((p) => `${p.code} (${computeProjectProgress(p)}%)`).join(' | ') || '—',
            st.owner,
          ]);
        } else {
          for (const obj of stObjs) {
            listedObjIds.add(obj.id);
            const linkedKpi = obj.linkedKpiId ? kpis.find((k) => k.id === obj.linkedKpiId) : undefined;
            const att = computeObjectiveAttainment(obj, kpis);
            const objProjs = activePlan.projects.filter(
              (p) => p.objectiveId === obj.id || stBpms.some((b) => b.id === p.bpmId),
            );
            rows.push([
              `${mg.code} - ${mg.title}`,
              obj.perspective,
              `${st.code} - ${st.title}`,
              `${obj.code} - ${obj.title}`,
              linkedKpi ? `${linkedKpi.code} · ${obj.metricName}` : obj.metricName,
              att !== null ? `${att}%` : '—',
              bpmLabel,
              objProjs.map((p) => `${p.code} (${computeProjectProgress(p)}%)`).join(' | ') || '—',
              obj.owner,
            ]);
          }
        }
      }
      for (const obj of mgObjs) {
        if (listedObjIds.has(obj.id)) continue;
        const att = computeObjectiveAttainment(obj, kpis);
        const objProjs = activePlan.projects.filter((p) => p.objectiveId === obj.id);
        rows.push([
          `${mg.code} - ${mg.title}`,
          obj.perspective,
          '—',
          `${obj.code} - ${obj.title}`,
          obj.metricName,
          att !== null ? `${att}%` : '—',
          '—',
          objProjs.map((p) => `${p.code} (${computeProjectProgress(p)}%)`).join(' | ') || '—',
          obj.owner,
        ]);
      }
    }
    exportRowsToCsv(`Strategy-XMatrix-${activePlan.year}.csv`, headers, rows);
  };

  // Objective handlers
  const openAddObjective = () => {
    setEditingObjId(null);
    setOTitle('');
    setOStrategyId(activePlan.strategies[0]?.id || '');
    setOMacroId(activePlan.macroGoals[0]?.id || '');
    setOPersp('مشتری');
    setOHorizon('کوتاه‌مدت (یک‌ساله)');
    setOOwner('وحید مهرپور');
    setOStart('2026-03-21');
    setODue('2027-03-20');
    setOMetricName('');
    setOUnit('%');
    setODirection('higher');
    setOBaseline('0');
    setOTarget('100');
    setOCurrent('');
    setOLinkedKpi('');
    setOStatus('در حال اجرا');
    setShowObjModal(true);
  };

  const openEditObjective = (o: AnnualObjectiveItem) => {
    setEditingObjId(o.id);
    setOTitle(o.title);
    setOStrategyId(o.strategyId);
    setOMacroId(o.macroGoalId);
    setOPersp(o.perspective);
    setOHorizon(o.horizon);
    setOOwner(o.owner);
    setOStart(o.startDate);
    setODue(o.dueDate);
    setOMetricName(o.metricName);
    setOUnit(o.unit);
    setODirection(o.direction);
    setOBaseline(String(o.baselineValue));
    setOTarget(String(o.targetValue));
    setOCurrent(o.currentValue !== null ? String(o.currentValue) : '');
    setOLinkedKpi(o.linkedKpiId || '');
    setOStatus(o.status);
    setShowObjModal(true);
  };

  const handleSaveObjective = (e: React.FormEvent) => {
    e.preventDefault();
    if (!oTitle.trim() || !oMetricName.trim()) return;
    const baseNum = Number(oBaseline) || 0;
    const targetNum = Number(oTarget) || 0;
    const currentNum = oCurrent.trim() === '' ? null : Number(oCurrent);

    if (editingObjId) {
      updateActivePlan((p) => ({
        ...p,
        objectives: p.objectives.map((o) =>
          o.id === editingObjId
            ? {
                ...o,
                title: oTitle.trim(),
                strategyId: oStrategyId,
                macroGoalId: oMacroId,
                perspective: oPersp,
                horizon: oHorizon,
                owner: oOwner.trim() || 'وحید مهرپور',
                startDate: oStart,
                dueDate: oDue,
                metricName: oMetricName.trim(),
                unit: oUnit.trim() || '%',
                direction: oDirection,
                baselineValue: baseNum,
                targetValue: targetNum,
                currentValue: Number.isNaN(currentNum) ? null : currentNum,
                linkedKpiId: oLinkedKpi || undefined,
                status: oStatus,
              }
            : o,
        ),
      }));
    } else {
      const created: AnnualObjectiveItem = {
        id: generateId('obj'),
        code: `OBJ-${activePlan.year}-${String(activePlan.objectives.length + 1).padStart(2, '0')}`,
        title: oTitle.trim(),
        strategyId: oStrategyId,
        macroGoalId: oMacroId,
        perspective: oPersp,
        horizon: oHorizon,
        owner: oOwner.trim() || 'وحید مهرپور',
        startDate: oStart,
        dueDate: oDue,
        metricName: oMetricName.trim(),
        unit: oUnit.trim() || '%',
        direction: oDirection,
        baselineValue: baseNum,
        targetValue: targetNum,
        currentValue: Number.isNaN(currentNum) ? null : currentNum,
        linkedKpiId: oLinkedKpi || undefined,
        status: oStatus,
      };
      updateActivePlan((p) => ({ ...p, objectives: [created, ...p.objectives] }));
    }
    setShowObjModal(false);
  };

  const handleDeleteObjective = (id: string) => {
    updateActivePlan((p) => ({ ...p, objectives: p.objectives.filter((o) => o.id !== id) }));
  };

  // BPM AS-IS -> TO-BE handlers
  const openAddBpm = () => {
    setEditingBpmId(null);
    setBProcessId(processes[0]?.id || '');
    setBStrategyId(activePlan.strategies[0]?.id || '');
    setBAsIsSummary('');
    setBBottlenecks('');
    setBWastes('');
    setBAsIsMetricLabel('');
    setBAsIsMetricVal('');
    setBGapSummary('');
    setBToBeSummary('');
    setBImprovements('');
    setBToBeTargetVal('');
    setBProcRef('');
    setBOwner('وحید مهرپور');
    setBStatus('تحلیل AS-IS');
    setShowBpmModal(true);
  };

  const openEditBpm = (b: BpmTransformationItem) => {
    setEditingBpmId(b.id);
    setBProcessId(b.processId);
    setBStrategyId(b.linkedStrategyId || '');
    setBAsIsSummary(b.asIsSummary);
    setBBottlenecks(b.asIsBottlenecks.join('\n'));
    setBWastes(b.asIsWastes.join('\n'));
    setBAsIsMetricLabel(b.asIsMetricLabel);
    setBAsIsMetricVal(b.asIsMetricValue);
    setBGapSummary(b.gapSummary);
    setBToBeSummary(b.toBeSummary);
    setBImprovements(b.toBeImprovements.join('\n'));
    setBToBeTargetVal(b.toBeTargetMetricValue);
    setBProcRef(b.toBeProcedureRef);
    setBOwner(b.owner);
    setBStatus(b.status);
    setShowBpmModal(true);
  };

  const handleSaveBpm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bAsIsSummary.trim()) return;
    const proc = processes.find((pr) => pr.id === bProcessId) || processes[0];
    const splitLines = (txt: string) =>
      txt
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

    if (editingBpmId) {
      updateActivePlan((p) => ({
        ...p,
        bpmTransformations: p.bpmTransformations.map((b) =>
          b.id === editingBpmId
            ? {
                ...b,
                processId: proc?.id || b.processId,
                processCode: proc?.code || b.processCode,
                processName: proc?.name || b.processName,
                linkedStrategyId: bStrategyId || undefined,
                asIsSummary: bAsIsSummary.trim(),
                asIsBottlenecks: splitLines(bBottlenecks),
                asIsWastes: splitLines(bWastes),
                asIsMetricLabel: bAsIsMetricLabel.trim() || 'شاخص فرآیند',
                asIsMetricValue: bAsIsMetricVal.trim() || '—',
                gapSummary: bGapSummary.trim(),
                toBeSummary: bToBeSummary.trim(),
                toBeImprovements: splitLines(bImprovements),
                toBeTargetMetricValue: bToBeTargetVal.trim() || '—',
                toBeProcedureRef: bProcRef.trim() || '—',
                owner: bOwner.trim() || 'وحید مهرپور',
                status: bStatus,
              }
            : b,
        ),
      }));
    } else {
      const created: BpmTransformationItem = {
        id: generateId('bpm'),
        code: `BPM-${String(activePlan.bpmTransformations.length + 1).padStart(2, '0')}`,
        processId: proc?.id || '',
        processCode: proc?.code || 'COP',
        processName: proc?.name || 'فرآیند انتخابی',
        linkedStrategyId: bStrategyId || undefined,
        cycleNumber: 1,
        asIsSummary: bAsIsSummary.trim(),
        asIsBottlenecks: splitLines(bBottlenecks),
        asIsWastes: splitLines(bWastes),
        asIsMetricLabel: bAsIsMetricLabel.trim() || 'شاخص عملکرد فرآیند',
        asIsMetricValue: bAsIsMetricVal.trim() || '—',
        gapSummary: bGapSummary.trim(),
        toBeSummary: bToBeSummary.trim(),
        toBeImprovements: splitLines(bImprovements),
        toBeTargetMetricValue: bToBeTargetVal.trim() || '—',
        toBeProcedureRef: bProcRef.trim() || '—',
        owner: bOwner.trim() || 'وحید مهرپور',
        status: bStatus,
      };
      updateActivePlan((p) => ({
        ...p,
        bpmTransformations: [created, ...p.bpmTransformations],
      }));
    }
    setShowBpmModal(false);
  };

  const handleSendBottleneckToSwot = (bpm: BpmTransformationItem, bottleneck: string) => {
    const exists = activePlan.swotItems.some(
      (s) => s.category === 'W' && s.title === bottleneck,
    );
    if (exists) {
      setNotice('این گلوگاه قبلاً در نقاط ضعف (W) ماتریس SWOT ثبت شده است.');
      return;
    }
    const sw: SwotItem = {
      id: generateId('sw'),
      category: 'W',
      title: bottleneck,
      impact: 'بالا',
      source: `تحلیل AS-IS (${bpm.code} · ${bpm.processCode})`,
      linkedProcessId: bpm.processId,
    };
    updateActivePlan((p) => ({ ...p, swotItems: [sw, ...p.swotItems] }));
    setNotice(`گلوگاه «${bottleneck}» به نقاط ضعف (W) ماتریس SWOT اضافه شد.`);
  };

  const handlePromoteToBeToAsIs = (bpm: BpmTransformationItem) => {
    if (!bpm.toBeSummary.trim()) return;
    updateActivePlan((p) => ({
      ...p,
      bpmTransformations: p.bpmTransformations.map((item) =>
        item.id === bpm.id
          ? {
              ...item,
              cycleNumber: item.cycleNumber + 1,
              asIsSummary: item.toBeSummary,
              asIsBottlenecks: [],
              asIsWastes: [],
              asIsMetricValue: item.toBeTargetMetricValue,
              gapSummary: `چرخه بهبود ${item.cycleNumber + 1}: وضعیت مطلوب قبلی به وضع موجود جدید تبدیل شد؛ اکنون شکاف و هدف جدید را تعریف کنید.`,
              toBeSummary: '',
              toBeImprovements: [],
              toBeTargetMetricValue: '',
              status: 'تحلیل AS-IS',
              lastPromotedAt: new Date().toLocaleDateString('fa-IR'),
            }
          : item,
      ),
    }));
    setNotice(
      `چرخه بهبود مستمر: وضعیت TO-BE فرآیند ${bpm.processCode} به AS-IS جدید (چرخه ${bpm.cycleNumber + 1}) ارتقاء یافت.`,
    );
  };

  const handleCreateProjectFromBpm = (bpm: BpmTransformationItem) => {
    const created: StrategicProjectItem = {
      id: generateId('prj'),
      code: `PRJ-${activePlan.year}-${String(activePlan.projects.length + 1).padStart(2, '0')}`,
      title: `انتقال ${bpm.processCode} (${bpm.processName}) از AS-IS به TO-BE`,
      projectType: 'پروژه جامع (MSP)',
      bpmId: bpm.id,
      processId: bpm.processId,
      owner: bpm.owner,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
      status: 'تعریف‌شده',
      successMetricName: bpm.asIsMetricLabel || 'شاخص رسیدن فرآیند TO-BE',
      successMetricBaseline: bpm.asIsMetricValue,
      successMetricTarget: bpm.toBeTargetMetricValue,
      successMetricCurrent: bpm.asIsMetricValue,
      wbsTasks: [
        {
          id: generateId('wbs'),
          wbs: '1.1',
          name: `تکمیل مستندسازی AS-IS و بازنگری روش اجرایی (${bpm.toBeProcedureRef})`,
          startDate: new Date().toISOString().slice(0, 10),
          endDate: new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10),
          durationDays: 21,
          resource: bpm.owner,
          percentComplete: 0,
          isCritical: true,
        },
        {
          id: generateId('wbs'),
          wbs: '1.2',
          name: `پیاده‌سازی فرآیند مطلوب TO-BE و آموزش تیم اجرایی`,
          startDate: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
          endDate: new Date(Date.now() + 65 * 86400000).toISOString().slice(0, 10),
          durationDays: 45,
          predecessorWbs: '1.1',
          resource: bpm.owner,
          percentComplete: 0,
          isCritical: true,
        },
        {
          id: generateId('wbs'),
          wbs: '1.3',
          name: `ممیزی صحه‌گذاری و تثبیت TO-BE به‌عنوان AS-IS جدید`,
          startDate: new Date(Date.now() + 66 * 86400000).toISOString().slice(0, 10),
          endDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
          durationDays: 25,
          predecessorWbs: '1.2',
          resource: 'وحید مهرپور',
          percentComplete: 0,
          isMilestone: true,
          isCritical: true,
        },
      ],
    };
    updateActivePlan((p) => ({ ...p, projects: [created, ...p.projects] }));
    setActiveTab('projects');
    setNotice(`پروژه MSP (${created.code}) از تحول BPM فرآیند ${bpm.processCode} ایجاد شد.`);
  };

  return (
    <div className="space-y-6">
      {/* Header & Year Selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-teal-700 font-semibold">
            <Compass className="w-4 h-4" />
            <span>فصل ۱ · {strategyData.identity.businessPlanProcCode} · {strategyData.identity.policyCode}</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 mt-1">
            راهبری استراتژیک، طرح تجاری، BPM و مدیریت پروژه (MSP)
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            زنجیره یکپارچه چشم‌انداز ← مأموریت ← SWOT/TOWS ← اهداف کلان (BSC) ← استراتژی ← اهداف جزئی ← تحول فرآیند (AS-IS به TO-BE) ← برنامه عملیاتی و گانت MSP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs">
            <span className="text-slate-500">سال طرح تجاری:</span>
            <select
              value={activePlan.year}
              onChange={(e) =>
                onUpdateStrategyData({ ...strategyData, activeYear: e.target.value })
              }
              className="font-mono font-bold text-teal-800 bg-transparent outline-none cursor-pointer"
            >
              {strategyData.plans.map((p) => (
                <option key={p.year} value={p.year}>
                  سال {p.year} ({p.status})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={openRollover}
            className="px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <CalendarPlus className="w-4 h-4" />
            انتقال به سال جدید
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            چاپ طرح تجاری
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 text-xs text-emerald-900 flex items-center justify-between gap-3 print:hidden">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 font-medium cursor-pointer"
          >
            بستن
          </button>
        </div>
      )}

      {/* Compact Executive Metric Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-[11px] text-slate-500">سال فعال طرح</div>
          <div className="text-xl font-bold font-mono tabular-nums text-teal-700 mt-1">
            {activePlan.year}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-[11px] text-slate-500">اهداف کلان (BSC)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {activePlan.macroGoals.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-[11px] text-slate-500">استراتژی‌ها (TOWS)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {activePlan.strategies.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-[11px] text-slate-500">اهداف جزئی زمان‌بندی</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.achievedObjs}/{summary.totalObjs}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-[11px] text-slate-500">تحول BPM (AS-IS→TO-BE)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.implementedBpm}/{summary.totalBpm}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-[11px] text-slate-500">پیشرفت پروژه‌های MSP</div>
          <div className="text-xl font-bold font-mono tabular-nums text-teal-700 mt-1">
            {summary.avgProjectPct}%
          </div>
        </div>
      </div>

      {/* Main 5-Step Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 inline-flex flex-wrap items-center gap-1 print:hidden">
        {(
          [
            { id: 'identity', label: '۱. چشم‌انداز، مأموریت و خط‌مشی' },
            { id: 'swot', label: `۲. تحلیل وضعیت SWOT (${activePlan.swotItems.length})` },
            { id: 'cascade', label: `۳. اهداف کلان، استراتژی و اهداف جزئی (${activePlan.objectives.length})` },
            { id: 'bpm', label: `۴. مدیریت فرآیند BPM (AS-IS / TO-BE) (${activePlan.bpmTransformations.length})` },
            { id: 'projects', label: `۵. برنامه عملیاتی و گانت MSP (${activePlan.projects.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Identity, Vision, Mission, Quality Policy (OT-016) & Business Plan Control (PS-005) */}
      {activeTab === 'identity' && (
        <div className="space-y-5">
          {/* Edit Toggle */}
          <div className="flex items-center justify-between print:hidden">
            <div className="text-xs text-slate-500">
              مستندات پایه ثابت سازمانی (قابل بازنگری در جلسات بازنگری مدیریت)
            </div>
            {!editingIdentity ? (
              <button
                type="button"
                onClick={() => {
                  setIdDraft(strategyData.identity);
                  setEditingIdentity(true);
                }}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                ویرایش بیانیه‌ها
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingIdentity(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  onClick={handleSaveIdentity}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  ذخیره تغییرات
                </button>
              </div>
            )}
          </div>

          {/* Core Identity Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="text-xs font-bold text-teal-700">۱-۱ هدف بنیادین و ۱-۴ آرمان سازمانی</div>
              {editingIdentity ? (
                <div className="space-y-2 text-xs">
                  <input
                    type="text"
                    value={idDraft.fundamentalGoal}
                    onChange={(e) => setIdDraft({ ...idDraft, fundamentalGoal: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  />
                  <input
                    type="text"
                    value={idDraft.aspiration}
                    onChange={(e) => setIdDraft({ ...idDraft, aspiration: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  />
                </div>
              ) : (
                <>
                  <p className="text-sm font-bold text-slate-900">
                    {strategyData.identity.fundamentalGoal}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    <strong>آرمان سازمانی:</strong> {strategyData.identity.aspiration}
                  </p>
                </>
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="text-xs font-bold text-teal-700">۱-۵ مأموریت سازمان (Mission)</div>
              {editingIdentity ? (
                <textarea
                  rows={3}
                  value={idDraft.mission}
                  onChange={(e) => setIdDraft({ ...idDraft, mission: e.target.value })}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              ) : (
                <p className="text-xs text-slate-700 leading-relaxed">
                  {strategyData.identity.mission}
                </p>
              )}
            </section>

            <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-teal-700">
                  ۱-۶ چشم‌انداز سازمان (Vision · افق پنج‌ساله)
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  گرید A قطعه‌سازی · بزرگ‌ترین سازنده پالت فلزی کشور
                </span>
              </div>
              {editingIdentity ? (
                <div className="space-y-2 text-xs">
                  <textarea
                    rows={3}
                    value={idDraft.visionFullText}
                    onChange={(e) => setIdDraft({ ...idDraft, visionFullText: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  />
                  <textarea
                    rows={2}
                    value={idDraft.visionFiveYearTarget}
                    onChange={(e) =>
                      setIdDraft({ ...idDraft, visionFiveYearTarget: e.target.value })
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  />
                </div>
              ) : (
                <>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {strategyData.identity.visionFullText}
                  </p>
                  <div className="bg-teal-50/70 border border-teal-200/80 rounded-lg px-4 py-3 text-xs font-semibold text-teal-950 leading-relaxed">
                    افق ۵ ساله: {strategyData.identity.visionFiveYearTarget}
                  </div>
                </>
              )}
              <div className="pt-2 border-t border-slate-100">
                <div className="text-[11px] font-bold text-slate-500 mb-2">
                  ۱-۳ ارزش‌های چهارگانه سازمان:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {strategyData.identity.coreValues.map((val, idx) => (
                    <div
                      key={idx}
                      className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 text-xs text-slate-700"
                    >
                      <span className="font-mono font-bold text-teal-700 ml-1">{idx + 1}.</span>
                      {val}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* Official Quality Policy (OT-016 Rev 05) */}
          <section className="bg-white border border-slate-300 rounded-xl overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  خط‌مشی کیفیت سازمان ({strategyData.identity.organizationName})
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  منطبق بر IATF 16949:2016 و الزامات خاص گروه صنعتی ایران‌خودرو (ISSR) · تصویب: {strategyData.identity.policyApprover}
                </p>
              </div>
              <div className="text-[11px] font-mono text-slate-600 flex items-center gap-3">
                <span>کد: {strategyData.identity.policyCode}</span>
                <span>بازنگری: {strategyData.identity.policyRevision}</span>
                <span>تاریخ: {strategyData.identity.policyDate}</span>
                <span>فرم: {strategyData.identity.policyFormCode}</span>
              </div>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {strategyData.identity.policyItems.map((item, idx) => (
                <div
                  key={idx}
                  className="bg-slate-50/70 border border-slate-200/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-800 flex items-start gap-2"
                >
                  <span className="font-mono font-bold text-teal-700 shrink-0">{idx + 1}.</span>
                  <span className="leading-relaxed">{item}</span>
                </div>
              ))}
            </div>

            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 print:hidden">
              <input
                type="text"
                value={newPolicyText}
                onChange={(e) => setNewPolicyText(e.target.value)}
                placeholder="افزودن بند جدید به خط‌مشی کیفیت (در صورت بازنگری مدیریت)..."
                className="flex-1 text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5"
              />
              <button
                type="button"
                onClick={handleAddPolicyItem}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                افزودن بند
              </button>
            </div>
          </section>

          {/* PS-005-02 Business Plan Procedure Governance & 11 Bases */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  چارچوب کنترلی روش اجرایی طرح تجاری ({strategyData.identity.businessPlanProcCode})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تهیه: {strategyData.identity.businessPlanPreparedBy} · تایید: {strategyData.identity.businessPlanVerifiedBy} · تصویب: {strategyData.identity.businessPlanApprovedBy}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                <ShieldCheck className="w-4 h-4 text-amber-600" />
                سند محرمانه (توزیع محدود به مدیران مرتبط)
              </span>
            </div>

            <div>
              <div className="text-xs font-bold text-slate-700 mb-2">
                مبانی ۱۱گانه تشکیل‌دهنده طرح تجاری (بند ۵ روش PS-005-02):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {strategyData.identity.businessPlanBases.map((b, i) => (
                  <div
                    key={i}
                    className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 text-xs text-slate-700"
                  >
                    <span className="font-mono font-bold text-teal-700 ml-1">{i + 1}.</span>
                    {b}
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Situation Analysis (SWOT & TOWS) */}
      {activeTab === 'swot' && (
        <div className="space-y-5">
          {/* Quick Add SWOT Bar */}
          <form
            onSubmit={handleAddSwot}
            className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end print:hidden"
          >
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">دسته SWOT</label>
              <select
                value={swotCat}
                onChange={(e) => setSwotCat(e.target.value as SwotCategory)}
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2"
              >
                <option value="S">قوت (S)</option>
                <option value="W">ضعف (W)</option>
                <option value="O">فرصت (O)</option>
                <option value="T">تهدید (T)</option>
              </select>
            </div>
            <div className="md:col-span-5">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">شرح عامل داخلی یا محیطی *</label>
              <input
                type="text"
                value={swotTitle}
                onChange={(e) => setSwotTitle(e.target.value)}
                placeholder="مثال: افزایش مهارت تیم جوشکاری یا نوسان قیمت ورق فولادی..."
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">شدت اثر</label>
              <select
                value={swotImpact}
                onChange={(e) => setSwotImpact(e.target.value as SwotItem['impact'])}
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2"
              >
                <option value="بالا">اثر بالا</option>
                <option value="متوسط">اثر متوسط</option>
                <option value="کم">اثر کم</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">منبع / ورودی</label>
              <input
                type="text"
                value={swotSource}
                onChange={(e) => setSwotSource(e.target.value)}
                placeholder="بازنگری / AS-IS"
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2"
              />
            </div>
            <div className="md:col-span-1">
              <button
                type="submit"
                className="w-full px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                ثبت
              </button>
            </div>
          </form>

          {/* 4-Quadrant SWOT Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(['S', 'W', 'O', 'T'] as SwotCategory[]).map((cat) => {
              const meta = SWOT_META[cat];
              const list = activePlan.swotItems.filter((i) => i.category === cat);
              return (
                <section
                  key={cat}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <div>
                      <h3 className={`text-sm font-bold flex items-center gap-2 ${meta.headingClass}`}>
                        <span className={`w-2.5 h-2.5 rounded-full ${meta.dot}`} />
                        {meta.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">{meta.subtitle}</p>
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-400 tabular-nums">
                      {list.length}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {list.map((item) => (
                      <div
                        key={item.id}
                        className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="text-xs font-medium text-slate-900 leading-relaxed">
                            {item.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                            <span>اثر: {item.impact}</span>
                            <span>·</span>
                            <span>منبع: {item.source}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSwot(item.id)}
                          className="p-1 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer shrink-0 print:hidden"
                          title="حذف مورد"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    {list.length === 0 && (
                      <div className="text-xs text-slate-400 text-center py-4">
                        موردی ثبت نشده است.
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          {/* TOWS Derived Strategies */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  استراتژی‌های استخراج‌شده از ماتریس TOWS ({activePlan.strategies.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تبدیل مستقیم نقاط قوت، ضعف، فرصت و تهدید به راهبردهای اجرایی قابل اندازه‌گیری
                </p>
              </div>
              <button
                type="button"
                onClick={openAddStrategy}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1 cursor-pointer print:hidden"
              >
                <Plus className="w-3.5 h-3.5" />
                تعریف استراتژی جدید
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {activePlan.strategies.map((st) => {
                const mg = activePlan.macroGoals.find((m) => m.id === st.macroGoalId);
                return (
                  <div
                    key={st.id}
                    className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono font-bold text-teal-700">{st.code}</span>
                        <span className="text-slate-500 font-medium">{TOWS_LABELS[st.quadrant]}</span>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 leading-snug">{st.title}</h4>
                      <p className="text-[11px] text-slate-600 leading-relaxed">{st.description}</p>
                    </div>
                    <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate">
                        {st.perspective} {mg ? `· ${mg.code}` : ''}
                      </span>
                      <div className="inline-flex items-center gap-1 print:hidden">
                        <button
                          type="button"
                          onClick={() => openEditStrategy(st)}
                          className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
                          title="ویرایش استراتژی"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStrategy(st.id)}
                          className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                          title="حذف استراتژی"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: Macro Goals (BSC), Strategies & Time-Bound SMART Objectives (Hoshin Kanri Cascade) */}
      {activeTab === 'cascade' && (
        <div className="space-y-6">
          {/* Sub-view switcher: Standard Cascade vs X-Matrix Traceability */}
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setCascadeSubView('cascade')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  cascadeSubView === 'cascade'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                نمای کارت امتیازی (BSC) و اهداف جزئی
              </button>
              <button
                type="button"
                onClick={() => setCascadeSubView('xmatrix')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  cascadeSubView === 'xmatrix'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                ماتریس هم‌راستایی X-Matrix (ردیابی زنجیره‌ای)
              </button>
            </div>
            {cascadeSubView === 'xmatrix' && (
              <button
                type="button"
                onClick={handleExportXMatrixCsv}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                خروجی CSV ماتریس هم‌راستایی
              </button>
            )}
          </div>

          {cascadeSubView === 'xmatrix' ? (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-bold text-slate-900">
                  ماتریس هم‌راستایی استراتژیک (Hoshin Kanri X-Matrix · سال {activePlan.year})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  ردیابی کامل زنجیره از هدف کلان ← استراتژی ← هدف جزئی ← شاخص KPI ← تحول BPM (AS-IS/TO-BE) ← پروژه MSP / برنامه عملیاتی
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right min-w-[920px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2.5 px-3 font-medium">هدف کلان (BSC)</th>
                      <th className="py-2.5 px-3 font-medium">استراتژی (TOWS)</th>
                      <th className="py-2.5 px-3 font-medium">هدف جزئی</th>
                      <th className="py-2.5 px-3 font-medium">شاخص رسیدن / KPI</th>
                      <th className="py-2.5 px-2 font-medium text-center">تحقق</th>
                      <th className="py-2.5 px-3 font-medium">تحول BPM</th>
                      <th className="py-2.5 px-3 font-medium">پروژه‌های MSP متصل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activePlan.macroGoals.flatMap((mg) => {
                      const mgObjs = activePlan.objectives.filter((o) => o.macroGoalId === mg.id);
                      const mgStrs = activePlan.strategies.filter((s) => s.macroGoalId === mg.id);
                      if (mgObjs.length === 0 && mgStrs.length === 0) {
                        return [
                          <tr key={mg.id} className="hover:bg-slate-50/60">
                            <td className="py-3 px-3">
                              <span className="font-mono font-bold text-teal-700 ml-1">{mg.code}</span>
                              <span className="font-semibold text-slate-900">{mg.title}</span>
                              <div className="text-[10px] text-slate-500 mt-0.5">{mg.perspective}</div>
                            </td>
                            <td colSpan={6} className="py-3 px-3 text-slate-400">
                              هنوز استراتژی یا هدف جزئی برای این هدف کلان تعریف نشده است.
                            </td>
                          </tr>,
                        ];
                      }
                      const usedObjIds = new Set<string>();
                      const out: React.ReactElement[] = [];
                      mgStrs.forEach((st) => {
                        const stObjs = activePlan.objectives.filter((o) => o.strategyId === st.id);
                        const stBpms = activePlan.bpmTransformations.filter(
                          (b) => b.linkedStrategyId === st.id,
                        );
                        if (stObjs.length === 0) {
                          const linkedProjs = activePlan.projects.filter((p) =>
                            stBpms.some((b) => b.id === p.bpmId),
                          );
                          out.push(
                            <tr key={`${mg.id}-${st.id}`} className="hover:bg-slate-50/60 align-top">
                              <td className="py-3 px-3">
                                <span className="font-mono font-bold text-teal-700 ml-1">{mg.code}</span>
                                <span className="font-semibold text-slate-900">{mg.title}</span>
                                <div className="text-[10px] text-slate-500 mt-0.5">{mg.perspective}</div>
                              </td>
                              <td className="py-3 px-3">
                                <span className="font-mono font-bold text-slate-700 ml-1">{st.code}</span>
                                <span className="text-slate-800">{st.title}</span>
                              </td>
                              <td className="py-3 px-3 text-slate-400">—</td>
                              <td className="py-3 px-3 text-slate-400">—</td>
                              <td className="py-3 px-2 text-center font-mono text-slate-400">—</td>
                              <td className="py-3 px-3">
                                {stBpms.length > 0 ? (
                                  <div className="space-y-1">
                                    {stBpms.map((b) => (
                                      <button
                                        key={b.id}
                                        type="button"
                                        onClick={() => setActiveTab('bpm')}
                                        className="block text-right font-mono text-teal-700 hover:underline cursor-pointer"
                                      >
                                        {b.code} · {b.processCode}
                                      </button>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="py-3 px-3">
                                {linkedProjs.length > 0 ? (
                                  <div className="space-y-1">
                                    {linkedProjs.map((pr) => (
                                      <button
                                        key={pr.id}
                                        type="button"
                                        onClick={() => setActiveTab('projects')}
                                        className="block text-right text-slate-800 hover:text-teal-700 cursor-pointer"
                                      >
                                        <span className="font-mono font-bold">{pr.code}</span>{' '}
                                        <span className="text-[10px] font-mono text-teal-700">
                                          ({computeProjectProgress(pr)}%)
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            </tr>,
                          );
                        } else {
                          stObjs.forEach((obj) => {
                            usedObjIds.add(obj.id);
                            const att = computeObjectiveAttainment(obj, kpis);
                            const linkedKpi = obj.linkedKpiId
                              ? kpis.find((k) => k.id === obj.linkedKpiId)
                              : undefined;
                            const objProjs = activePlan.projects.filter(
                              (p) => p.objectiveId === obj.id || stBpms.some((b) => b.id === p.bpmId),
                            );
                            out.push(
                              <tr key={`${mg.id}-${st.id}-${obj.id}`} className="hover:bg-slate-50/60 align-top">
                                <td className="py-3 px-3">
                                  <span className="font-mono font-bold text-teal-700 ml-1">{mg.code}</span>
                                  <span className="font-semibold text-slate-900">{mg.title}</span>
                                  <div className="text-[10px] text-slate-500 mt-0.5">{mg.perspective}</div>
                                </td>
                                <td className="py-3 px-3">
                                  <span className="font-mono font-bold text-slate-700 ml-1">{st.code}</span>
                                  <span className="text-slate-800">{st.title}</span>
                                </td>
                                <td className="py-3 px-3">
                                  <span className="font-mono font-bold text-slate-700 ml-1">{obj.code}</span>
                                  <span className="text-slate-800">{obj.title}</span>
                                </td>
                                <td className="py-3 px-3">
                                  <div className="text-slate-800">{obj.metricName}</div>
                                  {linkedKpi && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenKpi(linkedKpi.id)}
                                      className="font-mono text-[10px] text-teal-700 hover:underline cursor-pointer"
                                    >
                                      {linkedKpi.code}
                                    </button>
                                  )}
                                </td>
                                <td className="py-3 px-2 text-center font-mono font-bold tabular-nums">
                                  {att !== null ? (
                                    <span
                                      className={
                                        att >= 80
                                          ? 'text-emerald-700'
                                          : att >= 50
                                          ? 'text-amber-700'
                                          : 'text-red-700'
                                      }
                                    >
                                      {att}%
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                                <td className="py-3 px-3">
                                  {stBpms.length > 0 ? (
                                    <div className="space-y-1">
                                      {stBpms.map((b) => (
                                        <button
                                          key={b.id}
                                          type="button"
                                          onClick={() => setActiveTab('bpm')}
                                          className="block text-right font-mono text-teal-700 hover:underline cursor-pointer"
                                        >
                                          {b.code} · {b.processCode}
                                        </button>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                                <td className="py-3 px-3">
                                  {objProjs.length > 0 ? (
                                    <div className="space-y-1">
                                      {objProjs.map((pr) => (
                                        <button
                                          key={pr.id}
                                          type="button"
                                          onClick={() => setActiveTab('projects')}
                                          className="block text-right text-slate-800 hover:text-teal-700 cursor-pointer"
                                        >
                                          <span className="font-mono font-bold">{pr.code}</span>{' '}
                                          <span className="text-[10px] font-mono text-teal-700">
                                            ({computeProjectProgress(pr)}%)
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                              </tr>,
                            );
                          });
                        }
                      });
                      mgObjs.forEach((obj) => {
                        if (usedObjIds.has(obj.id)) return;
                        const att = computeObjectiveAttainment(obj, kpis);
                        const objProjs = activePlan.projects.filter((p) => p.objectiveId === obj.id);
                        out.push(
                          <tr key={`${mg.id}-direct-${obj.id}`} className="hover:bg-slate-50/60 align-top">
                            <td className="py-3 px-3">
                              <span className="font-mono font-bold text-teal-700 ml-1">{mg.code}</span>
                              <span className="font-semibold text-slate-900">{mg.title}</span>
                              <div className="text-[10px] text-slate-500 mt-0.5">{mg.perspective}</div>
                            </td>
                            <td className="py-3 px-3 text-slate-400">—</td>
                            <td className="py-3 px-3">
                              <span className="font-mono font-bold text-slate-700 ml-1">{obj.code}</span>
                              <span className="text-slate-800">{obj.title}</span>
                            </td>
                            <td className="py-3 px-3 text-slate-800">{obj.metricName}</td>
                            <td className="py-3 px-2 text-center font-mono font-bold tabular-nums">
                              {att !== null ? `${att}%` : '—'}
                            </td>
                            <td className="py-3 px-3 text-slate-400">—</td>
                            <td className="py-3 px-3">
                              {objProjs.length > 0 ? (
                                objProjs.map((pr) => (
                                  <div key={pr.id} className="font-mono text-slate-700">
                                    {pr.code} ({computeProjectProgress(pr)}%)
                                  </div>
                                ))
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          </tr>,
                        );
                      });
                      return out;
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <>
              {/* 4-Perspective BSC Chart + Macro Goals Table (with full CRUD) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      اهداف کلان در ۴ منظر کارت امتیازی متوازن (Balanced Scorecard)
                    </h3>
                    <button
                      type="button"
                      onClick={openAddMacro}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1 cursor-pointer print:hidden"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      افزودن هدف کلان
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-right">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pl-2 font-medium">کد</th>
                          <th className="py-2 pl-2 font-medium">منظر BSC</th>
                          <th className="py-2 pl-2 font-medium">هدف کلان و چشم‌انداز تحقق</th>
                          <th className="py-2 pl-2 font-medium">افق</th>
                          <th className="py-2 font-medium text-center print:hidden">عملیات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activePlan.macroGoals.map((mg) => (
                          <tr key={mg.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 pl-2 font-mono font-bold text-teal-700 whitespace-nowrap">
                              {mg.code}
                            </td>
                            <td className="py-2.5 pl-2 font-medium text-slate-700 whitespace-nowrap">
                              {mg.perspective}
                            </td>
                            <td className="py-2.5 pl-2">
                              <div className="font-semibold text-slate-900">{mg.title}</div>
                              <div className="text-[11px] text-slate-500">{mg.targetSummary}</div>
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                مسئول: {mg.owner}
                                {mg.linkedPolicyNos.length > 0
                                  ? ` · بند خط‌مشی: ${mg.linkedPolicyNos.join('، ')}`
                                  : ''}
                              </div>
                            </td>
                            <td className="py-2.5 pl-2 text-[11px] text-slate-500 whitespace-nowrap">
                              {mg.horizon}
                            </td>
                            <td className="py-2.5 text-center whitespace-nowrap print:hidden">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditMacro(mg)}
                                  className="p-1 text-slate-400 hover:text-slate-900 rounded cursor-pointer"
                                  title="ویرایش هدف کلان"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                {confirmDeleteMacroId === mg.id ? (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMacro(mg.id)}
                                    className="px-1.5 py-0.5 text-[10px] font-semibold text-white bg-red-600 rounded cursor-pointer"
                                  >
                                    حذف
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMacroId(mg.id)}
                                    className="p-1 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                                    title="حذف هدف کلان"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  میانگین تحقق اهداف به تفکیک منظر BSC (%)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  محاسبه خودکار از مقدار فعلی اهداف جزئی یا آخرین عدد ثبت‌شده در ماژول KPI
                </p>
              </div>
              <div className="h-64 w-full bg-slate-50/60 border border-slate-200/70 rounded-lg p-3" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bscChartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="perspective" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip
                      formatter={(val: unknown) => [`${val}%`, 'میانگین تحقق']}
                      contentStyle={{
                        borderRadius: 8,
                        border: '1px solid #E2E8F0',
                        fontSize: 12,
                        direction: 'rtl',
                      }}
                    />
                    <Bar dataKey="avgAttainment" fill="#0F766E" radius={[4, 4, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Time-bound Detailed Objectives (SMART / Hoshin Kanri Cascade) */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Target className="w-4 h-4 text-teal-700" />
                  اهداف جزئی زمان‌بندی‌شده و شاخص‌های رسیدن (سال {activePlan.year})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  هر هدف جزئی دارای مقدار پایه، هدف عددی، سررسید، اتصال مستقیم به ماژول KPI و ردیابی پروژه‌های مرتبط است.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddObjective}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer print:hidden"
              >
                <Plus className="w-4 h-4" />
                تعریف هدف جزئی جدید
              </button>
            </div>

            <div className="space-y-3">
              {activePlan.objectives.map((obj) => {
                const st = activePlan.strategies.find((s) => s.id === obj.strategyId);
                const mg = activePlan.macroGoals.find((m) => m.id === obj.macroGoalId);
                const linkedProjects = activePlan.projects.filter((p) => p.objectiveId === obj.id);
                const linkedKpi = obj.linkedKpiId
                  ? kpis.find((k) => k.id === obj.linkedKpiId)
                  : undefined;
                const attainment = computeObjectiveAttainment(obj, kpis);

                return (
                  <article
                    key={obj.id}
                    className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="font-mono font-bold text-teal-700">{obj.code}</span>
                          <span className="text-slate-500">{obj.perspective}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500">{obj.horizon}</span>
                          {mg && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="font-mono text-slate-600">{mg.code}</span>
                            </>
                          )}
                          {st && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="font-mono text-teal-700">{st.code}</span>
                            </>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-slate-900">{obj.title}</h4>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                          <span>مسئول: {obj.owner}</span>
                          <span className="font-mono tabular-nums">
                            زمان‌بندی: {obj.startDate} تا {obj.dueDate}
                          </span>
                          <span>وضعیت: {obj.status}</span>
                          <span>پروژه‌های متصل: {linkedProjects.length}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 print:hidden">
                        {linkedKpi && (
                          <button
                            type="button"
                            onClick={() => onOpenKpi(linkedKpi.id)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                          >
                            KPI: {linkedKpi.code}
                            <ArrowUpLeft className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditObjective(obj)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white rounded-lg cursor-pointer"
                          title="ویرایش هدف"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteObjective(obj.id)}
                          className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                          title="حذف هدف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Reaching Metric Bar */}
                    <div className="bg-white border border-slate-200/80 rounded-lg p-3 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                      <div className="md:col-span-7 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        <span className="font-semibold text-slate-700">
                          شاخص رسیدن: {obj.metricName}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500">
                          پایه: {obj.baselineValue} {obj.unit}
                        </span>
                        <span className="font-mono tabular-nums font-bold text-teal-700">
                          هدف: {obj.direction === 'higher' ? '≥' : '≤'} {obj.targetValue} {obj.unit}
                        </span>
                        <span className="font-mono tabular-nums text-slate-900">
                          فعلی: {obj.currentValue !== null ? `${obj.currentValue} ${obj.unit}` : 'متصل به KPI / ثبت‌نشده'}
                        </span>
                      </div>

                      <div className="md:col-span-5 flex items-center gap-2.5">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-teal-700 rounded-full transition-all"
                            style={{ width: `${Math.min(100, attainment ?? 0)}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs font-bold tabular-nums text-slate-800 w-12 text-left">
                          {attainment !== null ? `${attainment}%` : '—'}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
            </>
          )}
        </div>
      )}

      {/* TAB 4: Detailed BPM Flow & Gap Analysis Studio (AS-IS <-> TO-BE) */}
      {activeTab === 'bpm' && (
        <BpmFlowStudio
          items={activePlan.bpmTransformations}
          processes={processes}
          strategies={activePlan.strategies}
          projectCountByBpmId={projectCountByBpmId}
          onUpdateItems={(nextItems) =>
            updateActivePlan((p) => ({ ...p, bpmTransformations: nextItems }))
          }
          onOpenAddModal={openAddBpm}
          onOpenEditModal={openEditBpm}
          onSendBottleneckToSwot={handleSendBottleneckToSwot}
          onCreateProjectFromBpm={handleCreateProjectFromBpm}
          onPromoteToBeToAsIs={handlePromoteToBeToAsIs}
          onOpenProcess={onOpenProcess}
        />
      )}

      {/* TAB 5: Action Plans & Microsoft Project (MSP) WBS / Gantt */}
      {activeTab === 'projects' && (
        <MspGanttSection
          year={activePlan.year}
          projects={activePlan.projects}
          objectives={activePlan.objectives}
          bpmTransformations={activePlan.bpmTransformations}
          processes={processes}
          onSaveProjects={(nextProjects) =>
            updateActivePlan((p) => ({ ...p, projects: nextProjects }))
          }
          onOpenProcess={onOpenProcess}
        />
      )}

      {/* Rollover Modal (New Annual Cycle) */}
      {showRolloverModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateNextYear}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                ایجاد طرح تجاری سال جدید و انتقال هوشمند
              </h3>
              <button
                type="button"
                onClick={() => setShowRolloverModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">سال جدید طرح تجاری *</label>
                <input
                  type="text"
                  value={nextYearInput}
                  onChange={(e) => setNextYearInput(e.target.value)}
                  placeholder="مثال: 1406"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono font-bold"
                />
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer bg-slate-50 border border-slate-200 rounded-lg p-3">
                <input
                  type="checkbox"
                  checked={carryPendingObjectives}
                  onChange={(e) => setCarryPendingObjectives(e.target.checked)}
                  className="accent-teal-700 w-4 h-4 mt-0.5 shrink-0"
                />
                <span>
                  انتقال اهداف جزئی محقق‌نشده سال {activePlan.year} به سال جدید
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer bg-slate-50 border border-slate-200 rounded-lg p-3">
                <input
                  type="checkbox"
                  checked={carryPendingProjects}
                  onChange={(e) => setCarryPendingProjects(e.target.checked)}
                  className="accent-teal-700 w-4 h-4 mt-0.5 shrink-0"
                />
                <span>
                  انتقال پروژه‌های MSP و برنامه‌های عملیاتی ناتمام به سال جدید
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer bg-teal-50/60 border border-teal-200 rounded-lg p-3">
                <input
                  type="checkbox"
                  checked={promoteCompletedBpm}
                  onChange={(e) => setPromoteCompletedBpm(e.target.checked)}
                  className="accent-teal-700 w-4 h-4 mt-0.5 shrink-0"
                />
                <span>
                  <strong>چرخه بهبود مستمر BPM:</strong> تبدیل خودکار فرآیندهای TO-BE پیاده‌سازی‌شده به AS-IS جدید سال آینده
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowRolloverModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ایجاد و فعال‌سازی سال جدید
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Strategy Add/Edit Modal */}
      {showStrategyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveStrategy}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingStrategyId ? 'ویرایش استراتژی (TOWS)' : 'تعریف استراتژی جدید (TOWS)'}
              </h3>
              <button
                type="button"
                onClick={() => setShowStrategyModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">عنوان استراتژی *</label>
                <input
                  type="text"
                  value={strTitle}
                  onChange={(e) => setStrTitle(e.target.value)}
                  placeholder="مثال: استقرار تولید ناب و کاهش زمان تعویض قالب (SMED)"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">شرح راهبرد</label>
                <textarea
                  rows={2}
                  value={strDesc}
                  onChange={(e) => setStrDesc(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">نوع TOWS</label>
                <select
                  value={strQuad}
                  onChange={(e) => setStrQuad(e.target.value as TowsQuadrant)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  {(Object.keys(TOWS_LABELS) as TowsQuadrant[]).map((k) => (
                    <option key={k} value={k}>
                      {TOWS_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">منظر BSC</label>
                <select
                  value={strPersp}
                  onChange={(e) => setStrPersp(e.target.value as BscPerspective)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  {BSC_PERSPECTIVES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">هدف کلان پشتیبان</label>
                <select
                  value={strMacroId}
                  onChange={(e) => setStrMacroId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  {activePlan.macroGoals.map((mg) => (
                    <option key={mg.id} value={mg.id}>
                      {mg.code} · {mg.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">مسئول</label>
                <input
                  type="text"
                  value={strOwner}
                  onChange={(e) => setStrOwner(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowStrategyModal(false)}
                className="px-4 py-2 text-xs text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ذخیره استراتژی
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Objective Add/Edit Modal */}
      {showObjModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveObjective}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl p-6 space-y-4 shadow-xl my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingObjId ? 'ویرایش هدف جزئی' : 'تعریف هدف جزئی زمان‌بندی‌شده با شاخص رسیدن'}
              </h3>
              <button
                type="button"
                onClick={() => setShowObjModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-slate-600 font-medium mb-1">عنوان هدف جزئی *</label>
                <input
                  type="text"
                  value={oTitle}
                  onChange={(e) => setOTitle(e.target.value)}
                  placeholder="مثال: افزایش نرخ قبولی اول خط (FPY) به بالای ۹۸٪"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">هدف کلان</label>
                <select
                  value={oMacroId}
                  onChange={(e) => setOMacroId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  {activePlan.macroGoals.map((mg) => (
                    <option key={mg.id} value={mg.id}>
                      {mg.code} · {mg.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">استراتژی پشتیبان</label>
                <select
                  value={oStrategyId}
                  onChange={(e) => setOStrategyId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="">— اختیاری —</option>
                  {activePlan.strategies.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.code} · {st.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">منظر BSC</label>
                <select
                  value={oPersp}
                  onChange={(e) => setOPersp(e.target.value as BscPerspective)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  {BSC_PERSPECTIVES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">افق زمانی</label>
                <select
                  value={oHorizon}
                  onChange={(e) => setOHorizon(e.target.value as AnnualObjectiveItem['horizon'])}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="کوتاه‌مدت (یک‌ساله)">کوتاه‌مدت (یک‌ساله)</option>
                  <option value="بلندمدت (۳ تا ۵ ساله)">بلندمدت (۳ تا ۵ ساله)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">مسئول تحقق</label>
                <input
                  type="text"
                  value={oOwner}
                  onChange={(e) => setOOwner(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">وضعیت</label>
                <select
                  value={oStatus}
                  onChange={(e) => setOStatus(e.target.value as AnnualObjectiveItem['status'])}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="برنامه‌ریزی‌شده">برنامه‌ریزی‌شده</option>
                  <option value="در حال اجرا">در حال اجرا</option>
                  <option value="در معرض خطر">در معرض خطر</option>
                  <option value="محقق‌شده">محقق‌شده</option>
                  <option value="منتقل به سال بعد">منتقل به سال بعد</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">تاریخ شروع</label>
                <input
                  type="date"
                  value={oStart}
                  onChange={(e) => setOStart(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">سررسید تحقق</label>
                <input
                  type="date"
                  value={oDue}
                  onChange={(e) => setODue(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                />
              </div>

              <div className="sm:col-span-2 pt-2 border-t border-slate-100 font-bold text-teal-800">
                شاخص رسیدن (Reaching KPI)
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">نام شاخص *</label>
                <input
                  type="text"
                  value={oMetricName}
                  onChange={(e) => setOMetricName(e.target.value)}
                  placeholder="مثال: PPM مشتری یا FPY"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">اتصال زنده به KPI داشبورد</label>
                <select
                  value={oLinkedKpi}
                  onChange={(e) => setOLinkedKpi(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="">— ثبت دستی —</option>
                  {kpis.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.code} · {k.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">مقدار پایه</label>
                  <input
                    type="number"
                    step="any"
                    value={oBaseline}
                    onChange={(e) => setOBaseline(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">مقدار هدف</label>
                  <input
                    type="number"
                    step="any"
                    value={oTarget}
                    onChange={(e) => setOTarget(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">مقدار فعلی</label>
                  <input
                    type="number"
                    step="any"
                    value={oCurrent}
                    onChange={(e) => setOCurrent(e.target.value)}
                    placeholder="—"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">واحد</label>
                  <input
                    type="text"
                    value={oUnit}
                    onChange={(e) => setOUnit(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-2"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">جهت مطلوب</label>
                  <select
                    value={oDirection}
                    onChange={(e) => setODirection(e.target.value as 'higher' | 'lower')}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-2"
                  >
                    <option value="higher">بالاتر بهتر</option>
                    <option value="lower">پایین‌تر بهتر</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowObjModal(false)}
                className="px-4 py-2 text-xs text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ذخیره هدف جزئی
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BPM AS-IS / TO-BE Modal */}
      {showBpmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveBpm}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl p-6 space-y-4 shadow-xl my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingBpmId ? 'ویرایش مدل تحول BPM (AS-IS / TO-BE)' : 'ثبت مدل‌سازی AS-IS و طراحی TO-BE فرآیند'}
              </h3>
              <button
                type="button"
                onClick={() => setShowBpmModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">فرآیند مرتبط *</label>
                <select
                  value={bProcessId}
                  onChange={(e) => setBProcessId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  {processes.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.code} · {pr.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">استراتژی پشتیبان</label>
                <select
                  value={bStrategyId}
                  onChange={(e) => setBStrategyId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="">— اختیاری —</option>
                  {activePlan.strategies.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.code} · {st.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-slate-700 font-bold mb-1">
                  مدل وضعیت موجود (AS-IS) *
                </label>
                <textarea
                  rows={2}
                  value={bAsIsSummary}
                  onChange={(e) => setBAsIsSummary(e.target.value)}
                  placeholder="هم‌اکنون کار در این فرآیند دقیقاً چطور انجام می‌شود؟"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">گلوگاه‌ها (هر خط یک مورد)</label>
                <textarea
                  rows={2}
                  value={bBottlenecks}
                  onChange={(e) => setBBottlenecks(e.target.value)}
                  placeholder="محدودیت پرس ۱۶۰ تن&#10;نبود کد ردیابی دوباره‌کاری"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">اتلاف‌های Lean (هر خط یک مورد)</label>
                <textarea
                  rows={2}
                  value={bWastes}
                  onChange={(e) => setBWastes(e.target.value)}
                  placeholder="انتظار تایید بازرسی&#10;جابجایی اضافه بین سالن‌ها"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">نام شاخص سنجش فرآیند</label>
                <input
                  type="text"
                  value={bAsIsMetricLabel}
                  onChange={(e) => setBAsIsMetricLabel(e.target.value)}
                  placeholder="مثال: زمان چرخه یا PPM"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">مقدار فعلی (AS-IS)</label>
                <input
                  type="text"
                  value={bAsIsMetricVal}
                  onChange={(e) => setBAsIsMetricVal(e.target.value)}
                  placeholder="مثال: 302 PPM"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-amber-900 font-bold mb-1">تحلیل شکاف (GAP)</label>
                <input
                  type="text"
                  value={bGapSummary}
                  onChange={(e) => setBGapSummary(e.target.value)}
                  placeholder="فاصله عملکردی یا انطباقی بین AS-IS و TO-BE چیست؟"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-teal-800 font-bold mb-1">طراحی وضعیت مطلوب (TO-BE)</label>
                <textarea
                  rows={2}
                  value={bToBeSummary}
                  onChange={(e) => setBToBeSummary(e.target.value)}
                  placeholder="برای رسیدن به استراتژی، کار از این به بعد چطور باید انجام شود؟"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">تغییرات کلیدی TO-BE (هر خط یک مورد)</label>
                <textarea
                  rows={2}
                  value={bImprovements}
                  onChange={(e) => setBImprovements(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="space-y-2">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">مقدار هدف شاخص (TO-BE)</label>
                  <input
                    type="text"
                    value={bToBeTargetVal}
                    onChange={(e) => setBToBeTargetVal(e.target.value)}
                    placeholder="مثال: زیر 100 PPM"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">روش‌های اجرایی مرجع (PS/WI)</label>
                  <input
                    type="text"
                    value={bProcRef}
                    onChange={(e) => setBProcRef(e.target.value)}
                    placeholder="PS-002 · PS-011"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">مسئول تحول</label>
                <input
                  type="text"
                  value={bOwner}
                  onChange={(e) => setBOwner(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">مرحله فعلی</label>
                <select
                  value={bStatus}
                  onChange={(e) => setBStatus(e.target.value as BpmStageStatus)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  {BPM_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowBpmModal(false)}
                className="px-4 py-2 text-xs text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ذخیره تحول BPM
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Macro Goal Add/Edit Modal */}
      {showMacroModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveMacro}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingMacroId ? 'ویرایش هدف کلان (BSC)' : 'تعریف هدف کلان جدید (BSC)'}
              </h3>
              <button
                type="button"
                onClick={() => setShowMacroModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">کد هدف کلان</label>
                <input
                  type="text"
                  value={mCode}
                  onChange={(e) => setMCode(e.target.value)}
                  placeholder="MG-08"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">منظر BSC</label>
                <select
                  value={mPersp}
                  onChange={(e) => setMPersp(e.target.value as BscPerspective)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  {BSC_PERSPECTIVES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">عنوان هدف کلان *</label>
                <input
                  type="text"
                  value={mTitle}
                  onChange={(e) => setMTitle(e.target.value)}
                  placeholder="مثال: افزایش بهره‌وری خطوط پرس‌کاری و کاهش ضایعات ورق"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">شرح و چشم‌انداز تحقق</label>
                <textarea
                  rows={2}
                  value={mTargetSummary}
                  onChange={(e) => setMTargetSummary(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">افق زمانی</label>
                <select
                  value={mHorizon}
                  onChange={(e) => setMHorizon(e.target.value as MacroGoalItem['horizon'])}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="بلندمدت (۳ تا ۵ ساله)">بلندمدت (۳ تا ۵ ساله)</option>
                  <option value="کوتاه‌مدت (یک‌ساله)">کوتاه‌مدت (یک‌ساله)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">مسئول</label>
                <input
                  type="text"
                  value={mOwner}
                  onChange={(e) => setMOwner(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">
                  شماره بندهای مرتبط خط‌مشی کیفیت OT-016 (با کاما جدا کنید)
                </label>
                <input
                  type="text"
                  value={mPolicyNos}
                  onChange={(e) => setMPolicyNos(e.target.value)}
                  placeholder="مثال: 1, 3, 5"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowMacroModal(false)}
                className="px-4 py-2 text-xs text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ذخیره هدف کلان
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
