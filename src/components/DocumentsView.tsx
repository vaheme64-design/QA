import { useState } from 'react';
import {
  Search,
  ExternalLink,
  Download,
  Plus,
  Trash2,
  X,
  FileCheck2,
  Sparkles,
  RefreshCw,
  Edit3,
  Check,
} from 'lucide-react';
import {
  DOC_TYPE_LABELS,
  DocType,
  QmsDocument,
} from '../types/qms';
import { exportRowsToCsv, generateId } from '../services/qmsStore';

interface DocumentsViewProps {
  documents: QmsDocument[];
  onAddDocument: (doc: QmsDocument) => void;
  onUpdateDocument: (id: string, patch: Partial<QmsDocument>) => void;
  onDeleteDocument: (id: string) => void;
  onDeepAnalyze?: (doc: QmsDocument) => Promise<void>;
  onOpenLinkedForm: (formId: string) => void;
  onGoScanner: () => void;
}

interface EditDocDraft {
  docCode: string;
  revision: string;
  title: string;
  docType: DocType;
  department: string;
  owner: string;
  status: QmsDocument['status'];
  isoClauses: string;
  folderPath: string;
  summary: string;
  keyRequirements: string[];
}

export function DocumentsView({
  documents,
  onAddDocument,
  onUpdateDocument,
  onDeleteDocument,
  onDeepAnalyze,
  onOpenLinkedForm,
  onGoScanner,
}: DocumentsViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<DocType | 'ALL'>('ALL');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [isDeepAnalyzing, setIsDeepAnalyzing] = useState(false);
  const [deepError, setDeepError] = useState<string | null>(null);

  // Full Edit state
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState<EditDocDraft | null>(null);
  const [newReqDraft, setNewReqDraft] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  // Inline Delete Confirmation (no window.confirm)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedBulkIds, setSelectedBulkIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  // Add manual doc state
  const [newCode, setNewCode] = useState('QP-QA-');
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<DocType>('SOP');
  const [newDept, setNewDept] = useState('تضمین کیفیت');
  const [newRevision, setNewRevision] = useState('00');
  const [newOwner, setNewOwner] = useState('مدیر تضمین کیفیت');
  const [newIso, setNewIso] = useState('7.5');
  const [newSummary, setNewSummary] = useState('');

  const selectedDoc = documents.find((d) => d.id === selectedDocId) || null;

  const filtered = documents.filter((doc) => {
    const matchType = typeFilter === 'ALL' || doc.docType === typeFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      doc.title.toLowerCase().includes(q) ||
      doc.docCode.toLowerCase().includes(q) ||
      doc.department.toLowerCase().includes(q) ||
      doc.driveName.toLowerCase().includes(q) ||
      doc.isoClauses.some((c) => c.includes(q));
    return matchType && matchSearch;
  });

  const startEditingDoc = (doc: QmsDocument) => {
    setSelectedDocId(doc.id);
    setEditDraft({
      docCode: doc.docCode,
      revision: doc.revision,
      title: doc.title,
      docType: doc.docType,
      department: doc.department,
      owner: doc.owner,
      status: doc.status,
      isoClauses: doc.isoClauses.join(', '),
      folderPath: doc.folderPath,
      summary: doc.summary,
      keyRequirements: [...(doc.keyRequirements || [])],
    });
    setNewReqDraft('');
    setConfirmDeleteId(null);
    setIsEditing(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc || !editDraft) return;
    if (!editDraft.docCode.trim() || !editDraft.title.trim()) return;
    onUpdateDocument(selectedDoc.id, {
      docCode: editDraft.docCode.trim(),
      revision: editDraft.revision.trim() || '00',
      title: editDraft.title.trim(),
      docType: editDraft.docType,
      department: editDraft.department.trim() || 'تضمین کیفیت',
      owner: editDraft.owner.trim() || 'مدیر تضمین کیفیت',
      status: editDraft.status,
      isoClauses: editDraft.isoClauses
        .split(/[,،\s]+/)
        .map((x) => x.trim())
        .filter(Boolean),
      folderPath: editDraft.folderPath.trim(),
      summary: editDraft.summary.trim(),
      keyRequirements: editDraft.keyRequirements,
    });
    setIsEditing(false);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleAddReqInEdit = () => {
    if (!editDraft || !newReqDraft.trim()) return;
    setEditDraft({
      ...editDraft,
      keyRequirements: [...editDraft.keyRequirements, newReqDraft.trim()],
    });
    setNewReqDraft('');
  };

  const handleToggleBulkSelect = (id: string) => {
    setSelectedBulkIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
    setConfirmBulkDelete(false);
  };

  const handleToggleSelectAllVisible = () => {
    const visibleIds = filtered.map((d) => d.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedBulkIds.includes(id));
    if (allSelected) {
      setSelectedBulkIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      const merged = new Set([...selectedBulkIds, ...visibleIds]);
      setSelectedBulkIds(Array.from(merged));
    }
    setConfirmBulkDelete(false);
  };

  const handleBulkDelete = () => {
    for (const id of selectedBulkIds) {
      onDeleteDocument(id);
    }
    if (selectedDocId && selectedBulkIds.includes(selectedDocId)) {
      setSelectedDocId(null);
      setIsEditing(false);
    }
    setSelectedBulkIds([]);
    setConfirmBulkDelete(false);
  };

  const handleExport = () => {
    exportRowsToCsv(
      'master-document-list.csv',
      ['کد مدرک', 'عنوان', 'نوع مدرک', 'واحد', 'بازنگری', 'بندهای ISO', 'مسئول', 'وضعیت', 'مسیر پوشه'],
      filtered.map((d) => [
        d.docCode,
        d.title,
        DOC_TYPE_LABELS[d.docType],
        d.department,
        d.revision,
        d.isoClauses.join(' / '),
        d.owner,
        d.status,
        d.folderPath,
      ]),
    );
  };

  const handleCreateManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newCode.trim()) return;
    onAddDocument({
      id: generateId('doc'),
      driveFileId: `manual_${Date.now()}`,
      driveName: newTitle.trim(),
      mimeType: 'manual',
      folderPath: 'ثبت دستی در سامانه',
      docCode: newCode.trim(),
      title: newTitle.trim(),
      docType: newType,
      department: newDept.trim() || 'تضمین کیفیت',
      revision: newRevision.trim() || '00',
      isoClauses: newIso
        .split(/[,،\s]+/)
        .map((x) => x.trim())
        .filter(Boolean),
      owner: newOwner.trim() || 'مدیر تضمین کیفیت',
      summary: newSummary.trim(),
      keyRequirements: [],
      isFormTemplate: newType === 'FORM',
      status: 'مصوب',
      analyzedAt: new Date().toISOString(),
    });
    setShowAddModal(false);
    setNewTitle('');
    setNewSummary('');
    setNewCode('QP-QA-');
  };

  const visibleIds = filtered.map((d) => d.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedBulkIds.includes(id));

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو کد، عنوان، واحد یا بند ISO..."
              className="pr-9 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/30 w-64"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as DocType | 'ALL')}
            className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none"
          >
            <option value="ALL">همه انواع اسناد ({documents.length})</option>
            {(Object.keys(DOC_TYPE_LABELS) as DocType[]).map((t) => (
              <option key={t} value={t}>
                {DOC_TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          {selectedBulkIds.length > 0 && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1 text-xs">
              <span className="text-red-800 font-medium tabular-nums">
                {selectedBulkIds.length} مورد انتخاب‌شده
              </span>
              {confirmBulkDelete ? (
                <>
                  <button
                    type="button"
                    onClick={handleBulkDelete}
                    className="px-2 py-0.5 bg-red-600 hover:bg-red-700 text-white rounded font-medium cursor-pointer"
                  >
                    تأیید حذف
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmBulkDelete(false)}
                    className="text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    انصراف
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(true)}
                  className="text-red-700 hover:text-red-900 font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  حذف انتخاب‌شده‌ها
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {documents.length > 0 && (
            <button
              onClick={handleExport}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              خروجی CSV
            </button>
          )}
          <button
            onClick={() => setShowAddModal(true)}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            ثبت مدرک جدید
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-slate-600 mb-3">
              {documents.length === 0
                ? 'هنوز مدرکی در فهرست جامع اسناد ثبت نشده است.'
                : 'مدرکی با فیلتر فعلی پیدا نشد.'}
            </p>
            {documents.length === 0 && (
              <button
                onClick={onGoScanner}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                اتصال و اسکن پوشه گوگل درایو
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-3 text-center w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={handleToggleSelectAllVisible}
                      className="accent-teal-700 w-3.5 h-3.5 cursor-pointer"
                      aria-label="انتخاب همه"
                    />
                  </th>
                  <th className="py-3 px-3 text-right font-medium">کد مدرک</th>
                  <th className="py-3 px-3 text-right font-medium">عنوان مدرک</th>
                  <th className="py-3 px-3 text-right font-medium">نوع</th>
                  <th className="py-3 px-3 text-right font-medium">واحد</th>
                  <th className="py-3 px-3 text-right font-medium">بازنگری</th>
                  <th className="py-3 px-3 text-right font-medium">بند ISO</th>
                  <th className="py-3 px-3 text-right font-medium">وضعیت</th>
                  <th className="py-3 px-3 text-right font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((doc) => {
                  const isChecked = selectedBulkIds.includes(doc.id);
                  const isConfirmingRow = confirmDeleteId === doc.id;
                  return (
                    <tr
                      key={doc.id}
                      onClick={() => {
                        setSelectedDocId(doc.id);
                        setIsEditing(false);
                        setConfirmDeleteId(null);
                      }}
                      className={`hover:bg-slate-50 cursor-pointer transition-colors ${
                        selectedDocId === doc.id ? 'bg-teal-50/50' : ''
                      }`}
                    >
                      <td
                        className="py-3 px-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleBulkSelect(doc.id)}
                          className="accent-teal-700 w-3.5 h-3.5 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {doc.docCode}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900 max-w-xs truncate">
                        {doc.title}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {DOC_TYPE_LABELS[doc.docType]}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {doc.department}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {doc.revision}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {doc.isoClauses.length > 0 ? doc.isoClauses.join(', ') : '—'}
                      </td>
                      <td className="py-3 px-3 text-xs whitespace-nowrap font-medium text-slate-700">
                        {doc.status}
                      </td>
                      <td
                        className="py-3 px-3 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1">
                          {doc.webViewLink && (
                            <a
                              href={doc.webViewLink}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 text-slate-400 hover:text-teal-700 rounded hover:bg-teal-50"
                              title="مشاهده در گوگل درایو"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => startEditingDoc(doc)}
                            className="p-1.5 text-slate-400 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                            title="ویرایش مشخصات مدرک"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {isConfirmingRow ? (
                            <div className="flex items-center gap-1 mr-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteDocument(doc.id);
                                  if (selectedDocId === doc.id) {
                                    setSelectedDocId(null);
                                    setIsEditing(false);
                                  }
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-0.5 text-[11px] font-medium bg-red-600 hover:bg-red-700 text-white rounded cursor-pointer"
                              >
                                حذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-0.5 text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                              >
                                لغو
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(doc.id)}
                              className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 cursor-pointer"
                              title="حذف مدرک"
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

      {/* Document Detail / Edit Drawer */}
      {selectedDoc && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 flex justify-end"
          onClick={() => {
            setSelectedDocId(null);
            setIsEditing(false);
          }}
        >
          <aside
            className="w-full max-w-xl bg-white h-full border-r border-slate-200 shadow-xl p-6 overflow-y-auto flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="min-w-0">
                <div className="text-xs font-mono text-teal-700 mb-1">
                  {selectedDoc.docCode} · بازنگری {selectedDoc.revision}
                </div>
                <h3 className="text-lg font-bold text-slate-900 leading-snug">
                  {selectedDoc.title}
                </h3>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    isEditing ? setIsEditing(false) : startEditingDoc(selectedDoc)
                  }
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {isEditing ? 'انصراف از ویرایش' : 'ویرایش مدرک'}
                </button>
                <button
                  onClick={() => {
                    setSelectedDocId(null);
                    setIsEditing(false);
                  }}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {savedNotice && (
              <div className="mt-4 px-3 py-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" />
                تغییرات مدرک با موفقیت ذخیره شد.
              </div>
            )}

            {isEditing && editDraft ? (
              <form onSubmit={handleSaveEdit} className="py-5 space-y-4 flex-1">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">کد مدرک *</label>
                    <input
                      required
                      value={editDraft.docCode}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, docCode: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">بازنگری</label>
                    <input
                      value={editDraft.revision}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, revision: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-600 mb-1">عنوان مدرک *</label>
                  <input
                    required
                    value={editDraft.title}
                    onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">نوع مدرک</label>
                    <select
                      value={editDraft.docType}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, docType: e.target.value as DocType })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {(Object.keys(DOC_TYPE_LABELS) as DocType[]).map((t) => (
                        <option key={t} value={t}>
                          {DOC_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">وضعیت</label>
                    <select
                      value={editDraft.status}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          status: e.target.value as QmsDocument['status'],
                        })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="مصوب">مصوب</option>
                      <option value="تحلیل‌شده">تحلیل‌شده</option>
                      <option value="نیاز به بازبینی">نیاز به بازبینی</option>
                      <option value="در انتظار تحلیل">در انتظار تحلیل</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">واحد متولی</label>
                    <input
                      value={editDraft.department}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, department: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">مسئول فرآیند</label>
                    <input
                      value={editDraft.owner}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, owner: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">
                      بندهای ISO / IATF
                    </label>
                    <input
                      value={editDraft.isoClauses}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, isoClauses: e.target.value })
                      }
                      placeholder="7.5, 8.7"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">مسیر پوشه</label>
                    <input
                      value={editDraft.folderPath}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, folderPath: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-600 mb-1">خلاصه محتوا</label>
                  <textarea
                    rows={3}
                    value={editDraft.summary}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, summary: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-600 mb-1.5">
                    الزامات و کنترل‌های کلیدی
                  </label>
                  <div className="space-y-1.5 mb-2">
                    {editDraft.keyRequirements.map((req, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
                      >
                        <span className="text-slate-700">{req}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditDraft({
                              ...editDraft,
                              keyRequirements: editDraft.keyRequirements.filter(
                                (_, i) => i !== idx,
                              ),
                            })
                          }
                          className="text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newReqDraft}
                      onChange={(e) => setNewReqDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddReqInEdit();
                        }
                      }}
                      placeholder="افزودن الزام کلیدی..."
                      className="flex-1 text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={handleAddReqInEdit}
                      className="p-1.5 bg-teal-50 text-teal-700 border border-teal-200 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    ذخیره تغییرات
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="py-5 space-y-5 flex-1">
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <div className="text-slate-500 mb-1">نوع مدرک</div>
                      <div className="font-medium text-slate-900">
                        {DOC_TYPE_LABELS[selectedDoc.docType]}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 mb-1">واحد متولی</div>
                      <div className="font-medium text-slate-900">
                        {selectedDoc.department}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 mb-1">مسئول فرآیند</div>
                      <div className="font-medium text-slate-900">{selectedDoc.owner}</div>
                    </div>
                    <div>
                      <div className="text-slate-500 mb-1">بندهای ISO 9001</div>
                      <div className="font-mono text-slate-900">
                        {selectedDoc.isoClauses.join('، ') || '—'}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-500 mb-1.5">
                      وضعیت کنترل مدرک
                    </label>
                    <select
                      value={selectedDoc.status}
                      onChange={(e) =>
                        onUpdateDocument(selectedDoc.id, {
                          status: e.target.value as QmsDocument['status'],
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="تحلیل‌شده">تحلیل‌شده</option>
                      <option value="نیاز به بازبینی">نیاز به بازبینی</option>
                      <option value="مصوب">مصوب</option>
                      <option value="در انتظار تحلیل">در انتظار تحلیل</option>
                    </select>
                  </div>

                  <div>
                    <div className="text-xs text-slate-500 mb-1.5">خلاصه محتوا</div>
                    <p className="text-sm text-slate-700 leading-7 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                      {selectedDoc.summary || 'خلاصه‌ای ثبت نشده است.'}
                    </p>
                  </div>

                  {selectedDoc.keyRequirements.length > 0 && (
                    <div>
                      <div className="text-xs text-slate-500 mb-2">
                        الزامات و کنترل‌های کلیدی
                      </div>
                      <ul className="space-y-2 text-sm text-slate-700 list-disc pr-5 leading-6">
                        {selectedDoc.keyRequirements.map((req, i) => (
                          <li key={i}>{req}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {deepError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs">
                      {deepError}
                    </div>
                  )}

                  <div className="text-xs text-slate-500 border-t border-slate-200 pt-4 space-y-1">
                    <div>نام فایل اصلی: {selectedDoc.driveName}</div>
                    <div>مسیر پوشه: {selectedDoc.folderPath}</div>
                    {selectedDoc.extractionMethod && (
                      <div>روش استخراج: {selectedDoc.extractionMethod}</div>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedDoc.webViewLink && (
                      <a
                        href={selectedDoc.webViewLink}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        مشاهده در گوگل درایو
                      </a>
                    )}
                    {onDeepAnalyze && selectedDoc.mimeType !== 'manual' && (
                      <button
                        disabled={isDeepAnalyzing}
                        onClick={async () => {
                          setIsDeepAnalyzing(true);
                          setDeepError(null);
                          try {
                            await onDeepAnalyze(selectedDoc);
                          } catch (err) {
                            setDeepError(
                              err instanceof Error
                                ? err.message
                                : 'خطا در تحلیل عمیق فایل',
                            );
                          } finally {
                            setIsDeepAnalyzing(false);
                          }
                        }}
                        className="px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                      >
                        {isDeepAnalyzing ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        {isDeepAnalyzing ? 'در حال خواندن متن...' : 'تحلیل عمیق و ساخت فرم'}
                      </button>
                    )}
                    {selectedDoc.linkedFormId && (
                      <button
                        onClick={() => {
                          const id = selectedDoc.linkedFormId!;
                          setSelectedDocId(null);
                          onOpenLinkedForm(id);
                        }}
                        className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        باز کردن فرم دیجیتال
                      </button>
                    )}
                  </div>

                  {confirmDeleteId === selectedDoc.id ? (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-red-700 font-medium">حذف شود؟</span>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteDocument(selectedDoc.id);
                          setSelectedDocId(null);
                          setConfirmDeleteId(null);
                        }}
                        className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium cursor-pointer"
                      >
                        بله
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                      >
                        خیر
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmDeleteId(selectedDoc.id)}
                      className="px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      حذف از فهرست
                    </button>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {/* Add Manual Document Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setShowAddModal(false)}
        >
          <form
            onSubmit={handleCreateManual}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">ثبت دستی مدرک کنترل‌شده</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">کد مدرک *</label>
                <input
                  required
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">بازنگری</label>
                <input
                  value={newRevision}
                  onChange={(e) => setNewRevision(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">عنوان مدرک *</label>
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="مثلاً: روش اجرایی کنترل مدارک و سوابق"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">نوع مدرک</label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as DocType)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {(Object.keys(DOC_TYPE_LABELS) as DocType[]).map((t) => (
                    <option key={t} value={t}>
                      {DOC_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">واحد</label>
                <input
                  value={newDept}
                  onChange={(e) => setNewDept(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">مسئول فرآیند</label>
                <input
                  value={newOwner}
                  onChange={(e) => setNewOwner(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">بندهای ISO</label>
                <input
                  value={newIso}
                  onChange={(e) => setNewIso(e.target.value)}
                  placeholder="7.5, 8.7"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">خلاصه / هدف مدرک</label>
              <textarea
                rows={3}
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ذخیره مدرک
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
