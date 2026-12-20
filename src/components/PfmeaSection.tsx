import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Edit3, Plus, Trash2, X } from 'lucide-react';
import type { ActionPriority, PfmeaItem, QmsProcess } from '../types/qms';
import { exportRowsToCsv, generateId } from '../services/qmsStore';

export function computeActionPriority(s: number, o: number, d: number): ActionPriority {
  const rpn = s * o * d;
  if (
    (s >= 9 && o >= 4) ||
    (s >= 7 && o >= 6) ||
    (s >= 9 && d >= 5) ||
    (s >= 5 && o >= 8) ||
    rpn >= 150
  ) {
    return 'H';
  }
  if ((s >= 7 && o >= 2) || (s >= 5 && o >= 4 && d >= 5) || rpn >= 80) {
    return 'M';
  }
  return 'L';
}

export function getApDisplay(ap: ActionPriority): { label: string; className: string; dotClass: string } {
  if (ap === 'H') {
    return {
      label: 'اولویت بالا (H)',
      className: 'text-red-700 font-bold',
      dotClass: 'bg-red-600',
    };
  }
  if (ap === 'M') {
    return {
      label: 'اولویت متوسط (M)',
      className: 'text-amber-700 font-semibold',
      dotClass: 'bg-amber-500',
    };
  }
  return {
    label: 'اولویت پایین (L)',
    className: 'text-emerald-700 font-medium',
    dotClass: 'bg-emerald-600',
  };
}

interface PfmeaSectionProps {
  process: QmsProcess;
  onUpdatePfmea: (items: PfmeaItem[]) => void;
}

