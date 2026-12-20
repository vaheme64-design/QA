import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileText,
  FolderSync,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  PROCESS_CATEGORY_LABELS,
  type ProcessCategory,
  type ProcessSipoc,
  type QmsDocument,
  type QmsKpi,
  type QmsProcess,
  type SipocStep,
} from '../types/qms';
import { generateId } from '../services/qmsStore';
import { PfmeaSection } from './PfmeaSection';

interface ProcessMapViewProps {
  processes: QmsProcess[];
  kpis: QmsKpi[];
  documents: QmsDocument[];
  initialSelectedProcessId?: string | null;
  onClearInitialProcessId?: () => void;
  onAddProcess: (process: QmsProcess) => void;
  onUpdateProcess: (id: string, patch: Partial<QmsProcess>) => void;
  onDeleteProcess: (id: string) => void;
  onOpenKpi: (kpiId?: string, processId?: string) => void;
  onConnectDrive: () => void;
}

type TurtleListKey =
  | 'inputs'
  | 'outputs'
  | 'resources'
  | 'competencies'
  | 'methods'
  | 'risks';

const TURTLE_SECTIONS: Array<{
  key: TurtleListKey;
  title: string;
  subtitle: string;
  placeholder: string;
}> = [
  {
    key: 'resources',
    title: 'با چه منابعی؟',
    subtitle: 'تجهیزات، ماشین‌آلات و زیرساخت',
    placeholder: 'مثال: خط CNC یا سیستم ERP...',
  },
  {
    key: 'competencies',
    title: 'توسط چه کسی؟',
    subtitle: 'شایستگی‌ها و نقش‌های کلیدی',
    placeholder: 'مثال: اپراتور واجد صلاحیت...',
  },
  {
    key: 'inputs',
    title: 'ورودی‌ها',
    subtitle: 'مواد، اطلاعات و الزامات شروع',
    placeholder: 'مثال: نقشه فنی تاییدشده...',
  },
  {
    key: 'outputs',
    title: 'خروجی‌ها',
    subtitle: 'محصول، گزارش یا نتیجه فرآیند',
    placeholder: 'مثال: گواهی کیفیت (CoC)...',
  },
  {
    key: 'methods',
    title: 'چگونه؟',
    subtitle: 'روش‌های اجرایی، WI و برنامه کنترل',
    placeholder: 'مثال: دستورالعمل بازرسی ورودی...',
  },
  {
    key: 'risks',
    title: 'ریسک‌ها و فرصت‌های کلیدی',
    subtitle: 'نقاط حساس و اقدامات پیشگیرانه',
    placeholder: 'مثال: انحراف پارامتر خط...',
  },
];

function getLatestEntry(kpi: QmsKpi) {
  if (!kpi.entries || kpi.entries.length === 0) return null;
  const sorted = [...kpi.entries].sort((a, b) => a.period.localeCompare(b.period));
  return sorted[sorted.length - 1];
}

function getKpiStatusText(kpi: QmsKpi): { label: string; textClass: string } {
  const latest = getLatestEntry(kpi);
  if (!latest) return { label: 'بدون داده', textClass: 'text-slate-500' };
  const val = latest.value;
  if (kpi.direction === 'higher') {
    if (val >= kpi.target) return { label: 'منطبق با هدف', textClass: 'text-emerald-700' };
    if (kpi.warningThreshold !== undefined && val >= kpi.warningThreshold) {
      return { label: 'نیازمند توجه', textClass: 'text-amber-700' };
    }
    return { label: 'خارج از هدف', textClass: 'text-red-700' };
  }
  if (val <= kpi.target) return { label: 'منطبق با هدف', textClass: 'text-emerald-700' };
  if (kpi.warningThreshold !== undefined && val <= kpi.warningThreshold) {
    return { label: 'نیازمند توجه', textClass: 'text-amber-700' };
  }
  return { label: 'خارج از هدف', textClass: 'text-red-700' };
}

