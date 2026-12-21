import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import {
  AUDIT_TYPE_LABELS,
  type QmsKpi,
  type QmsWorkspaceState,
} from '../types/qms';
import { exportRowsToCsv } from '../services/qmsStore';

interface ReportsViewProps {
  workspace: QmsWorkspaceState;
}

function getLatestKpi(kpi: QmsKpi) {
  if (!kpi.entries || kpi.entries.length === 0) return null;
  const sorted = [...kpi.entries].sort((a, b) => a.period.localeCompare(b.period));
  return sorted[sorted.length - 1];
}

function getKpiStatusLabel(kpi: QmsKpi): string {
  const latest = getLatestKpi(kpi);
  if (!latest) return 'بدون داده';
  const v = latest.value;
  if (kpi.direction === 'higher') {
    if (v >= kpi.target) return 'منطبق با هدف';
    if (kpi.warningThreshold !== undefined && v >= kpi.warningThreshold) return 'نیازمند توجه';
    return 'خارج از هدف';
  }
  if (v <= kpi.target) return 'منطبق با هدف';
  if (kpi.warningThreshold !== undefined && v <= kpi.warningThreshold) return 'نیازمند توجه';
  return 'خارج از هدف';
}

export function ReportsView({ workspace }: ReportsViewProps) {
  const [includeKpis, setIncludeKpis] = useState(true);
  const [includeNcr, setIncludeNcr] = useState(true);
  const [includeAudits, setIncludeAudits] = useState(true);
  const [includeSqm, setIncludeSqm] = useState(true);
  const [processFilter, setProcessFilter] = useState<string>('ALL');

  const processById = useMemo(
    () => new Map(workspace.processes.map((p) => [p.id, p])),
    [workspace.processes],
  );

  const filteredKpis = useMemo(() => {
    if (processFilter === 'ALL') return workspace.kpis;
    return workspace.kpis.filter((k) => k.processId === processFilter);
  }, [workspace.kpis, processFilter]);

  const filteredNcrs = useMemo(() => {
    if (processFilter === 'ALL') return workspace.ncrRecords;
    return workspace.ncrRecords.filter((n) => n.processId === processFilter);
  }, [workspace.ncrRecords, processFilter]);

  const filteredAudits = useMemo(() => {
    if (processFilter === 'ALL') return workspace.audits;
    return workspace.audits.filter((a) => a.processId === processFilter);
  }, [workspace.audits, processFilter]);

  const kpiStats = useMemo(() => {
    let met = 0;
    let warn = 0;
    let off = 0;
    let empty = 0;
    for (const k of filteredKpis) {
      const label = getKpiStatusLabel(k);
      if (label === 'منطبق با هدف') met += 1;
      else if (label === 'نیازمند توجه') warn += 1;
      else if (label === 'خارج از هدف') off += 1;
      else empty += 1;
    }
    return { met, warn, off, empty, total: filteredKpis.length };
  }, [filteredKpis]);

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      { بخش: 'سازمان', مقدار: workspace.organizationName },
      { بخش: 'استاندارد مرجع', مقدار: workspace.standardLabel },
      { بخش: 'تاریخ گزارش', مقدار: new Date().toLocaleDateString('fa-IR') },
      { بخش: 'تعداد فرآیندها', مقدار: workspace.processes.length },
      { بخش: 'کل شاخص‌های KPI', مقدار: filteredKpis.length },
      { بخش: 'KPI منطبق با هدف', مقدار: kpiStats.met },
      { بخش: 'KPI خارج از هدف', مقدار: kpiStats.off },
      { بخش: 'کل پرونده‌های عدم انطباق و 8D', مقدار: filteredNcrs.length },
      { بخش: 'پرونده‌های باز', مقدار: filteredNcrs.filter((n) => n.status !== 'بسته شده').length },
      { بخش: 'برنامه‌های ممیزی', مقدار: filteredAudits.length },
      { بخش: 'تأمین‌کنندگان AVL', مقدار: workspace.suppliers.length },
      { بخش: 'SCARهای باز', مقدار: workspace.scars.filter((s) => s.status !== 'بسته‌شده').length },
      {
        بخش: 'اقلام ارزیابی ریسک PFMEA',
        مقدار: workspace.processes.reduce((acc, p) => acc + (p.pfmea?.length || 0), 0),
      },
      { بخش: 'تجهیزات کالیبراسیون', مقدار: workspace.calibrationEquipments.length },
      { بخش: 'مطالعات MSA', مقدار: workspace.msaStudies.length },
      {
        بخش: `اهداف استراتژیک سال ${workspace.strategyData.activeYear}`,
        مقدار:
          workspace.strategyData.plans.find((p) => p.year === workspace.strategyData.activeYear)
            ?.objectives.length || 0,
      },
      {
        بخش: `تحول فرآیندهای BPM (AS-IS→TO-BE)`,
        مقدار:
          workspace.strategyData.plans.find((p) => p.year === workspace.strategyData.activeYear)
            ?.bpmTransformations.length || 0,
      },
      {
        بخش: `پروژه‌های MSP و برنامه‌های عملیاتی`,
        مقدار:
          workspace.strategyData.plans.find((p) => p.year === workspace.strategyData.activeYear)
            ?.projects.length || 0,
      },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'خلاصه اجرایی');

    if (includeKpis) {
      const kpiRows = filteredKpis.map((k) => {
        const proc = processById.get(k.processId);
        const latest = getLatestKpi(k);
        return {
          'کد شاخص': k.code,
          'عنوان شاخص': k.name,
          'فرآیند': proc ? `${proc.code} - ${proc.name}` : '',
          'هدف': `${k.direction === 'higher' ? '>=' : '<='} ${k.target}`,
          'واحد': k.unit,
          'آخرین دوره': latest?.period || '',
          'آخرین مقدار': latest ? latest.value : '',
          'وضعیت': getKpiStatusLabel(k),
          'مسئول': k.owner,
          'مرجع استاندارد': k.iatfRef,
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kpiRows), 'شاخص‌های KPI');
    }

    if (includeNcr) {
      const ncrRows = filteredNcrs.map((r) => {
        const proc = r.processId ? processById.get(r.processId) : undefined;
        return {
          'کد': r.code,
          'موضوع': r.title,
          'فرآیند': proc ? `${proc.code} - ${proc.name}` : r.department,
          'کد قطعه': r.partNumber || '',
          'شماره بچ': r.lotNumber || '',
          'شدت': r.severity,
          'وضعیت': r.status,
          'مسئول': r.owner,
          'سررسید': r.dueDate,
          'دسته‌بندی 6M': r.eightD?.d4Category || '',
          'علت ریشه‌ای': r.rootCause,
          'اقدام اصلاحی': r.eightD?.d5PermanentAction || r.correctiveAction,
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ncrRows), 'عدم انطباق و 8D');
    }

    if (includeAudits) {
      const auditRows = filteredAudits.map((a) => ({
        'کد': a.code,
        'عنوان': a.title,
        'نوع ممیزی': AUDIT_TYPE_LABELS[a.auditType || 'QMS'],
        'تناوب': a.frequency || 'سالانه',
        'ماه برنامه‌ریزی': a.plannedMonth || '',
        'ممیز': a.auditor,
        'وضعیت': a.status,
        'بندهای منطبق': `${a.items.filter((i) => i.result === 'منطبق').length}/${a.items.length}`,
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(auditRows), 'برنامه ممیزی');
    }

    if (includeSqm) {
      const sqmRows = workspace.suppliers.map((s) => {
        const sorted = [...s.evaluations].sort((a, b) => a.period.localeCompare(b.period));
        const latest = sorted[sorted.length - 1];
        return {
          'کد': s.code,
          'نام تأمین‌کننده': s.name,
          'گروه کالا': s.commodity,
          'حساسیت': s.criticality,
          'گواهینامه': s.certification,
          'وضعیت': s.status,
          'آخرین دوره': latest?.period || '',
          'امتیاز کل': latest ? latest.compositeScore : '',
          'گرید': latest?.grade || '',
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sqmRows), 'تأمین‌کنندگان SQM');
    }

    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `QMS-Report-${dateStamp}.xlsx`);
  };

  const handleExportCombinedCsv = () => {
    const headers = ['دسته', 'کد', 'عنوان', 'مقدار / شدت', 'هدف / سررسید', 'وضعیت', 'مسئول'];
    const rows: string[][] = [];
    if (includeKpis) {
      for (const k of filteredKpis) {
        const latest = getLatestKpi(k);
        rows.push([
          'KPI',
          k.code,
          k.name,
          latest ? `${latest.value} ${k.unit}` : '—',
          `${k.direction === 'higher' ? '≥' : '≤'} ${k.target} ${k.unit}`,
          getKpiStatusLabel(k),
          k.owner,
        ]);
      }
    }
    if (includeNcr) {
      for (const r of filteredNcrs) {
        rows.push([
          'NCR/8D',
          r.code,
          r.title,
          r.severity,
          r.dueDate || '—',
          r.status,
          r.owner,
        ]);
      }
    }
    exportRowsToCsv('qms-aggregated-report.csv', headers, rows);
  };

  const generatedDate = new Date().toLocaleDateString('fa-IR');

  return (
    <div className="space-y-6">
      {/* Controls Bar (hidden in PDF print) */}
      <div className="print:hidden space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              گزارش‌های تجمیعی و خروجی PDF / اکسل
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              تهیه گزارش رسمی مدیریتی از وضعیت شاخص‌های KPI، پرونده‌های عدم انطباق و 8D، برنامه ممیزی و تأمین‌کنندگان SQM برای جلسات بازنگری مدیریت.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCombinedCsv}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              خروجی CSV
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              دانلود اکسل چندبرگه (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              چاپ / ذخیره PDF
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={includeKpis} onChange={(e) => setIncludeKpis(e.target.checked)} className="accent-teal-700 w-4 h-4" />
              شاخص‌های KPI
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={includeNcr} onChange={(e) => setIncludeNcr(e.target.checked)} className="accent-teal-700 w-4 h-4" />
              عدم انطباق و 8D
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={includeAudits} onChange={(e) => setIncludeAudits(e.target.checked)} className="accent-teal-700 w-4 h-4" />
              برنامه ممیزی
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={includeSqm} onChange={(e) => setIncludeSqm(e.target.checked)} className="accent-teal-700 w-4 h-4" />
              تأمین‌کنندگان SQM
            </label>
          </div>

          <select
            value={processFilter}
            onChange={(e) => setProcessFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 sm:max-w-xs"
          >
            <option value="ALL">همه فرآیندهای سازمان</option>
            {workspace.processes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Printable A4 Executive Report Surface */}
      <article className="bg-white border border-slate-200 rounded-2xl p-6 lg:p-10 space-y-8 print:border-0 print:rounded-none print:p-0">
        {/* Report Title Header */}
        <header className="border-b-2 border-slate-900 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-teal-700 font-semibold">
              {workspace.standardLabel}
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              گزارش تجمیعی عملکرد سیستم تضمین کیفیت
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {workspace.organizationName}
              {processFilter !== 'ALL' && processById.get(processFilter)
                ? ` — فیلتر فرآیند: ${processById.get(processFilter)?.code} (${processById.get(processFilter)?.name})`
                : ' — گزارش جامع سازمان'}
            </p>
          </div>
          <div className="text-xs text-slate-500 text-left space-y-1 font-mono tabular-nums">
            <div>تاریخ تهیه: {generatedDate}</div>
            <div>فرآیندهای فعال: {workspace.processes.length}</div>
          </div>
        </header>

        {/* Executive Summary Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 print-avoid-break">
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70">
            <div className="text-xs text-slate-500">شاخص‌های منطبق KPI</div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
              {kpiStats.met} / {kpiStats.total}
            </div>
          </div>
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70">
            <div className="text-xs text-slate-500">عدم انطباق‌های باز</div>
            <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
              {filteredNcrs.filter((n) => n.status !== 'بسته شده').length}
            </div>
          </div>
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70">
            <div className="text-xs text-slate-500">برنامه‌های ممیزی</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {filteredAudits.length}
            </div>
          </div>
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70">
            <div className="text-xs text-slate-500">تأمین‌کنندگان AVL</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {workspace.suppliers.length}
            </div>
          </div>
        </section>

        {/* Section 1: KPI Table */}
        {includeKpis && (
          <section className="space-y-3 print-avoid-break">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
              ۱. وضعیت شاخص‌های کلیدی عملکرد (KPI)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right border border-slate-200">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">کد</th>
                    <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">عنوان شاخص</th>
                    <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">فرآیند</th>
                    <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">هدف</th>
                    <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">آخرین مقدار</th>
                    <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">دوره</th>
                    <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">وضعیت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredKpis.map((k) => {
                    const proc = processById.get(k.processId);
                    const latest = getLatestKpi(k);
                    const statusLabel = getKpiStatusLabel(k);
                    return (
                      <tr key={k.id}>
                        <td className="py-2 px-3 font-mono font-semibold text-teal-800">{k.code}</td>
                        <td className="py-2 px-3 font-medium text-slate-900">{k.name}</td>
                        <td className="py-2 px-3 font-mono text-slate-600">{proc?.code || '—'}</td>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-700">
                          {k.direction === 'higher' ? '≥' : '≤'} {k.target} {k.unit}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums font-bold text-slate-900">
                          {latest ? `${latest.value} ${k.unit}` : '—'}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-500">{latest?.period || '—'}</td>
                        <td className="py-2 px-3 font-medium text-slate-800">{statusLabel}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Section 2: NCR & 8D Table */}
        {includeNcr && (
          <section className="space-y-3 print-avoid-break">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
              ۲. گزارش پرونده‌های عدم انطباق و 8D / CAPA
            </h2>
            {filteredNcrs.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">پرونده عدم انطباقی در این محدوده ثبت نشده است.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right border border-slate-200">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">کد</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">موضوع</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">شدت</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">واحد / فرآیند</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">مسئول</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">سررسید</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredNcrs.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2 px-3 font-mono font-semibold text-teal-800">{r.code}</td>
                        <td className="py-2 px-3 font-medium text-slate-900">{r.title}</td>
                        <td className="py-2 px-3">{r.severity}</td>
                        <td className="py-2 px-3">{(r.processId && processById.get(r.processId)?.code) || r.department}</td>
                        <td className="py-2 px-3">{r.owner}</td>
                        <td className="py-2 px-3 font-mono">{r.dueDate || '—'}</td>
                        <td className="py-2 px-3 font-medium">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Section 3: Audits */}
        {includeAudits && (
          <section className="space-y-3 print-avoid-break">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
              ۳. برنامه ممیزی‌های دوره‌ای
            </h2>
            {filteredAudits.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">برنامه ممیزی ثبت نشده است.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right border border-slate-200">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">کد</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">عنوان</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">نوع</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">ماه</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">ممیز</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAudits.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2 px-3 font-mono font-semibold text-teal-800">{a.code}</td>
                        <td className="py-2 px-3 font-medium text-slate-900">{a.title}</td>
                        <td className="py-2 px-3">{AUDIT_TYPE_LABELS[a.auditType || 'QMS']}</td>
                        <td className="py-2 px-3 font-mono">{a.plannedMonth || a.auditDate}</td>
                        <td className="py-2 px-3">{a.auditor}</td>
                        <td className="py-2 px-3 font-medium">{a.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Section 4: SQM */}
        {includeSqm && (
          <section className="space-y-3 print-avoid-break">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
              ۴. خلاصه ارزیابی تأمین‌کنندگان (SQM / AVL)
            </h2>
            {workspace.suppliers.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">تأمین‌کننده‌ای ثبت نشده است.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right border border-slate-200">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">کد</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">نام تأمین‌کننده</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">گروه کالا</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">وضعیت</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">آخرین امتیاز</th>
                      <th className="py-2.5 px-3 border-b border-slate-200 font-semibold">گرید</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {workspace.suppliers.map((s) => {
                      const sorted = [...s.evaluations].sort((a, b) => a.period.localeCompare(b.period));
                      const latest = sorted[sorted.length - 1];
                      return (
                        <tr key={s.id}>
                          <td className="py-2 px-3 font-mono font-semibold text-teal-800">{s.code}</td>
                          <td className="py-2 px-3 font-medium text-slate-900">{s.name}</td>
                          <td className="py-2 px-3">{s.commodity}</td>
                          <td className="py-2 px-3">{s.status}</td>
                          <td className="py-2 px-3 font-mono tabular-nums font-bold">
                            {latest ? latest.compositeScore : '—'}
                          </td>
                          <td className="py-2 px-3 font-mono font-bold">{latest?.grade || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        <footer className="pt-6 border-t border-slate-200 grid grid-cols-3 gap-4 text-xs text-slate-600 print-avoid-break">
          <div>
            <div className="font-semibold text-slate-900 mb-6">تهیه‌کننده گزارش:</div>
            <div className="border-t border-slate-300 pt-1">تضمین کیفیت</div>
          </div>
          <div>
            <div className="font-semibold text-slate-900 mb-6">بررسی و تایید:</div>
            <div className="border-t border-slate-300 pt-1">نماینده مدیریت</div>
          </div>
          <div>
            <div className="font-semibold text-slate-900 mb-6">تصویب نهایی:</div>
            <div className="border-t border-slate-300 pt-1">مدیریت ارشد</div>
          </div>
        </footer>
      </article>
    </div>
  );
}
