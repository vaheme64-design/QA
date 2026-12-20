import { useState } from 'react';
import { Send, Plus, CheckCircle2, RefreshCw } from 'lucide-react';
import type {
  ArchitectMessage,
  CustomModuleDef,
  QmsFormTemplate,
  QmsWorkspaceState,
} from '../types/qms';
import { generateId } from '../services/qmsStore';

interface ArchitectViewProps {
  workspace: QmsWorkspaceState;
  onSaveMessages: (messages: ArchitectMessage[]) => void;
  onApplyProposedForm: (msgId: string, form: QmsFormTemplate) => void;
  onApplyProposedModule: (msgId: string, mod: CustomModuleDef) => void;
}

const STARTER_PROMPTS = [
  'بر اساس مدارک فعلی، کدام روش‌های اجرایی ISO 9001 را هنوز کم دارم؟',
  'یک فرم دیجیتال بازرسی ورودی مواد اولیه (IQC) برایم طراحی کن.',
  'یک ماژول مدیریت نگهداری و تعمیرات پیشگیرانه (PM) بساز تا به منو اضافه شود.',
];

export function ArchitectView({
  workspace,
  onSaveMessages,
  onApplyProposedForm,
  onApplyProposedModule,
}: ArchitectViewProps) {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;

    setError(null);
    const userMsg: ArchitectMessage = {
      id: generateId('msg'),
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };
    const nextMessages = [...workspace.architectMessages, userMsg];
    onSaveMessages(nextMessages);
    setInput('');
    setIsSending(true);

    try {
      const res = await fetch('/api/qms/architect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextMessages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
          qmsContext: {
            documents: workspace.documents.slice(0, 40).map((d) => ({
              code: d.docCode,
              title: d.title,
              type: d.docType,
              dept: d.department,
              iso: d.isoClauses,
            })),
            forms: workspace.forms.map((f) => f.title),
            ncrCount: workspace.ncrRecords.length,
            auditCount: workspace.audits.length,
            customModules: workspace.customModules.map((m) => m.name),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'خطا در دریافت پاسخ');

      const assistantMsg: ArchitectMessage = {
        id: generateId('msg'),
        role: 'assistant',
        text: data.reply,
        createdAt: new Date().toISOString(),
        proposedActions: Array.isArray(data.proposedActions) ? data.proposedActions : undefined,
        proposedForm:
          data.hasProposedForm && data.proposedForm?.fields?.length > 0
            ? {
                code: data.proposedForm.code || 'FR-QA',
                title: data.proposedForm.title,
                description: data.proposedForm.description || '',
                department: data.proposedForm.department || 'تضمین کیفیت',
                isoClauses: data.proposedForm.isoClauses || [],
                fields: data.proposedForm.fields.map((f: {
                  key: string;
                  label: string;
                  type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checklist';
                  required?: boolean;
                  options?: string[];
                }) => ({
                  id: generateId('fld'),
                  key: f.key,
                  label: f.label,
                  type: f.type,
                  required: Boolean(f.required),
                  options: f.options,
                })),
              }
            : undefined,
        proposedModule:
          data.hasProposedModule && data.proposedModule?.fields?.length > 0
            ? {
                code: data.proposedModule.code || 'MOD',
                name: data.proposedModule.name,
                description: data.proposedModule.description || '',
                isoClause: data.proposedModule.isoClause || '8.1',
                statuses:
                  data.proposedModule.statuses?.length > 0
                    ? data.proposedModule.statuses
                    : ['فعال', 'در حال بررسی', 'بسته‌شده'],
                fields: data.proposedModule.fields.map((f: {
                  key: string;
                  label: string;
                  type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checklist';
                  required?: boolean;
                  options?: string[];
                }) => ({
                  id: generateId('mf'),
                  key: f.key,
                  label: f.label,
                  type: f.type,
                  required: Boolean(f.required),
                  options: f.options,
                })),
              }
            : undefined,
      };

      onSaveMessages([...nextMessages, assistantMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارتباط با سرویس');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl flex flex-col h-[calc(100vh-12rem)] min-h-[520px] overflow-hidden">
      <div className="p-5 border-b border-slate-200">
        <h2 className="text-base font-bold text-slate-900">معمار هوشمند توسعه سیستم کیفیت</h2>
        <p className="text-xs text-slate-500 mt-1">
          بر اساس {workspace.documents.length} مدرک و {workspace.forms.length} فرم موجود، می‌توانید مشاوره ISO بگیرید یا فرم و ماژول جدید بسازید.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {workspace.architectMessages.length === 0 && (
          <div className="space-y-3 max-w-2xl">
            <p className="text-sm text-slate-600 leading-7">
              می‌توانید یکی از درخواست‌های زیر را انتخاب کنید یا نیاز خود را برای توسعه سامانه بنویسید:
            </p>
            <div className="space-y-2">
              {STARTER_PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => sendMessage(p)}
                  className="block w-full text-right px-4 py-2.5 text-xs font-medium text-slate-800 bg-slate-50 hover:bg-teal-50 hover:text-teal-900 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}

        {workspace.architectMessages.map((msg) => (
          <div
            key={msg.id}
            className={`max-w-3xl ${msg.role === 'user' ? 'mr-auto' : 'ml-auto'}`}
          >
            <div
              className={`rounded-xl px-4 py-3 text-sm leading-7 whitespace-pre-line ${
                msg.role === 'user'
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-50 border border-slate-200 text-slate-900'
              }`}
            >
              {msg.text}
            </div>

            {msg.proposedActions && msg.proposedActions.length > 0 && (
              <ul className="mt-2.5 pr-5 list-disc text-xs text-slate-600 space-y-1">
                {msg.proposedActions.map((act, i) => (
                  <li key={i}>{act}</li>
                ))}
              </ul>
            )}

            {msg.proposedForm && (
              <div className="mt-3 p-4 rounded-xl border border-teal-200 bg-teal-50/50 space-y-2">
                <div className="text-xs font-mono text-teal-800">
                  فرم پیشنهادی · {msg.proposedForm.code}
                </div>
                <div className="text-sm font-bold text-slate-900">{msg.proposedForm.title}</div>
                <div className="text-xs text-slate-600">
                  {msg.proposedForm.fields.map((f) => f.label).join(' · ')}
                </div>
                <div className="pt-1">
                  {msg.appliedForm ? (
                    <span className="text-xs text-emerald-700 font-semibold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      به بخش فرم‌ها اضافه شد
                    </span>
                  ) : (
                    <button
                      onClick={() =>
                        onApplyProposedForm(msg.id, {
                          ...msg.proposedForm!,
                          id: generateId('frm'),
                          createdAt: new Date().toISOString(),
                        })
                      }
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      افزودن فرم به سامانه
                    </button>
                  )}
                </div>
              </div>
            )}

            {msg.proposedModule && (
              <div className="mt-3 p-4 rounded-xl border border-teal-200 bg-teal-50/50 space-y-2">
                <div className="text-xs font-mono text-teal-800">
                  ماژول پیشنهادی · {msg.proposedModule.code} · ISO {msg.proposedModule.isoClause}
                </div>
                <div className="text-sm font-bold text-slate-900">{msg.proposedModule.name}</div>
                <div className="text-xs text-slate-600">{msg.proposedModule.description}</div>
                <div className="pt-1">
                  {msg.appliedModule ? (
                    <span className="text-xs text-emerald-700 font-semibold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      به منوی سامانه اضافه شد
                    </span>
                  ) : (
                    <button
                      onClick={() =>
                        onApplyProposedModule(msg.id, {
                          ...msg.proposedModule!,
                          id: generateId('mod'),
                          records: [],
                          createdAt: new Date().toISOString(),
                        })
                      }
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      افزودن ماژول به سامانه
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}

        {isSending && (
          <div className="text-xs text-slate-500 flex items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            در حال بررسی مدارک و تدوین پیشنهاد...
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-xs">
            {error}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="p-4 border-t border-slate-200 bg-slate-50 flex items-center gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="بپرسید یا فرم و ماژول جدیدی را برای توسعه سیستم توضیح دهید..."
          className="flex-1 px-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/30"
        />
        <button
          type="submit"
          disabled={isSending || !input.trim()}
          className="px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          <Send className="w-4 h-4" />
          ارسال
        </button>
      </form>
    </div>
  );
}
