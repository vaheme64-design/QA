import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CalendarRange,
  Check,
  Code2,
  Diamond,
  Download,
  Edit3,
  FileSpreadsheet,
  Flag,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AnnualObjectiveItem,
  BpmTransformationItem,
  MspWbsTask,
  QmsProcess,
  StrategicProjectItem,
  StrategicProjectType,
} from '../types/qms';
import { exportRowsToCsv, generateId } from '../services/qmsStore';

interface MspGanttSectionProps {
  year: string;
  projects: StrategicProjectItem[];
  objectives: AnnualObjectiveItem[];
  bpmTransformations: BpmTransformationItem[];
  processes: QmsProcess[];
  onSaveProjects: (projects: StrategicProjectItem[]) => void;
  onOpenProcess: (processId: string) => void;
}

function parseDateMs(iso: string): number {
  const t = new Date(`${iso}T00:00:00`).getTime();
  return Number.isNaN(t) ? Date.now() : t;
}

function diffDaysInclusive(start: string, end: string): number {
  const s = parseDateMs(start);
  const e = parseDateMs(end);
  if (e < s) return 1;
  return Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1);
}

export function computeProjectProgress(project: StrategicProjectItem): number {
  if (!project.wbsTasks || project.wbsTasks.length === 0) {
    return Math.min(100, Math.max(0, project.progressOverride ?? 0));
  }
  const totalWeight = project.wbsTasks.reduce(
    (sum, t) => sum + Math.max(1, t.durationDays || 1),
    0,
  );
  if (totalWeight === 0) return 0;
  const weighted = project.wbsTasks.reduce(
    (sum, t) => sum + Math.max(1, t.durationDays || 1) * (t.percentComplete || 0),
    0,
  );
  return Math.round(weighted / totalWeight);
}

function computePlannedProgress(project: StrategicProjectItem): number {
  const start = parseDateMs(project.startDate);
  const end = parseDateMs(project.endDate);
  const today = Date.now();
  if (today <= start) return 0;
  if (today >= end || end <= start) return 100;
  return Math.round(((today - start) / (end - start)) * 100);
}

