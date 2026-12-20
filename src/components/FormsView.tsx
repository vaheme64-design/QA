import { useEffect, useState } from 'react';
import { Plus, Trash2, Download, CheckCircle2, FileText, ArrowRight } from 'lucide-react';
import type {
  FormFieldDef,
  FormFieldType,
  QmsFormSubmission,
  QmsFormTemplate,
} from '../types/qms';
import { exportRowsToCsv, generateId } from '../services/qmsStore';

interface FormsViewProps {
  forms: QmsFormTemplate[];
  submissions: QmsFormSubmission[];
  userName: string;
  initialOpenFormId?: string | null;
  onClearInitialFormId?: () => void;
  onAddForm: (form: QmsFormTemplate) => void;
  onDeleteForm: (id: string) => void;
  onSubmitForm: (submission: QmsFormSubmission) => void;
}

const FIELD_TYPE_LABELS: Record<FormFieldType, string> = {
  text: 'متن کوتاه',
  textarea: 'توضیحات چندخطی',
  number: 'عدد',
  date: 'تاریخ',
  select: 'فهرست انتخابی',
  checklist: 'چک‌لیست (منطبق / نامنطبق)',
};

export function FormsView({
  forms,
  submissions,
  userName,
  initialOpenFormId,
  onClearInitialFormId,
  onAddForm,
  onDeleteForm,
  onSubmitForm,
}: FormsViewProps) {
  const [tab, setTab] = useState<'templates' | 'submissions' | 'builder'>('templates');
  const [activeFormId, setActiveFormId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [justSubmitted, setJustSubmitted] = useState(false);

  // Builder state
  const [bCode, setBCode] = useState('FR-QA-01');
  const [bTitle, setBTitle] = useState('');
  const [bDept, setBDept] = useState('تضمین کیفیت');
  const [bIso, setBIso] = useState('8.5');
  const [bDesc, setBDesc] = useState('');
  const [bFields, setBFields] = useState<FormFieldDef[]>([
    { id: generateId('fld'), key: 'subject', label: 'عنوان بازرسی / موضوع', type: 'text', required: true },
    { id: generateId('fld'), key: 'result', label: 'وضعیت انطباق اولیه', type: 'checklist', required: true },
  ]);

  useEffect(() => {
    if (initialOpenFormId) {
      setActiveFormId(initialOpenFormId);
      setFormValues({});
      setJustSubmitted(false);
      setTab('templates');
      onClearInitialFormId?.();
    }
  }, [initialOpenFormId, onClearInitialFormId]);

  const activeForm = forms.find((f) => f.id === activeFormId) || null;

  const handleOpenForm = (form: QmsFormTemplate) => {
    setActiveFormId(form.id);
    const defaults: Record<string, string> = {};
    for (const field of form.fields) {
      if (field.type === 'date') defaults[field.key] = new Date().toISOString().slice(0, 10);
      else if (field.type === 'checklist') defaults[field.key] = 'منطبق';
      else defaults[field.key] = '';
    }
    setFormValues(defaults);
    setJustSubmitted(false);
  };

  const handleFillSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeForm) return;
    onSubmitForm({
      id: generateId('sub'),
      formId: activeForm.id,
      formTitle: activeForm.title,
      formCode: activeForm.code,
      submittedBy: userName || 'کاربر سامانه',
      submittedAt: new Date().toISOString(),
      values: { ...formValues },
      status: 'ثبت‌شده',
    });
    setJustSubmitted(true);
    setFormValues({});
  };

  const handleAddBuilderField = () => {
    setBFields((prev) => [
      ...prev,
      {
        id: generateId('fld'),
        key: `field_${prev.length + 1}`,
        label: '',
        type: 'text',
        required: false,
      },
    ]);
  };

  const handleCreateForm = (e: React.FormEvent) => {
    e.preventDefault();
    const validFields = bFields.filter((f) => f.label.trim());
    if (!bTitle.trim() || validFields.length === 0) return;

    onAddForm({
      id: generateId('frm'),
      code: bCode.trim() || 'FR-QA',
      title: bTitle.trim(),
      description: bDesc.trim(),
      department: bDept.trim() || 'تضمین کیفیت',
      isoClauses: bIso
        .split(/[,،\s]+/)
        .map((x) => x.trim())
        .filter(Boolean),
      fields: validFields.map((f, idx) => ({
        ...f,
        key: f.key.trim() || `field_${idx + 1}`,
        label: f.label.trim(),
        options:
          f.type === 'select' && f.options && f.options.length > 0
            ? f.options
            : undefined,
      })),
      createdAt: new Date().toISOString(),
    });

    setBTitle('');
    setBDesc('');
    setBCode(`FR-QA-${String(forms.length + 2).padStart(2, '0')}`);
    setBFields([
      { id: generateId('fld'), key: 'subject', label: 'عنوان بازرسی / موضوع', type: 'text', required: true },
    ]);
    setTab('templates');
  };

  const handleExportSubmissions = () => {
    const headers = ['کد فرم', 'عنوان فرم', 'ثبت‌کننده', 'تاریخ ثبت', 'وضعیت', 'جزئیات پاسخ‌ها'];
    const rows = submissions.map((s) => [
      s.formCode,
      s.formTitle,
      s.submittedBy,
      new Date(s.submittedAt).toLocaleDateString('fa-IR'),
      s.status,
      Object.entries(s.values)
        .map(([k, v]) => `${k}: ${v}`)
        .join(' | '),
    ]);
    exportRowsToCsv('qms-form-submissions.csv', headers, rows);
  };

  return (
    <div className="space-y-5">
      {/* Segmented tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            onClick={() => {
              setTab('templates');
              setActiveFormId(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'templates' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            قالب‌های فرم ({forms.length})
          </button>
          <button
            onClick={() => setTab('submissions')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'submissions' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            سوابق ثبت‌شده ({submissions.length})
          </button>
          <button
            onClick={() => setTab('builder')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'builder' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ساخت فرم جدید
          </button>
        </div>

        {tab === 'submissions' && submissions.length > 0 && (
          <button
            onClick={handleExportSubmissions}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            خروجی CSV
          </button>
        )}
      </div>

      {/* Templates Tab */}
      {tab === 'templates' && !activeForm && (
        forms.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <p className="text-sm text-slate-600 mb-3">
              هنوز فرم دیجیتالی ایجاد نشده است. فرم‌ها به‌صورت خودکار پس از اسکن فایل‌های گوگل درایو ساخته می‌شوند یا می‌توانید همین حالا یک فرم بسازید.
            </p>
            <button
              onClick={() => setTab('builder')}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              ساخت اولین فرم دیجیتال
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {forms.map((form) => {
              const count = submissions.filter((s) => s.formId === form.id).length;
              return (
                <div
                  key={form.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-teal-600/60 transition-colors"
                >
                  <div>
                    <div className="text-xs font-mono text-teal-700 mb-1.5">
                      {form.code} · {form.fields.length} فیلد
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 mb-1.5">{form.title}</h3>
                    <p className="text-xs text-slate-600 leading-6 line-clamp-2">
                      {form.description || `واحد: ${form.department}`}
                    </p>
                    {form.sourceDocName && (
                      <div className="mt-2.5 text-[11px] text-slate-500 flex items-center gap-1 truncate">
                        <FileText className="w-3 h-3 shrink-0" />
                        منبع: {form.sourceDocName}
                      </div>
                    )}
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 tabular-nums">{count} ثبت</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => onDeleteForm(form.id)}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                        title="حذف فرم"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleOpenForm(form)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                      >
                        تکمیل فرم
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Active Form Runner */}
      {tab === 'templates' && activeForm && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 max-w-3xl">
          <button
            onClick={() => setActiveFormId(null)}
            className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 mb-4 cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            بازگشت به فهرست فرم‌ها
          </button>

          <div className="pb-4 mb-5 border-b border-slate-200">
            <div className="text-xs font-mono text-teal-700 mb-1">
              {activeForm.code} · {activeForm.department}
              {activeForm.isoClauses.length > 0 ? ` · ISO ${activeForm.isoClauses.join(', ')}` : ''}
            </div>
            <h2 className="text-lg font-bold text-slate-900">{activeForm.title}</h2>
            {activeForm.description && (
              <p className="text-xs text-slate-600 mt-1 leading-6">{activeForm.description}</p>
            )}
          </div>

          {justSubmitted && (
            <div className="mb-5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>این فرم با موفقیت ثبت شد و در بخش «سوابق ثبت‌شده» قابل مشاهده است.</span>
            </div>
          )}

          <form onSubmit={handleFillSubmit} className="space-y-4">
            {activeForm.fields.map((field) => (
              <div key={field.id}>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {field.label} {field.required && <span className="text-red-600">*</span>}
                </label>

                {field.type === 'textarea' ? (
                  <textarea
                    rows={3}
                    required={field.required}
                    value={formValues[field.key] || ''}
                    onChange={(e) =>
                      setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/30"
                  />
                ) : field.type === 'checklist' ? (
                  <div className="flex items-center gap-2">
                    {['منطبق', 'نامنطبق', 'نیازمند اصلاح', 'عدم شمول'].map((opt) => (
                      <button
                        type="button"
                        key={opt}
                        onClick={() =>
                          setFormValues((prev) => ({ ...prev, [field.key]: opt }))
                        }
                        className={`px-3 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer ${
                          formValues[field.key] === opt
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                ) : field.type === 'select' ? (
                  <select
                    required={field.required}
                    value={formValues[field.key] || ''}
                    onChange={(e) =>
                      setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">انتخاب کنید...</option>
                    {(field.options || ['بله', 'خیر']).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                    required={field.required}
                    value={formValues[field.key] || ''}
                    onChange={(e) =>
                      setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/30"
                  />
                )}
              </div>
            ))}

            <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveFormId(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
              >
                بستن
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ثبت نهایی فرم
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Submissions Tab */}
      {tab === 'submissions' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {submissions.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              هنوز هیچ فرمی تکمیل و ثبت نشده است.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-4 text-right font-medium">کد فرم</th>
                    <th className="py-3 px-3 text-right font-medium">عنوان</th>
                    <th className="py-3 px-3 text-right font-medium">ثبت‌کننده</th>
                    <th className="py-3 px-3 text-right font-medium">تاریخ ثبت</th>
                    <th className="py-3 px-3 text-right font-medium">خلاصه پاسخ‌ها</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {submissions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50 align-top">
                      <td className="py-3 px-4 font-mono text-xs text-slate-900 whitespace-nowrap">
                        {sub.formCode}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900 whitespace-nowrap">
                        {sub.formTitle}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {sub.submittedBy}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        {new Date(sub.submittedAt).toLocaleDateString('fa-IR')}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 max-w-md">
                        {Object.entries(sub.values)
                          .filter(([, v]) => Boolean(v))
                          .slice(0, 4)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(' · ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Builder Tab */}
      {tab === 'builder' && (
        <form
          onSubmit={handleCreateForm}
          className="bg-white border border-slate-200 rounded-xl p-6 max-w-3xl space-y-5"
        >
          <div className="pb-3 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900">طراحی فرم / چک‌لیست دیجیتال جدید</h2>
            <p className="text-xs text-slate-500 mt-1">
              هر نوع فرم بازرسی، چک‌لیست خط تولید یا گزارش کنترلی را مطابق نیاز سازمان خود تعریف کنید.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1">کد فرم *</label>
              <input
                required
                value={bCode}
                onChange={(e) => setBCode(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-600 mb-1">عنوان فرم *</label>
              <input
                required
                value={bTitle}
                onChange={(e) => setBTitle(e.target.value)}
                placeholder="مثلاً: چک‌لیست بازرسی نهایی محصول"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1">واحد مرتبط</label>
              <input
                value={bDept}
                onChange={(e) => setBDept(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">بند ISO</label>
              <input
                value={bIso}
                onChange={(e) => setBIso(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-600 mb-1">توضیحات</label>
            <input
              value={bDesc}
              onChange={(e) => setBDesc(e.target.value)}
              placeholder="راهنمای تکمیل فرم..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700">فیلدهای فرم</h3>
              <button
                type="button"
                onClick={handleAddBuilderField}
                className="text-xs font-medium text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                افزودن فیلد
              </button>
            </div>

            {bFields.map((field, idx) => (
              <div
                key={field.id}
                className="p-3 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
              >
                <input
                  value={field.label}
                  onChange={(e) =>
                    setBFields((prev) =>
                      prev.map((f, i) => (i === idx ? { ...f, label: e.target.value } : f)),
                    )
                  }
                  placeholder="عنوان فیلد (مثلاً: شماره بچ)"
                  className="sm:col-span-5 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                />
                <select
                  value={field.type}
                  onChange={(e) =>
                    setBFields((prev) =>
                      prev.map((f, i) =>
                        i === idx ? { ...f, type: e.target.value as FormFieldType } : f,
                      ),
                    )
                  }
                  className="sm:col-span-3 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  {(Object.keys(FIELD_TYPE_LABELS) as FormFieldType[]).map((t) => (
                    <option key={t} value={t}>
                      {FIELD_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
                <label className="sm:col-span-3 text-xs text-slate-600 flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={field.required}
                    onChange={(e) =>
                      setBFields((prev) =>
                        prev.map((f, i) => (i === idx ? { ...f, required: e.target.checked } : f)),
                      )
                    }
                    className="rounded border-slate-300 text-teal-700"
                  />
                  اجباری
                </label>
                <button
                  type="button"
                  onClick={() => setBFields((prev) => prev.filter((_, i) => i !== idx))}
                  className="sm:col-span-1 text-slate-400 hover:text-red-700 flex justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                {field.type === 'select' && (
                  <input
                    value={(field.options || []).join(',')}
                    onChange={(e) =>
                      setBFields((prev) =>
                        prev.map((f, i) =>
                          i === idx
                            ? {
                                ...f,
                                options: e.target.value
                                  .split(',')
                                  .map((o) => o.trim())
                                  .filter(Boolean),
                              }
                            : f,
                        ),
                      )
                    }
                    placeholder="گزینه‌ها را با کاما (,) جدا کنید"
                    className="sm:col-span-12 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
            >
              ذخیره قالب فرم
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
