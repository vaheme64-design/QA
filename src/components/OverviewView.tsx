import { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  FolderSearch,
  ArrowLeft,
  RefreshCw,
  FileText,
  ClipboardCheck,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import {
  ActiveView,
  DOC_TYPE_LABELS,
  GapAnalysisResult,
  ISO_9001_CLAUSES,
  QmsWorkspaceState,
} from '../types/qms';

interface OverviewViewProps {
  workspace: QmsWorkspaceState;
  onNavigate: (view: ActiveView) => void;
  onOpenBaselineSync: () => void;
  onGapAnalysisUpdated: (result: GapAnalysisResult) => void;
}

export function OverviewView({
  workspace,
  onNavigate,
  onOpenBaselineSync,
  onGapAnalysisUpdated,
}: OverviewViewProps) {
  const [isAnalyzingGap, setIsAnalyzingGap] = useState(false);
  const [gapError, setGapError] = useState<string | null>(null);

  const openNcrs = workspace.ncrRecords.filter((n) => n.status !== 'بسته شده').length;
  const totalSubmissions = workspace.formSubmissions.length;

  const isoChartData = ISO_9001_CLAUSES.map((clause) => {
    const count = workspace.documents.filter((doc) =>
      doc.isoClauses.some((c) => c.trim().startsWith(clause.code)),
    ).length;
    return {
      name: `بند ${clause.code}`,
      fullTitle: clause.title,
      تعداد: count,
    };
  });

  const typeBreakdown = (Object.keys(DOC_TYPE_LABELS) as Array<keyof typeof DOC_TYPE_LABELS>)
    .map((type) => ({
      type,
      label: DOC_TYPE_LABELS[type],
      count: workspace.documents.filter((d) => d.docType === type).length,
    }))
    .filter((item) => item.count > 0);

  const handleRunGapAnalysis = async () => {
    if (workspace.documents.length === 0) return;
    setIsAnalyzingGap(true);
    setGapError(null);
    try {
      const res = await fetch('/api/qms/gap-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documents: workspace.documents,
          forms: workspace.forms,
          customModules: workspace.customModules,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'خطا در تحلیل شکاف استاندارد');
      onGapAnalysisUpdated({
        overallReadinessNote: data.overallReadinessNote,
        clauses: data.clauses,
        analyzedAt: new Date().toISOString(),
      });
    } catch (err) {
      setGapError(err instanceof Error ? err.message : 'خطا در تحلیل شکاف');
    } finally {
      setIsAnalyzingGap(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top KPI Strip - single level hairline grid */}
      <section className="grid grid-cols-2 lg:grid-cols-5 border border-slate-200 rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-slate-200 overflow-hidden">
        <div className="p-5">
          <div className="text-xs text-slate-500 mb-2">اسناد کنترل‌شده</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums font-mono">
            {workspace.documents.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {workspace.scannedFolders.length} پوشه اسکن‌شده
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500 mb-2">فرم‌های دیجیتال</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums font-mono">
            {workspace.forms.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {totalSubmissions} ثبت تکمیل‌شده
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500 mb-2">عدم انطباق و CAPA باز</div>
          <div
            className={`text-2xl font-bold tabular-nums font-mono ${
              openNcrs > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {openNcrs}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            از مجموع {workspace.ncrRecords.length} پرونده
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500 mb-2">برنامه‌های ممیزی</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums font-mono">
            {workspace.audits.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">داخلی و انطباق ISO</div>
        </div>
        <div className="p-5 col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-500 mb-2">ماژول‌های سفارشی</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums font-mono">
            {workspace.customModules.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">قابل توسعه با نیاز شما</div>
        </div>
      </section>

      {/* First-time empty state guiding directly to Google Drive Scan */}
      {workspace.documents.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl p-8 lg:p-12 text-center">
          <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto mb-4">
            <FolderSearch className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">
            پوشه پایه {workspace.baselineFolderName} هنوز تحلیل نشده است
          </h2>
          <p className="text-sm text-slate-600 max-w-xl mx-auto leading-7 mb-6">
            برای ساخت سیستم جامع مدیریت کیفیت بر اساس مدارک واقعی شما، پوشه <span className="font-mono font-semibold">{workspace.baselineFolderName}</span> را یک‌بار متصل و تحلیل کنید تا مرکز اسناد و فرم‌ها ساخته شوند.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={onOpenBaselineSync}
              className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <FolderSearch className="w-4 h-4" />
              خواندن پوشه {workspace.baselineFolderName}
            </button>
            <button
              onClick={() => onNavigate('modules')}
              className="px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              افزودن ماژول دلخواه
            </button>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* ISO 9001 coverage chart */}
          <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  پوشش مستندات در بندهای ISO 9001:2015
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  محاسبه‌شده به‌صورت زنده از روی اسناد تحلیل‌شده گوگل درایو
                </p>
              </div>
              <button
                onClick={() => onNavigate('documents')}
                className="text-xs font-medium text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                مشاهده فهرست اسناد
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={isoChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#475569', fontSize: 12, fontFamily: 'Vazirmatn' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#64748b', fontSize: 12, fontFamily: 'JetBrains Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [`${value} مدرک`, 'تعداد']}
                    labelFormatter={(label: unknown, payload: readonly { payload?: { fullTitle?: string } }[]) => {
                      const title = payload?.[0]?.payload?.fullTitle;
                      return title ? `${label} — ${title}` : String(label);
                    }}
                    contentStyle={{
                      fontFamily: 'Vazirmatn',
                      fontSize: '12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      direction: 'rtl',
                    }}
                  />
                  <Bar dataKey="تعداد" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Document types summary */}
          <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
            <h2 className="text-base font-bold text-slate-900 mb-1">ترکیب انواع مدارک</h2>
            <p className="text-xs text-slate-500 mb-5">تفکیک اسناد شناسایی‌شده در سامانه</p>
            <div className="divide-y divide-slate-100 flex-1">
              {typeBreakdown.map((row) => (
                <div key={row.type} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="text-slate-700">{row.label}</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {row.count}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-4 mt-4 border-t border-slate-200 grid grid-cols-2 gap-2">
              <button
                onClick={onOpenBaselineSync}
                className="px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                به‌روزرسانی منبع
              </button>
              <button
                onClick={() => onNavigate('forms')}
                className="px-3 py-2 text-xs font-medium bg-teal-50 hover:bg-teal-100 text-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                مشاهده فرم‌ها
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ISO 9001:2015 Gap Analysis Panel */}
      {workspace.documents.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                تحلیل شکاف (Gap Analysis) بر اساس مدارک واقعی شما
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                بررسی پوشش بندهای ۴ تا ۱۰ استاندارد ISO 9001:2015 و شناسایی مدارک یا رویه‌های مفقود
              </p>
            </div>
            <button
              onClick={handleRunGapAnalysis}
              disabled={isAnalyzingGap}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzingGap ? 'animate-spin' : ''}`} />
              {isAnalyzingGap
                ? 'در حال تحلیل شکاف...'
                : workspace.gapAnalysis
                ? 'به‌روزرسانی تحلیل شکاف'
                : 'اجرای تحلیل شکاف'}
            </button>
          </div>

          {gapError && (
            <div className="mt-4 p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-xs">
              {gapError}
            </div>
          )}

          {workspace.gapAnalysis ? (
            <div className="mt-5 space-y-4">
              <p className="text-sm text-slate-700 leading-7">
                {workspace.gapAnalysis.overallReadinessNote}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2.5 px-3 text-right font-medium">بند</th>
                      <th className="py-2.5 px-3 text-right font-medium">عنوان الزام</th>
                      <th className="py-2.5 px-3 text-right font-medium">وضعیت پوشش</th>
                      <th className="py-2.5 px-3 text-right font-medium">اسناد مرتبط</th>
                      <th className="py-2.5 px-3 text-right font-medium">شکاف و پیشنهاد</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {workspace.gapAnalysis.clauses.map((c) => {
                      const statusColor =
                        c.coverage === 'کامل'
                          ? 'text-emerald-700'
                          : c.coverage === 'ناقص'
                          ? 'text-amber-700'
                          : 'text-red-700';
                      return (
                        <tr key={c.clause} className="hover:bg-slate-50 align-top">
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-900 whitespace-nowrap">
                            {c.clause}
                          </td>
                          <td className="py-3 px-3 font-medium text-slate-900 whitespace-nowrap">
                            {c.title}
                          </td>
                          <td className={`py-3 px-3 font-semibold whitespace-nowrap ${statusColor}`}>
                            {c.coverage}
                          </td>
                          <td className="py-3 px-3 font-mono text-xs text-slate-600">
                            {c.matchedDocCodes.length > 0 ? c.matchedDocCodes.join('، ') : '—'}
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-600 leading-6 max-w-md">
                            <div>{c.gapSummary}</div>
                            <div className="text-teal-800 mt-1">پیشنهاد: {c.recommendation}</div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-500">
              برای مشاهده ارزیابی بند به بند استاندارد بر اساس اسناد اسکن‌شده، دکمه «اجرای تحلیل شکاف» را بزنید.
            </div>
          )}
        </section>
      )}

      {/* Quick Shortcuts */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          onClick={() => onNavigate('documents')}
          className="text-right p-5 bg-white border border-slate-200 hover:border-teal-600 rounded-xl transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
            <FileText className="w-4 h-4 text-teal-700" />
            فهرست جامع اسناد (MDL)
          </div>
          <p className="text-xs text-slate-500 leading-6">
            جستجو، ویرایش بازنگری و دسترسی مستقیم به فایل اصلی در گوگل درایو.
          </p>
        </button>
        <button
          onClick={() => onNavigate('ncr')}
          className="text-right p-5 bg-white border border-slate-200 hover:border-teal-600 rounded-xl transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            عدم انطباق و اقدامات اصلاحی
          </div>
          <p className="text-xs text-slate-500 leading-6">
            ثبت NCR، ریشه‌یابی ۵-چرا و پیگیری اثربخشی تا بسته شدن پرونده.
          </p>
        </button>
        <button
          onClick={() => onNavigate('audits')}
          className="text-right p-5 bg-white border border-slate-200 hover:border-teal-600 rounded-xl transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
            <ClipboardCheck className="w-4 h-4 text-teal-700" />
            برنامه ممیزی داخلی
          </div>
          <p className="text-xs text-slate-500 leading-6">
            تنظیم چک‌لیست ممیزی و تبدیل یافته‌ها به اقدام اصلاحی (CAPA).
          </p>
        </button>
      </section>
    </div>
  );
}
