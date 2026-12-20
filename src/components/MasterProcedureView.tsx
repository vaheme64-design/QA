import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpLeft,
  Check,
  CheckCircle2,
  Database,
  FilePlus2,
  Printer,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { ActiveView } from '../types/qms';
import {
  CONTROL_AUDIT_SAMPLE_QUESTIONS,
  DOC_CODING_TABLE,
  EIGHT_SECTION_TEMPLATE,
  KOWSAR_MASTER_DOCS,
  KOWSAR_ORG_NAME,
  KOWSAR_PROCESSES,
  KOWSAR_STANDARD_LABEL,
  LPA_FOUR_LEVELS,
  MASTER_PROCEDURE_CHAPTERS,
  MASTER_PROCEDURE_HEADER,
  MR_1403_SUMMARY,
  PS_006_INPUT_SOURCES,
  PS_032_2_TIMELINE,
  STRATEGIC_FRAMEWORK,
} from '../services/kowsarQmsData';

interface MasterProcedureViewProps {
  currentOrgName: string;
  currentProcessCount: number;
  existingDocCount: number;
  onNavigate: (view: ActiveView) => void;
  onApplyKowsarBaseline: () => void;
  onImportMasterDocs: () => number;
}

type ManualTab = 'structure' | 'strategy' | 'audit_sla' | 'masterlist';

