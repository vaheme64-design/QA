import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Plus, Search, Trash2, X } from 'lucide-react';
import type {
  ScarRecord,
  ScarStatus,
  SupplierCriticality,
  SupplierEvaluation,
  SupplierGrade,
  SupplierRecord,
  SupplierStatus,
} from '../types/qms';
import { PERSIAN_PERIOD_OPTIONS } from '../services/automotiveDefaults';
import { exportRowsToCsv, generateId } from '../services/qmsStore';

interface SqmViewProps {
  suppliers: SupplierRecord[];
  scars: ScarRecord[];
  onAddSupplier: (supplier: SupplierRecord) => void;
  onUpdateSupplier: (id: string, patch: Partial<SupplierRecord>) => void;
  onDeleteSupplier: (id: string) => void;
  onAddScar: (scar: ScarRecord) => void;
  onUpdateScar: (id: string, patch: Partial<ScarRecord>) => void;
  onDeleteScar: (id: string) => void;
}

const SUPPLIER_STATUSES: SupplierStatus[] = [
  'تاییدشده',
  'مشروط',
  'در حال توسعه',
  'تعلیق‌شده',
];

const SCAR_STATUSES: ScarStatus[] = [
  'باز',
  'در انتظار پاسخ 8D',
  'بررسی اثربخشی',
  'بسته‌شده',
];

function computeGrade(score: number): SupplierGrade {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  return 'D';
}

function getGradeDisplay(grade?: SupplierGrade): { label: string; className: string } {
  if (grade === 'A') return { label: 'A · ممتاز', className: 'text-emerald-700 font-bold' };
  if (grade === 'B') return { label: 'B · قابل قبول', className: 'text-teal-700 font-semibold' };
  if (grade === 'C') return { label: 'C · مشروط', className: 'text-amber-700 font-semibold' };
  if (grade === 'D') return { label: 'D · نامطلوب', className: 'text-red-700 font-bold' };
  return { label: 'ارزیابی‌نشده', className: 'text-slate-400' };
}

function getLatestEvaluation(s: SupplierRecord): SupplierEvaluation | null {
  if (!s.evaluations || s.evaluations.length === 0) return null;
  const sorted = [...s.evaluations].sort((a, b) => a.period.localeCompare(b.period));
  return sorted[sorted.length - 1];
}