const PERSIAN_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function downloadMspXmlFile(project: StrategicProjectItem): void {
  const tasks = project.wbsTasks;
  const uidByWbs = new Map<string, number>();
  tasks.forEach((t, idx) => uidByWbs.set(t.wbs.trim(), idx + 2));

  const resources = Array.from(new Set(tasks.map((t) => t.resource.trim()).filter(Boolean)));
  const resUidByName = new Map<string, number>();
  resources.forEach((r, idx) => resUidByName.set(r, idx + 1));

  const taskXml = tasks
    .map((t, idx) => {
      const uid = idx + 2;
      const outlineLevel = Math.max(1, t.wbs.split('.').length);
      const hours = Math.max(0, t.isMilestone ? 0 : (t.durationDays || 1) * 8);
      const predUid = t.predecessorWbs ? uidByWbs.get(t.predecessorWbs.trim()) : undefined;
      return `    <Task>
      <UID>${uid}</UID>
      <ID>${uid}</ID>
      <Name>${escapeXml(t.name)}</Name>
      <WBS>${escapeXml(t.wbs)}</WBS>
      <OutlineLevel>${outlineLevel}</OutlineLevel>
      <Start>${t.startDate}T08:00:00</Start>
      <Finish>${t.endDate}T17:00:00</Finish>
      <Duration>PT${hours}H0M0S</Duration>
      <Milestone>${t.isMilestone ? 1 : 0}</Milestone>
      <Critical>${t.isCritical ? 1 : 0}</Critical>
      <PercentComplete>${Math.min(100, Math.max(0, t.percentComplete || 0))}</PercentComplete>
      ${t.deliverable ? `<Notes>${escapeXml(`تحویل‌شدنی: ${t.deliverable}`)}</Notes>` : ''}
      ${
        predUid
          ? `<PredecessorLink><PredecessorUID>${predUid}</PredecessorUID><Type>1</Type></PredecessorLink>`
          : ''
      }
    </Task>`;
    })
    .join('\n');

  const resXml = resources
    .map(
      (name, idx) => `    <Resource>
      <UID>${idx + 1}</UID>
      <ID>${idx + 1}</ID>
      <Name>${escapeXml(name)}</Name>
      <Type>1</Type>
    </Resource>`,
    )
    .join('\n');

  const assignXml = tasks
    .map((t, idx) => {
      const rUid = resUidByName.get(t.resource.trim());
      if (!rUid) return '';
      return `    <Assignment>
      <UID>${idx + 1}</UID>
      <TaskUID>${idx + 2}</TaskUID>
      <ResourceUID>${rUid}</ResourceUID>
      <Units>1</Units>
    </Assignment>`;
    })
    .filter(Boolean)
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project">
  <Name>${escapeXml(`${project.code} - ${project.title}`)}</Name>
  <Title>${escapeXml(project.title)}</Title>
  <Manager>${escapeXml(project.owner)}</Manager>
  <StartDate>${project.startDate}T08:00:00</StartDate>
  <FinishDate>${project.endDate}T17:00:00</FinishDate>
  <HoursPerDay>8</HoursPerDay>
  <Tasks>
    <Task>
      <UID>1</UID>
      <ID>1</ID>
      <Name>${escapeXml(project.title)}</Name>
      <WBS>1</WBS>
      <OutlineLevel>1</OutlineLevel>
      <Summary>1</Summary>
      <Start>${project.startDate}T08:00:00</Start>
      <Finish>${project.endDate}T17:00:00</Finish>
      <PercentComplete>${computeProjectProgress(project)}</PercentComplete>
    </Task>
${taskXml}
  </Tasks>
  <Resources>
${resXml}
  </Resources>
  <Assignments>
${assignXml}
  </Assignments>
</Project>`;

  const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `MSP-${project.code}.xml`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const PROJECT_STATUS_STYLES: Record<
  StrategicProjectItem['status'],
  { text: string; dot: string }
> = {
  تعریف‌شده: { text: 'text-slate-600', dot: 'bg-slate-400' },
  'در حال اجرا': { text: 'text-teal-700 font-semibold', dot: 'bg-teal-600' },
  'دارای تاخیر': { text: 'text-red-700 font-bold', dot: 'bg-red-600' },
  تکمیل‌شده: { text: 'text-emerald-700 font-semibold', dot: 'bg-emerald-600' },
  'منتقل به سال بعد': { text: 'text-amber-700 font-semibold', dot: 'bg-amber-500' },
};

export function MspGanttSection({
  year,
  projects,
  objectives,
  bpmTransformations,
  processes,
  onSaveProjects,
  onOpenProcess,
}: MspGanttSectionProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    projects[0]?.id || null,
  );
  const [viewMode, setViewMode] = useState<'gantt' | 'roadmap' | 'workload'>('gantt');
  const [typeFilter, setTypeFilter] = useState<'ALL' | StrategicProjectType>('ALL');
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<string | null>(null);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(null);

  // Project Modal state
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pType, setPType] = useState<StrategicProjectType>('پروژه جامع (MSP)');
  const [pOwner, setPOwner] = useState('وحید مهرپور');
  const [pStart, setPStart] = useState('2026-04-01');
  const [pEnd, setPEnd] = useState('2026-08-30');
  const [pObjectiveId, setPObjectiveId] = useState('');
  const [pBpmId, setPBpmId] = useState('');
  const [pProcessId, setPProcessId] = useState('');
  const [pBudget, setPBudget] = useState('');
  const [pStatus, setPStatus] = useState<StrategicProjectItem['status']>('تعریف‌شده');
  const [pMetricName, setPMetricName] = useState('');
  const [pMetricBase, setPMetricBase] = useState('');
  const [pMetricTarget, setPMetricTarget] = useState('');
  const [pMetricCurrent, setPMetricCurrent] = useState('');
  const [pProgress, setPProgress] = useState('0');
  const [pError, setPError] = useState('');

  // WBS Task Modal state
  const [showWbsModal, setShowWbsModal] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [tWbs, setTWbs] = useState('');
  const [tName, setTName] = useState('');
  const [tStart, setTStart] = useState('2026-04-01');
  const [tEnd, setTEnd] = useState('2026-04-15');
  const [tPred, setTPred] = useState('');
  const [tResource, setTResource] = useState('وحید مهرپور');
  const [tPct, setTPct] = useState('0');
  const [tDeliverable, setTDeliverable] = useState('');
  const [tMilestone, setTMilestone] = useState(false);
  const [tCritical, setTCritical] = useState(false);
  const [tError, setTError] = useState('');

  const filteredProjects = useMemo(() => {
    if (typeFilter === 'ALL') return projects;
    return projects.filter((p) => p.projectType === typeFilter);
  }, [projects, typeFilter]);

  const activeProject = useMemo(() => {
    const found = projects.find((p) => p.id === selectedProjectId);
    return found || filteredProjects[0] || projects[0] || null;
  }, [projects, filteredProjects, selectedProjectId]);

  const objById = useMemo(() => new Map(objectives.map((o) => [o.id, o])), [objectives]);
  const bpmById = useMemo(
    () => new Map(bpmTransformations.map((b) => [b.id, b])),
    [bpmTransformations],
  );
  const procById = useMemo(() => new Map(processes.map((p) => [p.id, p])), [processes]);

  // Gantt timeline span for activeProject
  const ganttBounds = useMemo(() => {
    if (!activeProject) return null;
    const dates: number[] = [
      parseDateMs(activeProject.startDate),
      parseDateMs(activeProject.endDate),
    ];
    for (const t of activeProject.wbsTasks) {
      dates.push(parseDateMs(t.startDate), parseDateMs(t.endDate));
    }
    const minMs = Math.min(...dates);
    const maxMs = Math.max(...dates);
    const spanMs = Math.max(1000 * 60 * 60 * 24 * 7, maxMs - minMs);

    // Build 5 evenly spaced date ticks
    const ticks: Array<{ pct: number; label: string }> = [];
    for (let i = 0; i <= 4; i++) {
      const d = new Date(minMs + (spanMs * i) / 4);
      ticks.push({
        pct: i * 25,
        label: d.toLocaleDateString('fa-IR', { month: 'short', day: 'numeric' }),
      });
    }
    const todayMs = Date.now();
    const todayPct =
      todayMs >= minMs && todayMs <= minMs + spanMs
        ? ((todayMs - minMs) / spanMs) * 100
        : null;

    return { minMs, maxMs, spanMs, ticks, todayPct };
  }, [activeProject]);

  // Predecessor date conflict detection for active project
  const predecessorConflicts = useMemo(() => {
    const conflicts = new Map<string, string>();
    if (!activeProject) return conflicts;
    const taskByWbs = new Map<string, MspWbsTask>();
    for (const t of activeProject.wbsTasks) {
      taskByWbs.set(t.wbs.trim(), t);
    }
    for (const t of activeProject.wbsTasks) {
      if (!t.predecessorWbs) continue;
      const preds = t.predecessorWbs
        .split(/[,،]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      for (const pw of preds) {
        const pred = taskByWbs.get(pw);
        if (pred && parseDateMs(t.startDate) < parseDateMs(pred.endDate)) {
          conflicts.set(
            t.id,
            `تداخل زمانی با پیشنیاز ${pred.wbs} (پایان پیشنیاز: ${pred.endDate})`,
          );
          break;
        }
      }
    }
    return conflicts;
  }, [activeProject]);

  // Annual 12-Month Solar Year Bounds (e.g. 1405 -> 2026-03-21 to 2027-03-20)
  const annualBounds = useMemo(() => {
    const numYear = Number(year);
    const gregYear = !Number.isNaN(numYear) && numYear > 1300 ? numYear + 621 : 2026;
    const startMs = parseDateMs(`${gregYear}-03-21`);
    const endMs = parseDateMs(`${gregYear + 1}-03-20`);
    const spanMs = Math.max(1000 * 60 * 60 * 24 * 360, endMs - startMs);
    const todayMs = Date.now();
    const todayPct =
      todayMs >= startMs && todayMs <= endMs
        ? ((todayMs - startMs) / spanMs) * 100
        : null;
    return { startMs, endMs, spanMs, gregYear, todayPct };
  }, [year]);

  // Resource Workload aggregation across all projects in active year
  const resourceWorkload = useMemo(() => {
    const map = new Map<
      string,
      { resource: string; totalDays: number; criticalDays: number; taskCount: number; avgPctSum: number }
    >();
    for (const p of projects) {
      if (p.wbsTasks.length === 0) {
        const name = p.owner || 'نامشخص';
        const cur = map.get(name) || {
          resource: name,
          totalDays: 0,
          criticalDays: 0,
          taskCount: 0,
          avgPctSum: 0,
        };
        cur.totalDays += diffDaysInclusive(p.startDate, p.endDate);
        cur.taskCount += 1;
        cur.avgPctSum += computeProjectProgress(p);
        map.set(name, cur);
        continue;
      }
      for (const t of p.wbsTasks) {
        const name = t.resource || p.owner || 'نامشخص';
        const cur = map.get(name) || {
          resource: name,
          totalDays: 0,
          criticalDays: 0,
          taskCount: 0,
          avgPctSum: 0,
        };
        const d = Math.max(1, t.durationDays || 1);
        cur.totalDays += d;
        if (t.isCritical) cur.criticalDays += d;
        cur.taskCount += 1;
        cur.avgPctSum += t.percentComplete || 0;
        map.set(name, cur);
      }
    }
    return Array.from(map.values())
      .map((item) => ({
        resource: item.resource,
        totalDays: item.totalDays,
        criticalDays: item.criticalDays,
        taskCount: item.taskCount,
        avgPct: item.taskCount > 0 ? Math.round(item.avgPctSum / item.taskCount) : 0,
      }))
      .sort((a, b) => b.totalDays - a.totalDays);
  }, [projects]);

  const openCreateProject = () => {
    setEditingProjectId(null);
    setPTitle('');
    setPType('پروژه جامع (MSP)');
    setPOwner('وحید مهرپور');
    setPStart('2026-04-01');
    setPEnd('2026-08-30');
    setPObjectiveId(objectives[0]?.id || '');
    setPBpmId('');
    setPProcessId(processes[0]?.id || '');
    setPBudget('');
    setPStatus('تعریف‌شده');
    setPMetricName('');
    setPMetricBase('');
    setPMetricTarget('');
    setPMetricCurrent('');
    setPProgress('0');
    setPError('');
    setShowProjectModal(true);
  };

  const openEditProject = (p: StrategicProjectItem) => {
    setEditingProjectId(p.id);
    setPTitle(p.title);
    setPType(p.projectType);
    setPOwner(p.owner);
    setPStart(p.startDate);
    setPEnd(p.endDate);
    setPObjectiveId(p.objectiveId || '');
    setPBpmId(p.bpmId || '');
    setPProcessId(p.processId || '');
    setPBudget(p.budgetEstimate || '');
    setPStatus(p.status);
    setPMetricName(p.successMetricName);
    setPMetricBase(p.successMetricBaseline);
    setPMetricTarget(p.successMetricTarget);
    setPMetricCurrent(p.successMetricCurrent);
    setPProgress(String(p.progressOverride ?? computeProjectProgress(p)));
    setPError('');
    setShowProjectModal(true);
  };

  const handleSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pTitle.trim() || !pMetricName.trim()) {
      setPError('عنوان پروژه/اقدام و شاخص رسیدن (KPI) الزامی است.');
      return;
    }
    if (editingProjectId) {
      const updated = projects.map((p) =>
        p.id === editingProjectId
          ? {
              ...p,
              title: pTitle.trim(),
              projectType: pType,
              owner: pOwner.trim() || 'وحید مهرپور',
              startDate: pStart,
              endDate: pEnd,
              objectiveId: pObjectiveId || undefined,
              bpmId: pBpmId || undefined,
              processId: pProcessId || undefined,
              budgetEstimate: pBudget.trim() || undefined,
              status: pStatus,
              successMetricName: pMetricName.trim(),
              successMetricBaseline: pMetricBase.trim(),
              successMetricTarget: pMetricTarget.trim(),
              successMetricCurrent: pMetricCurrent.trim(),
              progressOverride: Math.min(100, Math.max(0, Number(pProgress) || 0)),
            }
          : p,
      );
      onSaveProjects(updated);
    } else {
      const newProj: StrategicProjectItem = {
        id: generateId('prj'),
        code: `PRJ-${year}-${String(projects.length + 1).padStart(2, '0')}`,
        title: pTitle.trim(),
        projectType: pType,
        owner: pOwner.trim() || 'وحید مهرپور',
        startDate: pStart,
        endDate: pEnd,
        objectiveId: pObjectiveId || undefined,
        bpmId: pBpmId || undefined,
        processId: pProcessId || undefined,
        budgetEstimate: pBudget.trim() || undefined,
        status: pStatus,
        successMetricName: pMetricName.trim(),
        successMetricBaseline: pMetricBase.trim() || '—',
        successMetricTarget: pMetricTarget.trim() || '۱۰۰٪ تحقق',
        successMetricCurrent: pMetricCurrent.trim() || 'ثبت‌نشده',
        progressOverride: Math.min(100, Math.max(0, Number(pProgress) || 0)),
        wbsTasks: [],
      };
      onSaveProjects([newProj, ...projects]);
      setSelectedProjectId(newProj.id);
    }
    setShowProjectModal(false);
  };

  const handleDeleteProject = (id: string) => {
    const remaining = projects.filter((p) => p.id !== id);
    onSaveProjects(remaining);
    if (selectedProjectId === id) {
      setSelectedProjectId(remaining[0]?.id || null);
    }
    setConfirmDeleteProjectId(null);
  };

  const openAddWbs = () => {
    if (!activeProject) return;
    setEditingTaskId(null);
    const nextIdx = activeProject.wbsTasks.length + 1;
    setTWbs(`1.${nextIdx}`);
    setTName('');
    setTStart(activeProject.startDate);
    setTEnd(activeProject.endDate);
    setTPred(activeProject.wbsTasks[activeProject.wbsTasks.length - 1]?.wbs || '');
    setTResource(activeProject.owner);
    setTPct('0');
    setTDeliverable('');
    setTMilestone(false);
    setTCritical(false);
    setTError('');
    setShowWbsModal(true);
  };

  const openEditWbs = (task: MspWbsTask) => {
    setEditingTaskId(task.id);
    setTWbs(task.wbs);
    setTName(task.name);
    setTStart(task.startDate);
    setTEnd(task.endDate);
    setTPred(task.predecessorWbs || '');
    setTResource(task.resource);
    setTPct(String(task.percentComplete));
    setTDeliverable(task.deliverable || '');
    setTMilestone(Boolean(task.isMilestone));
    setTCritical(Boolean(task.isCritical));
    setTError('');
    setShowWbsModal(true);
  };

  const handleSaveWbs = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;
    if (!tName.trim() || !tWbs.trim()) {
      setTError('کد WBS و نام فعالیت الزامی است.');
      return;
    }
    const durationDays = diffDaysInclusive(tStart, tEnd);
    const pct = Math.min(100, Math.max(0, Math.round(Number(tPct) || 0)));
    const nextTasks: MspWbsTask[] = editingTaskId
      ? activeProject.wbsTasks.map((t) =>
          t.id === editingTaskId
            ? {
                ...t,
                wbs: tWbs.trim(),
                name: tName.trim(),
                startDate: tStart,
                endDate: tEnd,
                durationDays,
                predecessorWbs: tPred.trim() || undefined,
                resource: tResource.trim() || activeProject.owner,
                percentComplete: pct,
                deliverable: tDeliverable.trim() || undefined,
                isMilestone: tMilestone,
                isCritical: tCritical,
              }
            : t,
        )
      : [
          ...activeProject.wbsTasks,
          {
            id: generateId('wbs'),
            wbs: tWbs.trim(),
            name: tName.trim(),
            startDate: tStart,
            endDate: tEnd,
            durationDays,
            predecessorWbs: tPred.trim() || undefined,
            resource: tResource.trim() || activeProject.owner,
            percentComplete: pct,
            deliverable: tDeliverable.trim() || undefined,
            isMilestone: tMilestone,
            isCritical: tCritical,
          },
        ];

    onSaveProjects(
      projects.map((p) => (p.id === activeProject.id ? { ...p, wbsTasks: nextTasks } : p)),
    );
    setShowWbsModal(false);
  };

  const handleQuickProgressChange = (taskId: string, pct: number) => {
    if (!activeProject) return;
    const clamped = Math.min(100, Math.max(0, pct));
    onSaveProjects(
      projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              wbsTasks: p.wbsTasks.map((t) =>
                t.id === taskId ? { ...t, percentComplete: clamped } : t,
              ),
            }
          : p,
      ),
    );
  };

  const handleDeleteWbs = (taskId: string) => {
    if (!activeProject) return;
    onSaveProjects(
      projects.map((p) =>
        p.id === activeProject.id
          ? { ...p, wbsTasks: p.wbsTasks.filter((t) => t.id !== taskId) }
          : p,
      ),
    );
    setConfirmDeleteTaskId(null);
  };

  // MSP-compatible Excel export (can be directly mapped into Microsoft Project)
  const handleExportMspExcel = (project: StrategicProjectItem) => {
    const wb = XLSX.utils.book_new();
    const mspRows = project.wbsTasks.map((t) => ({
      WBS: t.wbs,
      'Task Name': t.name,
      Duration: `${t.durationDays}d`,
      Start: t.startDate,
      Finish: t.endDate,
      Predecessors: t.predecessorWbs || '',
      'Resource Names': t.resource,
      '% Complete': `${t.percentComplete}%`,
      Milestone: t.isMilestone ? 'Yes' : 'No',
      Critical: t.isCritical ? 'Yes' : 'No',
      Deliverable: t.deliverable || '',
    }));
    const summaryRows = [
      { فیلد: 'کد پروژه', مقدار: project.code },
      { فیلد: 'عنوان پروژه', مقدار: project.title },
      { فیلد: 'نوع', مقدار: project.projectType },
      { فیلد: 'مسئول', مقدار: project.owner },
      { فیلد: 'شروع / پایان', مقدار: `${project.startDate} تا ${project.endDate}` },
      { فیلد: 'درصد پیشرفت واقعی', مقدار: `${computeProjectProgress(project)}%` },
      { فیلد: 'شاخص رسیدن (KPI)', مقدار: project.successMetricName },
      { فیلد: 'پایه / هدف / فعلی', مقدار: `${project.successMetricBaseline} → ${project.successMetricTarget} (فعلی: ${project.successMetricCurrent})` },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'خلاصه پروژه');
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        mspRows.length > 0
          ? mspRows
          : [{ WBS: '1.0', 'Task Name': project.title, Start: project.startDate, Finish: project.endDate, '% Complete': `${computeProjectProgress(project)}%` }],
      ),
      'MSP_WBS_Schedule',
    );
    XLSX.writeFile(wb, `MSP-${project.code}.xlsx`);
  };

  const handleExportAllProjectsCsv = () => {
    const headers = [
      'کد',
      'نوع',
      'عنوان',
      'مسئول',
      'شروع',
      'پایان',
      'پیشرفت %',
      'وضعیت',
      'شاخص رسیدن',
      'مقدار پایه',
      'مقدار هدف',
      'مقدار فعلی',
    ];
    const rows = projects.map((p) => [
      p.code,
      p.projectType,
      p.title,
      p.owner,
      p.startDate,
      p.endDate,
      `${computeProjectProgress(p)}%`,
      p.status,
      p.successMetricName,
      p.successMetricBaseline,
      p.successMetricTarget,
      p.successMetricCurrent,
    ]);
    exportRowsToCsv(`ActionPlans-MSP-${year}.csv`, headers, rows);
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* View Mode Switcher */}
          <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('gantt')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'gantt'
                  ? 'bg-white text-teal-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarRange className="w-3.5 h-3.5" />
              گانت پروژه (WBS / MSP)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('roadmap')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'roadmap'
                  ? 'bg-white text-teal-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              نقشه راه سالانه ۱۲ماهه
            </button>
            <button
              type="button"
              onClick={() => setViewMode('workload')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'workload'
                  ? 'bg-white text-teal-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              بار کاری منابع ({resourceWorkload.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportAllProjectsCsv}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV کل برنامه‌ها
            </button>
            <button
              type="button"
              onClick={openCreateProject}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              تعریف پروژه MSP / برنامه عملیاتی
            </button>
          </div>
        </div>

        {/* Type Filter */}
        {viewMode !== 'workload' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            {(
              [
                { id: 'ALL', label: `همه (${projects.length})` },
                {
                  id: 'پروژه جامع (MSP)',
                  label: `پروژه‌های MSP (${projects.filter((p) => p.projectType === 'پروژه جامع (MSP)').length})`,
                },
                {
                  id: 'برنامه عملیاتی (Action Plan)',
                  label: `اقدامات عملیاتی (${projects.filter((p) => p.projectType === 'برنامه عملیاتی (Action Plan)').length})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className={`px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                  typeFilter === f.id
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* VIEW 2: Annual 12-Month Action Plan Roadmap */}
      {viewMode === 'roadmap' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                نقشه راه ۱۲ماهه برنامه‌های عملیاتی و پروژه‌ها (سال {year})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                نمای کلان زمانی از فروردین تا اسفند {year} — برای باز کردن WBS و گانت تفصیلی، روی هر پروژه کلیک کنید.
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              {filteredProjects.length} برنامه
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse min-w-[960px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-3 font-medium w-64">پروژه / برنامه عملیاتی</th>
                  <th className="py-2.5 px-2 font-medium w-24">مسئول</th>
                  <th className="py-2.5 px-2 font-medium w-16 text-center">پیشرفت</th>
                  <th className="py-2.5 px-2 font-medium min-w-[540px]">
                    <div className="grid grid-cols-12 text-center text-[10px] font-medium text-slate-500">
                      {PERSIAN_MONTHS.map((m) => (
                        <span key={m}>{m}</span>
                      ))}
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProjects.map((p) => {
                  const pct = computeProjectProgress(p);
                  const sMs = parseDateMs(p.startDate);
                  const eMs = parseDateMs(p.endDate);
                  const clampedStart = Math.max(annualBounds.startMs, sMs);
                  const clampedEnd = Math.min(annualBounds.endMs, Math.max(eMs, sMs + 86400000));
                  const hasOverlap = clampedEnd > annualBounds.startMs && clampedStart < annualBounds.endMs;
                  const rightPct = hasOverlap
                    ? Math.max(0, ((clampedStart - annualBounds.startMs) / annualBounds.spanMs) * 100)
                    : 0;
                  const widthPct = hasOverlap
                    ? Math.max(
                        3,
                        Math.min(100 - rightPct, ((clampedEnd - clampedStart) / annualBounds.spanMs) * 100),
                      )
                    : 0;
                  const st = PROJECT_STATUS_STYLES[p.status];
                  return (
                    <tr
                      key={p.id}
                      onClick={() => {
                        setSelectedProjectId(p.id);
                        setViewMode('gantt');
                      }}
                      className="hover:bg-teal-50/40 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-teal-700 text-[11px]">{p.code}</span>
                          <span className={`inline-flex items-center gap-1 text-[10px] ${st.text}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                            {p.status}
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900 mt-0.5 leading-snug">{p.title}</div>
                      </td>
                      <td className="py-3 px-2 text-slate-600 text-[11px] whitespace-nowrap">{p.owner}</td>
                      <td className="py-3 px-2 text-center font-mono font-bold tabular-nums text-teal-700">
                        {pct}%
                      </td>
                      <td className="py-3 px-2">
                        <div className="relative h-7 bg-slate-100 rounded border border-slate-200/70 overflow-hidden">
                          {/* 12 month dividers */}
                          <div className="absolute inset-0 grid grid-cols-12 pointer-events-none">
                            {PERSIAN_MONTHS.map((m) => (
                              <div key={m} className="border-l border-slate-200/70 last:border-l-0" />
                            ))}
                          </div>
                          {annualBounds.todayPct !== null && (
                            <div
                              className="absolute inset-y-0 w-0.5 bg-amber-500/80 z-10"
                              style={{ right: `${annualBounds.todayPct}%` }}
                              title="تاریخ امروز"
                            />
                          )}
                          {hasOverlap ? (
                            <div
                              className={`absolute top-1 bottom-1 rounded-sm overflow-hidden ${
                                p.status === 'دارای تاخیر'
                                  ? 'bg-red-200 border border-red-400'
                                  : p.status === 'تکمیل‌شده'
                                  ? 'bg-emerald-200 border border-emerald-500'
                                  : 'bg-teal-100 border border-teal-500'
                              }`}
                              style={{ right: `${rightPct}%`, width: `${widthPct}%` }}
                              title={`${p.startDate} → ${p.endDate} (${pct}%)`}
                            >
                              <div
                                className={`h-full ${
                                  p.status === 'دارای تاخیر'
                                    ? 'bg-red-600'
                                    : p.status === 'تکمیل‌شده'
                                    ? 'bg-emerald-600'
                                    : 'bg-teal-700'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          ) : (
                            <div className="h-full flex items-center justify-center text-[10px] text-slate-400">
                              خارج از بازه سال {year} ({p.startDate} تا {p.endDate})
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredProjects.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500">
                      پروژه یا برنامه‌ای برای نمایش در نقشه راه وجود ندارد.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* VIEW 3: Resource Workload Analytics */}
      {viewMode === 'workload' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                توزیع بار کاری منابع و مسئولین پروژه‌ها (روز-کاری)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                مقایسه مجموع روز-کاری کل فعالیت‌ها در برابر روزهای مسیر بحرانی (Critical Path)
              </p>
            </div>
            {resourceWorkload.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                هنوز فعالیتی به منابع تخصیص داده نشده است.
              </div>
            ) : (
              <div className="h-72 w-full bg-slate-50/60 border border-slate-200/70 rounded-lg p-3" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={resourceWorkload} margin={{ top: 10, right: 16, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="resource" tick={{ fontSize: 11, fill: '#334155' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 8,
                        border: '1px solid #E2E8F0',
                        fontSize: 12,
                        direction: 'rtl',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar
                      dataKey="totalDays"
                      name="کل روز-کاری"
                      fill="#0F766E"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={42}
                    />
                    <Bar
                      dataKey="criticalDays"
                      name="روزهای مسیر بحرانی"
                      fill="#DC2626"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={42}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h4 className="text-sm font-bold text-slate-900">جدول خلاصه بار کاری منابع</h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-3 font-medium">منبع / مسئول</th>
                    <th className="py-2.5 px-2 font-medium text-center">فعالیت</th>
                    <th className="py-2.5 px-2 font-medium text-center">کل روز</th>
                    <th className="py-2.5 px-2 font-medium text-center">بحرانی</th>
                    <th className="py-2.5 px-3 font-medium text-center">میانگین پیشرفت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {resourceWorkload.map((r) => (
                    <tr key={r.resource} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{r.resource}</td>
                      <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-600">
                        {r.taskCount}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono tabular-nums font-bold text-slate-800">
                        {r.totalDays}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono tabular-nums text-red-700 font-semibold">
                        {r.criticalDays}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums text-teal-700 font-bold">
                        {r.avgPct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* VIEW 1: Master-Detail Layout (WBS & Interactive Gantt) */}
      {viewMode === 'gantt' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left/Right List of Projects */}
        <div className="lg:col-span-4 space-y-2.5">
          {filteredProjects.map((p) => {
            const pct = computeProjectProgress(p);
            const selected = activeProject?.id === p.id;
            const st = PROJECT_STATUS_STYLES[p.status];
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedProjectId(p.id)}
                className={`w-full text-right bg-white border rounded-xl p-4 transition-all cursor-pointer space-y-2.5 ${
                  selected
                    ? 'border-teal-600 ring-1 ring-teal-600/30 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-bold text-teal-700">{p.code}</span>
                  <span className={`inline-flex items-center gap-1 ${st.text}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                    {p.status}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-900 leading-snug">{p.title}</div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{p.projectType}</span>
                  <span className="font-mono tabular-nums">{p.wbsTasks.length} فعالیت WBS</span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">پیشرفت واقعی</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">{pct}%</span>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-700 rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}

          {filteredProjects.length === 0 && (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
              هنوز پروژه یا برنامه عملیاتی برای این فیلتر ثبت نشده است.
            </div>
          )}
        </div>

        {/* Active Project Detail + WBS + Interactive Gantt Chart */}
        <div className="lg:col-span-8 space-y-4">
          {activeProject ? (
            <>
              {/* Project Header & Success KPI Strip */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-teal-700">
                        {activeProject.code}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600 font-medium">
                        {activeProject.projectType}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {activeProject.startDate} تا {activeProject.endDate}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 leading-snug">
                      {activeProject.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-0.5">
                      <span>مسئول: {activeProject.owner}</span>
                      {activeProject.objectiveId && objById.get(activeProject.objectiveId) && (
                        <span>
                          هدف مرتبط:{' '}
                          <strong className="text-slate-700 font-mono">
                            {objById.get(activeProject.objectiveId)?.code}
                          </strong>
                        </span>
                      )}
                      {activeProject.bpmId && bpmById.get(activeProject.bpmId) && (
                        <span>
                          تحول BPM:{' '}
                          <strong className="text-teal-700 font-mono">
                            {bpmById.get(activeProject.bpmId)?.code}
                          </strong>
                        </span>
                      )}
                      {activeProject.processId && procById.get(activeProject.processId) && (
                        <button
                          type="button"
                          onClick={() => onOpenProcess(activeProject.processId!)}
                          className="text-teal-700 hover:underline font-medium cursor-pointer"
                        >
                          فرآیند: {procById.get(activeProject.processId)?.code}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleExportMspExcel(activeProject)}
                      className="px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      title="خروجی اکسل سازگار با Microsoft Project"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      اکسل MSP
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadMspXmlFile(activeProject)}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      title="خروجی مستقیم XML (MSPDI) قابل باز کردن در نرم‌افزار Microsoft Project"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      XML (MS Project)
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditProject(activeProject)}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                      title="ویرایش پروژه"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {confirmDeleteProjectId === activeProject.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(activeProject.id)}
                          className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded cursor-pointer"
                        >
                          حذف قطعی
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProjectId(null)}
                          className="px-1.5 py-1 text-[11px] text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                        >
                          لغو
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteProjectId(activeProject.id)}
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                        title="حذف پروژه"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Reaching Metric (شاخص رسیدن) + SPI/Variance Strip */}
                {(() => {
                  const actualPct = computeProjectProgress(activeProject);
                  const plannedPct = computePlannedProgress(activeProject);
                  const variance = actualPct - plannedPct;
                  return (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100">
                      <div className="md:col-span-7 bg-slate-50 border border-slate-200/80 rounded-lg p-3 space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-teal-800">
                          <Flag className="w-3.5 h-3.5" />
                          شاخص رسیدن (Success KPI): {activeProject.successMetricName}
                        </div>
                        <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                          <div>
                            <span className="text-slate-400 block">وضعیت پایه</span>
                            <span className="font-semibold text-slate-700">
                              {activeProject.successMetricBaseline}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">هدف رسیدن</span>
                            <span className="font-bold text-teal-700">
                              {activeProject.successMetricTarget}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">مقدار فعلی</span>
                            <span className="font-semibold text-slate-900">
                              {activeProject.successMetricCurrent}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="md:col-span-5 bg-slate-50 border border-slate-200/80 rounded-lg p-3 grid grid-cols-3 gap-2 text-center">
                        <div>
                          <div className="text-[10px] text-slate-500">پیشرفت واقعی</div>
                          <div className="text-base font-bold font-mono tabular-nums text-teal-700 mt-0.5">
                            {actualPct}%
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">برنامه‌ای (Baseline)</div>
                          <div className="text-base font-bold font-mono tabular-nums text-slate-700 mt-0.5">
                            {plannedPct}%
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">انحراف (SV)</div>
                          <div
                            className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                              variance >= 0
                                ? 'text-emerald-700'
                                : variance >= -15
                                ? 'text-amber-700'
                                : 'text-red-700'
                            }`}
                          >
                            {variance > 0 ? `+${variance}%` : `${variance}%`}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </section>

              {/* WBS Table + Interactive MSP Gantt Timeline */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarRange className="w-4 h-4 text-teal-700" />
                    <h4 className="text-sm font-bold text-slate-900">
                      ساختار شکست کار (WBS) و نمودار گانت زمان‌بندی (MSP)
                    </h4>
                  </div>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="inline-flex items-center gap-1 text-red-700">
                      <span className="w-2.5 h-2.5 rounded-sm bg-red-600" />
                      مسیر بحرانی (Critical)
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-700">
                      <Diamond className="w-3 h-3 fill-amber-500 text-amber-600" />
                      مایلستون
                    </span>
                    <button
                      type="button"
                      onClick={openAddWbs}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      افزودن فعالیت WBS
                    </button>
                  </div>
                </div>

                {predecessorConflicts.size > 0 && (
                  <div className="mx-5 mt-3 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2 text-xs text-red-800 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>
                      هشدار منطق زمان‌بندی: <strong>{predecessorConflicts.size}</strong> فعالیت پیش از پایان فعالیت پیشنیاز خود شروع می‌شوند (موارد با علامت هشدار مشخص شده‌اند).
                    </span>
                  </div>
                )}

                {activeProject.wbsTasks.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <p className="text-xs text-slate-600">
                      هنوز فعالیت WBS برای این پروژه تعریف نشده است. برای زمان‌بندی به سبک Microsoft Project و نمایش نمودار گانت، فعالیت‌ها را اضافه کنید.
                    </p>
                    <button
                      type="button"
                      onClick={openAddWbs}
                      className="px-3.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      ثبت اولین فعالیت WBS
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-right border-collapse min-w-[820px]">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                          <th className="py-2.5 px-3 font-medium w-14">WBS</th>
                          <th className="py-2.5 px-2 font-medium w-56">نام فعالیت و تحویل‌شدنی</th>
                          <th className="py-2.5 px-2 font-medium w-16">مدت</th>
                          <th className="py-2.5 px-2 font-medium w-14">پیشنیاز</th>
                          <th className="py-2.5 px-2 font-medium w-28">پیشرفت %</th>
                          <th className="py-2.5 px-3 font-medium min-w-[260px]">
                            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400" dir="ltr">
                              {ganttBounds?.ticks.map((tk, i) => (
                                <span key={i}>{tk.label}</span>
                              ))}
                            </div>
                          </th>
                          <th className="py-2.5 px-2 font-medium w-16 text-center">عملیات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeProject.wbsTasks.map((task) => {
                          const startMs = parseDateMs(task.startDate);
                          const endMs = parseDateMs(task.endDate);
                          const leftPct = ganttBounds
                            ? Math.max(0, ((startMs - ganttBounds.minMs) / ganttBounds.spanMs) * 100)
                            : 0;
                          const widthPct = ganttBounds
                            ? Math.max(
                                3,
                                Math.min(
                                  100 - leftPct,
                                  ((Math.max(endMs, startMs + 86400000) - startMs) /
                                    ganttBounds.spanMs) *
                                    100,
                                ),
                              )
                            : 10;

                          return (
                            <tr key={task.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 font-mono font-bold text-slate-700 whitespace-nowrap">
                                {task.wbs}
                              </td>
                              <td className="py-2.5 px-2">
                                <div className="font-semibold text-slate-900 leading-snug flex items-center gap-1.5">
                                  {task.isMilestone && (
                                    <Diamond className="w-3 h-3 fill-amber-500 text-amber-600 shrink-0" />
                                  )}
                                  <span>{task.name}</span>
                                </div>
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  {task.resource}
                                  {task.deliverable ? ` · خروجی: ${task.deliverable}` : ''}
                                </div>
                              </td>
                              <td className="py-2.5 px-2 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                {task.durationDays} روز
                              </td>
                              <td className="py-2.5 px-2 font-mono text-slate-500 whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <span>{task.predecessorWbs || '—'}</span>
                                  {predecessorConflicts.get(task.id) && (
                                    <span
                                      title={predecessorConflicts.get(task.id)}
                                      className="text-red-600 inline-flex"
                                    >
                                      <AlertTriangle className="w-3.5 h-3.5" />
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-2">
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="range"
                                    min={0}
                                    max={100}
                                    step={5}
                                    value={task.percentComplete}
                                    onChange={(e) =>
                                      handleQuickProgressChange(task.id, Number(e.target.value))
                                    }
                                    className="w-14 accent-teal-700 cursor-pointer"
                                  />
                                  <span className="font-mono font-semibold tabular-nums text-slate-800 w-8 text-left">
                                    {task.percentComplete}%
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div
                                  className="relative h-6 bg-slate-100 rounded border border-slate-200/70 overflow-hidden"
                                  dir="ltr"
                                  title={`${task.startDate} → ${task.endDate} (${task.percentComplete}%)`}
                                >
                                  {/* Grid verticals */}
                                  <div className="absolute inset-y-0 left-1/4 w-px bg-slate-200/70" />
                                  <div className="absolute inset-y-0 left-2/4 w-px bg-slate-200/70" />
                                  <div className="absolute inset-y-0 left-3/4 w-px bg-slate-200/70" />

                                  {/* Today marker */}
                                  {ganttBounds?.todayPct !== null &&
                                    ganttBounds?.todayPct !== undefined && (
                                      <div
                                        className="absolute inset-y-0 w-0.5 bg-amber-500/80 z-10"
                                        style={{ left: `${ganttBounds.todayPct}%` }}
                                        title="تاریخ امروز"
                                      />
                                    )}

                                  {/* Task Bar */}
                                  <div
                                    className={`absolute top-1 bottom-1 rounded-sm overflow-hidden ${
                                      task.isCritical ? 'bg-red-200 border border-red-400' : 'bg-teal-100 border border-teal-400'
                                    }`}
                                    style={{
                                      left: `${leftPct}%`,
                                      width: `${widthPct}%`,
                                    }}
                                  >
                                    <div
                                      className={`h-full transition-all ${
                                        task.isCritical ? 'bg-red-600' : 'bg-teal-700'
                                      }`}
                                      style={{ width: `${task.percentComplete}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-center whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditWbs(task)}
                                    className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                                    title="ویرایش فعالیت"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  {confirmDeleteTaskId === task.id ? (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteWbs(task.id)}
                                      className="px-1.5 py-0.5 text-[10px] font-semibold text-white bg-red-600 rounded cursor-pointer"
                                    >
                                      حذف
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteTaskId(task.id)}
                                      className="p-1 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                                      title="حذف فعالیت"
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
              </section>
            </>
          ) : (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-sm text-slate-500">
              یک پروژه یا برنامه عملیاتی را از لیست انتخاب کنید یا پروژه جدید تعریف نمایید.
            </div>
          )}
        </div>
      </div>
      )}

      {/* Add/Edit Project Modal */}
      {showProjectModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveProject}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl p-6 space-y-4 shadow-xl my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingProjectId ? 'ویرایش پروژه / برنامه عملیاتی' : 'تعریف پروژه MSP یا برنامه عملیاتی جدید'}
              </h3>
              <button
                type="button"
                onClick={() => setShowProjectModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {pError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2">
                {pError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-slate-600 font-medium mb-1">عنوان پروژه یا اقدام *</label>
                <input
                  type="text"
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                  placeholder="مثال: پروژه راه‌اندازی پرس ۲۵۰ تن و بهینه‌سازی خط پالت"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">نوع اجرا</label>
                <select
                  value={pType}
                  onChange={(e) => setPType(e.target.value as StrategicProjectType)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="پروژه جامع (MSP)">پروژه جامع (MSP با WBS و گانت)</option>
                  <option value="برنامه عملیاتی (Action Plan)">برنامه عملیاتی (Action Plan)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">وضعیت</label>
                <select
                  value={pStatus}
                  onChange={(e) => setPStatus(e.target.value as StrategicProjectItem['status'])}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="تعریف‌شده">تعریف‌شده</option>
                  <option value="در حال اجرا">در حال اجرا</option>
                  <option value="دارای تاخیر">دارای تاخیر</option>
                  <option value="تکمیل‌شده">تکمیل‌شده</option>
                  <option value="منتقل به سال بعد">منتقل به سال بعد</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">اتصال به هدف جزئی</label>
                <select
                  value={pObjectiveId}
                  onChange={(e) => setPObjectiveId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="">— انتخاب اختیاری —</option>
                  {objectives.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.code} · {o.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">اتصال به تحول BPM (AS-IS→TO-BE)</label>
                <select
                  value={pBpmId}
                  onChange={(e) => setPBpmId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="">— انتخاب اختیاری —</option>
                  {bpmTransformations.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} · {b.processCode} ({b.processName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">فرآیند مرتبط</label>
                <select
                  value={pProcessId}
                  onChange={(e) => setPProcessId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="">— انتخاب اختیاری —</option>
                  {processes.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.code} · {pr.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">مدیر / مسئول پروژه</label>
                <input
                  type="text"
                  value={pOwner}
                  onChange={(e) => setPOwner(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">تاریخ شروع</label>
                <input
                  type="date"
                  value={pStart}
                  onChange={(e) => setPStart(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">تاریخ پایان</label>
                <input
                  type="date"
                  value={pEnd}
                  onChange={(e) => setPEnd(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                />
              </div>

              <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                <div className="font-bold text-teal-800 mb-2">شاخص رسیدن و معیار پذیرش (Success KPI) *</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={pMetricName}
                      onChange={(e) => setPMetricName(e.target.value)}
                      placeholder="نام شاخص رسیدن * (مثال: کاهش PPM مشتری و تایید ممیزی ردیابی)"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                    />
                  </div>
                  <input
                    type="text"
                    value={pMetricBase}
                    onChange={(e) => setPMetricBase(e.target.value)}
                    placeholder="وضعیت پایه (AS-IS)"
                    className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  />
                  <input
                    type="text"
                    value={pMetricTarget}
                    onChange={(e) => setPMetricTarget(e.target.value)}
                    placeholder="هدف رسیدن (TO-BE)"
                    className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  />
                  <input
                    type="text"
                    value={pMetricCurrent}
                    onChange={(e) => setPMetricCurrent(e.target.value)}
                    placeholder="مقدار / وضعیت فعلی"
                    className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  />
                  <input
                    type="text"
                    value={pBudget}
                    onChange={(e) => setPBudget(e.target.value)}
                    placeholder="برآورد بودجه / منابع (اختیاری)"
                    className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowProjectModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                ذخیره پروژه
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add/Edit WBS Task Modal */}
      {showWbsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveWbs}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingTaskId ? 'ویرایش فعالیت WBS' : 'افزودن فعالیت جدید به WBS / گانت'}
              </h3>
              <button
                type="button"
                onClick={() => setShowWbsModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {tError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2">
                {tError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">کد WBS *</label>
                <input
                  type="text"
                  value={tWbs}
                  onChange={(e) => setTWbs(e.target.value)}
                  placeholder="1.1"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">پیشنیاز (Predecessor)</label>
                <input
                  type="text"
                  value={tPred}
                  onChange={(e) => setTPred(e.target.value)}
                  placeholder="مثال: 1.1"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">نام فعالیت *</label>
                <input
                  type="text"
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="مثال: تایید نمونه اول و انجام MSA ابزار جدید"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">تاریخ شروع</label>
                <input
                  type="date"
                  value={tStart}
                  onChange={(e) => setTStart(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">تاریخ پایان</label>
                <input
                  type="date"
                  value={tEnd}
                  onChange={(e) => setTEnd(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">منبع / مسئول</label>
                <input
                  type="text"
                  value={tResource}
                  onChange={(e) => setTResource(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">درصد پیشرفت (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={tPct}
                  onChange={(e) => setTPct(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 font-medium mb-1">تحویل‌شدنی (Deliverable)</label>
                <input
                  type="text"
                  value={tDeliverable}
                  onChange={(e) => setTDeliverable(e.target.value)}
                  placeholder="مثال: گزارش تاییدیه PPAP یا دستورالعمل مصوب"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={tMilestone}
                  onChange={(e) => setTMilestone(e.target.checked)}
                  className="accent-teal-700 w-4 h-4"
                />
                <span>مایلستون کلیدی (Milestone ◆)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={tCritical}
                  onChange={(e) => setTCritical(e.target.checked)}
                  className="accent-red-600 w-4 h-4"
                />
                <span>روی مسیر بحرانی (Critical Path)</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowWbsModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ذخیره فعالیت
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