export function MasterProcedureView({
  currentOrgName,
  currentProcessCount,
  existingDocCount,
  onNavigate,
  onApplyKowsarBaseline,
  onImportMasterDocs,
}: MasterProcedureViewProps) {
  const [activeTab, setActiveTab] = useState<ManualTab>('structure');
  const [showConfirmBaseline, setShowConfirmBaseline] = useState(false);
  const [baselineNotice, setBaselineNotice] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const [docFilter, setDocFilter] = useState<'ALL' | 'PS' | 'WI' | 'FR' | 'OT'>('ALL');
  const [docSearch, setDocSearch] = useState('');

  const isKowsarApplied =
    currentOrgName === KOWSAR_ORG_NAME &&
    currentProcessCount === KOWSAR_PROCESSES.length;

  const filteredCatalog = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return KOWSAR_MASTER_DOCS.filter((item) => {
      if (docFilter !== 'ALL' && item.categoryLabel !== docFilter) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.refProcess.toLowerCase().includes(q) ||
        item.owner.toLowerCase().includes(q)
      );
    });
  }, [docFilter, docSearch]);

  const docCounts = useMemo(
    () => ({
      all: KOWSAR_MASTER_DOCS.length,
      PS: KOWSAR_MASTER_DOCS.filter((d) => d.categoryLabel === 'PS').length,
      WI: KOWSAR_MASTER_DOCS.filter((d) => d.categoryLabel === 'WI').length,
      FR: KOWSAR_MASTER_DOCS.filter((d) => d.categoryLabel === 'FR').length,
      OT: KOWSAR_MASTER_DOCS.filter((d) => d.categoryLabel === 'OT').length,
    }),
    [],
  );

  const handleConfirmApply = () => {
    onApplyKowsarBaseline();
    setShowConfirmBaseline(false);
    setBaselineNotice(
      `ساختار رسمی ${KOWSAR_ORG_NAME} (۱۱ فرآیند نقشه + ۶ شاخص واقعی سال‌های ۱۴۰۲ تا ۱۴۰۴) در سامانه فعال شد.`,
    );
  };

  const handleImportClick = () => {
    const added = onImportMasterDocs();
    if (added > 0) {
      setImportNotice(`${added} سند از مستر لیست رسمی به ماژول «کنترل اسناد» افزوده شد.`);
    } else {
      setImportNotice('تمام اسناد مستر لیست رسمی قبلاً در ماژول کنترل اسناد ثبت شده‌اند.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 print:hidden">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            رویه جامع سیستم تضمین کیفیت — {KOWSAR_ORG_NAME}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            چارچوب پیشنهادی یکپارچه منطبق بر الگوی روش‌های اجرایی (PS)، استاندارد{' '}
            <span className="font-mono text-teal-800">{KOWSAR_STANDARD_LABEL}</span> و مستندات رسمی پیوست‌شده.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowConfirmBaseline((v) => !v)}
            className="px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Database className="w-4 h-4" />
            {isKowsarApplied ? 'بازنشانی ساختار ۱۱ فرآیندی' : 'اعمال ساختار ۱۱ فرآیندی کوثر صنعت ابرار'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Printer className="w-4 h-4" />
            چاپ نسخه رسمی PDF
          </button>
        </div>
      </div>

      {/* Safe Inline Confirmation for Loading Kowsar Official 11-Process Baseline */}
      {showConfirmBaseline && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
          <div className="text-xs text-amber-950 space-y-1">
            <div className="font-bold">
              آیا می‌خواهید نقشه فرآیندها و شاخص‌ها بر اساس ساختار رسمی {KOWSAR_ORG_NAME} تنظیم شوند؟
            </div>
            <p className="text-amber-900/90 leading-relaxed">
              نام سازمان به «{KOWSAR_ORG_NAME}»، استاندارد به «{KOWSAR_STANDARD_LABEL}»، نقشه فرآیندها به ۱۱ فرآیند رسمی (۱ مدیریتی، ۶ اصلی، ۴ پشتیبانی) و شاخص‌ها به ۶ شاخص واقعی استخراج‌شده از بازنگری مدیریت به‌روزرسانی می‌شوند. اسناد، عدم انطباق‌ها، ممیزی‌ها و تجهیزات ثبت‌شده شما دست‌نخورده باقی می‌مانند.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowConfirmBaseline(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={handleConfirmApply}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              تایید و اعمال ساختار
            </button>
          </div>
        </div>
      )}

      {baselineNotice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-900 flex items-center justify-between gap-3 print:hidden">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            {baselineNotice}
          </span>
          <button
            type="button"
            onClick={() => setBaselineNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 text-[11px] font-medium cursor-pointer"
          >
            بستن
          </button>
        </div>
      )}

      {/* Official Control Header & 3-Tier Approval Block (Always visible & printable) */}
      <section className="bg-white border border-slate-300 rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 border-b border-slate-300">
          <div className="md:col-span-3 p-4 border-b md:border-b-0 md:border-l border-slate-300 flex flex-col justify-center bg-slate-50/70">
            <div className="text-xs font-medium text-slate-500">نام سازمان</div>
            <div className="text-sm font-bold text-slate-900 mt-0.5">{KOWSAR_ORG_NAME}</div>
            <div className="text-[11px] font-mono text-teal-700 mt-1">{KOWSAR_STANDARD_LABEL}</div>
          </div>
          <div className="md:col-span-6 p-4 border-b md:border-b-0 md:border-l border-slate-300 flex flex-col justify-center text-center">
            <div className="text-[11px] text-slate-500">عنوان سند</div>
            <h3 className="text-base font-bold text-slate-900 mt-1">
              {MASTER_PROCEDURE_HEADER.docTitle}
            </h3>
            <div className="text-[11px] text-slate-500 mt-1">
              {MASTER_PROCEDURE_HEADER.revisionReason}
            </div>
          </div>
          <div className="md:col-span-3 p-4 text-xs space-y-1.5 bg-slate-50/70 flex flex-col justify-center">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">شماره سند:</span>
              <span className="font-mono font-bold text-slate-900">
                {MASTER_PROCEDURE_HEADER.docCode}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">بازنگری:</span>
              <span className="font-mono font-semibold text-slate-900">
                {MASTER_PROCEDURE_HEADER.revision}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">تاریخ تدوین:</span>
              <span className="font-mono font-semibold text-slate-900">
                {MASTER_PROCEDURE_HEADER.issueDate}
              </span>
            </div>
          </div>
        </div>

        {/* 3-Tier Approval Table */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200 border-b border-slate-200">
          {MASTER_PROCEDURE_HEADER.approvals.map((entry) => (
            <div key={entry.role} className="px-4 py-3 text-center">
              <div className="text-[11px] text-slate-500">{entry.role}</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">{entry.name}</div>
              <div className="text-xs text-slate-600">{entry.title}</div>
            </div>
          ))}
        </div>

        {/* Control Notice */}
        <div className="px-4 py-2.5 bg-emerald-50/60 text-xs text-emerald-950 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>
            <strong>ملاحظه کنترل سند:</strong> {MASTER_PROCEDURE_HEADER.controlNotice}
          </span>
        </div>
      </section>

      {/* Navigation Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 inline-flex flex-wrap items-center gap-1 print:hidden">
        {(
          [
            { id: 'structure', label: 'ساختار ۸ بخشی و ۷ فصل رویه' },
            { id: 'strategy', label: 'استراتژی و بازنگری مدیریت (PS-009)' },
            { id: 'audit_sla', label: 'ممیزی، LPA و SLA حل مسئله' },
            { id: 'masterlist', label: `مستر لیست مدارک (${docCounts.all})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: 8-Section Skeleton & 7 Chapters */}
      {activeTab === 'structure' && (
        <div className="space-y-6">
          {/* 8-Section Fixed Template */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                چارچوب ثابت ۸ بخشی در متن رویه (مطابق الگوی PS شرکت)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                این ساختار برای رویه جامع و تمامی بخش‌های زیرمجموعه جهت یکپارچگی با نرم‌افزار کنترل مدارک ثابت نگه داشته می‌شود.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {EIGHT_SECTION_TEMPLATE.map((sec) => (
                <div
                  key={sec.no}
                  className="bg-slate-50 border border-slate-200/80 rounded-lg p-3.5 space-y-1"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <span className="font-mono text-teal-700">{sec.no}.</span>
                    <span>{sec.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">{sec.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 7 Chapters Detailed Mapping */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                فصول هفت‌گانه پیشنهادی بند ۶ (روش اجرا) و اتصال به ماژول‌های سامانه
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {MASTER_PROCEDURE_CHAPTERS.length} فصل · پوشش ۱۱ فرآیند
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {MASTER_PROCEDURE_CHAPTERS.map((ch) => (
                <article
                  key={ch.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-bold text-teal-700">
                          {ch.chapterNo}
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 mt-0.5 leading-snug">
                          {ch.title}
                        </h4>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 shrink-0 tabular-nums">
                        {ch.clauses}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{ch.summary}</p>

                    <ul className="space-y-1.5 text-xs text-slate-700 pr-4 list-disc">
                      {ch.keyControls.map((ctrl, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {ctrl}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                      <span className="text-slate-400">روش‌ها:</span>
                      <span className="font-mono text-slate-700">
                        {ch.refProcedures.join(' · ')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono text-slate-500 truncate">
                        فرم‌ها: {ch.refForms.join('، ')}
                      </span>
                      {ch.linkedView && ch.linkedViewLabel && (
                        <button
                          type="button"
                          onClick={() => onNavigate(ch.linkedView!)}
                          className="text-teal-700 hover:text-teal-900 font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer print:hidden"
                        >
                          {ch.linkedViewLabel}
                          <ArrowUpLeft className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Tab 2: Strategy & 1403 Management Review */}
      {activeTab === 'strategy' && (
        <div className="space-y-6">
          {/* Vision, Mission, Fundamental Goal */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="text-xs font-bold text-teal-700">هدف بنیادین سازمان</div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {STRATEGIC_FRAMEWORK.fundamentalGoal}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="text-xs font-bold text-teal-700">چشم‌انداز پنج‌ساله (گرید A)</div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {STRATEGIC_FRAMEWORK.vision}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="text-xs font-bold text-teal-700">مأموریت سازمان</div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {STRATEGIC_FRAMEWORK.mission}
              </p>
            </div>
          </section>

          {/* 7 Macro Goals & 4 Values */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                اهداف کلان هفت‌گانه و اتصال به بازنگری مدیریت
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pl-3 font-medium w-10">#</th>
                      <th className="py-2 pl-3 font-medium">هدف کلان</th>
                      <th className="py-2 font-medium">جایگاه در سیستم تضمین کیفیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {STRATEGIC_FRAMEWORK.macroGoals.map((g) => (
                      <tr key={g.no}>
                        <td className="py-2.5 pl-3 font-mono text-teal-700">{g.no}</td>
                        <td className="py-2.5 pl-3 font-semibold text-slate-900 whitespace-nowrap">
                          {g.title}
                        </td>
                        <td className="py-2.5 text-slate-600">{g.link}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">ارزش‌های چهارگانه</h3>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-700 pr-4 list-disc">
                  {STRATEGIC_FRAMEWORK.coreValues.map((v, i) => (
                    <li key={i}>{v}</li>
                  ))}
                </ul>
              </div>
              <div className="pt-3 border-t border-slate-100">
                <h4 className="text-xs font-bold text-slate-900">اصول راهبری (بند ۱-۶)</h4>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-600 pr-4 list-disc">
                  {STRATEGIC_FRAMEWORK.principles.map((p, i) => (
                    <li key={i} className="leading-relaxed">{p}</li>
                  ))}
                </ul>
              </div>
            </section>
          </div>

          {/* PS-029 Risk Priority Levels */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              سطح‌بندی اقدامات ریسک و فرصت (مبتنی بر PS-029-01)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {STRATEGIC_FRAMEWORK.riskMatrixLevels.map((lvl) => (
                <div
                  key={lvl.level}
                  className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        lvl.tone === 'high'
                          ? 'bg-red-600'
                          : lvl.tone === 'medium'
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                      }`}
                    />
                    <span
                      className={
                        lvl.tone === 'high'
                          ? 'text-red-800'
                          : lvl.tone === 'medium'
                          ? 'text-amber-800'
                          : 'text-emerald-800'
                      }
                    >
                      {lvl.level}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{lvl.action}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 1403 Management Review Real Summary & COQ Chart */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  داده مرجع صورتجلسه بازنگری مدیریت ({MR_1403_SUMMARY.formCode})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تاریخ جلسه: <span className="font-mono">{MR_1403_SUMMARY.meetingDate}</span> · منبع:{' '}
                  <span className="font-mono">{MR_1403_SUMMARY.sourceFile}</span>
                </p>
              </div>
              <div className="text-xs text-slate-500">
                حاضرین: {MR_1403_SUMMARY.attendees.map((a) => `${a.name} (${a.role})`).join(' · ')}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {MR_1403_SUMMARY.metrics.map((m) => (
                <div
                  key={m.label}
                  className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 space-y-1"
                >
                  <div className="text-[11px] text-slate-500 leading-snug">{m.label}</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                    {m.value}
                  </div>
                  <div className="text-[10px] text-slate-500 leading-relaxed">{m.note}</div>
                </div>
              ))}
            </div>

            {/* COQ BarChart */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 space-y-2">
                <h4 className="text-xs font-bold text-slate-800">
                  روند نسبت هزینه کیفیت به فروش (COQ %) — پاییز ۱۴۰۲ تا تابستان ۱۴۰۳
                </h4>
                <div className="h-60 w-full bg-slate-50/60 border border-slate-200/70 rounded-lg p-3" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={MR_1403_SUMMARY.coqQuarters} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
                      <Tooltip
                        formatter={(value: unknown) => [`${value}%`, 'نسبت COQ به فروش']}
                        contentStyle={{
                          borderRadius: 8,
                          border: '1px solid #E2E8F0',
                          fontSize: 12,
                          direction: 'rtl',
                        }}
                      />
                      <Bar dataKey="ratioPercent" fill="#0F766E" radius={[4, 4, 0, 0]} maxBarSize={48} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-2">
                <h4 className="text-xs font-bold text-slate-800">
                  مصوبات کلیدی کفایت منابع و بهبود زیرساخت
                </h4>
                <ul className="space-y-2 text-xs text-slate-700 pr-4 list-disc">
                  {MR_1403_SUMMARY.highlights.map((h, i) => (
                    <li key={i} className="leading-relaxed">{h}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Tab 3: Audit, LPA & PS-032-2 SLA */}
      {activeTab === 'audit_sla' && (
        <div className="space-y-6">
          {/* PS-031 Four-Level LPA Matrix */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  ماتریس ۴ سطحی ممیزی لایه‌ای فرآیند (LPA · PS-031)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  مکمل ممیزی داخلی سالانه ۱۱ فرآیند نقشه (PS-023-05) برای پایش مستمر انضباط ایستگاه‌های کاری
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('audits')}
                className="text-xs font-semibold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer print:hidden"
              >
                ورود به ماژول ممیزی
                <ArrowUpLeft className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pl-3 font-medium">سطح</th>
                    <th className="py-2.5 pl-3 font-medium">مجری مسئول</th>
                    <th className="py-2.5 pl-3 font-medium">تناوب</th>
                    <th className="py-2.5 pl-3 font-medium">فرم‌ها</th>
                    <th className="py-2.5 font-medium">دامنه تمرکز</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {LPA_FOUR_LEVELS.map((l) => (
                    <tr key={l.level}>
                      <td className="py-3 pl-3 font-bold text-teal-700 whitespace-nowrap">{l.level}</td>
                      <td className="py-3 pl-3 font-medium text-slate-900 whitespace-nowrap">{l.owner}</td>
                      <td className="py-3 pl-3 text-slate-700">{l.frequency}</td>
                      <td className="py-3 pl-3 font-mono text-slate-600 whitespace-nowrap">{l.form}</td>
                      <td className="py-3 text-slate-600 leading-relaxed">{l.focus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* PS-032-2 Six-Stage SLA Timeline */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  الگوی زمان‌بندی ۶ مرحله‌ای مهار و اقدام اصلاحی (PS-032-2)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  مکمل رسمی بند ۳-۵ روش PS-006 برای تعیین مهلت دقیق بستن FR-028 و صحه‌گذاری اثربخشی FR-124
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('ncr')}
                className="text-xs font-semibold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer print:hidden"
              >
                ورود به عدم انطباق و 8D
                <ArrowUpLeft className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {PS_032_2_TIMELINE.map((st) => (
                <div
                  key={st.stage}
                  className="bg-slate-50 border border-slate-200/80 rounded-lg p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      <span className="font-mono text-teal-700 ml-1">{st.stage}.</span>
                      {st.title}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-teal-800 whitespace-nowrap">
                      {st.deadline}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">{st.detail}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Control Audit Sample + PS-006 11 Inputs */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                نمونه چک‌لیست ممیزی فرآیند کنترل (3-empty.doc)
              </h3>
              <div className="divide-y divide-slate-100">
                {CONTROL_AUDIT_SAMPLE_QUESTIONS.map((q) => (
                  <div key={q.row} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-slate-700">ردیف {q.row}</span>
                      <span className="font-mono text-teal-700">{q.clause}</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{q.question}</p>
                  </div>
                ))}
              </div>
              <div className="bg-slate-50 border border-dashed border-slate-300 rounded-lg p-3 text-[11px] text-slate-600 leading-relaxed">
                <strong>نمونه عدم انطباق واقعی (13.doc · واحد کنترل · 1405/06/24):</strong> «فرم برگشت جلو اتاق بار آریسان مشاهده شد ولی در روش اجرایی شناسایی و ردیابی فرم قطعات دوباره‌کاری مشاهده شد ولی ردیابی قطعات مشکوک در سطح شرکت انجام نمی‌شود.»
              </div>
            </section>

            <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                یازده ورودی رسمی اقدام اصلاحی و پیشگیرانه (PS-006)
              </h3>
              <ol className="space-y-1.5 text-xs text-slate-700 pr-5 list-decimal">
                {PS_006_INPUT_SOURCES.map((src, i) => (
                  <li key={i} className="leading-relaxed">{src}</li>
                ))}
              </ol>
            </section>
          </div>
        </div>
      )}

      {/* Tab 4: Master List & Document Coding Rules */}
      {activeTab === 'masterlist' && (
        <div className="space-y-5">
          {/* Action + Search Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: `همه (${docCounts.all})` },
                  { id: 'PS', label: `روش‌ها PS (${docCounts.PS})` },
                  { id: 'WI', label: `دستورالعمل‌ها WI (${docCounts.WI})` },
                  { id: 'FR', label: `فرم‌ها FR (${docCounts.FR})` },
                  { id: 'OT', label: `مدارک فنی OT (${docCounts.OT})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDocFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
                    docFilter === f.id
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="جستجوی کد یا عنوان مدرک..."
                  className="pr-8 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 w-full sm:w-56"
                />
              </div>
              <button
                type="button"
                onClick={handleImportClick}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                افزودن به کنترل اسناد ({existingDocCount})
              </button>
            </div>
          </div>

          {importNotice && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 text-xs text-emerald-900 flex items-center justify-between gap-2 print:hidden">
              <span>{importNotice}</span>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="font-semibold text-teal-800 hover:underline cursor-pointer"
              >
                مشاهده در کنترل اسناد
              </button>
            </div>
          )}

          {/* Catalog Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-4 font-medium">کد مدرک</th>
                    <th className="py-2.5 px-3 font-medium">دسته</th>
                    <th className="py-2.5 px-3 font-medium">عنوان مدرک</th>
                    <th className="py-2.5 px-3 font-medium">فرآیند / مرجع</th>
                    <th className="py-2.5 px-3 font-medium">مسئول</th>
                    <th className="py-2.5 px-4 font-medium">نگهداری</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCatalog.map((d) => (
                    <tr key={d.code} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono font-bold text-teal-700 whitespace-nowrap">
                        {d.code}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">
                        {d.categoryLabel}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{d.title}</td>
                      <td className="py-2.5 px-3 text-slate-600">{d.refProcess}</td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{d.owner}</td>
                      <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">{d.storage}</td>
                    </tr>
                  ))}
                  {filteredCatalog.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        مدرکی با این فیلتر یافت نشد.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* PS-010 Document Coding Legend */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                راهنمای نظام کدگذاری مستندات (مطابق بند ۳-۵ روش PS-010)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                ساختار کد شامل ۲ کاراکتر حرفی نوع سند + ۳ کاراکتر شمارنده سریال (001 تا 999) + ۲ رقم شماره بازنگری (00 تا 99) است.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
              {DOC_CODING_TABLE.map((c) => (
                <div
                  key={c.code}
                  className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-mono font-bold text-teal-700">{c.code}</span>
                  <span className="text-slate-700 truncate">{c.label}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
