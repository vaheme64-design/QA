import { useMemo, useState } from 'react';
import {
  ArrowUpLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  MessageSquare,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActiveView,
  DailyTaskItem,
  DailyTaskLog,
  QmsProcess,
  TaskCadence,
} from '../types/qms';
import { exportRowsToCsv, generateId } from '../services/qmsStore';

interface DailyTasksViewProps {
  tasks: DailyTaskItem[];
  logs: Record<string, Record<string, DailyTaskLog>>;
  processes: QmsProcess[];
  onToggleTask: (dateKey: string, taskId: string) => void;
  onSaveNote: (dateKey: string, taskId: string, note: string) => void;
  onAddTask: (task: DailyTaskItem) => void;
  onDeleteTask: (taskId: string) => void;
  onOpenProcess: (processId: string) => void;
  onNavigate: (view: ActiveView) => void;
}

const CADENCE_OPTIONS: Array<{ id: 'ALL' | TaskCadence; label: string }> = [
  { id: 'روزانه', label: 'روزانه' },
  { id: 'هفتگی', label: 'هفتگی' },
  { id: 'ماهانه', label: 'ماهانه' },
  { id: 'فصلی', label: 'فصلی' },
  { id: 'ALL', label: 'همه دوره‌ها' },
];

const TARGET_VIEW_OPTIONS: Array<{
  value: DailyTaskItem['targetView'];
  label: string;
}> = [
  { value: 'ncr', label: 'عدم انطباق و 8D' },
  { value: 'audits', label: 'ممیزی و LPA' },
  { value: 'processes', label: 'نقشه فرآیندها' },
  { value: 'kpis', label: 'شاخص‌های KPI' },
  { value: 'calibration', label: 'کالیبراسیون و MSA' },
  { value: 'sqm', label: 'تأمین‌کنندگان (SQM)' },
  { value: 'documents', label: 'کنترل اسناد' },
  { value: 'reports', label: 'گزارش‌ها و PDF' },
  { value: 'manual', label: 'رویه جامع سیستم' },
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatPersianDateLabel(isoDate: string): string {
  const parsed = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  try {
    return parsed.toLocaleDateString('fa-IR', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return isoDate;
  }
}

export function DailyTasksView({
  tasks,
  logs,
  processes,
  onToggleTask,
  onSaveNote,
  onAddTask,
  onDeleteTask,
  onOpenProcess,
  onNavigate,
}: DailyTasksViewProps) {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIso);
  const [cadenceFilter, setCadenceFilter] = useState<'ALL' | TaskCadence>('روزانه');
  const [processFilter, setProcessFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'DONE'>('ALL');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCadence, setNewCadence] = useState<TaskCadence>('روزانه');
  const [newPriority, setNewPriority] = useState<DailyTaskItem['priority']>('بالا');
  const [newTime, setNewTime] = useState('');
  const [newProcedureRef, setNewProcedureRef] = useState('');
  const [newOwner, setNewOwner] = useState('وحید مهرپور');
  const [newProcessId, setNewProcessId] = useState(processes[0]?.id || '');
  const [newTargetView, setNewTargetView] = useState<DailyTaskItem['targetView']>('ncr');
  const [formError, setFormError] = useState('');

  const dayLogs = logs[selectedDate] || {};

  const uniqueProcessCodes = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tasks) {
      map.set(t.processCode, t.processName);
    }
    return Array.from(map.entries());
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (cadenceFilter !== 'ALL' && t.cadence !== cadenceFilter) return false;
      if (processFilter !== 'ALL' && t.processCode !== processFilter) return false;
      const done = Boolean(dayLogs[t.id]?.completed);
      if (statusFilter === 'PENDING' && done) return false;
      if (statusFilter === 'DONE' && !done) return false;
      return true;
    });
  }, [tasks, cadenceFilter, processFilter, statusFilter, dayLogs]);

  const stats = useMemo(() => {
    const dailyTasks = tasks.filter((t) => t.cadence === 'روزانه');
    const dailyDone = dailyTasks.filter((t) => dayLogs[t.id]?.completed).length;
    const weeklyDone = tasks.filter((t) => t.cadence === 'هفتگی' && dayLogs[t.id]?.completed).length;
    const weeklyTotal = tasks.filter((t) => t.cadence === 'هفتگی').length;
    const monthlyDone = tasks.filter((t) => t.cadence === 'ماهانه' && dayLogs[t.id]?.completed).length;
    const monthlyTotal = tasks.filter((t) => t.cadence === 'ماهانه').length;
    const pct = dailyTasks.length > 0 ? Math.round((dailyDone / dailyTasks.length) * 100) : 0;
    return {
      dailyTotal: dailyTasks.length,
      dailyDone,
      dailyPending: dailyTasks.length - dailyDone,
      weeklyDone,
      weeklyTotal,
      monthlyDone,
      monthlyTotal,
      pct,
    };
  }, [tasks, dayLogs]);

  const handleOpenNote = (taskId: string) => {
    setEditingNoteId(taskId);
    setNoteDraft(dayLogs[taskId]?.note || '');
  };

  const handleSubmitNote = (taskId: string) => {
    onSaveNote(selectedDate, taskId, noteDraft.trim());
    setEditingNoteId(null);
    setNoteDraft('');
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      setFormError('عنوان کار الزامی است.');
      return;
    }
    const chosenProc = processes.find((p) => p.id === newProcessId) || processes[0];
    const targetMeta =
      TARGET_VIEW_OPTIONS.find((o) => o.value === newTargetView) || TARGET_VIEW_OPTIONS[0];
    const created: DailyTaskItem = {
      id: generateId('tsk'),
      code: `QA-${String(tasks.length + 1).padStart(2, '0')}`,
      title: newTitle.trim(),
      description: newDesc.trim(),
      cadence: newCadence,
      priority: newPriority,
      scheduledTime: newTime.trim() || undefined,
      procedureRef: newProcedureRef.trim() || 'PS-001',
      processId: chosenProc?.id || 'ksa_sp_04',
      processCode: chosenProc?.code || 'SP-04',
      processName: chosenProc?.name || 'پشتیبانی تضمین کیفیت',
      owner: newOwner.trim() || 'وحید مهرپور',
      targetView: targetMeta.value,
      targetViewLabel: targetMeta.label,
    };
    onAddTask(created);
    setShowAddModal(false);
    setNewTitle('');
    setNewDesc('');
    setNewTime('');
    setNewProcedureRef('');
    setFormError('');
  };

  const handleExportCsv = () => {
    const headers = ['کد', 'دوره', 'عنوان', 'فرآیند', 'مرجع روش اجرایی', 'مسئول', 'اولویت', 'وضعیت', 'یادداشت'];
    const rows = filteredTasks.map((t) => {
      const log = dayLogs[t.id];
      return [
        t.code,
        t.cadence,
        t.title,
        `${t.processCode} - ${t.processName}`,
        t.procedureRef,
        t.owner,
        t.priority,
        log?.completed ? 'انجام‌شده' : 'انجام‌نشده',
        log?.note || '',
      ];
    });
    exportRowsToCsv(`QA-Daily-Tasks-${selectedDate}.csv`, headers, rows);
  };

  const handleJumpToProcess = (task: DailyTaskItem) => {
    const exact = processes.find((p) => p.id === task.processId);
    const byCode = processes.find((p) => p.code === task.processCode);
    const matched = exact || byCode;
    if (matched) {
      onOpenProcess(matched.id);
    } else {
      onNavigate('processes');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            کارهای روزانه و دوره‌ای تضمین کیفیت
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            منوی سمت راست «ماژول‌های سیستم» است و این صفحه فهرست عملیاتی کارهای روزانه، هفتگی و ماهانه تضمین کیفیت را مستقیماً به فرآیندهای شرکت کوثر صنعت ابرار متصل می‌کند.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs">
            <CalendarDays className="w-4 h-4 text-teal-700 shrink-0" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || getTodayIso())}
              className="text-xs font-mono text-slate-800 bg-transparent outline-none cursor-pointer"
            />
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            خروجی CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            افزودن کار جدید
          </button>
        </div>
      </div>

      {/* Date Subtitle + Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>پیشرفت کارهای روزانه</span>
            <span className="font-mono font-bold text-teal-700 tabular-nums">{stats.pct}%</span>
          </div>
          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-teal-700 rounded-full transition-all duration-300"
              style={{ width: `${stats.pct}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            {formatPersianDateLabel(selectedDate)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs text-slate-500">کارهای روزانه انجام‌شده</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {stats.dailyDone} / {stats.dailyTotal}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {stats.dailyPending} مورد در انتظار انجام
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs text-slate-500">کنترل‌های هفتگی (LPA / PPM / SQM)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {stats.weeklyDone} / {stats.weeklyTotal}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">ثبت‌شده برای تاریخ انتخابی</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs text-slate-500">تعهدات ماهانه</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {stats.monthlyDone} / {stats.monthlyTotal}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">LPA سطح ۳ · KPI · FR-124 · AVL</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          {CADENCE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setCadenceFilter(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                cadenceFilter === opt.id
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={processFilter}
            onChange={(e) => setProcessFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700"
          >
            <option value="ALL">همه فرآیندها</option>
            {uniqueProcessCodes.map(([code, name]) => (
              <option key={code} value={code}>
                {code} · {name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'PENDING' | 'DONE')}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700"
          >
            <option value="ALL">همه وضعیت‌ها</option>
            <option value="PENDING">فقط انجام‌نشده‌ها</option>
            <option value="DONE">فقط تکمیل‌شده‌ها</option>
          </select>
        </div>
      </div>

      {/* Checklist Rows */}
      <div className="space-y-3">
        {filteredTasks.map((task) => {
          const log = dayLogs[task.id];
          const done = Boolean(log?.completed);
          const isEditingNote = editingNoteId === task.id;
          const isConfirmDelete = confirmDeleteId === task.id;

          return (
            <article
              key={task.id}
              className={`bg-white border rounded-xl p-4 transition-colors ${
                done ? 'border-emerald-200 bg-emerald-50/20' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                {/* Right side: Checkbox + Details */}
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onToggleTask(selectedDate, task.id)}
                    className="mt-0.5 shrink-0 cursor-pointer transition-colors"
                    title={done ? 'علامت‌زدن به‌عنوان انجام‌نشده' : 'ثبت انجام کار'}
                  >
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-300 hover:text-teal-600" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                      <span className="font-mono font-bold text-teal-700">{task.code}</span>
                      <span className="text-slate-500">{task.cadence}</span>
                      {task.scheduledTime && (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Clock className="w-3 h-3" />
                          {task.scheduledTime}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          task.priority === 'بالا'
                            ? 'text-red-700'
                            : task.priority === 'متوسط'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            task.priority === 'بالا'
                              ? 'bg-red-600'
                              : task.priority === 'متوسط'
                              ? 'bg-amber-500'
                              : 'bg-slate-400'
                          }`}
                        />
                        اولویت {task.priority}
                      </span>
                      <span className="font-mono text-slate-400">{task.procedureRef}</span>
                    </div>

                    <h3
                      className={`text-sm font-semibold leading-snug ${
                        done ? 'text-slate-500 line-through' : 'text-slate-900'
                      }`}
                    >
                      {task.title}
                    </h3>

                    {task.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">{task.description}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500">
                      <button
                        type="button"
                        onClick={() => handleJumpToProcess(task)}
                        className="text-teal-700 hover:underline font-medium cursor-pointer"
                      >
                        فرآیند: {task.processCode} — {task.processName}
                      </button>
                      <span>مسئول: {task.owner}</span>
                      {done && log?.completedAt && (
                        <span className="text-emerald-700 font-medium">
                          انجام‌شده در {log.completedAt}
                        </span>
                      )}
                    </div>

                    {/* Saved Note Display */}
                    {log?.note && !isEditingNote && (
                      <div className="mt-2 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 text-xs text-slate-700">
                        <span className="font-semibold text-slate-500 ml-1.5">یادداشت:</span>
                        {log.note}
                      </div>
                    )}

                    {/* Note Editor */}
                    {isEditingNote && (
                      <div className="mt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder="ثبت توضیح، نتیجه بررسی یا شماره فرم..."
                          className="flex-1 text-xs bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-800"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSubmitNote(task.id)}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer inline-flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            ثبت
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className="px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                          >
                            لغو
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Left side: Quick Actions */}
                <div className="flex flex-wrap lg:flex-col items-center lg:items-end gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                  <button
                    type="button"
                    onClick={() => onNavigate(task.targetView)}
                    className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    انجام در «{task.targetViewLabel}»
                    <ArrowUpLeft className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenNote(task.id)}
                      className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      یادداشت
                    </button>

                    {!isConfirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(task.id)}
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                        title="حذف کار"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTask(task.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                        >
                          حذف
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-1 text-[11px] text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                        >
                          انصراف
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}

        {filteredTasks.length === 0 && (
          <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-sm text-slate-500">
            هیچ کاری با فیلتر انتخاب‌شده یافت نشد.
          </div>
        )}
      </div>

      {/* Add Task Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTask}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                افزودن کار جدید تضمین کیفیت
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2">
                {formError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">عنوان کار *</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="مثال: کنترل تست مخرب جوش شیفت صبح"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">شرح عملیات</label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="گام‌ها، فرم مرجع یا خروجی مورد انتظار..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">دوره تکرار</label>
                  <select
                    value={newCadence}
                    onChange={(e) => setNewCadence(e.target.value as TaskCadence)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <option value="روزانه">روزانه</option>
                    <option value="هفتگی">هفتگی</option>
                    <option value="ماهانه">ماهانه</option>
                    <option value="فصلی">فصلی</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">اولویت</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as DailyTaskItem['priority'])}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <option value="بالا">بالا</option>
                    <option value="متوسط">متوسط</option>
                    <option value="عادی">عادی</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">فرآیند مرتبط</label>
                  <select
                    value={newProcessId}
                    onChange={(e) => setNewProcessId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  >
                    {processes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} · {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">ماژول اجرا در سامانه</label>
                  <select
                    value={newTargetView}
                    onChange={(e) =>
                      setNewTargetView(e.target.value as DailyTaskItem['targetView'])
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  >
                    {TARGET_VIEW_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">ساعت / زمان</label>
                  <input
                    type="text"
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    placeholder="۰۸:۳۰"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">مرجع روش (PS/FR)</label>
                  <input
                    type="text"
                    value={newProcedureRef}
                    onChange={(e) => setNewProcedureRef(e.target.value)}
                    placeholder="PS-026-02"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">مسئول</label>
                  <input
                    type="text"
                    value={newOwner}
                    onChange={(e) => setNewOwner(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ذخیره کار جدید
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
