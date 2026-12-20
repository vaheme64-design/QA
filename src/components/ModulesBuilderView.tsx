import { useState } from 'react';
import { Plus, Trash2, ArrowLeft } from 'lucide-react';
import type { CustomModuleDef, FormFieldDef, FormFieldType } from '../types/qms';
import { MODULE_TEMPLATES, generateId } from '../services/qmsStore';

interface ModulesBuilderViewProps {
  modules: CustomModuleDef[];
  onAddModule: (mod: CustomModuleDef) => void;
  onOpenModule: (moduleId: string) => void;
  onDeleteModule: (moduleId: string) => void;
}

export function ModulesBuilderView({
  modules,
  onAddModule,
  onOpenModule,
  onDeleteModule,
}: ModulesBuilderViewProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('MOD');
  const [isoClause, setIsoClause] = useState('8.1');
  const [description, setDescription] = useState('');
  const [statusesText, setStatusesText] = useState('فعال,در حال بررسی,بسته‌شده');
  const [fields, setFields] = useState<FormFieldDef[]>([
    { id: generateId('mf'), key: 'title', label: 'عنوان رکورد', type: 'text', required: true },
    { id: generateId('mf'), key: 'owner', label: 'مسئول', type: 'text', required: false },
    { id: generateId('mf'), key: 'date', label: 'تاریخ', type: 'date', required: false },
  ]);

  const handleInstallTemplate = (tpl: (typeof MODULE_TEMPLATES)[number]) => {
    const mod: CustomModuleDef = {
      ...tpl,
      id: generateId('mod'),
      records: [],
      createdAt: new Date().toISOString(),
    };
    onAddModule(mod);
    onOpenModule(mod.id);
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFields = fields.filter((f) => f.label.trim());
    if (!name.trim() || cleanFields.length === 0) return;

    const mod: CustomModuleDef = {
      id: generateId('mod'),
      code: code.trim().toUpperCase() || 'MOD',
      name: name.trim(),
      description: description.trim(),
      isoClause: isoClause.trim() || '8.1',
      statuses: statusesText
        .split(/[,،]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      fields: cleanFields.map((f, idx) => ({
        ...f,
        key: f.key.trim() || `col_${idx + 1}`,
        label: f.label.trim(),
      })),
      records: [],
      createdAt: new Date().toISOString(),
    };
    onAddModule(mod);
    setName('');
    setDescription('');
    onOpenModule(mod.id);
  };

  return (
    <div className="space-y-8">
      {/* Active custom modules */}
      {modules.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900">ماژول‌های فعال شما</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {modules.map((mod) => (
              <div
                key={mod.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="text-xs font-mono text-teal-700 mb-1">
                    {mod.code} · ISO {mod.isoClause}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{mod.name}</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-6">{mod.description}</p>
                </div>
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-500 tabular-nums">
                    {mod.records.length} رکورد ثبت‌شده
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onDeleteModule(mod.id)}
                      className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onOpenModule(mod.id)}
                      className="text-xs font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      باز کردن
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Ready-made ISO 9001 templates */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">افزودن سریع ماژول‌های آماده ISO 9001</h2>
          <p className="text-xs text-slate-500 mt-1">
            هر ماژول با یک کلیک به منوی سمت راست اضافه می‌شود و جدول ثبت، فیلتر وضعیت و خروجی CSV دارد.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {MODULE_TEMPLATES.map((tpl) => {
            const installed = modules.some((m) => m.name === tpl.name);
            return (
              <div
                key={tpl.code}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="text-xs font-mono text-slate-500 mb-1">
                    {tpl.code} · بند {tpl.isoClause}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mb-1">{tpl.name}</h3>
                  <p className="text-xs text-slate-600 leading-6">{tpl.description}</p>
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={() => handleInstallTemplate(tpl)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer ${
                      installed
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-teal-700 text-white hover:bg-teal-800'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {installed ? 'افزودن نسخه دیگر' : 'افزودن به سامانه'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Custom module creator */}
      <form
        onSubmit={handleCreateCustom}
        className="bg-white border border-slate-200 rounded-xl p-6 max-w-3xl space-y-4"
      >
        <div className="pb-3 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">ساخت ماژول کاملاً سفارشی</h2>
          <p className="text-xs text-slate-500 mt-1">
            برای هر فرآیند اختصاصی در کارخانه یا سازمان خود، ستون‌ها و وضعیت‌های دلخواه تعریف کنید.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-600 mb-1">نام ماژول *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثلاً: نگهداری و تعمیرات پیشگیرانه (PM)"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">کد کوتاه</label>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">بند ISO</label>
            <input
              value={isoClause}
              onChange={(e) => setIsoClause(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-600 mb-1">توضیح کوتاه</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">وضعیت‌ها (با کاما جدا کنید)</label>
            <input
              value={statusesText}
              onChange={(e) => setStatusesText(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">فیلدها / ستون‌های جدول</span>
            <button
              type="button"
              onClick={() =>
                setFields((prev) => [
                  ...prev,
                  {
                    id: generateId('mf'),
                    key: `col_${prev.length + 1}`,
                    label: '',
                    type: 'text',
                    required: false,
                  },
                ])
              }
              className="text-xs font-medium text-teal-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              افزودن ستون
            </button>
          </div>
          {fields.map((f, idx) => (
            <div key={f.id} className="grid grid-cols-12 gap-2 items-center">
              <input
                value={f.label}
                onChange={(e) =>
                  setFields((prev) =>
                    prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)),
                  )
                }
                placeholder="نام ستون"
                className="col-span-7 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <select
                value={f.type}
                onChange={(e) =>
                  setFields((prev) =>
                    prev.map((x, i) =>
                      i === idx ? { ...x, type: e.target.value as FormFieldType } : x,
                    ),
                  )
                }
                className="col-span-4 px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="text">متن</option>
                <option value="number">عدد</option>
                <option value="date">تاریخ</option>
                <option value="textarea">توضیحات</option>
              </select>
              <button
                type="button"
                onClick={() => setFields((prev) => prev.filter((_, i) => i !== idx))}
                className="col-span-1 flex justify-center text-slate-400 hover:text-red-700 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
          >
            ایجاد و افزودن به منو
          </button>
        </div>
      </form>
    </div>
  );
}