function TurtleListEditor({
  title,
  subtitle,
  items,
  placeholder,
  onAdd,
  onRemove,
  compact = false,
}: {
  title: string;
  subtitle: string;
  items: string[];
  placeholder: string;
  onAdd: (value: string) => void;
  onRemove: (index: number) => void;
  compact?: boolean;
}) {
  const [draft, setDraft] = useState('');

  const submit = () => {
    const cleaned = draft.trim();
    if (!cleaned) return;
    onAdd(cleaned);
    setDraft('');
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-3 h-full">
      <div>
        <h4 className="text-sm font-bold text-slate-900">{title}</h4>
        <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>
      </div>

      {items.length === 0 ? (
        <div className="text-xs text-slate-400 py-2">موردی ثبت نشده است.</div>
      ) : (
        <ul className={`space-y-1.5 ${compact ? 'text-xs' : 'text-xs'} flex-1`}>
          {items.map((item, idx) => (
            <li
              key={`${item}-${idx}`}
              className="group flex items-start justify-between gap-2 text-slate-700 bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5"
            >
              <span className="leading-relaxed">{item}</span>
              <button
                type="button"
                onClick={() => onRemove(idx)}
                className="text-slate-300 hover:text-red-600 transition-colors shrink-0 mt-0.5 cursor-pointer"
                title="حذف مورد"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-1.5 mt-auto pt-1">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={placeholder}
          className="flex-1 min-w-0 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
        />
        <button
          type="button"
          onClick={submit}
          className="p-1.5 text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors cursor-pointer shrink-0"
          title="افزودن"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function ProcessMapView({
  processes,
  kpis,
  documents,
  initialSelectedProcessId,
  onClearInitialProcessId,
  onAddProcess,
  onUpdateProcess,
  onDeleteProcess,
  onOpenKpi,
  onConnectDrive,
}: ProcessMapViewProps) {
  const [filterCategory, setFilterCategory] = useState<'ALL' | ProcessCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProcessId, setSelectedProcessId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<'turtle' | 'sipoc' | 'pfmea'>('turtle');
  const [isEditingMeta, setIsEditingMeta] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [docSearch, setDocSearch] = useState('');

  // New SIPOC step draft state
  const [stepTitle, setStepTitle] = useState('');
  const [stepOwner, setStepOwner] = useState('');
  const [stepControlPoint, setStepControlPoint] = useState('');
  const [stepRecord, setStepRecord] = useState('');

  // Add Process modal form state
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<ProcessCategory>('COP');
  const [newOwner, setNewOwner] = useState('');
  const [newObjective, setNewObjective] = useState('');
  const [newIso, setNewIso] = useState('');
  const [newIatf, setNewIatf] = useState('');
  const [formError, setFormError] = useState('');

  // Edit Meta form state
  const [editDraft, setEditDraft] = useState<{
    code: string;
    name: string;
    category: ProcessCategory;
    owner: string;
    objective: string;
    iso: string;
    iatf: string;
  } | null>(null);

  useEffect(() => {
    if (initialSelectedProcessId) {
      setSelectedProcessId(initialSelectedProcessId);
      setIsEditingMeta(false);
      setConfirmDeleteId(null);
      onClearInitialProcessId?.();
    }
  }, [initialSelectedProcessId, onClearInitialProcessId]);

  const kpiCountByProcess = useMemo(() => {
    const map = new Map<string, number>();
    for (const k of kpis) {
      map.set(k.processId, (map.get(k.processId) || 0) + 1);
    }
    return map;
  }, [kpis]);

  const totalLinkedDocs = useMemo(() => {
    const ids = new Set<string>();
    for (const p of processes) {
      for (const id of p.linkedDocIds || []) ids.add(id);
    }
    return ids.size;
  }, [processes]);

  const filteredProcesses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return processes.filter((p) => {
      if (filterCategory !== 'ALL' && p.category !== filterCategory) return false;
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.owner.toLowerCase().includes(q) ||
        p.isoClauses.some((c) => c.toLowerCase().includes(q)) ||
        p.iatfClauses.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [processes, filterCategory, searchQuery]);

  const mpList = useMemo(
    () => filteredProcesses.filter((p) => p.category === 'MP'),
    [filteredProcesses],
  );
  const copList = useMemo(
    () => filteredProcesses.filter((p) => p.category === 'COP'),
    [filteredProcesses],
  );
  const spList = useMemo(
    () => filteredProcesses.filter((p) => p.category === 'SP'),
    [filteredProcesses],
  );

  const counts = useMemo(
    () => {
      let totalPfmea = 0;
      let highApCount = 0;
      for (const p of processes) {
        const pf = p.pfmea || [];
        totalPfmea += pf.length;
        for (const item of pf) {
          if (item.actionPriority === 'H' && item.status !== 'تکمیل‌شده') {
            highApCount += 1;
          }
        }
      }
      return {
        total: processes.length,
        mp: processes.filter((p) => p.category === 'MP').length,
        cop: processes.filter((p) => p.category === 'COP').length,
        sp: processes.filter((p) => p.category === 'SP').length,
        totalPfmea,
        highApCount,
      };
    },
    [processes],
  );

  const selectedProcess = useMemo(
    () => processes.find((p) => p.id === selectedProcessId) || null,
    [processes, selectedProcessId],
  );

  const selectedKpis = useMemo(
    () => (selectedProcess ? kpis.filter((k) => k.processId === selectedProcess.id) : []),
    [kpis, selectedProcess],
  );

  const filteredDocsForPicker = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (d) =>
        d.docCode.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        d.driveName.toLowerCase().includes(q),
    );
  }, [documents, docSearch]);

  const openProcessDrawer = (proc: QmsProcess) => {
    setSelectedProcessId(proc.id);
    setDrawerTab('turtle');
    setIsEditingMeta(false);
    setConfirmDeleteId(null);
    setDocSearch('');
    setStepTitle('');
    setStepOwner('');
    setStepControlPoint('');
    setStepRecord('');
  };

  const getActiveSipoc = (proc: QmsProcess): ProcessSipoc => ({
    suppliers: proc.sipoc?.suppliers || [],
    inputs: proc.sipoc?.inputs || [],
    steps: proc.sipoc?.steps || [],
    outputs: proc.sipoc?.outputs || [],
    customers: proc.sipoc?.customers || [],
  });

  const handleUpdateSipocList = (
    key: 'suppliers' | 'inputs' | 'outputs' | 'customers',
    items: string[],
  ) => {
    if (!selectedProcess) return;
    const current = getActiveSipoc(selectedProcess);
    onUpdateProcess(selectedProcess.id, {
      sipoc: { ...current, [key]: items },
    });
  };

  const handleSyncSipocFromTurtle = () => {
    if (!selectedProcess) return;
    const current = getActiveSipoc(selectedProcess);
    onUpdateProcess(selectedProcess.id, {
      sipoc: {
        ...current,
        inputs: Array.from(new Set([...current.inputs, ...(selectedProcess.inputs || [])])),
        outputs: Array.from(new Set([...current.outputs, ...(selectedProcess.outputs || [])])),
      },
    });
  };

  const handleAddSipocStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProcess || !stepTitle.trim()) return;
    const current = getActiveSipoc(selectedProcess);
    const nextStep: SipocStep = {
      id: generateId('stp'),
      order: current.steps.length + 1,
      title: stepTitle.trim(),
      owner: stepOwner.trim() || selectedProcess.owner,
      controlPoint: stepControlPoint.trim(),
      record: stepRecord.trim(),
    };
    onUpdateProcess(selectedProcess.id, {
      sipoc: { ...current, steps: [...current.steps, nextStep] },
    });
    setStepTitle('');
    setStepOwner('');
    setStepControlPoint('');
    setStepRecord('');
  };

  const handleUpdateSipocStep = (stepId: string, patch: Partial<SipocStep>) => {
    if (!selectedProcess) return;
    const current = getActiveSipoc(selectedProcess);
    onUpdateProcess(selectedProcess.id, {
      sipoc: {
        ...current,
        steps: current.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
      },
    });
  };

  const handleMoveSipocStep = (index: number, direction: -1 | 1) => {
    if (!selectedProcess) return;
    const current = getActiveSipoc(selectedProcess);
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= current.steps.length) return;
    const next = [...current.steps];
    [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
    onUpdateProcess(selectedProcess.id, {
      sipoc: {
        ...current,
        steps: next.map((s, i) => ({ ...s, order: i + 1 })),
      },
    });
  };

  const handleDeleteSipocStep = (stepId: string) => {
    if (!selectedProcess) return;
    const current = getActiveSipoc(selectedProcess);
    const next = current.steps
      .filter((s) => s.id !== stepId)
      .map((s, i) => ({ ...s, order: i + 1 }));
    onUpdateProcess(selectedProcess.id, {
      sipoc: { ...current, steps: next },
    });
  };

  const startEditMeta = (proc: QmsProcess) => {
    setEditDraft({
      code: proc.code,
      name: proc.name,
      category: proc.category,
      owner: proc.owner,
      objective: proc.objective,
      iso: proc.isoClauses.join(', '),
      iatf: proc.iatfClauses.join(', '),
    });
    setIsEditingMeta(true);
  };

  const saveEditMeta = () => {
    if (!selectedProcess || !editDraft) return;
    if (!editDraft.code.trim() || !editDraft.name.trim()) return;
    onUpdateProcess(selectedProcess.id, {
      code: editDraft.code.trim(),
      name: editDraft.name.trim(),
      category: editDraft.category,
      owner: editDraft.owner.trim() || 'تعیین‌نشده',
      objective: editDraft.objective.trim(),
      isoClauses: editDraft.iso
        .split(/[,،]/)
        .map((s) => s.trim())
        .filter(Boolean),
      iatfClauses: editDraft.iatf
        .split(/[,،]/)
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setIsEditingMeta(false);
  };

  const handleAddTurtleItem = (key: TurtleListKey, value: string) => {
    if (!selectedProcess) return;
    const current = selectedProcess[key] || [];
    onUpdateProcess(selectedProcess.id, {
      [key]: [...current, value],
    });
  };

  const handleRemoveTurtleItem = (key: TurtleListKey, index: number) => {
    if (!selectedProcess) return;
    const current = selectedProcess[key] || [];
    onUpdateProcess(selectedProcess.id, {
      [key]: current.filter((_, idx) => idx !== index),
    });
  };

  const handleToggleLinkedDoc = (docId: string) => {
    if (!selectedProcess) return;
    const current = selectedProcess.linkedDocIds || [];
    const exists = current.includes(docId);
    onUpdateProcess(selectedProcess.id, {
      linkedDocIds: exists ? current.filter((id) => id !== docId) : [...current, docId],
    });
  };

  const handleCreateProcess = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newName.trim()) {
      setFormError('کد فرآیند و نام فرآیند الزامی است.');
      return;
    }
    const created: QmsProcess = {
      id: generateId('proc'),
      code: newCode.trim().toUpperCase(),
      name: newName.trim(),
      category: newCategory,
      owner: newOwner.trim() || 'تعیین‌نشده',
      objective: newObjective.trim(),
      isoClauses: newIso
        .split(/[,،]/)
        .map((s) => s.trim())
        .filter(Boolean),
      iatfClauses: newIatf
        .split(/[,،]/)
        .map((s) => s.trim())
        .filter(Boolean),
      inputs: [],
      outputs: [],
      resources: [],
      competencies: [],
      methods: [],
      risks: [],
      linkedDocIds: [],
    };
    onAddProcess(created);
    setShowAddModal(false);
    setNewCode('');
    setNewName('');
    setNewCategory('COP');
    setNewOwner('');
    setNewObjective('');
    setNewIso('');
    setNewIatf('');
    setFormError('');
    openProcessDrawer(created);
  };

  const renderProcessCard = (proc: QmsProcess, showFlowBadge?: boolean) => {
    const kpiCount = kpiCountByProcess.get(proc.id) || 0;
    const docCount = proc.linkedDocIds?.length || 0;
    const stepCount = proc.sipoc?.steps?.length || 0;
    const pfmeaItems = proc.pfmea || [];
    const pfmeaCount = pfmeaItems.length;
    const hasHighAp = pfmeaItems.some(
      (item) => item.actionPriority === 'H' && item.status !== 'تکمیل‌شده',
    );
    const allClauses = [...proc.isoClauses, ...proc.iatfClauses];
    const clausePreview = allClauses.slice(0, 2).join(' · ');

    return (
      <button
        key={proc.id}
        type="button"
        onClick={() => openProcessDrawer(proc)}
        className="group text-right w-full bg-white border border-slate-200 hover:border-teal-600/60 hover:shadow-sm rounded-xl p-4 transition-all flex flex-col justify-between gap-3 cursor-pointer h-full"
      >
        <div className="space-y-2 w-full">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-mono font-bold text-teal-700 tabular-nums">
              {proc.code}
            </span>
            {hasHighAp ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-700">
                <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
                ریسک بالا (H)
              </span>
            ) : showFlowBadge ? (
              <span className="text-[10px] font-medium text-slate-400">
                مرحله مشتری‌محور
              </span>
            ) : clausePreview ? (
              <span className="font-mono text-[11px] text-slate-400 tabular-nums truncate">
                {clausePreview}
              </span>
            ) : null}
          </div>
          <h3 className="text-sm font-semibold text-slate-900 group-hover:text-teal-800 leading-snug">
            {proc.name}
          </h3>
          <div className="text-xs text-slate-500 truncate">{proc.owner}</div>
        </div>

        <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500 w-full">
          <span className="tabular-nums truncate">
            {kpiCount} شاخص · {stepCount} گام · {pfmeaCount} ریسک · {docCount} سند
          </span>
          <span className="text-teal-700 font-medium opacity-80 group-hover:opacity-100 whitespace-nowrap">
            جزئیات
          </span>
        </div>
      </button>
    );
  };

  const getTurtleSectionMeta = (key: TurtleListKey) =>
    TURTLE_SECTIONS.find((s) => s.key === key)!;

  return (
    <div className="space-y-6">
      {/* Header & Summary Strip */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            نقشه فرآیندها و نمودار لاک‌پشتی
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            معماری فرآیندهای تولید قطعات مطابق ترکیب ISO 9001:2015 و IATF 16949:2016 — برای مشاهده و ویرایش نمودار لاک‌پشتی روی هر فرآیند کلیک کنید.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          افزودن فرآیند جدید
        </button>
      </div>

      {/* Compact Metric Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">کل فرآیندها</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {counts.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">مدیریتی (MP)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {counts.mp}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">اصلی مشتری‌محور (COP)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-teal-700 mt-1">
            {counts.cop}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">پشتیبانی (SP)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {counts.sp}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">ریسک‌های PFMEA</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1 flex items-baseline gap-2">
            <span>{counts.totalPfmea}</span>
            {counts.highApCount > 0 && (
              <span className="text-[11px] font-sans font-semibold text-red-700">
                {counts.highApCount} اولویت H
              </span>
            )}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">اسناد متصل‌شده</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {totalLinkedDocs}
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'ALL', label: 'همه فرآیندها' },
              { id: 'MP', label: 'مدیریتی (MP)' },
              { id: 'COP', label: 'اصلی (COP)' },
              { id: 'SP', label: 'پشتیبانی (SP)' },
            ] as const
          ).map((tab) => {
            const active = filterCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterCategory(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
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

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجو در کد، نام، مالک یا بند استاندارد..."
            className="w-full pr-9 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
          />
        </div>
      </div>

      {/* Empty Search Result */}
      {filteredProcesses.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">
            هیچ فرآیندی مطابق جستجوی فعلی پیدا نشد.
          </p>
        </div>
      ) : filterCategory === 'ALL' && !searchQuery.trim() ? (
        /* Full IATF 16949 Architecture Map */
        <div className="space-y-4">
          {/* Band 1: Management Processes */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {PROCESS_CATEGORY_LABELS.MP}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  رهبری، تعیین اهداف، مدیریت ریسک، ممیزی داخلی و بهبود مستمر
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {mpList.length} فرآیند
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {mpList.map((proc) => renderProcessCard(proc))}
            </div>
          </section>

          {/* Flow Indicator Down */}
          <div className="flex items-center justify-center gap-2 text-xs text-slate-500 py-0.5">
            <ArrowDown className="w-4 h-4 text-teal-700" />
            <span>هدایت استراتژیک، خط‌مشی، اهداف کیفیت و نتایج ممیزی</span>
            <ArrowDown className="w-4 h-4 text-teal-700" />
          </div>

          {/* Band 2: Customer-Oriented Processes (RTL Flow) */}
          <section className="bg-slate-100/70 border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {PROCESS_CATEGORY_LABELS.COP}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  زنجیره ارزش اصلی از دریافت سفارش تا تولید، کنترل کیفیت، ارسال و رضایت مشتری
                </p>
              </div>
              <span className="font-mono text-xs text-teal-700 font-semibold tabular-nums">
                {copList.length} فرآیند
              </span>
            </div>

            <div className="flex flex-col xl:flex-row items-stretch gap-3">
              {/* Start Gate: Customer Requirements (Right side in RTL) */}
              <div className="xl:w-32 shrink-0 bg-slate-900 text-white rounded-xl p-4 flex flex-col items-center justify-center text-center gap-1.5">
                <span className="text-xs font-bold leading-snug">
                  نیازمندی‌ها و الزامات مشتری
                </span>
                <span className="text-[11px] text-slate-300 font-mono">
                  RFQ / CSR
                </span>
              </div>

              <div className="hidden xl:flex items-center text-teal-700 shrink-0">
                <ArrowLeft className="w-5 h-5" />
              </div>

              {/* COP Cards Chain */}
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {copList.map((proc) => (
                  <div key={proc.id} className="relative flex">
                    {renderProcessCard(proc, true)}
                  </div>
                ))}
              </div>

              <div className="hidden xl:flex items-center text-teal-700 shrink-0">
                <ArrowLeft className="w-5 h-5" />
              </div>

              {/* End Gate: Customer Satisfaction (Left side in RTL) */}
              <div className="xl:w-32 shrink-0 bg-teal-700 text-white rounded-xl p-4 flex flex-col items-center justify-center text-center gap-1.5">
                <span className="text-xs font-bold leading-snug">
                  رضایت و بازخورد مشتری
                </span>
                <span className="text-[11px] text-teal-100 font-mono">
                  OTD / PPM
                </span>
              </div>
            </div>
          </section>

          {/* Flow Indicator Up */}
          <div className="flex items-center justify-center gap-2 text-xs text-slate-500 py-0.5">
            <ArrowUp className="w-4 h-4 text-teal-700" />
            <span>پشتیبانی منابع انسانی، تجهیزات، متروولوژی، مدارک و کنترل محصول نامنطبق</span>
            <ArrowUp className="w-4 h-4 text-teal-700" />
          </div>

          {/* Band 3: Support Processes */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {PROCESS_CATEGORY_LABELS.SP}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  زیرساخت‌های ضروری برای عملکرد پایدار فرآیندهای اصلی و مدیریتی
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {spList.length} فرآیند
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
              {spList.map((proc) => renderProcessCard(proc))}
            </div>
          </section>
        </div>
      ) : (
        /* Filtered Grid View */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filteredProcesses.map((proc) => renderProcessCard(proc))}
        </div>
      )}

      {/* Turtle Diagram Slide-over Drawer */}
      {selectedProcess && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setSelectedProcessId(null)}
          />
          <div className="relative z-10 w-full max-w-5xl bg-slate-50 h-full overflow-y-auto shadow-2xl border-r border-slate-200 flex flex-col">
            {/* Drawer Header */}
            <div className="sticky top-0 z-20 bg-white border-b border-slate-200 px-5 lg:px-7 py-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-bold text-teal-700">
                    {selectedProcess.code}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-600">
                    {PROCESS_CATEGORY_LABELS[selectedProcess.category]}
                  </span>
                  {selectedProcess.isoClauses.length > 0 && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-500">
                        ISO {selectedProcess.isoClauses.join(', ')}
                      </span>
                    </>
                  )}
                  {selectedProcess.iatfClauses.length > 0 && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-500">
                        IATF {selectedProcess.iatfClauses.join(', ')}
                      </span>
                    </>
                  )}
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-1">
                  {selectedProcess.name}
                </h3>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    isEditingMeta ? setIsEditingMeta(false) : startEditMeta(selectedProcess)
                  }
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {isEditingMeta ? 'انصراف' : 'ویرایش مشخصات'}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedProcessId(null)}
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                  aria-label="بستن"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-5 lg:p-7 space-y-6 flex-1">
              {/* Optional Inline Metadata Editor */}
              {isEditingMeta && editDraft && (
                <div className="bg-white border border-teal-200 rounded-xl p-5 space-y-4">
                  <div className="text-sm font-bold text-slate-900">
                    ویرایش اطلاعات پایه فرآیند
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        کد فرآیند
                      </label>
                      <input
                        type="text"
                        value={editDraft.code}
                        onChange={(e) => setEditDraft({ ...editDraft, code: e.target.value })}
                        className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        دسته‌بندی
                      </label>
                      <select
                        value={editDraft.category}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            category: e.target.value as ProcessCategory,
                          })
                        }
                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      >
                        <option value="MP">مدیریتی (MP)</option>
                        <option value="COP">اصلی مشتری‌محور (COP)</option>
                        <option value="SP">پشتیبانی (SP)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        مالک / مسئول فرآیند
                      </label>
                      <input
                        type="text"
                        value={editDraft.owner}
                        onChange={(e) => setEditDraft({ ...editDraft, owner: e.target.value })}
                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      نام فرآیند
                    </label>
                    <input
                      type="text"
                      value={editDraft.name}
                      onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      هدف فرآیند
                    </label>
                    <textarea
                      rows={2}
                      value={editDraft.objective}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, objective: e.target.value })
                      }
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        بندهای ISO 9001 (با کاما جدا کنید)
                      </label>
                      <input
                        type="text"
                        value={editDraft.iso}
                        onChange={(e) => setEditDraft({ ...editDraft, iso: e.target.value })}
                        className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        بندهای IATF 16949 (با کاما جدا کنید)
                      </label>
                      <input
                        type="text"
                        value={editDraft.iatf}
                        onChange={(e) => setEditDraft({ ...editDraft, iatf: e.target.value })}
                        className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingMeta(false)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      انصراف
                    </button>
                    <button
                      type="button"
                      onClick={saveEditMeta}
                      className="px-4 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      ذخیره تغییرات
                    </button>
                  </div>
                </div>
              )}

              {/* Drawer Tabs: Turtle Diagram vs SIPOC vs PFMEA */}
              <div className="bg-white border border-slate-200 rounded-xl p-1.5 inline-flex flex-wrap items-center gap-1 self-start">
                <button
                  type="button"
                  onClick={() => setDrawerTab('turtle')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    drawerTab === 'turtle'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  نمودار لاک‌پشتی (Turtle)
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('sipoc')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    drawerTab === 'sipoc'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  گام‌های اجرایی و SIPOC ({selectedProcess.sipoc?.steps?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('pfmea')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    drawerTab === 'pfmea'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  ریسک و PFMEA ({selectedProcess.pfmea?.length || 0})
                </button>
              </div>

              {drawerTab === 'turtle' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900">
                    نمودار لاک‌پشتی فرآیند (IATF 16949 Turtle Diagram)
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    تمام موارد به‌صورت زنده قابل افزودن و حذف هستند
                  </span>
                </div>

                {/* Top Legs: With What & With Whom */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(['resources', 'competencies'] as const).map((key) => {
                    const meta = getTurtleSectionMeta(key);
                    return (
                      <TurtleListEditor
                        key={key}
                        title={meta.title}
                        subtitle={meta.subtitle}
                        items={selectedProcess[key] || []}
                        placeholder={meta.placeholder}
                        onAdd={(v) => handleAddTurtleItem(key, v)}
                        onRemove={(idx) => handleRemoveTurtleItem(key, idx)}
                      />
                    );
                  })}
                </div>

                {/* Center Row: Inputs -> Core Process -> Outputs */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-stretch">
                  <TurtleListEditor
                    title={getTurtleSectionMeta('inputs').title}
                    subtitle={getTurtleSectionMeta('inputs').subtitle}
                    items={selectedProcess.inputs || []}
                    placeholder={getTurtleSectionMeta('inputs').placeholder}
                    onAdd={(v) => handleAddTurtleItem('inputs', v)}
                    onRemove={(idx) => handleRemoveTurtleItem('inputs', idx)}
                  />

                  {/* Process Core Hub */}
                  <div className="bg-slate-900 text-white rounded-xl p-5 flex flex-col justify-between gap-4 border border-slate-800">
                    <div>
                      <div className="text-xs font-mono text-teal-300 font-semibold">
                        {selectedProcess.code}
                      </div>
                      <h5 className="text-base font-bold mt-1 leading-snug">
                        {selectedProcess.name}
                      </h5>
                      <p className="text-xs text-slate-300 leading-relaxed mt-3">
                        {selectedProcess.objective || 'هدفی برای این فرآیند ثبت نشده است.'}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-700/80 text-xs space-y-1">
                      <div className="text-slate-400">صاحب فرآیند:</div>
                      <div className="font-semibold text-white">
                        {selectedProcess.owner}
                      </div>
                    </div>
                  </div>

                  <TurtleListEditor
                    title={getTurtleSectionMeta('outputs').title}
                    subtitle={getTurtleSectionMeta('outputs').subtitle}
                    items={selectedProcess.outputs || []}
                    placeholder={getTurtleSectionMeta('outputs').placeholder}
                    onAdd={(v) => handleAddTurtleItem('outputs', v)}
                    onRemove={(idx) => handleRemoveTurtleItem('outputs', idx)}
                  />
                </div>

                {/* Bottom Legs: How & With What Indicators (KPIs) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <TurtleListEditor
                    title={getTurtleSectionMeta('methods').title}
                    subtitle={getTurtleSectionMeta('methods').subtitle}
                    items={selectedProcess.methods || []}
                    placeholder={getTurtleSectionMeta('methods').placeholder}
                    onAdd={(v) => handleAddTurtleItem('methods', v)}
                    onRemove={(idx) => handleRemoveTurtleItem('methods', idx)}
                  />

                  {/* Linked KPIs Leg */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-3 h-full">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          معیارهای ارزیابی (KPI)
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          شاخص‌های کلیدی عملکرد متصل به این فرآیند
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProcessId(null);
                          onOpenKpi(undefined, selectedProcess.id);
                        }}
                        className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        داشبورد KPI
                      </button>
                    </div>

                    {selectedKpis.length === 0 ? (
                      <div className="text-xs text-slate-400 py-3">
                        شاخصی به این فرآیند متصل نیست. می‌توانید از داشبورد KPI شاخص جدید تعریف کنید.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {selectedKpis.map((kpi) => {
                          const latest = getLatestEntry(kpi);
                          const st = getKpiStatusText(kpi);
                          return (
                            <button
                              key={kpi.id}
                              type="button"
                              onClick={() => {
                                setSelectedProcessId(null);
                                onOpenKpi(kpi.id, selectedProcess.id);
                              }}
                              className="w-full text-right bg-slate-50 hover:bg-teal-50/70 border border-slate-200/80 hover:border-teal-300 rounded-lg px-3 py-2.5 transition-colors cursor-pointer flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 truncate">
                                  <span className="font-mono text-teal-700 ml-1.5">
                                    {kpi.code}
                                  </span>
                                  {kpi.name}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                                  هدف: {kpi.direction === 'higher' ? '≥' : '≤'} {kpi.target}{' '}
                                  {kpi.unit}
                                </div>
                              </div>
                              <div className="text-left shrink-0">
                                <div className="text-xs font-bold font-mono tabular-nums text-slate-900">
                                  {latest ? `${latest.value} ${kpi.unit}` : '—'}
                                </div>
                                <div className={`text-[11px] font-medium ${st.textClass}`}>
                                  {st.label}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Risks Row */}
                <TurtleListEditor
                  title={getTurtleSectionMeta('risks').title}
                  subtitle={getTurtleSectionMeta('risks').subtitle}
                  items={selectedProcess.risks || []}
                  placeholder={getTurtleSectionMeta('risks').placeholder}
                  onAdd={(v) => handleAddTurtleItem('risks', v)}
                  onRemove={(idx) => handleRemoveTurtleItem('risks', idx)}
                  compact
                />
              </div>
              ) : drawerTab === 'sipoc' ? (
                /* SIPOC & Standard Execution Steps Tab */
                (() => {
                  const sipoc = getActiveSipoc(selectedProcess);
                  return (
                    <div className="space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900">
                            مدل SIPOC و توالی گام‌های اجرایی استاندارد فرآیند
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            تأمین‌کنندگان، ورودی‌ها، مراحل اجرایی کنترل‌شده، خروجی‌ها و مشتریان داخلی/خارجی
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleSyncSipocFromTurtle}
                          className="px-3 py-1.5 text-xs font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          همگام‌سازی ورودی/خروجی از لاک‌پشتی
                        </button>
                      </div>

                      {/* S - I - O - C Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <TurtleListEditor
                          title="S · تأمین‌کنندگان"
                          subtitle="منابع ارائه‌دهنده ورودی"
                          items={sipoc.suppliers}
                          placeholder="مثال: واحد مهندسی، تأمین‌کننده..."
                          onAdd={(v) =>
                            handleUpdateSipocList('suppliers', [...sipoc.suppliers, v])
                          }
                          onRemove={(idx) =>
                            handleUpdateSipocList(
                              'suppliers',
                              sipoc.suppliers.filter((_, i) => i !== idx),
                            )
                          }
                          compact
                        />
                        <TurtleListEditor
                          title="I · ورودی‌ها"
                          subtitle="اطلاعات، مواد یا مجوزها"
                          items={sipoc.inputs}
                          placeholder="مثال: نقشه تاییدشده، بچ مواد..."
                          onAdd={(v) =>
                            handleUpdateSipocList('inputs', [...sipoc.inputs, v])
                          }
                          onRemove={(idx) =>
                            handleUpdateSipocList(
                              'inputs',
                              sipoc.inputs.filter((_, i) => i !== idx),
                            )
                          }
                          compact
                        />
                        <TurtleListEditor
                          title="O · خروجی‌ها"
                          subtitle="محصول، گزارش یا سابقه"
                          items={sipoc.outputs}
                          placeholder="مثال: قطعه سالم، گزارش بازرسی..."
                          onAdd={(v) =>
                            handleUpdateSipocList('outputs', [...sipoc.outputs, v])
                          }
                          onRemove={(idx) =>
                            handleUpdateSipocList(
                              'outputs',
                              sipoc.outputs.filter((_, i) => i !== idx),
                            )
                          }
                          compact
                        />
                        <TurtleListEditor
                          title="C · مشتریان"
                          subtitle="دریافت‌کنندگان خروجی"
                          items={sipoc.customers}
                          placeholder="مثال: انبار محصول، مشتری نهایی..."
                          onAdd={(v) =>
                            handleUpdateSipocList('customers', [...sipoc.customers, v])
                          }
                          onRemove={(idx) =>
                            handleUpdateSipocList(
                              'customers',
                              sipoc.customers.filter((_, i) => i !== idx),
                            )
                          }
                          compact
                        />
                      </div>

                      {/* P · Ordered Standard Process Steps */}
                      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h5 className="text-sm font-bold text-slate-900">
                              P · گام‌های اجرایی استاندارد (Standard Process Steps)
                            </h5>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              ترتیب مراحل تولید/اجرا، مسئول، نقطه کنترل کیفی و سابقه/فرم مرتبط
                            </p>
                          </div>
                          <span className="font-mono text-xs text-slate-400 tabular-nums">
                            {sipoc.steps.length} گام
                          </span>
                        </div>

                        {sipoc.steps.length === 0 ? (
                          <div className="border border-dashed border-slate-200 rounded-lg p-6 text-center text-xs text-slate-500">
                            هنوز گام اجرایی برای این فرآیند تعریف نشده است. از فرم پایین اولین گام را اضافه کنید.
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {sipoc.steps.map((step, idx) => (
                              <div
                                key={step.id}
                                className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <span className="w-6 h-6 rounded-md bg-teal-700 text-white text-xs font-mono font-bold flex items-center justify-center shrink-0">
                                      {idx + 1}
                                    </span>
                                    <input
                                      type="text"
                                      value={step.title}
                                      onChange={(e) =>
                                        handleUpdateSipocStep(step.id, {
                                          title: e.target.value,
                                        })
                                      }
                                      className="flex-1 min-w-0 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
                                    />
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleMoveSipocStep(idx, -1)}
                                      disabled={idx === 0}
                                      className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                                      title="انتقال به بالا"
                                    >
                                      <ChevronUp className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleMoveSipocStep(idx, 1)}
                                      disabled={idx === sipoc.steps.length - 1}
                                      className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                                      title="انتقال به پایین"
                                    >
                                      <ChevronDown className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteSipocStep(step.id)}
                                      className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                                      title="حذف گام"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  <input
                                    type="text"
                                    value={step.owner}
                                    onChange={(e) =>
                                      handleUpdateSipocStep(step.id, {
                                        owner: e.target.value,
                                      })
                                    }
                                    placeholder="مسئول اجرا"
                                    className="text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 placeholder:text-slate-400"
                                  />
                                  <input
                                    type="text"
                                    value={step.controlPoint}
                                    onChange={(e) =>
                                      handleUpdateSipocStep(step.id, {
                                        controlPoint: e.target.value,
                                      })
                                    }
                                    placeholder="نقطه کنترل / معیار پذیرش"
                                    className="text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 placeholder:text-slate-400"
                                  />
                                  <input
                                    type="text"
                                    value={step.record}
                                    onChange={(e) =>
                                      handleUpdateSipocStep(step.id, {
                                        record: e.target.value,
                                      })
                                    }
                                    placeholder="فرم / سابقه خروجی"
                                    className="text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 placeholder:text-slate-400"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Add New Step Form */}
                        <form
                          onSubmit={handleAddSipocStep}
                          className="pt-3 border-t border-slate-200 space-y-2.5"
                        >
                          <div className="text-xs font-semibold text-slate-700">
                            افزودن گام جدید
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={stepTitle}
                              onChange={(e) => setStepTitle(e.target.value)}
                              placeholder="عنوان گام اجرایی * (مثال: بازرسی نمونه اول)"
                              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                            />
                            <input
                              type="text"
                              value={stepOwner}
                              onChange={(e) => setStepOwner(e.target.value)}
                              placeholder={`مسئول اجرا (پیش‌فرض: ${selectedProcess.owner})`}
                              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                            />
                            <input
                              type="text"
                              value={stepControlPoint}
                              onChange={(e) => setStepControlPoint(e.target.value)}
                              placeholder="نقطه کنترل کیفی (مثال: تلورانس ابعاد ±0.05)"
                              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                            />
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={stepRecord}
                                onChange={(e) => setStepRecord(e.target.value)}
                                placeholder="سابقه / کد فرم مرتبط"
                                className="flex-1 min-w-0 text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                              />
                              <button
                                type="submit"
                                className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                افزودن
                              </button>
                            </div>
                          </div>
                        </form>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <PfmeaSection
                  process={selectedProcess}
                  onUpdatePfmea={(items) =>
                    onUpdateProcess(selectedProcess.id, { pfmea: items })
                  }
                />
              )}

              {/* Gradual Document Attachment Section */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-teal-700" />
                      اسناد و مدارک متصل‌شده به این فرآیند
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      اتصال تدریجی روش‌های اجرایی، دستورالعمل‌ها و فرم‌ها از فهرست مدارک یا گوگل درایو
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onConnectDrive}
                    className="px-3 py-1.5 text-xs font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FolderSync className="w-3.5 h-3.5" />
                    اتصال پوشه گوگل درایو
                  </button>
                </div>

                {documents.length === 0 ? (
                  <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-5 text-center text-xs text-slate-600 leading-relaxed">
                    هنوز سندی در فهرست مدارک ثبت نشده است. می‌توانید هر زمان که مایل بودید از دکمه «اتصال پوشه گوگل درایو» فایل‌ها را به‌صورت تدریجی اضافه و به این فرآیند متصل کنید.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={docSearch}
                        onChange={(e) => setDocSearch(e.target.value)}
                        placeholder="فیلتر اسناد بر اساس کد یا نام فایل..."
                        className="w-full pr-8 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400"
                      />
                    </div>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                      {filteredDocsForPicker.map((doc) => {
                        const checked = (selectedProcess.linkedDocIds || []).includes(doc.id);
                        return (
                          <label
                            key={doc.id}
                            className={`flex items-center gap-3 px-3 py-2 text-xs cursor-pointer transition-colors ${
                              checked ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleLinkedDoc(doc.id)}
                              className="accent-teal-700 w-4 h-4 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="font-medium text-slate-900 truncate">
                                <span className="font-mono text-teal-700 ml-1.5">
                                  {doc.docCode}
                                </span>
                                {doc.title}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {doc.driveName}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* Delete Process Zone (Inline Confirm) */}
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3">
                {confirmDeleteId === selectedProcess.id ? (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-red-700 font-medium">
                      آیا از حذف این فرآیند مطمئن هستید؟
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteProcess(selectedProcess.id);
                        setSelectedProcessId(null);
                        setConfirmDeleteId(null);
                      }}
                      className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium cursor-pointer"
                    >
                      بله، حذف شود
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-3 py-1.5 text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      انصراف
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedProcess.id)}
                    className="text-xs font-medium text-slate-500 hover:text-red-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    حذف این فرآیند
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedProcessId(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  بستن
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Process Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setShowAddModal(false)}
          />
          <form
            onSubmit={handleCreateProcess}
            className="relative z-10 w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                افزودن فرآیند جدید به نقشه
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  کد فرآیند *
                </label>
                <input
                  type="text"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="مثلاً COP-08"
                  className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  دسته‌بندی *
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as ProcessCategory)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="MP">مدیریتی (MP)</option>
                  <option value="COP">اصلی مشتری‌محور (COP)</option>
                  <option value="SP">پشتیبانی (SP)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                نام فرآیند *
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="مثلاً خدمات پس از فروش و گارانتی"
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                صاحب / مسئول فرآیند
              </label>
              <input
                type="text"
                value={newOwner}
                onChange={(e) => setNewOwner(e.target.value)}
                placeholder="مثلاً مدیر تضمین کیفیت"
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                هدف فرآیند
              </label>
              <textarea
                rows={2}
                value={newObjective}
                onChange={(e) => setNewObjective(e.target.value)}
                placeholder="شرح کوتاه ماموریت و خروجی مورد انتظار..."
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  بندهای ISO 9001
                </label>
                <input
                  type="text"
                  value={newIso}
                  onChange={(e) => setNewIso(e.target.value)}
                  placeholder="8.5.5, 9.1.2"
                  className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  بندهای IATF 16949
                </label>
                <input
                  type="text"
                  value={newIatf}
                  onChange={(e) => setNewIatf(e.target.value)}
                  placeholder="10.2.5"
                  className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ثبت و بازکردن لاک‌پشتی
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
