/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  LayoutDashboard,
  FileText,
  FileCheck2,
  AlertTriangle,
  ClipboardCheck,
  Boxes,
  Sparkles,
  LogOut,
  Menu,
  X,
  FolderKanban,
  FolderSync,
  Network,
  Gauge,
  Factory,
  Printer,
  Ruler,
  BookOpen,
  ListChecks,
  Compass,
} from 'lucide-react';
import {
  googleSignIn,
  initAuth,
  logout,
} from './services/firebaseAuth';
import {
  generateId,
  loadWorkspaceState,
  saveWorkspaceState,
} from './services/qmsStore';
import type {
  ActiveView,
  ArchitectMessage,
  AuditRecord,
  CalibrationEquipment,
  CustomModuleDef,
  DailyTaskItem,
  GapAnalysisResult,
  MsaStudyRecord,
  NcrCapaRecord,
  QmsDocument,
  QmsFormSubmission,
  QmsFormTemplate,
  QmsKpi,
  QmsProcess,
  QmsWorkspaceState,
  ScannedFolderInfo,
  ScarRecord,
  StrategicWorkspaceData,
  SupplierRecord,
} from './types/qms';
import { InitialSetupWizard } from './components/InitialSetupWizard';
import { ProcessMapView } from './components/ProcessMapView';
import { KpiDashboardView } from './components/KpiDashboardView';
import { SqmView } from './components/SqmView';
import { CalibrationView } from './components/CalibrationView';
import { MasterProcedureView } from './components/MasterProcedureView';
import { DailyTasksView } from './components/DailyTasksView';
import { StrategyGovernanceView } from './components/StrategyGovernanceView';
import { ReportsView } from './components/ReportsView';
import {
  buildKowsarMasterDocuments,
  KOWSAR_KPIS,
  KOWSAR_ORG_NAME,
  KOWSAR_PROCESSES,
  KOWSAR_STANDARD_LABEL,
} from './services/kowsarQmsData';
import { OverviewView } from './components/OverviewView';
import { DocumentsView } from './components/DocumentsView';
import { FormsView } from './components/FormsView';
import { NcrCapaView } from './components/NcrCapaView';
import { AuditsView } from './components/AuditsView';
import { ModulesBuilderView } from './components/ModulesBuilderView';
import { CustomModuleView } from './components/CustomModuleView';
import { ArchitectView } from './components/ArchitectView';

const CORE_NAV_ITEMS: Array<{
  id: ActiveView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'tasks', label: 'کارهای روزانه تضمین کیفیت', icon: ListChecks },
  { id: 'strategy', label: 'طرح تجاری، استراتژی و BPM', icon: Compass },
  { id: 'manual', label: 'رویه جامع سیستم (QMS)', icon: BookOpen },
  { id: 'processes', label: 'نقشه فرآیندها و SIPOC', icon: Network },
  { id: 'kpis', label: 'شاخص‌های کیفیت KPI', icon: Gauge },
  { id: 'ncr', label: 'عدم انطباق و 8D/CAPA', icon: AlertTriangle },
  { id: 'sqm', label: 'تأمین‌کنندگان (SQM)', icon: Factory },
  { id: 'calibration', label: 'کالیبراسیون و MSA', icon: Ruler },
  { id: 'audits', label: 'ممیزی دوره‌ای', icon: ClipboardCheck },
  { id: 'reports', label: 'گزارش‌ها و خروجی PDF', icon: Printer },
];

const SUPPORT_NAV_ITEMS: Array<{
  id: ActiveView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'نمای کلی', icon: LayoutDashboard },
  { id: 'forms', label: 'فرم‌ها و چک‌لیست‌ها', icon: FileCheck2 },
  { id: 'documents', label: 'کنترل اسناد (پشتیبان)', icon: FileText },
  { id: 'architect', label: 'معمار هوشمند کیفیت', icon: Sparkles },
  { id: 'modules', label: 'توسعه و ماژول‌ها', icon: Boxes },
];

