import { useEffect, useRef, useState } from 'react';
import {
  FolderCheck,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  FileText,
  ArrowLeft,
  Square,
  X,
  KeyRound,
} from 'lucide-react';
import {
  DriveAuthError,
  findFolderByName,
  formatDriveMimeLabel,
  getFolderById,
  scanFolderRecursively,
} from '../services/driveApi';
import { generateId } from '../services/qmsStore';
import type {
  DriveItem,
  GapAnalysisResult,
  PendingSetupState,
  QmsDocument,
  QmsFormTemplate,
  ScannedFolderInfo,
} from '../types/qms';

interface InitialSetupWizardProps {
  accessToken: string;
  initialFolderName: string;
  pendingSetup: PendingSetupState | null;
  existingDocs: QmsDocument[];
  existingForms: QmsFormTemplate[];
  existingModules: string[];
  isModal?: boolean;
  onClose?: () => void;
  onReauthenticate: () => Promise<string>;
  onSavePendingSetup: (pending: PendingSetupState | null) => void;
  onSaveBatchResults: (docs: QmsDocument[]) => void;
  onSetupComplete: (payload: {
    folderInfo: ScannedFolderInfo;
    gapAnalysis: GapAnalysisResult | null;
  }) => void;
  onSkipToWorkspace?: () => void;
}

type Stage =
  | 'locating'
  | 'not_found'
  | 'ready'
  | 'building'
  | 'paused_auth'
  | 'paused_error'
  | 'done';

const BATCH_SIZE = 20;