export function PfmeaSection({ process, onUpdatePfmea }: PfmeaSectionProps) {
  const items = process.pfmea || [];
  const stepOptions = process.sipoc?.steps || [];

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [processStep, setProcessStep] = useState('');
  const [failureMode, setFailureMode] = useState('');
  const [failureEffect, setFailureEffect] = useState('');
  const [potentialCause, setPotentialCause] = useState('');
  const [currentPrevention, setCurrentPrevention] = useState('');
  const [currentDetection, setCurrentDetection] = useState('');
  const [severity, setSeverity] = useState('7');
  const [occurrence, setOccurrence] = useState('4');
  const [detection, setDetection] = useState('4');
  const [recommendedAction, setRecommendedAction] = useState('');
  const [owner, setOwner] = useState(process.owner);
  const [dueDate, setDueDate] = useState('');
  const [status, setStatus] = useState<PfmeaItem['status']>('باز');
  const [newSeverity, setNewSeverity] = useState('');
  const [newOccurrence, setNewOccurrence] = useState('');
  const [newDetection, setNewDetection] = useState('');

  const clamp10 = (v: string, fallback = 1) => {
    const n = Number(v);
    if (Number.isNaN(n)) return fallback;
    return Math.min(10, Math.max(1, Math.round(n)));
  };

  const previewS = clamp10(severity, 7);
  const previewO = clamp10(occurrence, 4);
  const previewD = clamp10(detection, 4);
  const previewRpn = previewS * previewO * previewD;
  const previewAp = computeActionPriority(previewS, previewO, previewD);

  const summary = useMemo(() => {
    let high = 0;
    let medium = 0;
    let low = 0;
    let maxRpn = 0;
    for (const item of items) {
      if (item.actionPriority === 'H') high += 1;
      else if (item.actionPriority === 'M') medium += 1;
      else low += 1;
      if (item.rpn > maxRpn) maxRpn = item.rpn;
    }
    return { total: items.length, high, medium, low, maxRpn };
  }, [items]);

  const chartData = useMemo(
    () =>
      items.map((item, idx) => ({
        name: `#${idx + 1}`,
        mode: item.failureMode,
        rpn: item.rpn,
        newRpn: item.newRpn ?? null,
      })),
    [items],
  );

  const openAdd = () => {
    setEditingId(null);
    setProcessStep(stepOptions[0]?.title || '');
    setFailureMode('');
    setFailureEffect('');
    setPotentialCause('');
    setCurrentPrevention('');
    setCurrentDetection('');
    setSeverity('7');
    setOccurrence('4');
    setDetection('4');
    setRecommendedAction('');
    setOwner(process.owner);
    setDueDate('');
    setStatus('باز');
    setNewSeverity('');
    setNewOccurrence('');
    setNewDetection('');
    setShowModal(true);
  };

  const openEdit = (item: PfmeaItem) => {
    setEditingId(item.id);
    setProcessStep(item.processStep);
    setFailureMode(item.failureMode);
    setFailureEffect(item.failureEffect);
    setPotentialCause(item.potentialCause);
    setCurrentPrevention(item.currentPrevention);
    setCurrentDetection(item.currentDetection);
    setSeverity(String(item.severity));
    setOccurrence(String(item.occurrence));
    setDetection(String(item.detection));
    setRecommendedAction(item.recommendedAction);
    setOwner(item.owner);
    setDueDate(item.dueDate);
    setStatus(item.status);
    setNewSeverity(item.newSeverity !== undefined ? String(item.newSeverity) : '');
    setNewOccurrence(item.newOccurrence !== undefined ? String(item.newOccurrence) : '');
    setNewDetection(item.newDetection !== undefined ? String(item.newDetection) : '');
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!failureMode.trim()) return;
    const s = clamp10(severity, 5);
    const o = clamp10(occurrence, 3);
    const d = clamp10(detection, 3);
    const rpn = s * o * d;
    const actionPriority = computeActionPriority(s, o, d);

    const hasResidual =
      newSeverity.trim() !== '' &&
      newOccurrence.trim() !== '' &&
      newDetection.trim() !== '';
    const nS = hasResidual ? clamp10(newSeverity) : undefined;
    const nO = hasResidual ? clamp10(newOccurrence) : undefined;
    const nD = hasResidual ? clamp10(newDetection) : undefined;
    const newRpn =
      nS !== undefined && nO !== undefined && nD !== undefined ? nS * nO * nD : undefined;

    const record: PfmeaItem = {
      id: editingId || generateId('fmea'),
      processStep: processStep.trim() || 'کل فرآیند',
      failureMode: failureMode.trim(),
      failureEffect: failureEffect.trim(),
      potentialCause: potentialCause.trim(),
      currentPrevention: currentPrevention.trim(),
      currentDetection: currentDetection.trim(),
      severity: s,
      occurrence: o,
      detection: d,
      rpn,
      actionPriority,
      recommendedAction: recommendedAction.trim(),
      owner: owner.trim() || process.owner,
      dueDate,
      status,
      newSeverity: nS,
      newOccurrence: nO,
      newDetection: nD,
      newRpn,
    };

    if (editingId) {
      onUpdatePfmea(items.map((it) => (it.id === editingId ? record : it)));
    } else {
      onUpdatePfmea([...items, record]);
    }
    setShowModal(false);
  };

  const handleExport = () => {
    exportRowsToCsv(
      `PFMEA-${process.code}.csv`,
      [
        'گام فرآیند',
        'حالت خرابی',
        'اثر خرابی',
        'علت بالقوه',
        'کنترل پیشگیری',
        'کنترل کشف',
        'S',
        'O',
        'D',
        'RPN',
        'AP',
        'اقدام توصیه‌شده',
        'مسئول',
        'سررسید',
        'وضعیت',
        'RPN پس از اقدام',
      ],
      items.map((i) => [
        i.processStep,
        i.failureMode,
        i.failureEffect,
        i.potentialCause,
        i.currentPrevention,
        i.currentDetection,
        String(i.severity),
        String(i.occurrence),
        String(i.detection),
        String(i.rpn),
        i.actionPriority,
        i.recommendedAction,
        i.owner,
        i.dueDate,
        i.status,
        i.newRpn !== undefined ? String(i.newRpn) : '',
      ]),
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900">
            ارزیابی ریسک فرآیند و PFMEA (IATF 16949 / AIAG-VDA)
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            تحلیل حالات بالقوه خرابی، محاسبه خودکار RPN و اولویت اقدام (AP: H / M / L) و پیگیری ریسک باقیمانده
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {items.length > 0 && (
            <button
              type="button"
              onClick={handleExport}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          )}
          <button
            type="button"
            onClick={openAdd}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            افزودن ریسک / PFMEA
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
          <div className="text-[11px] text-slate-500">کل حالات خرابی</div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
            {summary.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
          <div className="text-[11px] text-red-700 font-medium">اولویت بالا (H)</div>
          <div className="text-lg font-bold font-mono tabular-nums text-red-700 mt-0.5">
            {summary.high}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
          <div className="text-[11px] text-amber-700 font-medium">اولویت متوسط (M)</div>
          <div className="text-lg font-bold font-mono tabular-nums text-amber-700 mt-0.5">
            {summary.medium}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
          <div className="text-[11px] text-slate-500">بالاترین RPN</div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
            {summary.maxRpn || '—'}
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center space-y-2.5">
          <p className="text-xs font-medium text-slate-700">
            هنوز ردیفی در جدول PFMEA فرآیند «{process.code}» ثبت نشده است.
          </p>
          <p className="text-[11px] text-slate-500">
            با ثبت حالات بالقوه خرابی در هر گام اجرایی، RPN و اولویت اقدام (AP) به‌صورت خودکار محاسبه می‌شود.
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
          >
            ثبت اولین مورد PFMEA
          </button>
        </div>
      ) : (
        <>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">گام / حالت خرابی</th>
                    <th className="py-2.5 px-2 font-semibold text-center">S</th>
                    <th className="py-2.5 px-2 font-semibold text-center">O</th>
                    <th className="py-2.5 px-2 font-semibold text-center">D</th>
                    <th className="py-2.5 px-2.5 font-semibold text-center">RPN</th>
                    <th className="py-2.5 px-2.5 font-semibold">اولویت (AP)</th>
                    <th className="py-2.5 px-3 font-semibold">اقدام توصیه‌شده</th>
                    <th className="py-2.5 px-2.5 font-semibold text-center">RPN جدید</th>
                    <th className="py-2.5 px-2.5 font-semibold">وضعیت</th>
                    <th className="py-2.5 px-2.5 font-semibold">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => {
                    const apUi = getApDisplay(item.actionPriority);
                    const confirming = confirmDeleteId === item.id;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 min-w-[200px]">
                          <div className="font-semibold text-slate-900">
                            {item.failureMode}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            گام: {item.processStep}
                            {item.potentialCause ? ` · علت: ${item.potentialCause}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-700">
                          {item.severity}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-700">
                          {item.occurrence}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-700">
                          {item.detection}
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-mono tabular-nums font-bold text-slate-900">
                          {item.rpn}
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 ${apUi.className}`}>
                            <span className={`w-2 h-2 rounded-full ${apUi.dotClass}`} />
                            {apUi.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-[180px] truncate">
                          {item.recommendedAction || '—'}
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-emerald-700 font-semibold">
                          {item.newRpn !== undefined ? item.newRpn : '—'}
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap text-slate-700">
                          {item.status}
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
                              title="ویرایش"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {confirming ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUpdatePfmea(items.filter((x) => x.id !== item.id));
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-1.5 py-0.5 text-[10px] bg-red-600 text-white rounded cursor-pointer"
                                >
                                  حذف
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-[10px] text-slate-500 cursor-pointer"
                                >
                                  لغو
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                                title="حذف"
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
          </div>

          {/* RPN Comparison Chart */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <div className="text-xs font-bold text-slate-900">
              مقایسه عدد اولویت ریسک (RPN) قبل و پس از اقدام اصلاحی
            </div>
            <div className="h-[220px]" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} />
                  <YAxis tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Legend
                    wrapperStyle={{ fontSize: '11px' }}
                    formatter={(val) => (val === 'rpn' ? 'RPN اولیه' : 'RPN باقیمانده')}
                  />
                  <ReferenceLine
                    y={100}
                    stroke="#DC2626"
                    strokeDasharray="4 4"
                    label={{ value: 'آستانه اقدام (100)', position: 'insideTopRight', fill: '#B91C1C', fontSize: 10 }}
                  />
                  <Bar dataKey="rpn" fill="#334155" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="newRpn" fill="#0F766E" radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      {/* Add / Edit PFMEA Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setShowModal(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'ویرایش ردیف PFMEA' : `افزودن ریسک / PFMEA به ${process.code}`}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  گام فرآیند (SIPOC)
                </label>
                <input
                  list={`steps-${process.id}`}
                  value={processStep}
                  onChange={(e) => setProcessStep(e.target.value)}
                  placeholder="مثال: ماشین‌کاری یا راه‌اندازی خط"
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                />
                <datalist id={`steps-${process.id}`}>
                  {stepOptions.map((st) => (
                    <option key={st.id} value={st.title} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  حالت بالقوه خرابی *
                </label>
                <input
                  required
                  value={failureMode}
                  onChange={(e) => setFailureMode(e.target.value)}
                  placeholder="مثال: خارج از تلورانس بودن قطر"
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">اثر خرابی</label>
                <input
                  value={failureEffect}
                  onChange={(e) => setFailureEffect(e.target.value)}
                  placeholder="مثال: عدم مونتاژ یا برگشت مشتری"
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">علت بالقوه</label>
                <input
                  value={potentialCause}
                  onChange={(e) => setPotentialCause(e.target.value)}
                  placeholder="مثال: سایش ابزار یا خطای تنظیم"
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  کنترل‌های پیشگیری فعلی
                </label>
                <input
                  value={currentPrevention}
                  onChange={(e) => setCurrentPrevention(e.target.value)}
                  placeholder="مثال: چک‌لیست تعویض ابزار دوره‌ای"
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  کنترل‌های کشف فعلی
                </label>
                <input
                  value={currentDetection}
                  onChange={(e) => setCurrentDetection(e.target.value)}
                  placeholder="مثال: بازرسی ابعادی با میکرومتر هر ۲ ساعت"
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            {/* S, O, D scoring */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 mb-1">شدت (S: ۱–۱۰)</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value)}
                    className="w-full font-mono text-xs bg-white border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">وقوع (O: ۱–۱۰)</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={occurrence}
                    onChange={(e) => setOccurrence(e.target.value)}
                    className="w-full font-mono text-xs bg-white border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">کشف (D: ۱–۱۰)</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={detection}
                    onChange={(e) => setDetection(e.target.value)}
                    className="w-full font-mono text-xs bg-white border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200">
                <span className="font-mono font-bold text-slate-900">
                  RPN اولیه = {previewRpn}
                </span>
                <span className={getApDisplay(previewAp).className}>
                  {getApDisplay(previewAp).label}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-600 mb-1">
                اقدام توصیه‌شده (Poka-Yoke / کاهش ریسک)
              </label>
              <textarea
                rows={2}
                value={recommendedAction}
                onChange={(e) => setRecommendedAction(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">مسئول اقدام</label>
                <input
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">سررسید</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">وضعیت اقدام</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as PfmeaItem['status'])}
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white"
                >
                  <option value="باز">باز</option>
                  <option value="در حال اقدام">در حال اقدام</option>
                  <option value="تکمیل‌شده">تکمیل‌شده</option>
                </select>
              </div>
            </div>

            {/* Optional Post-Action Residual Risk */}
            <div className="border-t border-slate-200 pt-3 space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                ارزیابی ریسک باقیمانده پس از اجرا (اختیاری)
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  type="number"
                  min="1"
                  max="10"
                  placeholder="S جدید"
                  value={newSeverity}
                  onChange={(e) => setNewSeverity(e.target.value)}
                  className="font-mono text-xs border border-slate-200 bg-slate-50 rounded-lg px-3 py-1.5"
                />
                <input
                  type="number"
                  min="1"
                  max="10"
                  placeholder="O جدید"
                  value={newOccurrence}
                  onChange={(e) => setNewOccurrence(e.target.value)}
                  className="font-mono text-xs border border-slate-200 bg-slate-50 rounded-lg px-3 py-1.5"
                />
                <input
                  type="number"
                  min="1"
                  max="10"
                  placeholder="D جدید"
                  value={newDetection}
                  onChange={(e) => setNewDetection(e.target.value)}
                  className="font-mono text-xs border border-slate-200 bg-slate-50 rounded-lg px-3 py-1.5"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                {editingId ? 'ذخیره تغییرات' : 'ثبت مورد PFMEA'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