const ALL_NAV_ITEMS = [...CORE_NAV_ITEMS, ...SUPPORT_NAV_ITEMS];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [driveNotice, setDriveNotice] = useState<string | null>(null);

  const [workspace, setWorkspace] = useState<QmsWorkspaceState>(() =>
    loadWorkspaceState(),
  );
  const [activeView, setActiveView] = useState<ActiveView>('strategy');
  const [pendingFormId, setPendingFormId] = useState<string | null>(null);
  const [pendingProcessId, setPendingProcessId] = useState<string | null>(null);
  const [pendingKpiId, setPendingKpiId] = useState<string | null>(null);
  const [pendingKpiProcessFilterId, setPendingKpiProcessFilterId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showSyncModal, setShowSyncModal] = useState(false);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
      },
      () => {
        setUser(null);
        setAccessToken(null);
      },
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    saveWorkspaceState(workspace);
  }, [workspace]);

  const handleOpenDriveSync = async () => {
    setMobileMenuOpen(false);
    setDriveNotice(null);
    if (accessToken) {
      setShowSyncModal(true);
      return;
    }
    setIsSigningIn(true);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setAccessToken(result.accessToken);
      setShowSyncModal(true);
    } catch {
      setDriveNotice(
        'اتصال به گوگل درایو لغو شد یا پنجره بازشو مسدود است. می‌توانید بدون اتصال هم به کار در سیستم ادامه دهید.',
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setAccessToken(null);
    setShowSyncModal(false);
  };

  const handleNavigate = (view: ActiveView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const handleReauthenticate = async (): Promise<string> => {
    const result = await googleSignIn();
    setUser(result.user);
    setAccessToken(result.accessToken);
    return result.accessToken;
  };

  const handleSavePendingSetup = (pending: QmsWorkspaceState['pendingSetup']) => {
    setWorkspace((prev) => ({
      ...prev,
      baselineFolderName: pending?.folder.name || prev.baselineFolderName,
      baselineFolderId: pending?.folder.id || prev.baselineFolderId,
      pendingSetup: pending,
    }));
  };

  const handleSaveBatchResults = (docs: QmsDocument[]) => {
    setWorkspace((prev) => {
      const existingByDriveId = new Map(
        prev.documents.map((d) => [d.driveFileId, d]),
      );
      for (const doc of docs) {
        existingByDriveId.set(doc.driveFileId, doc);
      }
      return {
        ...prev,
        documents: Array.from(existingByDriveId.values()),
      };
    });
  };

  const handleDeepAnalyzeDocument = async (doc: QmsDocument) => {
    let token = accessToken;
    if (!token) {
      token = await handleReauthenticate();
    }

    const callAnalyze = (bearer: string) =>
      fetch('/api/qms/analyze-document', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearer}`,
        },
        body: JSON.stringify({
          file: {
            id: doc.driveFileId,
            name: doc.driveName,
            mimeType: doc.mimeType,
            folderPath: doc.folderPath,
          },
        }),
      });

    let res = await callAnalyze(token);
    if (res.status === 401) {
      const freshToken = await handleReauthenticate();
      res = await callAnalyze(freshToken);
    }

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'خطا در تحلیل عمیق فایل');
    }

    const a = data.analysis;
    let linkedFormId = doc.linkedFormId;
    let createdForm: QmsFormTemplate | null = null;

    if (
      a.isFormTemplate &&
      a.suggestedForm &&
      Array.isArray(a.suggestedForm.fields) &&
      a.suggestedForm.fields.length > 0
    ) {
      const formId = generateId('frm');
      linkedFormId = formId;
      createdForm = {
        id: formId,
        code: a.docCode || doc.docCode,
        title: a.suggestedForm.title || a.title || doc.title,
        description: a.suggestedForm.description || a.summary || '',
        department: a.department || doc.department,
        sourceDocId: doc.id,
        sourceDocName: doc.driveName,
        isoClauses: Array.isArray(a.isoClauses) ? a.isoClauses : doc.isoClauses,
        fields: a.suggestedForm.fields.map(
          (f: {
            key: string;
            label: string;
            type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checklist';
            required?: boolean;
            options?: string[];
          }) => ({
            id: generateId('fld'),
            key: f.key,
            label: f.label,
            type: f.type,
            required: Boolean(f.required),
            options: Array.isArray(f.options) ? f.options : undefined,
          }),
        ),
        createdAt: new Date().toISOString(),
      };
    }

    setWorkspace((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d.id === doc.id
          ? {
              ...d,
              docCode: a.docCode || d.docCode,
              title: a.title || d.title,
              docType: a.docType || d.docType,
              department: a.department || d.department,
              revision: a.revision || d.revision,
              isoClauses: Array.isArray(a.isoClauses) ? a.isoClauses : d.isoClauses,
              owner: a.owner || d.owner,
              summary: a.summary || d.summary,
              keyRequirements: Array.isArray(a.keyRequirements) ? a.keyRequirements : d.keyRequirements,
              isFormTemplate: Boolean(a.isFormTemplate),
              status: 'تحلیل‌شده',
              extractionMethod: data.extractionMethod,
              analyzedAt: new Date().toISOString(),
              linkedFormId,
            }
          : d,
      ),
      forms: createdForm ? [createdForm, ...prev.forms] : prev.forms,
    }));
  };

  const handleFoundationBuilt = (payload: {
    folderInfo: ScannedFolderInfo;
    gapAnalysis: GapAnalysisResult | null;
  }) => {
    setWorkspace((prev) => {
      const otherFolders = prev.scannedFolders.filter(
        (f) => f.id !== payload.folderInfo.id,
      );

      return {
        ...prev,
        setupCompleted: true,
        pendingSetup: null,
        baselineFolderName: payload.folderInfo.name,
        baselineFolderId: payload.folderInfo.id,
        scannedFolders: [payload.folderInfo, ...otherFolders],
        gapAnalysis: payload.gapAnalysis ?? prev.gapAnalysis,
      };
    });
  };

  const handleAddProcess = (proc: QmsProcess) => {
    setWorkspace((prev) => ({ ...prev, processes: [...prev.processes, proc] }));
  };

  const handleUpdateProcess = (id: string, patch: Partial<QmsProcess>) => {
    setWorkspace((prev) => ({
      ...prev,
      processes: prev.processes.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const handleDeleteProcess = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      processes: prev.processes.filter((p) => p.id !== id),
    }));
  };

  const handleAddKpi = (kpi: QmsKpi) => {
    setWorkspace((prev) => ({ ...prev, kpis: [...prev.kpis, kpi] }));
  };

  const handleUpdateKpi = (id: string, patch: Partial<QmsKpi>) => {
    setWorkspace((prev) => ({
      ...prev,
      kpis: prev.kpis.map((k) => (k.id === id ? { ...k, ...patch } : k)),
    }));
  };

  const handleDeleteKpi = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      kpis: prev.kpis.filter((k) => k.id !== id),
    }));
  };

  const handleSaveKpiEntry = (
    kpiId: string,
    period: string,
    value: number | null,
    note?: string,
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      kpis: prev.kpis.map((k) => {
        if (k.id !== kpiId) return k;
        const others = k.entries.filter((e) => e.period !== period);
        if (value === null) {
          return { ...k, entries: others };
        }
        return {
          ...k,
          entries: [...others, { period, value, ...(note ? { note } : {}) }].sort((a, b) =>
            a.period.localeCompare(b.period),
          ),
        };
      }),
    }));
  };

  const handleAddDocument = (doc: QmsDocument) => {
    setWorkspace((prev) => ({ ...prev, documents: [doc, ...prev.documents] }));
  };

  const handleUpdateDocument = (id: string, patch: Partial<QmsDocument>) => {
    setWorkspace((prev) => ({
      ...prev,
      documents: prev.documents.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    }));
  };

  const handleDeleteDocument = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== id),
      processes: prev.processes.map((p) =>
        p.linkedDocIds?.includes(id)
          ? { ...p, linkedDocIds: p.linkedDocIds.filter((docId) => docId !== id) }
          : p,
      ),
    }));
  };

  const handleAddForm = (form: QmsFormTemplate) => {
    setWorkspace((prev) => ({ ...prev, forms: [form, ...prev.forms] }));
  };

  const handleDeleteForm = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      forms: prev.forms.filter((f) => f.id !== id),
    }));
  };

  const handleSubmitForm = (submission: QmsFormSubmission) => {
    setWorkspace((prev) => ({
      ...prev,
      formSubmissions: [submission, ...prev.formSubmissions],
    }));
  };

  const handleAddNcr = (rec: NcrCapaRecord) => {
    setWorkspace((prev) => ({
      ...prev,
      ncrRecords: [rec, ...prev.ncrRecords],
    }));
  };

  const handleUpdateNcr = (id: string, patch: Partial<NcrCapaRecord>) => {
    setWorkspace((prev) => ({
      ...prev,
      ncrRecords: prev.ncrRecords.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  };

  const handleDeleteNcr = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      ncrRecords: prev.ncrRecords.filter((r) => r.id !== id),
    }));
  };

  const handleAddAudit = (audit: AuditRecord) => {
    setWorkspace((prev) => ({ ...prev, audits: [audit, ...prev.audits] }));
  };

  const handleUpdateAudit = (id: string, patch: Partial<AuditRecord>) => {
    setWorkspace((prev) => ({
      ...prev,
      audits: prev.audits.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  };

  const handleDeleteAudit = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      audits: prev.audits.filter((a) => a.id !== id),
    }));
  };

  const handleCreateNcrFromFinding = (
    ncr: NcrCapaRecord,
    auditId: string,
    itemId: string,
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      ncrRecords: [ncr, ...prev.ncrRecords],
      audits: prev.audits.map((a) =>
        a.id === auditId
          ? {
              ...a,
              items: a.items.map((item) =>
                item.id === itemId ? { ...item, linkedNcrId: ncr.id } : item,
              ),
            }
          : a,
      ),
    }));
  };

  const handleAddSupplier = (supplier: SupplierRecord) => {
    setWorkspace((prev) => ({
      ...prev,
      suppliers: [supplier, ...prev.suppliers],
    }));
  };

  const handleUpdateSupplier = (id: string, patch: Partial<SupplierRecord>) => {
    setWorkspace((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const handleDeleteSupplier = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      suppliers: prev.suppliers.filter((s) => s.id !== id),
    }));
  };

  const handleAddScar = (scar: ScarRecord) => {
    setWorkspace((prev) => ({ ...prev, scars: [scar, ...prev.scars] }));
  };

  const handleUpdateScar = (id: string, patch: Partial<ScarRecord>) => {
    setWorkspace((prev) => ({
      ...prev,
      scars: prev.scars.map((sc) => (sc.id === id ? { ...sc, ...patch } : sc)),
    }));
  };

  const handleDeleteScar = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      scars: prev.scars.filter((sc) => sc.id !== id),
    }));
  };

  const handleAddEquipment = (eq: CalibrationEquipment) => {
    setWorkspace((prev) => ({
      ...prev,
      calibrationEquipments: [eq, ...prev.calibrationEquipments],
    }));
  };

  const handleUpdateEquipment = (id: string, patch: Partial<CalibrationEquipment>) => {
    setWorkspace((prev) => ({
      ...prev,
      calibrationEquipments: prev.calibrationEquipments.map((eq) =>
        eq.id === id ? { ...eq, ...patch } : eq,
      ),
    }));
  };

  const handleDeleteEquipment = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      calibrationEquipments: prev.calibrationEquipments.filter((eq) => eq.id !== id),
      msaStudies: prev.msaStudies.filter((m) => m.equipmentId !== id),
    }));
  };

  const handleAddMsa = (msa: MsaStudyRecord) => {
    setWorkspace((prev) => ({
      ...prev,
      msaStudies: [msa, ...prev.msaStudies],
    }));
  };

  const handleDeleteMsa = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      msaStudies: prev.msaStudies.filter((m) => m.id !== id),
    }));
  };

  const handleApplyKowsarBaseline = () => {
    setWorkspace((prev) => ({
      ...prev,
      organizationName: KOWSAR_ORG_NAME,
      standardLabel: KOWSAR_STANDARD_LABEL,
      processes: KOWSAR_PROCESSES,
      kpis: KOWSAR_KPIS,
    }));
  };

  const handleImportMasterDocs = (): number => {
    const existingCodes = new Set(
      workspace.documents.map((d) => d.docCode.toUpperCase()),
    );
    const additions = buildKowsarMasterDocuments(existingCodes);
    if (additions.length > 0) {
      setWorkspace((prev) => ({
        ...prev,
        documents: [...additions, ...prev.documents],
      }));
    }
    return additions.length;
  };

  const handleToggleDailyTask = (dateKey: string, taskId: string) => {
    setWorkspace((prev) => {
      const currentDay = prev.dailyTaskLogs[dateKey] || {};
      const existing = currentDay[taskId];
      const nextDone = !existing?.completed;
      const nowTime = new Date().toLocaleTimeString('fa-IR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return {
        ...prev,
        dailyTaskLogs: {
          ...prev.dailyTaskLogs,
          [dateKey]: {
            ...currentDay,
            [taskId]: {
              ...existing,
              completed: nextDone,
              completedAt: nextDone ? nowTime : undefined,
              completedBy: nextDone ? user?.displayName || 'وحید مهرپور' : undefined,
            },
          },
        },
      };
    });
  };

  const handleSaveDailyTaskNote = (dateKey: string, taskId: string, note: string) => {
    setWorkspace((prev) => {
      const currentDay = prev.dailyTaskLogs[dateKey] || {};
      const existing = currentDay[taskId];
      return {
        ...prev,
        dailyTaskLogs: {
          ...prev.dailyTaskLogs,
          [dateKey]: {
            ...currentDay,
            [taskId]: {
              ...existing,
              completed: Boolean(existing?.completed),
              note,
            },
          },
        },
      };
    });
  };

  const handleAddDailyTask = (task: DailyTaskItem) => {
    setWorkspace((prev) => ({
      ...prev,
      dailyTasks: [task, ...prev.dailyTasks],
    }));
  };

  const handleDeleteDailyTask = (taskId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      dailyTasks: prev.dailyTasks.filter((t) => t.id !== taskId),
    }));
  };

  const handleUpdateStrategyData = (next: StrategicWorkspaceData) => {
    setWorkspace((prev) => ({
      ...prev,
      strategyData: next,
    }));
  };

  const handleAddModule = (mod: CustomModuleDef) => {
    setWorkspace((prev) => ({
      ...prev,
      customModules: [...prev.customModules, mod],
    }));
  };

  const handleUpdateModule = (updated: CustomModuleDef) => {
    setWorkspace((prev) => ({
      ...prev,
      customModules: prev.customModules.map((m) =>
        m.id === updated.id ? updated : m,
      ),
    }));
  };

  const handleDeleteModule = (moduleId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      customModules: prev.customModules.filter((m) => m.id !== moduleId),
    }));
    if (activeView === `custom:${moduleId}`) {
      setActiveView('modules');
    }
  };

  const handleGapAnalysisUpdated = (result: GapAnalysisResult) => {
    setWorkspace((prev) => ({ ...prev, gapAnalysis: result }));
  };

  const handleSaveArchitectMessages = (messages: ArchitectMessage[]) => {
    setWorkspace((prev) => ({ ...prev, architectMessages: messages }));
  };

  const handleApplyProposedForm = (msgId: string, form: QmsFormTemplate) => {
    setWorkspace((prev) => ({
      ...prev,
      forms: [form, ...prev.forms],
      architectMessages: prev.architectMessages.map((m) =>
        m.id === msgId ? { ...m, appliedForm: true } : m,
      ),
    }));
  };

  const handleApplyProposedModule = (msgId: string, mod: CustomModuleDef) => {
    setWorkspace((prev) => ({
      ...prev,
      customModules: [...prev.customModules, mod],
      architectMessages: prev.architectMessages.map((m) =>
        m.id === msgId ? { ...m, appliedModule: true } : m,
      ),
    }));
  };

  const activeCustomModule = activeView.startsWith('custom:')
    ? workspace.customModules.find((m) => `custom:${m.id}` === activeView) || null
    : null;

  const activeTitle = activeCustomModule
    ? activeCustomModule.name
    : ALL_NAV_ITEMS.find((n) => n.id === activeView)?.label || 'نقشه فرآیندها';

  const renderNavButton = (item: {
    id: ActiveView;
    label: string;
    icon: typeof LayoutDashboard;
  }) => {
    const Icon = item.icon;
    const active = activeView === item.id;
    return (
      <button
        key={item.id}
        onClick={() => handleNavigate(item.id)}
        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
          active
            ? 'bg-teal-50 text-teal-800'
            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <span className="flex items-center gap-2.5 truncate">
          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-500'}`} />
          <span className="truncate">{item.label}</span>
        </span>
        {item.id === 'tasks' && (() => {
          const now = new Date();
          const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
          const todayLogs = workspace.dailyTaskLogs[todayKey] || {};
          const dailyList = workspace.dailyTasks.filter((t) => t.cadence === 'روزانه');
          const pendingCount = dailyList.filter((t) => !todayLogs[t.id]?.completed).length;
          return pendingCount > 0 ? (
            <span className="text-xs font-mono tabular-nums text-teal-700 font-semibold">
              {pendingCount}
            </span>
          ) : (
            <span className="text-xs font-mono tabular-nums text-emerald-600">✓</span>
          );
        })()}
        {item.id === 'processes' && (
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {workspace.processes.length}
          </span>
        )}
        {item.id === 'kpis' && (
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {workspace.kpis.length}
          </span>
        )}
        {item.id === 'ncr' && workspace.ncrRecords.length > 0 && (
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {workspace.ncrRecords.length}
          </span>
        )}
        {item.id === 'sqm' && workspace.suppliers.length > 0 && (
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {workspace.suppliers.length}
          </span>
        )}
        {item.id === 'calibration' && workspace.calibrationEquipments.length > 0 && (
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {workspace.calibrationEquipments.length}
          </span>
        )}
        {item.id === 'audits' && workspace.audits.length > 0 && (
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {workspace.audits.length}
          </span>
        )}
        {item.id === 'documents' && workspace.documents.length > 0 && (
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {workspace.documents.length}
          </span>
        )}
        {item.id === 'forms' && workspace.forms.length > 0 && (
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {workspace.forms.length}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex print:block print:bg-white">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden print:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Right Sidebar (RTL) */}
      <aside
        className={`fixed lg:sticky top-0 right-0 z-50 h-screen w-[264px] shrink-0 bg-white border-l border-slate-200 flex flex-col transition-transform duration-200 lg:translate-x-0 print:hidden ${
          mobileMenuOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 whitespace-nowrap">
              سیستم تضمین کیفیت
            </div>
            <div className="text-[11px] font-mono text-teal-700 truncate">
              {workspace.standardLabel}
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          <div className="px-3 pb-1.5 text-[11px] font-medium text-slate-400">
            ماژول‌های سیستم تضمین کیفیت
          </div>
          {CORE_NAV_ITEMS.map(renderNavButton)}

          <div className="pt-4 mt-3 border-t border-slate-100 space-y-1">
            <div className="px-3 pb-1.5 text-[11px] font-medium text-slate-400">
              ماژول‌های پشتیبان و توسعه
            </div>
            {SUPPORT_NAV_ITEMS.map(renderNavButton)}
          </div>

          {workspace.customModules.length > 0 && (
            <div className="pt-4 mt-3 border-t border-slate-100 space-y-1">
              <div className="px-3 pb-1.5 text-[11px] font-medium text-slate-400">
                ماژول‌های اضافه‌شده
              </div>
              {workspace.customModules.map((mod) => {
                const viewId: ActiveView = `custom:${mod.id}`;
                const active = activeView === viewId;
                return (
                  <button
                    key={mod.id}
                    onClick={() => handleNavigate(viewId)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-teal-50 text-teal-800'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <FolderKanban className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                      <span className="truncate">{mod.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {mod.records.length}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </nav>

        {/* Quiet Footer: Optional Google Drive attachment + User info if signed in */}
        <div className="p-4 border-t border-slate-200 space-y-2.5">
          <button
            onClick={handleOpenDriveSync}
            disabled={isSigningIn}
            className="w-full px-3 py-2 text-xs font-medium text-slate-700 hover:text-teal-800 hover:bg-teal-50/50 border border-slate-200 rounded-lg inline-flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-60"
            title="اتصال اختیاری و تدریجی پوشه گوگل درایو"
          >
            <span className="flex items-center gap-1.5 truncate">
              <FolderSync className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              <span className="truncate font-mono">{workspace.baselineFolderName}</span>
            </span>
            <span className="text-[11px] text-teal-700 shrink-0">
              {isSigningIn ? 'در حال اتصال...' : accessToken ? 'متصل' : 'اتصال'}
            </span>
          </button>

          {user && (
            <>
              <div className="min-w-0 pt-1">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {user.displayName || 'کاربر تضمین کیفیت'}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {user.email || ''}
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="w-full px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                قطع اتصال حساب گوگل
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-5 lg:px-8 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                {workspace.organizationName}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-bold text-slate-900 truncate">{activeTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleOpenDriveSync}
              disabled={isSigningIn}
              className="hidden sm:inline-flex px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <FolderSync className="w-3.5 h-3.5 text-slate-500" />
              {accessToken ? 'مدارک درایو' : 'اتصال گوگل درایو'}
            </button>
            <button
              onClick={() => handleNavigate('architect')}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              معمار هوشمند
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-8 max-w-[1440px] w-full mx-auto space-y-4 print:p-0 print:max-w-none">
          {driveNotice && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl px-4 py-3 flex items-center justify-between gap-3 print:hidden">
              <span>{driveNotice}</span>
              <button
                onClick={() => setDriveNotice(null)}
                className="text-amber-700 hover:text-amber-900 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeView === 'tasks' && (
            <DailyTasksView
              tasks={workspace.dailyTasks}
              logs={workspace.dailyTaskLogs}
              processes={workspace.processes}
              onToggleTask={handleToggleDailyTask}
              onSaveNote={handleSaveDailyTaskNote}
              onAddTask={handleAddDailyTask}
              onDeleteTask={handleDeleteDailyTask}
              onOpenProcess={(processId) => {
                setPendingProcessId(processId);
                setActiveView('processes');
              }}
              onNavigate={handleNavigate}
            />
          )}

          {activeView === 'strategy' && (
            <StrategyGovernanceView
              strategyData={workspace.strategyData}
              processes={workspace.processes}
              kpis={workspace.kpis}
              onUpdateStrategyData={handleUpdateStrategyData}
              onOpenProcess={(processId) => {
                setPendingProcessId(processId);
                setActiveView('processes');
              }}
              onOpenKpi={(kpiId) => {
                setPendingKpiId(kpiId || null);
                setPendingKpiProcessFilterId(null);
                setActiveView('kpis');
              }}
            />
          )}

          {activeView === 'manual' && (
            <MasterProcedureView
              currentOrgName={workspace.organizationName}
              currentProcessCount={workspace.processes.length}
              existingDocCount={workspace.documents.length}
              onNavigate={handleNavigate}
              onApplyKowsarBaseline={handleApplyKowsarBaseline}
              onImportMasterDocs={handleImportMasterDocs}
            />
          )}

          {activeView === 'processes' && (
            <ProcessMapView
              processes={workspace.processes}
              kpis={workspace.kpis}
              documents={workspace.documents}
              initialSelectedProcessId={pendingProcessId}
              onClearInitialProcessId={() => setPendingProcessId(null)}
              onAddProcess={handleAddProcess}
              onUpdateProcess={handleUpdateProcess}
              onDeleteProcess={handleDeleteProcess}
              onOpenKpi={(kpiId, processId) => {
                setPendingKpiId(kpiId || null);
                setPendingKpiProcessFilterId(processId || null);
                setActiveView('kpis');
              }}
              onConnectDrive={handleOpenDriveSync}
            />
          )}

          {activeView === 'kpis' && (
            <KpiDashboardView
              kpis={workspace.kpis}
              processes={workspace.processes}
              initialSelectedKpiId={pendingKpiId}
              initialProcessFilterId={pendingKpiProcessFilterId}
              onClearInitialSelection={() => {
                setPendingKpiId(null);
                setPendingKpiProcessFilterId(null);
              }}
              onAddKpi={handleAddKpi}
              onUpdateKpi={handleUpdateKpi}
              onDeleteKpi={handleDeleteKpi}
              onSaveKpiEntry={handleSaveKpiEntry}
              onOpenProcess={(processId) => {
                setPendingProcessId(processId);
                setActiveView('processes');
              }}
            />
          )}

          {activeView === 'overview' && (
            <OverviewView
              workspace={workspace}
              onNavigate={handleNavigate}
              onOpenBaselineSync={handleOpenDriveSync}
              onGapAnalysisUpdated={handleGapAnalysisUpdated}
            />
          )}

          {activeView === 'documents' && (
            <DocumentsView
              documents={workspace.documents}
              onAddDocument={handleAddDocument}
              onUpdateDocument={handleUpdateDocument}
              onDeleteDocument={handleDeleteDocument}
              onDeepAnalyze={handleDeepAnalyzeDocument}
              onOpenLinkedForm={(formId) => {
                setPendingFormId(formId);
                setActiveView('forms');
              }}
              onGoScanner={handleOpenDriveSync}
            />
          )}

          {activeView === 'forms' && (
            <FormsView
              forms={workspace.forms}
              submissions={workspace.formSubmissions}
              userName={user?.displayName || user?.email || 'کاربر سامانه'}
              initialOpenFormId={pendingFormId}
              onClearInitialFormId={() => setPendingFormId(null)}
              onAddForm={handleAddForm}
              onDeleteForm={handleDeleteForm}
              onSubmitForm={handleSubmitForm}
            />
          )}

          {activeView === 'ncr' && (
            <NcrCapaView
              records={workspace.ncrRecords}
              processes={workspace.processes}
              onAdd={handleAddNcr}
              onUpdate={handleUpdateNcr}
              onDelete={handleDeleteNcr}
              onOpenProcess={(processId) => {
                setPendingProcessId(processId);
                setActiveView('processes');
              }}
            />
          )}

          {activeView === 'sqm' && (
            <SqmView
              suppliers={workspace.suppliers}
              scars={workspace.scars}
              onAddSupplier={handleAddSupplier}
              onUpdateSupplier={handleUpdateSupplier}
              onDeleteSupplier={handleDeleteSupplier}
              onAddScar={handleAddScar}
              onUpdateScar={handleUpdateScar}
              onDeleteScar={handleDeleteScar}
            />
          )}

          {activeView === 'calibration' && (
            <CalibrationView
              equipments={workspace.calibrationEquipments}
              msaStudies={workspace.msaStudies}
              processes={workspace.processes}
              onAddEquipment={handleAddEquipment}
              onUpdateEquipment={handleUpdateEquipment}
              onDeleteEquipment={handleDeleteEquipment}
              onAddMsa={handleAddMsa}
              onDeleteMsa={handleDeleteMsa}
              onOpenProcess={(processId) => {
                setPendingProcessId(processId);
                setActiveView('processes');
              }}
            />
          )}

          {activeView === 'reports' && <ReportsView workspace={workspace} />}

          {activeView === 'audits' && (
            <AuditsView
              audits={workspace.audits}
              documents={workspace.documents}
              processes={workspace.processes}
              onAddAudit={handleAddAudit}
              onUpdateAudit={handleUpdateAudit}
              onDeleteAudit={handleDeleteAudit}
              onCreateNcrFromFinding={handleCreateNcrFromFinding}
              onOpenProcess={(processId) => {
                setPendingProcessId(processId);
                setActiveView('processes');
              }}
            />
          )}

          {activeView === 'modules' && (
            <ModulesBuilderView
              modules={workspace.customModules}
              onAddModule={handleAddModule}
              onOpenModule={(id) => handleNavigate(`custom:${id}`)}
              onDeleteModule={handleDeleteModule}
            />
          )}

          {activeView === 'architect' && (
            <ArchitectView
              workspace={workspace}
              onSaveMessages={handleSaveArchitectMessages}
              onApplyProposedForm={handleApplyProposedForm}
              onApplyProposedModule={handleApplyProposedModule}
            />
          )}

          {activeCustomModule && (
            <CustomModuleView
              moduleDef={activeCustomModule}
              onUpdateModule={handleUpdateModule}
            />
          )}
        </main>
      </div>

      {/* Optional Google Drive Attachment Modal */}
      {showSyncModal && accessToken && (
        <InitialSetupWizard
          accessToken={accessToken}
          initialFolderName={workspace.baselineFolderName}
          pendingSetup={workspace.pendingSetup}
          existingDocs={workspace.documents}
          existingForms={workspace.forms}
          existingModules={workspace.customModules.map((m) => m.name)}
          isModal
          onClose={() => setShowSyncModal(false)}
          onReauthenticate={handleReauthenticate}
          onSavePendingSetup={handleSavePendingSetup}
          onSaveBatchResults={handleSaveBatchResults}
          onSetupComplete={(payload) => {
            handleFoundationBuilt(payload);
          }}
        />
      )}
    </div>
  );
}