export function InitialSetupWizard({
  accessToken,
  initialFolderName,
  pendingSetup,
  existingDocs,
  existingForms,
  existingModules,
  isModal = false,
  onClose,
  onReauthenticate,
  onSavePendingSetup,
  onSaveBatchResults,
  onSetupComplete,
  onSkipToWorkspace,
}: InitialSetupWizardProps) {
  const [folderQuery, setFolderQuery] = useState(
    pendingSetup?.folder.name || initialFolderName,
  );
  const [stage, setStage] = useState<Stage>(pendingSetup ? 'ready' : 'locating');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [matchedFolder, setMatchedFolder] = useState<DriveItem | null>(
    pendingSetup?.folder || null,
  );
  const [candidateFolders, setCandidateFolders] = useState<DriveItem[]>([]);
  const [subfolderCount, setSubfolderCount] = useState(pendingSetup?.subfolderCount || 0);
  const [folderFiles, setFolderFiles] = useState<DriveItem[]>(pendingSetup?.files || []);

  const analyzedIdsRef = useRef<Set<string>>(
    new Set(existingDocs.map((d) => d.driveFileId)),
  );
  const latestDocsRef = useRef<QmsDocument[]>(existingDocs);
  const latestFormsRef = useRef<QmsFormTemplate[]>(existingForms);
  const [doneCount, setDoneCount] = useState<number>(() => {
    const set = new Set(existingDocs.map((d) => d.driveFileId));
    return (pendingSetup?.files || []).filter((f) => set.has(f.id)).length;
  });
  const [showFolderInput, setShowFolderInput] = useState(false);
  const [isReauthing, setIsReauthing] = useState(false);

  const stopRef = useRef(false);
  const tokenRef = useRef(accessToken);

  useEffect(() => {
    tokenRef.current = accessToken;
  }, [accessToken]);

  useEffect(() => {
    latestDocsRef.current = existingDocs;
    latestFormsRef.current = existingForms;
    for (const doc of existingDocs) {
      analyzedIdsRef.current.add(doc.driveFileId);
    }
    if (folderFiles.length > 0) {
      setDoneCount(folderFiles.filter((f) => analyzedIdsRef.current.has(f.id)).length);
    }
  }, [existingDocs, existingForms, folderFiles]);

  const readSpecificFolder = async (folder: DriveItem) => {
    setMatchedFolder(folder);
    setErrorMessage(null);
    setStage('locating');
    setStatusMessage(`در حال خواندن فهرست فایل‌های پوشه ${folder.name}...`);
    try {
      const { files, subfolderCount: subs } = await scanFolderRecursively(
        tokenRef.current,
        folder.id,
        folder.name,
        {
          maxFiles: 200,
          maxDepth: 5,
          onProgress: ({ foundFiles, currentFolder }) => {
            setStatusMessage(
              `در حال بررسی ${currentFolder} · ${foundFiles} فایل پیدا شد`,
            );
          },
        },
      );
      setFolderFiles(files);
      setSubfolderCount(subs);
      setDoneCount(files.filter((f) => analyzedIdsRef.current.has(f.id)).length);
      onSavePendingSetup({
        folder,
        subfolderCount: subs,
        files,
        updatedAt: new Date().toISOString(),
      });
      setStage('ready');
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setStage('paused_auth');
        setErrorMessage('اعتبار دسترسی به گوگل درایو منقضی شده است. لطفاً دسترسی را تمدید کنید.');
        return;
      }
      setErrorMessage(err instanceof Error ? err.message : 'خطا در خواندن پوشه');
      setStage('not_found');
    }
  };

  const locateFolder = async (target: string) => {
    const cleaned = target.trim();
    if (!cleaned) return;
    setStage('locating');
    setErrorMessage(null);
    setCandidateFolders([]);
    setStatusMessage(`در حال یافتن پوشه ${cleaned} در گوگل درایو...`);

    try {
      if (cleaned.includes('/folders/') || /^[a-zA-Z0-9_-]{20,}$/.test(cleaned)) {
        const folder = await getFolderById(tokenRef.current, cleaned);
        await readSpecificFolder(folder);
        return;
      }

      const { exact, matches } = await findFolderByName(tokenRef.current, cleaned);
      if (exact) {
        await readSpecificFolder(exact);
        return;
      }
      if (matches.length === 1) {
        await readSpecificFolder(matches[0]);
        return;
      }
      setCandidateFolders(matches);
      setStage('not_found');
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setStage('paused_auth');
        setErrorMessage('اعتبار دسترسی به گوگل درایو منقضی شده است. لطفاً دسترسی را تمدید کنید.');
        return;
      }
      setErrorMessage(err instanceof Error ? err.message : 'خطا در جستجوی پوشه');
      setStage('not_found');
    }
  };

  useEffect(() => {
    if (!pendingSetup) {
      locateFolder(initialFolderName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finalizeSetup = async (folder: DriveItem, allFiles: DriveItem[]) => {
    let gapAnalysis: GapAnalysisResult | null = null;
    if (latestDocsRef.current.length > 0) {
      setStatusMessage('در حال تدوین تحلیل شکاف ISO 9001:2015 بر اساس مدارک...');
      try {
        const gapRes = await fetch('/api/qms/gap-analysis', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            documents: latestDocsRef.current,
            forms: latestFormsRef.current,
            customModules: existingModules.map((name) => ({ name })),
          }),
        });
        if (gapRes.ok) {
          const gapData = await gapRes.json();
          gapAnalysis = {
            overallReadinessNote: gapData.overallReadinessNote,
            clauses: gapData.clauses,
            analyzedAt: new Date().toISOString(),
          };
        }
      } catch {
        // non-blocking
      }
    }

    const folderInfo: ScannedFolderInfo = {
      id: folder.id,
      name: folder.name,
      scannedAt: new Date().toISOString(),
      fileCount: allFiles.length,
      subfolderCount,
    };

    onSavePendingSetup(null);
    setStage('done');
    onSetupComplete({ folderInfo, gapAnalysis });
  };

  // Fast batched AI cataloging (20 files per single API call -> ~6 calls for 120 files!)
  const runBatchCatalog = async (filesOverride?: DriveItem[]) => {
    const allFiles = filesOverride || folderFiles;
    if (!matchedFolder || allFiles.length === 0) return;

    const remaining = allFiles.filter((f) => !analyzedIdsRef.current.has(f.id));
    stopRef.current = false;
    setErrorMessage(null);
    setStage('building');

    onSavePendingSetup({
      folder: matchedFolder,
      subfolderCount,
      files: allFiles,
      updatedAt: new Date().toISOString(),
    });

    const totalBatches = Math.ceil(remaining.length / BATCH_SIZE);

    for (let b = 0; b < totalBatches; b++) {
      if (stopRef.current) {
        setStage('ready');
        setStatusMessage('');
        return;
      }

      const chunk = remaining.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);
      const chunkMap = new Map(chunk.map((f) => [f.id, f]));
      setStatusMessage(
        `در حال طبقه‌بندی هوشمند دسته ${b + 1} از ${totalBatches} (${chunk.length} فایل)...`,
      );

      try {
        const res = await fetch('/api/qms/catalog-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: chunk.map((f) => ({
              id: f.id,
              name: f.name,
              mimeType: f.mimeType,
              folderPath: f.parentPath || matchedFolder.name,
            })),
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          setErrorMessage(
            data.error || `خطا در طبقه‌بندی دسته ${b + 1} (کد ${res.status}).`,
          );
          setStage('paused_error');
          return;
        }

        const items = Array.isArray(data.items) ? data.items : [];
        const docsToSave: QmsDocument[] = [];
        const matchedIds = new Set<string>();

        for (const item of items) {
          const orig = chunkMap.get(item.id);
          if (!orig) continue;
          matchedIds.add(orig.id);
          docsToSave.push({
            id: generateId('doc'),
            driveFileId: orig.id,
            driveName: orig.name,
            mimeType: orig.mimeType,
            webViewLink: orig.webViewLink,
            modifiedTime: orig.modifiedTime,
            folderPath: orig.parentPath || matchedFolder.name,
            docCode: item.docCode || 'DOC-QA',
            title: item.title || orig.name,
            docType: item.docType || 'OTHER',
            department: item.department || 'تضمین کیفیت',
            revision: item.revision || '00',
            isoClauses: Array.isArray(item.isoClauses) ? item.isoClauses : [],
            owner: item.owner || 'مسئول تضمین کیفیت',
            summary: item.summary || 'طبقه‌بندی اولیه بر اساس نام فایل و مسیر پوشه.',
            keyRequirements: [],
            isFormTemplate: Boolean(item.isFormTemplate),
            status: 'نیاز به بازبینی',
            extractionMethod: 'Batch metadata classification',
            analyzedAt: new Date().toISOString(),
          });
        }

        // Record any file the model omitted explicitly as pending review (never dropped)
        for (const orig of chunk) {
          if (!matchedIds.has(orig.id)) {
            docsToSave.push({
              id: generateId('doc'),
              driveFileId: orig.id,
              driveName: orig.name,
              mimeType: orig.mimeType,
              webViewLink: orig.webViewLink,
              modifiedTime: orig.modifiedTime,
              folderPath: orig.parentPath || matchedFolder.name,
              docCode: orig.name.replace(/\.[^/.]+$/, '').slice(0, 20),
              title: orig.name,
              docType: 'OTHER',
              department: 'تضمین کیفیت',
              revision: '00',
              isoClauses: [],
              owner: 'مسئول تضمین کیفیت',
              summary: 'ثبت‌شده از گوگل درایو؛ در انتظار تحلیل عمیق محتوا.',
              keyRequirements: [],
              isFormTemplate: false,
              status: 'در انتظار تحلیل',
              extractionMethod: 'Drive metadata',
            });
          }
        }

        for (const doc of docsToSave) {
          analyzedIdsRef.current.add(doc.driveFileId);
        }
        const byDriveId = new Map(latestDocsRef.current.map((d) => [d.driveFileId, d]));
        for (const doc of docsToSave) byDriveId.set(doc.driveFileId, doc);
        latestDocsRef.current = Array.from(byDriveId.values());

        onSaveBatchResults(docsToSave);
        setDoneCount(allFiles.filter((f) => analyzedIdsRef.current.has(f.id)).length);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? `خطا در ارتباط با سرور: ${err.message}`
            : 'خطای ارتباط با سرور در حین طبقه‌بندی.',
        );
        setStage('paused_error');
        return;
      }
    }

    await finalizeSetup(matchedFolder, allFiles);
  };

  // Explicit user action: register remaining real Drive files directly without waiting for AI quota
  const handleRegisterRemainingWithoutAi = async () => {
    if (!matchedFolder) return;
    const remaining = folderFiles.filter((f) => !analyzedIdsRef.current.has(f.id));
    if (remaining.length > 0) {
      const docsToSave: QmsDocument[] = remaining.map((orig) => ({
        id: generateId('doc'),
        driveFileId: orig.id,
        driveName: orig.name,
        mimeType: orig.mimeType,
        webViewLink: orig.webViewLink,
        modifiedTime: orig.modifiedTime,
        folderPath: orig.parentPath || matchedFolder.name,
        docCode: orig.name.replace(/\.[^/.]+$/, '').slice(0, 24),
        title: orig.name,
        docType: 'OTHER',
        department: 'تضمین کیفیت',
        revision: '00',
        isoClauses: [],
        owner: 'مسئول تضمین کیفیت',
        summary: 'ثبت مستقیم از گوگل درایو بدون تحلیل هوش مصنوعی (قابل تحلیل عمیق از داخل مرکز اسناد).',
        keyRequirements: [],
        isFormTemplate: false,
        status: 'در انتظار تحلیل',
        extractionMethod: 'Direct Drive registration',
      }));

      for (const doc of docsToSave) {
        analyzedIdsRef.current.add(doc.driveFileId);
      }
      const byDriveId = new Map(latestDocsRef.current.map((d) => [d.driveFileId, d]));
      for (const doc of docsToSave) byDriveId.set(doc.driveFileId, doc);
      latestDocsRef.current = Array.from(byDriveId.values());

      onSaveBatchResults(docsToSave);
      setDoneCount(folderFiles.length);
    }

    onSavePendingSetup(null);
    setStage('done');
    onSetupComplete({
      folderInfo: {
        id: matchedFolder.id,
        name: matchedFolder.name,
        scannedAt: new Date().toISOString(),
        fileCount: folderFiles.length,
        subfolderCount,
      },
      gapAnalysis: null,
    });
  };

  const handleInlineReauthAndResume = async () => {
    setIsReauthing(true);
    setErrorMessage(null);
    try {
      const freshToken = await onReauthenticate();
      tokenRef.current = freshToken;
      if (matchedFolder && folderFiles.length > 0) {
        setStage('ready');
      } else {
        await locateFolder(folderQuery);
      }
    } catch {
      setErrorMessage(
        'تمدید دسترسی انجام نشد یا پنجره بازشو بسته شد. لطفاً دوباره تلاش کنید.',
      );
    } finally {
      setIsReauthing(false);
    }
  };

  const handleResetAndRescan = () => {
    onSavePendingSetup(null);
    setFolderFiles([]);
    setMatchedFolder(null);
    locateFolder(folderQuery);
  };

  const totalCount = folderFiles.length;
  const clampedDone = Math.min(doneCount, totalCount);
  const remainingCount = Math.max(0, totalCount - clampedDone);
  const pct = totalCount > 0 ? Math.round((clampedDone / totalCount) * 100) : 0;

  const content = (
    <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl overflow-hidden">
      {/* Header */}
      <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-teal-700 mb-1">
            {isModal ? 'همگام‌سازی یا افزودن پوشه جدید' : 'راه‌اندازی یک‌باره سیستم پایه'}
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            {isModal
              ? `به‌روزرسانی مدارک از پوشه «${matchedFolder?.name || folderQuery}»`
              : `ساخت سیستم مدیریت کیفیت از پوشه ${matchedFolder?.name || initialFolderName}`}
          </h2>
          <p className="text-xs text-slate-500 mt-1 leading-6">
            فایل‌ها به‌صورت دسته‌ای (هر دسته ۲۰ فایل) سریع طبقه‌بندی می‌شوند تا به محدودیت درخواست نخورند؛ سپس هر فرم یا روش اجرایی دلخواه را می‌توانید از داخل مرکز اسناد به‌صورت عمیق تحلیل و به فرم دیجیتال تبدیل کنید.
          </p>
        </div>
        {isModal && onClose && stage !== 'building' && (
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Body */}
      <div className="p-6 space-y-5">
        {errorMessage && (
          <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs flex items-start gap-2 leading-6">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Locating */}
        {stage === 'locating' && (
          <div className="py-12 text-center space-y-3">
            <RefreshCw className="w-7 h-7 text-teal-700 animate-spin mx-auto" />
            <div className="text-sm font-medium text-slate-800">{statusMessage}</div>
          </div>
        )}

        {/* Paused due to Auth Expiry */}
        {stage === 'paused_auth' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {clampedDone > 0 && onSkipToWorkspace ? (
                <button
                  onClick={onSkipToWorkspace}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  فعلاً با همین {clampedDone} مدرک وارد سامانه شوم
                </button>
              ) : (
                <div />
              )}
              <button
                onClick={handleInlineReauthAndResume}
                disabled={isReauthing}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                {isReauthing ? 'در حال تمدید...' : 'تمدید دسترسی Google'}
              </button>
            </div>
          </div>
        )}

        {/* Paused due to Rate Limit / API Error (explicit options, zero silent looping!) */}
        {stage === 'paused_error' && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-700">
                <span className="font-semibold">
                  ذخیره‌شده تا این لحظه: {clampedDone} از {totalCount} فایل ({remainingCount} فایل باقی‌مانده)
                </span>
                <span className="font-mono tabular-nums font-bold text-teal-700">{pct}%</span>
              </div>
              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div className="h-full bg-teal-700" style={{ width: `${pct}%` }} />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 justify-end">
              {clampedDone > 0 && onSkipToWorkspace && (
                <button
                  onClick={onSkipToWorkspace}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ورود با همین {clampedDone} مدرک
                </button>
              )}
              <button
                onClick={handleRegisterRemainingWithoutAi}
                className="px-4 py-2 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                ثبت مستقیم {remainingCount} فایل باقی‌مانده (بدون هوش مصنوعی)
              </button>
              <button
                onClick={() => runBatchCatalog()}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                تلاش مجدد دسته‌های باقی‌مانده
              </button>
            </div>
          </div>
        )}

        {/* Not Found */}
        {stage === 'not_found' && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-sm leading-7">
              پوشه <span className="font-mono font-semibold">{folderQuery}</span> به‌صورت خودکار پیدا نشد. نام دقیق پوشه یا لینک/شناسه آن در گوگل درایو را وارد کنید:
            </div>
            {candidateFolders.length > 0 && (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {candidateFolders.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => readSpecificFolder(f)}
                    className="w-full px-4 py-2.5 flex items-center justify-between text-right hover:bg-slate-50 cursor-pointer"
                  >
                    <span className="text-sm font-medium text-slate-900">{f.name}</span>
                    <span className="text-xs text-teal-700">انتخاب</span>
                  </button>
                ))}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                locateFolder(folderQuery);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                value={folderQuery}
                onChange={(e) => setFolderQuery(e.target.value)}
                placeholder="مثلاً Mywork_Ksa یا لینک کامل پوشه درایو"
                className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono text-left"
                dir="ltr"
              />
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap cursor-pointer"
              >
                جستجوی پوشه
              </button>
            </form>
          </div>
        )}

        {/* Ready */}
        {stage === 'ready' && matchedFolder && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-3 min-w-0">
                <FolderCheck className="w-5 h-5 text-teal-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 font-mono truncate">
                    {matchedFolder.name}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                    {totalCount} فایل در {subfolderCount + 1} پوشه
                    {clampedDone > 0 && ` · ${clampedDone} ذخیره‌شده (${pct}%) · ${remainingCount} باقی‌مانده`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleResetAndRescan}
                  className="text-xs text-slate-500 hover:text-slate-800 whitespace-nowrap cursor-pointer"
                >
                  تازه‌سازی فهرست
                </button>
                <button
                  type="button"
                  onClick={() => setShowFolderInput((v) => !v)}
                  className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer"
                >
                  تغییر پوشه
                </button>
              </div>
            </div>

            {clampedDone > 0 && (
              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div className="h-full bg-teal-700 transition-all" style={{ width: `${pct}%` }} />
              </div>
            )}

            {showFolderInput && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setShowFolderInput(false);
                  onSavePendingSetup(null);
                  locateFolder(folderQuery);
                }}
                className="flex gap-2"
              >
                <input
                  value={folderQuery}
                  onChange={(e) => setFolderQuery(e.target.value)}
                  placeholder="نام یا لینک پوشه بعدی در گوگل درایو"
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg font-mono text-left"
                  dir="ltr"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-medium bg-slate-800 text-white rounded-lg cursor-pointer"
                >
                  بارگذاری
                </button>
              </form>
            )}

            {folderFiles.length > 0 && (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                  فایل‌های موجود در {matchedFolder.name}
                </div>
                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {folderFiles.map((file) => {
                    const already = analyzedIdsRef.current.has(file.id);
                    return (
                      <div
                        key={file.id}
                        className="px-4 py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {already ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          <span className="text-slate-800 truncate">{file.name}</span>
                        </div>
                        <span className={`whitespace-nowrap shrink-0 ${already ? 'text-emerald-700 font-medium' : 'text-slate-500'}`}>
                          {already ? 'ذخیره شده' : formatDriveMimeLabel(file.mimeType, file.name)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              {!isModal && onSkipToWorkspace ? (
                <button
                  type="button"
                  onClick={onSkipToWorkspace}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  {clampedDone > 0
                    ? `ورود با همین ${clampedDone} مدرک ذخیره‌شده`
                    : 'ورود فعلاً بدون تحلیل فایل‌ها'}
                </button>
              ) : (
                <div />
              )}
              <div className="flex flex-wrap items-center gap-2">
                {remainingCount > 0 && (
                  <button
                    type="button"
                    onClick={handleRegisterRemainingWithoutAi}
                    className="px-4 py-2.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                  >
                    ثبت سریع نام فایل‌ها
                  </button>
                )}
                <button
                  onClick={() => runBatchCatalog()}
                  disabled={folderFiles.length === 0}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {remainingCount === 0
                    ? 'نهایی‌سازی و ساخت تحلیل شکاف'
                    : clampedDone > 0
                    ? `طبقه‌بندی سریع ${remainingCount} فایل باقی‌مانده`
                    : `طبقه‌بندی سریع و ساخت سیستم (${totalCount} فایل)`}
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Building */}
        {stage === 'building' && (
          <div className="py-6 space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-700">
              <span className="font-medium inline-flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-teal-700" />
                {statusMessage || `ذخیره‌شده: ${clampedDone} از ${totalCount} فایل`}
              </span>
              <span className="font-mono tabular-nums font-semibold">{pct}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-700 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{clampedDone} از {totalCount} فایل ذخیره شد</span>
              <button
                onClick={() => {
                  stopRef.current = true;
                }}
                className="px-3 py-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-3 h-3" />
                توقف موقت
              </button>
            </div>
          </div>
        )}

        {/* Completed */}
        {stage === 'done' && (
          <div className="py-6 text-center space-y-4">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                سیستم پایه با موفقیت ساخته شد
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-6">
                مجموعاً {clampedDone} مدرک از پوشه {matchedFolder?.name} در مرکز اسناد کنترل‌شده ثبت شد.
              </p>
            </div>
            {onClose && (
              <button
                onClick={onClose}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ورود به سیستم مدیریت کیفیت
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div
        className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
        onClick={stage === 'building' ? undefined : onClose}
      >
        <div onClick={(e) => e.stopPropagation()} className="w-full max-w-3xl flex justify-center">
          {content}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      {content}
    </div>
  );
}
