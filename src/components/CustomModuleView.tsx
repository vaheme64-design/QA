import { useState } from 'react';
import { Plus, Download, Trash2, X } from 'lucide-react';
import type { CustomModuleDef, CustomModuleRecord } from '../types/qms';
import { exportRowsToCsv, generateId } from '../services/qmsStore';

interface CustomModuleViewProps {
  moduleDef: CustomModuleDef;
  onUpdateModule: (updated: CustomModuleDef) => void;
}

export function CustomModuleView({ moduleDef, onUpdateModule }: CustomModuleViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [draftStatus, setDraftStatus] = useState(moduleDef.statuses[0] || 'فعال');

  const filtered = moduleDef.records.filter(
    (r) => statusFilter === 'ALL' || r.status === statusFilter,
  );

  const handleAddRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const rec: CustomModuleRecord = {
      id: generateId('rec'),
      createdAt: new Date().toISOString(),
      status: draftStatus,
      values: { ...draftValues },
    };
    onUpdateModule({
      ...moduleDef,
      records: [rec, ...moduleDef.records],
    });
    setDraftValues({});
    setShowAdd(false);
  };

  const handleDeleteRecord = (recId: string) => {
    onUpdateModule({
      ...moduleDef,
      records: moduleDef.records.filter((r) => r.id !== recId),
    });
  };

  const handleStatusChange = (recId: string, nextStatus: string) => {
    onUpdateModule({
      ...moduleDef,
      records: moduleDef.records.map((r) => (r.id === recId ? { ...r, status: nextStatus } : r)),
    });
  };

  const handleExport = () => {
    exportRowsToCsv(
      `${moduleDef.code.toLowerCase()}-records.csv`,
      [...moduleDef.fields.map((f) => f.label), 'وضعیت', 'تاریخ ثبت'],
      filtered.map((r) => [
        ...moduleDef.fields.map((f) => r.values[f.key] || ''),
        r.status,
        new Date(r.createdAt).toLocaleDateString('fa-IR'),
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-mono text-teal-700">
            {moduleDef.code} · بند ISO {moduleDef.isoClause}
          </div>
          <p className="text-xs text-slate-600 mt-0.5">{moduleDef.description}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="ALL">همه ({moduleDef.records.length})</option>
            {moduleDef.statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {moduleDef.records.length > 0 && (
            <button
              onClick={handleExport}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          )}
          <button
            onClick={() => {
              setDraftStatus(moduleDef.statuses[0] || 'فعال');
              setShowAdd(true);
            }}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            ثبت رکورد
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            هنوز رکوردی در ماژول «{moduleDef.name}» ثبت نشده است.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  {moduleDef.fields.slice(0, 6).map((f) => (
                    <th key={f.id} className="py-3 px-3 text-right font-medium whitespace-nowrap">
                      {f.label}
                    </th>
                  ))}
                  <th className="py-3 px-3 text-right font-medium whitespace-nowrap">وضعیت</th>
                  <th className="py-3 px-3 w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    {moduleDef.fields.slice(0, 6).map((f) => (
                      <td
                        key={f.id}
                        className="py-3 px-3 text-xs text-slate-800 max-w-xs truncate"
                      >
                        {rec.values[f.key] || '—'}
                      </td>
                    ))}
                    <td className="py-3 px-3">
                      <select
                        value={rec.status}
                        onChange={(e) => handleStatusChange(rec.id, e.target.value)}
                        className="px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                      >
                        {moduleDef.statuses.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3">
                      <button
                        onClick={() => handleDeleteRecord(rec.id)}
                        className="text-slate-400 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAdd && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setShowAdd(false)}
        >
          <form
            onSubmit={handleAddRecord}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">ثبت رکورد جدید — {moduleDef.name}</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {moduleDef.fields.map((f) => (
              <div key={f.id}>
                <label className="block text-xs text-slate-600 mb-1">
                  {f.label} {f.required && <span className="text-red-600">*</span>}
                </label>
                {f.type === 'textarea' ? (
                  <textarea
                    rows={2}
                    required={f.required}
                    value={draftValues[f.key] || ''}
                    onChange={(e) =>
                      setDraftValues((prev) => ({ ...prev, [f.key]: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                ) : f.type === 'select' ? (
                  <select
                    required={f.required}
                    value={draftValues[f.key] || ''}
                    onChange={(e) =>
                      setDraftValues((prev) => ({ ...prev, [f.key]: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">انتخاب کنید...</option>
                    {(f.options || []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
                    required={f.required}
                    value={draftValues[f.key] || ''}
                    onChange={(e) =>
                      setDraftValues((prev) => ({ ...prev, [f.key]: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                )}
              </div>
            ))}
            <div>
              <label className="block text-xs text-slate-600 mb-1">وضعیت</label>
              <select
                value={draftStatus}
                onChange={(e) => setDraftStatus(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {moduleDef.statuses.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ذخیره رکورد
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