export function SqmView({
  suppliers,
  scars,
  onAddSupplier,
  onUpdateSupplier,
  onDeleteSupplier,
  onAddScar,
  onUpdateScar,
  onDeleteScar,
}: SqmViewProps) {
  const [activeTab, setActiveTab] = useState<'avl' | 'scorecard' | 'scar'>('avl');
  const [search, setSearch] = useState('');
  const [confirmDeleteSupplierId, setConfirmDeleteSupplierId] = useState<string | null>(null);
  const [confirmDeleteScarId, setConfirmDeleteScarId] = useState<string | null>(null);

  // Add Supplier Modal
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [supCode, setSupCode] = useState('');
  const [supName, setSupName] = useState('');
  const [supCommodity, setSupCommodity] = useState('');
  const [supCriticality, setSupCriticality] = useState<SupplierCriticality>('مهم');
  const [supCert, setSupCert] = useState('ISO 9001:2015');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supStatus, setSupStatus] = useState<SupplierStatus>('تاییدشده');

  // Add Evaluation Modal
  const [evalSupplierId, setEvalSupplierId] = useState<string | null>(null);
  const [evalPeriod, setEvalPeriod] = useState(PERSIAN_PERIOD_OPTIONS[0]);
  const [evalQuality, setEvalQuality] = useState('90');
  const [evalPpm, setEvalPpm] = useState('0');
  const [evalDelivery, setEvalDelivery] = useState('95');
  const [evalService, setEvalService] = useState('85');
  const [evalNotes, setEvalNotes] = useState('');

  // Add SCAR Modal
  const [showAddScar, setShowAddScar] = useState(false);
  const [scarSupplierId, setScarSupplierId] = useState('');
  const [scarPart, setScarPart] = useState('');
  const [scarLot, setScarLot] = useState('');
  const [scarQty, setScarQty] = useState('');
  const [scarTitle, setScarTitle] = useState('');
  const [scarDesc, setScarDesc] = useState('');
  const [scarDue, setScarDue] = useState('');

  const supplierById = useMemo(
    () => new Map(suppliers.map((s) => [s.id, s])),
    [suppliers],
  );

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.commodity.toLowerCase().includes(q) ||
        s.certification.toLowerCase().includes(q),
    );
  }, [suppliers, search]);

  const summary = useMemo(() => {
    const approved = suppliers.filter((s) => s.status === 'تاییدشده').length;
    const latestScores = suppliers
      .map((s) => getLatestEvaluation(s))
      .filter((e): e is SupplierEvaluation => e !== null);
    const avgScore =
      latestScores.length > 0
        ? Math.round(
            latestScores.reduce((acc, e) => acc + e.compositeScore, 0) / latestScores.length,
          )
        : null;
    const gradeA = latestScores.filter((e) => e.grade === 'A').length;
    const openScars = scars.filter((sc) => sc.status !== 'بسته‌شده').length;
    return { total: suppliers.length, approved, avgScore, gradeA, openScars };
  }, [suppliers, scars]);

  const comparisonChartData = useMemo(
    () =>
      suppliers
        .map((s) => {
          const latest = getLatestEvaluation(s);
          if (!latest) return null;
          return {
            name: s.name.length > 14 ? `${s.name.slice(0, 14)}…` : s.name,
            score: latest.compositeScore,
            grade: latest.grade,
            period: latest.period,
          };
        })
        .filter((d): d is NonNullable<typeof d> => d !== null),
    [suppliers],
  );

  const handleCreateSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    onAddSupplier({
      id: generateId('sup'),
      code: supCode.trim() || `SUP-${String(suppliers.length + 1).padStart(3, '0')}`,
      name: supName.trim(),
      commodity: supCommodity.trim() || 'قطعات تولیدی',
      criticality: supCriticality,
      certification: supCert.trim(),
      contactPerson: supContact.trim(),
      phoneOrEmail: supPhone.trim(),
      status: supStatus,
      evaluations: [],
      createdAt: new Date().toISOString(),
    });
    setShowAddSupplier(false);
    setSupCode('');
    setSupName('');
    setSupCommodity('');
    setSupContact('');
    setSupPhone('');
  };

  const handleSaveEvaluation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalSupplierId) return;
    const supplier = supplierById.get(evalSupplierId);
    if (!supplier) return;
    const q = Math.min(100, Math.max(0, Number(evalQuality) || 0));
    const d = Math.min(100, Math.max(0, Number(evalDelivery) || 0));
    const s = Math.min(100, Math.max(0, Number(evalService) || 0));
    const ppm = Math.max(0, Number(evalPpm) || 0);
    const compositeScore = Number((q * 0.5 + d * 0.3 + s * 0.2).toFixed(1));
    const grade = computeGrade(compositeScore);

    const newEval: SupplierEvaluation = {
      id: generateId('ev'),
      period: evalPeriod,
      qualityScore: q,
      ppm,
      deliveryScore: d,
      serviceScore: s,
      compositeScore,
      grade,
      notes: evalNotes.trim() || undefined,
      evaluatedAt: new Date().toISOString(),
    };

    const nextEvals = [
      ...supplier.evaluations.filter((ev) => ev.period !== evalPeriod),
      newEval,
    ].sort((a, b) => a.period.localeCompare(b.period));

    onUpdateSupplier(supplier.id, { evaluations: nextEvals });
    setEvalSupplierId(null);
    setEvalNotes('');
  };

  const handleCreateScar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scarSupplierId || !scarTitle.trim()) return;
    onAddScar({
      id: generateId('scar'),
      code: `SCAR-${new Date().getFullYear()}-${String(scars.length + 1).padStart(3, '0')}`,
      supplierId: scarSupplierId,
      partNumber: scarPart.trim(),
      lotNumber: scarLot.trim(),
      qtyAffected: scarQty.trim() ? Number(scarQty) : undefined,
      issueTitle: scarTitle.trim(),
      description: scarDesc.trim(),
      dueDate: scarDue,
      status: 'باز',
      correctiveSummary: '',
      createdAt: new Date().toISOString(),
    });
    setShowAddScar(false);
    setScarTitle('');
    setScarDesc('');
    setScarPart('');
    setScarLot('');
    setScarQty('');
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      'sqm-suppliers-scorecard.csv',
      ['کد', 'نام تأمین‌کننده', 'گروه کالا', 'حساسیت', 'گواهی', 'وضعیت', 'آخرین دوره', 'امتیاز کیفیت', 'PPM', 'تحویل OTD', 'پاسخگویی', 'امتیاز کل', 'گرید'],
      suppliers.map((s) => {
        const ev = getLatestEvaluation(s);
        return [
          s.code,
          s.name,
          s.commodity,
          s.criticality,
          s.certification,
          s.status,
          ev?.period || '',
          ev ? String(ev.qualityScore) : '',
          ev ? String(ev.ppm) : '',
          ev ? String(ev.deliveryScore) : '',
          ev ? String(ev.serviceScore) : '',
          ev ? String(ev.compositeScore) : '',
          ev?.grade || '',
        ];
      }),
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            مدیریت کیفیت تأمین‌کنندگان (SQM)
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            فهرست تأمین‌کنندگان تاییدشده (AVL)، کارت امتیاز دوره‌ای (کیفیت ۵۰٪ · تحویل ۳۰٪ · پاسخگویی ۲۰٪) و پیگیری درخواست‌های اقدام اصلاحی تأمین‌کننده (SCAR) مطابق IATF 8.4.2.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {suppliers.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              خروجی CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (activeTab === 'scar') {
                setScarSupplierId(suppliers[0]?.id || '');
                setShowAddScar(true);
              } else {
                setSupCode(`SUP-${String(suppliers.length + 1).padStart(3, '0')}`);
                setShowAddSupplier(true);
              }
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {activeTab === 'scar' ? 'ثبت SCAR جدید' : 'افزودن تأمین‌کننده'}
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">کل تأمین‌کنندگان</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-emerald-700 font-medium">تاییدشده (AVL)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {summary.approved}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-teal-700 font-medium">میانگین امتیاز</div>
          <div className="text-xl font-bold font-mono tabular-nums text-teal-700 mt-1">
            {summary.avgScore !== null ? summary.avgScore : '—'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">گرید A (ممتاز)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.gradeA}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 col-span-2 sm:col-span-1">
          <div className="text-xs text-amber-700 font-medium">SCARهای باز</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {summary.openScars}
          </div>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'avl', label: `فهرست تأمین‌کنندگان (${suppliers.length})` },
              { id: 'scorecard', label: 'کارت امتیاز و نمودار' },
              { id: 'scar', label: `SCAR تأمین‌کنندگان (${scars.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === tab.id
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'avl' && (
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو نام، کد یا کالا..."
              className="w-full pr-9 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
        )}
      </div>

      {/* Tab 1: AVL */}
      {activeTab === 'avl' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredSuppliers.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-sm text-slate-600">
                هنوز تأمین‌کننده‌ای در فهرست AVL ثبت نشده است.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSupCode('SUP-001');
                  setShowAddSupplier(true);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ثبت اولین تأمین‌کننده
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">کد</th>
                    <th className="py-3 px-3 font-semibold">نام تأمین‌کننده</th>
                    <th className="py-3 px-3 font-semibold">گروه کالا / خدمت</th>
                    <th className="py-3 px-3 font-semibold">حساسیت</th>
                    <th className="py-3 px-3 font-semibold">گواهینامه</th>
                    <th className="py-3 px-3 font-semibold">آخرین امتیاز / گرید</th>
                    <th className="py-3 px-3 font-semibold">وضعیت</th>
                    <th className="py-3 px-3 font-semibold">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSuppliers.map((sup) => {
                    const latest = getLatestEvaluation(sup);
                    const gradeUi = getGradeDisplay(latest?.grade);
                    const confirming = confirmDeleteSupplierId === sup.id;

                    return (
                      <tr key={sup.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono font-bold text-teal-700 whitespace-nowrap">
                          {sup.code}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{sup.name}</div>
                          {sup.contactPerson && (
                            <div className="text-[11px] text-slate-400">
                              {sup.contactPerson}
                              {sup.phoneOrEmail ? ` · ${sup.phoneOrEmail}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-700">{sup.commodity}</td>
                        <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                          {sup.criticality}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {sup.certification || '—'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className={`font-mono tabular-nums ${gradeUi.className}`}>
                            {latest ? `${latest.compositeScore} (${gradeUi.label})` : gradeUi.label}
                          </div>
                          {latest && (
                            <div className="text-[11px] font-mono text-slate-400">
                              دوره {latest.period}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <select
                            value={sup.status}
                            onChange={(e) =>
                              onUpdateSupplier(sup.id, {
                                status: e.target.value as SupplierStatus,
                              })
                            }
                            className="text-xs bg-white border border-slate-200 rounded-md px-2 py-1"
                          >
                            {SUPPLIER_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEvalSupplierId(sup.id)}
                              className="text-teal-700 hover:text-teal-800 font-medium cursor-pointer"
                            >
                              ثبت ارزیابی
                            </button>
                            {confirming ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteSupplier(sup.id);
                                    setConfirmDeleteSupplierId(null);
                                  }}
                                  className="px-2 py-0.5 bg-red-600 text-white rounded text-[11px] cursor-pointer"
                                >
                                  حذف
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteSupplierId(null)}
                                  className="text-slate-500 text-[11px] cursor-pointer"
                                >
                                  لغو
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSupplierId(sup.id)}
                                className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                                title="حذف تأمین‌کننده"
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
      )}

      {/* Tab 2: Scorecard & Chart */}
      {activeTab === 'scorecard' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                مقایسه امتیاز نهایی تأمین‌کنندگان (آخرین دوره ارزیابی)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                فرمول وزن‌دار: کیفیت (۵۰٪) + تحویل به‌موقع OTD (۳۰٪) + پاسخگویی و سرعت 8D (۲۰٪)
              </p>
            </div>

            {comparisonChartData.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
                هنوز ارزیابی دوره‌ای برای تأمین‌کنندگان ثبت نشده است. از تب «فهرست تأمین‌کنندگان» روی «ثبت ارزیابی» کلیک کنید.
              </div>
            ) : (
              <div className="h-[300px]" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={comparisonChartData}
                    margin={{ top: 14, right: 20, left: 4, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 12 }} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#475569', fontSize: 12 }} tickLine={false} axisLine={false} />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const row = payload[0].payload as {
                          name: string;
                          score: number;
                          grade: SupplierGrade;
                          period: string;
                        };
                        return (
                          <div dir="rtl" className="bg-white border border-slate-200 rounded-lg shadow-md px-3 py-2 text-xs space-y-1">
                            <div className="font-bold text-slate-900">{row.name}</div>
                            <div className="font-mono tabular-nums">امتیاز کل: {row.score} / 100</div>
                            <div className={getGradeDisplay(row.grade).className}>
                              گرید {getGradeDisplay(row.grade).label}
                            </div>
                            <div className="text-slate-400">دوره {row.period}</div>
                          </div>
                        );
                      }}
                    />
                    <ReferenceLine
                      y={75}
                      stroke="#D97706"
                      strokeDasharray="4 4"
                      label={{ value: 'حداقل قابل قبول (75)', position: 'insideTopRight', fill: '#B45309', fontSize: 11 }}
                    />
                    <ReferenceLine
                      y={90}
                      stroke="#059669"
                      strokeDasharray="4 4"
                      label={{ value: 'گرید A (90)', position: 'insideTopRight', fill: '#047857', fontSize: 11 }}
                    />
                    <Bar dataKey="score" fill="#0F766E" radius={[6, 6, 0, 0]} maxBarSize={52} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-emerald-50/60 border border-emerald-200/80 rounded-lg">
              <div className="font-bold text-emerald-800">گرید A (۹۰ تا ۱۰۰)</div>
              <div className="text-emerald-700 mt-0.5">تأمین‌کننده ممتاز — اولویت سفارش</div>
            </div>
            <div className="p-3 bg-teal-50/60 border border-teal-200/80 rounded-lg">
              <div className="font-bold text-teal-800">گرید B (۷۵ تا ۸۹)</div>
              <div className="text-teal-700 mt-0.5">قابل قبول — پایش عادی</div>
            </div>
            <div className="p-3 bg-amber-50/60 border border-amber-200/80 rounded-lg">
              <div className="font-bold text-amber-800">گرید C (۶۰ تا ۷۴)</div>
              <div className="text-amber-700 mt-0.5">مشروط — نیازمند برنامه بهبود</div>
            </div>
            <div className="p-3 bg-red-50/60 border border-red-200/80 rounded-lg">
              <div className="font-bold text-red-800">گرید D (زیر ۶۰)</div>
              <div className="text-red-700 mt-0.5">نامطلوب — SCAR و ممیزی حضوری</div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: SCAR */}
      {activeTab === 'scar' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {scars.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-sm text-slate-600">
                هنوز درخواست اقدام اصلاحی تأمین‌کننده (SCAR) ثبت نشده است.
              </p>
              {suppliers.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setScarSupplierId(suppliers[0].id);
                    setShowAddScar(true);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                >
                  ثبت اولین SCAR
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">کد SCAR</th>
                    <th className="py-3 px-3 font-semibold">تأمین‌کننده</th>
                    <th className="py-3 px-3 font-semibold">شرح عدم انطباق / قطعه</th>
                    <th className="py-3 px-3 font-semibold">تعداد</th>
                    <th className="py-3 px-3 font-semibold">سررسید</th>
                    <th className="py-3 px-3 font-semibold">وضعیت</th>
                    <th className="py-3 px-3 font-semibold">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scars.map((sc) => {
                    const sup = supplierById.get(sc.supplierId);
                    const confirming = confirmDeleteScarId === sc.id;
                    return (
                      <tr key={sc.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono font-bold text-teal-700 whitespace-nowrap">
                          {sc.code}
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-900 whitespace-nowrap">
                          {sup?.name || 'تأمین‌کننده حذف‌شده'}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-900">{sc.issueTitle}</div>
                          {(sc.partNumber || sc.lotNumber) && (
                            <div className="text-[11px] font-mono text-slate-400">
                              {sc.partNumber ? `قطعه: ${sc.partNumber}` : ''}
                              {sc.lotNumber ? ` · بچ: ${sc.lotNumber}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                          {sc.qtyAffected ?? '—'}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {sc.dueDate || '—'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <select
                            value={sc.status}
                            onChange={(e) =>
                              onUpdateScar(sc.id, { status: e.target.value as ScarStatus })
                            }
                            className="text-xs bg-white border border-slate-200 rounded-md px-2 py-1"
                          >
                            {SCAR_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {confirming ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteScar(sc.id);
                                  setConfirmDeleteScarId(null);
                                }}
                                className="px-2 py-0.5 bg-red-600 text-white rounded text-[11px] cursor-pointer"
                              >
                                حذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteScarId(null)}
                                className="text-slate-500 text-[11px] cursor-pointer"
                              >
                                لغو
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteScarId(sc.id)}
                              className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add Supplier Modal */}
      {showAddSupplier && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setShowAddSupplier(false)}
        >
          <form
            onSubmit={handleCreateSupplier}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">افزودن تأمین‌کننده جدید</h3>
              <button type="button" onClick={() => setShowAddSupplier(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">کد تأمین‌کننده</label>
                <input value={supCode} onChange={(e) => setSupCode(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-slate-600 mb-1">نام تأمین‌کننده *</label>
                <input required value={supName} onChange={(e) => setSupName(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">گروه کالا / قطعه</label>
                <input value={supCommodity} onChange={(e) => setSupCommodity(e.target.value)} placeholder="مثلاً ریخته‌گری / آبکاری" className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">سطح حساسیت</label>
                <select value={supCriticality} onChange={(e) => setSupCriticality(e.target.value as SupplierCriticality)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white">
                  <option value="بحرانی">بحرانی</option>
                  <option value="مهم">مهم</option>
                  <option value="عمومی">عمومی</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">گواهینامه کیفیت</label>
                <input value={supCert} onChange={(e) => setSupCert(e.target.value)} placeholder="IATF 16949 / ISO 9001" className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">وضعیت تایید</label>
                <select value={supStatus} onChange={(e) => setSupStatus(e.target.value as SupplierStatus)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white">
                  {SUPPLIER_STATUSES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">نماینده / مسئول کیفیت</label>
                <input value={supContact} onChange={(e) => setSupContact(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">تلفن یا ایمیل</label>
                <input value={supPhone} onChange={(e) => setSupPhone(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddSupplier(false)} className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">انصراف</button>
              <button type="submit" className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer">ثبت تأمین‌کننده</button>
            </div>
          </form>
        </div>
      )}

      {/* Add Evaluation Modal */}
      {evalSupplierId && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setEvalSupplierId(null)}
        >
          <form
            onSubmit={handleSaveEvaluation}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">ثبت کارت امتیاز دوره‌ای</h3>
                <p className="text-xs text-slate-500">{supplierById.get(evalSupplierId)?.name}</p>
              </div>
              <button type="button" onClick={() => setEvalSupplierId(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">دوره ارزیابی</label>
              <select value={evalPeriod} onChange={(e) => setEvalPeriod(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white">
                {PERSIAN_PERIOD_OPTIONS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">امتیاز کیفیت (۰–۱۰۰ · ۵۰٪)</label>
                <input type="number" min="0" max="100" value={evalQuality} onChange={(e) => setEvalQuality(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">PPM ورودی دوره</label>
                <input type="number" min="0" value={evalPpm} onChange={(e) => setEvalPpm(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">تحویل به‌موقع OTD (۰–۱۰۰ · ۳۰٪)</label>
                <input type="number" min="0" max="100" value={evalDelivery} onChange={(e) => setEvalDelivery(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">پاسخگویی و 8D (۰–۱۰۰ · ۲۰٪)</label>
                <input type="number" min="0" max="100" value={evalService} onChange={(e) => setEvalService(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">یادداشت ارزیاب</label>
              <textarea rows={2} value={evalNotes} onChange={(e) => setEvalNotes(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs flex items-center justify-between">
              <span className="text-slate-600">امتیاز کل محاسبه‌شده:</span>
              <span className="font-mono font-bold text-teal-700 tabular-nums">
                {((Number(evalQuality) || 0) * 0.5 + (Number(evalDelivery) || 0) * 0.3 + (Number(evalService) || 0) * 0.2).toFixed(1)} · گرید {computeGrade((Number(evalQuality) || 0) * 0.5 + (Number(evalDelivery) || 0) * 0.3 + (Number(evalService) || 0) * 0.2)}
              </span>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEvalSupplierId(null)} className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">انصراف</button>
              <button type="submit" className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer">ذخیره ارزیابی</button>
            </div>
          </form>
        </div>
      )}

      {/* Add SCAR Modal */}
      {showAddScar && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setShowAddScar(false)}
        >
          <form
            onSubmit={handleCreateScar}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">ثبت درخواست اقدام اصلاحی تأمین‌کننده (SCAR)</h3>
              <button type="button" onClick={() => setShowAddScar(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">تأمین‌کننده *</label>
              <select required value={scarSupplierId} onChange={(e) => setScarSupplierId(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white">
                <option value="">انتخاب تأمین‌کننده...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">موضوع عدم انطباق *</label>
              <input required value={scarTitle} onChange={(e) => setScarTitle(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">کد قطعه</label>
                <input value={scarPart} onChange={(e) => setScarPart(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">شماره بچ</label>
                <input value={scarLot} onChange={(e) => setScarLot(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">تعداد معیوب</label>
                <input type="number" value={scarQty} onChange={(e) => setScarQty(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">سررسید پاسخ 8D</label>
              <input type="date" value={scarDue} onChange={(e) => setScarDue(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">شرح عیب</label>
              <textarea rows={2} value={scarDesc} onChange={(e) => setScarDesc(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddScar(false)} className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">انصراف</button>
              <button type="submit" className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer">ثبت SCAR</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
