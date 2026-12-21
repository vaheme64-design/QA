import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-helium';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

interface ExtractedDriveContent {
  kind: 'text' | 'document' | 'image' | 'metadata_only';
  text?: string;
  mimeType?: string;
  base64?: string;
  method: string;
}

const MAX_TEXT_CHARS = 24000;
const MAX_BINARY_BYTES = 8 * 1024 * 1024; // 8 MB safety limit

async function fetchDriveFileContent(
  fileId: string,
  mimeType: string,
  fileName: string,
  accessToken: string,
): Promise<ExtractedDriveContent> {
  const authHeaders = { Authorization: `Bearer ${accessToken}` };

  // Google Workspace native files
  if (mimeType === 'application/vnd.google-apps.document') {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=text%2Fplain`,
      { headers: authHeaders },
    );
    if (res.status === 401) throw Object.assign(new Error('Google Drive authorization expired'), { status: 401 });
    if (!res.ok) throw new Error(`Drive export failed (${res.status})`);
    const text = (await res.text()).slice(0, MAX_TEXT_CHARS);
    return { kind: 'text', text, method: 'Google Docs text export' };
  }

  if (mimeType === 'application/vnd.google-apps.spreadsheet') {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=text%2Fcsv`,
      { headers: authHeaders },
    );
    if (res.status === 401) throw Object.assign(new Error('Google Drive authorization expired'), { status: 401 });
    if (!res.ok) throw new Error(`Drive export failed (${res.status})`);
    const text = (await res.text()).slice(0, MAX_TEXT_CHARS);
    return { kind: 'text', text, method: 'Google Sheets CSV export' };
  }

  if (mimeType === 'application/vnd.google-apps.presentation') {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=text%2Fplain`,
      { headers: authHeaders },
    );
    if (res.status === 401) throw Object.assign(new Error('Google Drive authorization expired'), { status: 401 });
    if (!res.ok) throw new Error(`Drive export failed (${res.status})`);
    const text = (await res.text()).slice(0, MAX_TEXT_CHARS);
    return { kind: 'text', text, method: 'Google Slides text export' };
  }

  if (mimeType === 'application/vnd.google-apps.form') {
    return {
      kind: 'metadata_only',
      method: 'Google Form metadata only',
    };
  }

  // Binary / uploaded files
  const lowerName = fileName.toLowerCase();
  const isTextLike =
    mimeType.startsWith('text/') ||
    mimeType === 'application/json' ||
    lowerName.endsWith('.csv') ||
    lowerName.endsWith('.md') ||
    lowerName.endsWith('.txt');
  const isDocx =
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    lowerName.endsWith('.docx');
  const isExcel =
    mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mimeType === 'application/vnd.ms-excel' ||
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.xls');
  const isPdf = mimeType === 'application/pdf' || lowerName.endsWith('.pdf');
  const isImage =
    mimeType === 'image/png' ||
    mimeType === 'image/jpeg' ||
    mimeType === 'image/webp';

  if (!isTextLike && !isDocx && !isExcel && !isPdf && !isImage) {
    return { kind: 'metadata_only', method: 'Filename and folder metadata' };
  }

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers: authHeaders },
  );
  if (res.status === 401) throw Object.assign(new Error('Google Drive authorization expired'), { status: 401 });
  if (!res.ok) throw new Error(`Drive download failed (${res.status})`);

  const arrayBuffer = await res.arrayBuffer();
  if (arrayBuffer.byteLength > MAX_BINARY_BYTES) {
    return { kind: 'metadata_only', method: 'File exceeds inline analysis size limit' };
  }
  const buffer = Buffer.from(arrayBuffer);

  if (isTextLike) {
    return {
      kind: 'text',
      text: buffer.toString('utf8').slice(0, MAX_TEXT_CHARS),
      method: 'Plain text read',
    };
  }

  if (isDocx) {
    const result = await mammoth.extractRawText({ buffer });
    return {
      kind: 'text',
      text: (result.value || '').slice(0, MAX_TEXT_CHARS),
      method: 'Word DOCX text extraction',
    };
  }

  if (isExcel) {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const parts: string[] = [];
    for (const sheetName of workbook.SheetNames.slice(0, 5)) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;
      const csv = XLSX.utils.sheet_to_csv(sheet);
      if (csv.trim()) {
        parts.push(`--- شیت: ${sheetName} ---\n${csv.slice(0, 6000)}`);
      }
    }
    return {
      kind: 'text',
      text: parts.join('\n\n').slice(0, MAX_TEXT_CHARS),
      method: 'Excel sheet extraction',
    };
  }

  if (isPdf) {
    return {
      kind: 'document',
      mimeType: 'application/pdf',
      base64: buffer.toString('base64'),
      method: 'PDF multimodal analysis',
    };
  }

  if (isImage) {
    return {
      kind: 'image',
      mimeType,
      base64: buffer.toString('base64'),
      method: 'Image multimodal analysis',
    };
  }

  return { kind: 'metadata_only', method: 'Metadata only' };
}

function handleGeminiError(res: Response, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  if (status === 401) {
    return res.status(401).json({ error: 'اعتبار دسترسی گوگل درایو منقضی شده است. لطفاً دوباره وارد شوید.' });
  }
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
    return res.status(403).json({
      error: 'کلید API سرویس هوش مصنوعی معتبر نیست یا دسترسی ندارد. لطفاً تنظیمات Secrets را بررسی کنید.',
    });
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return res.status(429).json({
      error: 'سقف مصرف موقت سرویس هوش مصنوعی پر شده است. لطفاً چند لحظه بعد دوباره تلاش کنید.',
    });
  }
  console.error('Server API error:', message);
  return res.status(500).json({ error: `خطا در پردازش: ${message}` });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Fast batch classification of up to 20 Drive files from their real names & folder paths (1 Gemini call per batch)
  app.post('/api/qms/catalog-batch', async (req: Request, res: Response) => {
    try {
      const files = Array.isArray(req.body?.files) ? req.body.files.slice(0, 20) : [];
      if (files.length === 0) {
        return res.status(400).json({ error: 'فهرست فایل‌ها خالی است.' });
      }

      const compact = files.map((f: { id: string; name: string; mimeType: string; folderPath?: string }) => ({
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        folderPath: f.folderPath || '',
      }));

      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        generation_config: { thinking_level: 'minimal' },
        system_instruction: `شما سرممیز ISO 9001:2015 هستید. فهرست واقعی فایل‌های یک پوشه تضمین کیفیت را می‌گیرید.
برای هر فایل (با حفظ دقیق همان id)، بر اساس نام فایل و مسیر پوشه آن، یک ردیف فارسی دقیق بسازید:
- docCode: اگر در نام فایل کدی مثل FR-028-1 یا QP-01 وجود دارد عیناً بنویسید؛ در غیر این صورت کد مناسب پیشنهاد دهید.
- title: عنوان کوتاه و خوانای فارسی مدرک.
- docType: یکی از POLICY | MANUAL | SOP | WI | FORM | RECORD | STANDARD | OTHER.
- department: واحد مرتبط (تضمین کیفیت، کنترل کیفیت، تولید، خرید، انبار، مدیریت، فنی مهندسی...).
- revision: بازنگری اگر در نام فایل هست (مثلاً Rev01 -> 01) وگرنه 00.
- isoClauses: حداکثر ۳ بند مرتبط ISO 9001:2015 مثل ["7.5", "8.7"].
- owner: نقش پیشنهادی مسئول.
- summary: یک جمله کوتاه فارسی با ذکر اینکه «طبقه‌بندی اولیه بر اساس نام فایل و مسیر پوشه انجام شده است».
- isFormTemplate: اگر نام فایل نشان‌دهنده فرم/چک‌لیست/گزارش خام است true بگذارید.`,
        input: JSON.stringify(compact),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                docCode: { type: 'string' },
                title: { type: 'string' },
                docType: {
                  type: 'string',
                  enum: ['POLICY', 'MANUAL', 'SOP', 'WI', 'FORM', 'RECORD', 'STANDARD', 'OTHER'],
                },
                department: { type: 'string' },
                revision: { type: 'string' },
                isoClauses: { type: 'array', items: { type: 'string' } },
                owner: { type: 'string' },
                summary: { type: 'string' },
                isFormTemplate: { type: 'boolean' },
              },
              required: [
                'id',
                'docCode',
                'title',
                'docType',
                'department',
                'revision',
                'isoClauses',
                'owner',
                'summary',
                'isFormTemplate',
              ],
            },
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: 'پاسخی از سرویس هوش مصنوعی دریافت نشد.' });
      }
      const items = JSON.parse(raw);
      return res.json({ items: Array.isArray(items) ? items : [] });
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // Analyze a single Google Drive file with Gemini
  app.post('/api/qms/analyze-document', async (req: Request, res: Response) => {
    try {
      const accessToken = getBearerToken(req);
      if (!accessToken) {
        return res.status(401).json({ error: 'توکن دسترسی گوگل درایو ارسال نشده است.' });
      }

      const file = req.body?.file as {
        id?: string;
        name?: string;
        mimeType?: string;
        folderPath?: string;
      };

      if (!file?.id || !file?.name || !file?.mimeType) {
        return res.status(400).json({ error: 'مشخصات فایل ناقص است.' });
      }

      let extracted: ExtractedDriveContent;
      try {
        extracted = await fetchDriveFileContent(file.id, file.mimeType, file.name, accessToken);
      } catch (driveErr) {
        const status = (driveErr as { status?: number })?.status;
        if (status === 401) {
          return res.status(401).json({ error: 'اعتبار دسترسی گوگل درایو منقضی شده است.' });
        }
        extracted = {
          kind: 'metadata_only',
          method: `Fallback metadata (${driveErr instanceof Error ? driveErr.message : 'unreadable'})`,
        };
      }

      const metaPrompt = [
        `نام فایل: ${file.name}`,
        `مسیر پوشه: ${file.folderPath || '/'}`,
        `نوع MIME: ${file.mimeType}`,
        `روش استخراج: ${extracted.method}`,
      ].join('\n');

      const systemInstruction = `شما یک ممیز ارشد و معمار سیستم‌های مدیریت کیفیت (ISO 9001:2015) هستید.
وظیفه شما تحلیل دقیق مدرک ارائه شده (به فارسی یا انگلیسی) و استخراج ساختار استاندارد آن به زبان فارسی روان و تخصصی است.
قوانین مهم:
1. اگر محتوای مدرک شامل یک فرم، چک‌لیست، گزارش بازرسی، جدول ثبت داده یا کاربرگ است، حتماً isFormTemplate را true کنید و فیلدهای واقعی آن فرم را در suggestedForm.fields با key انگلیسی کوتاه و label فارسی استخراج کنید (حداکثر 14 فیلد کلیدی).
2. کد مدرک (docCode) را اگر در متن یا نام فایل هست عیناً استخراج کنید؛ در غیر این صورت یک کد استاندارد (مثل QP-QA-01 یا FR-QC-01) پیشنهاد دهید.
3. بندهای مرتبط با ISO 9001:2015 را به صورت دقیق (مثلاً ["4.4", "7.5", "8.7"]) مشخص کنید.
4. اگر مدرک نامرتبط با متن یا بدون محتوای کامل است، بر اساس نام فایل و پوشه تحلیل محتاطانه و شفاف انجام دهید و در summary به این موضوع اشاره کنید.`;

      const userInputBlocks: Array<Record<string, unknown>> = [];

      if (extracted.kind === 'document' && extracted.base64) {
        userInputBlocks.push({
          type: 'document',
          mime_type: extracted.mimeType || 'application/pdf',
          data: extracted.base64,
        });
        userInputBlocks.push({
          type: 'text',
          text: `${metaPrompt}\n\nلطفاً این مدرک PDF تضمین کیفیت را تحلیل کرده و خروجی ساختاریافته JSON ارائه دهید.`,
        });
      } else if (extracted.kind === 'image' && extracted.base64) {
        userInputBlocks.push({
          type: 'image',
          mime_type: extracted.mimeType || 'image/png',
          data: extracted.base64,
        });
        userInputBlocks.push({
          type: 'text',
          text: `${metaPrompt}\n\nلطفاً این تصویر مدرک/فرم تضمین کیفیت را تحلیل کرده و خروجی ساختاریافته JSON ارائه دهید.`,
        });
      } else if (extracted.kind === 'text' && extracted.text) {
        userInputBlocks.push({
          type: 'text',
          text: `${metaPrompt}\n\n--- محتوای استخراج‌شده مدرک ---\n${extracted.text}\n\nلطفاً این مدرک را تحلیل کرده و خروجی ساختاریافته JSON ارائه دهید.`,
        });
      } else {
        userInputBlocks.push({
          type: 'text',
          text: `${metaPrompt}\n\nتوجه: متن داخلی این فایل در دسترس نیست. فقط بر اساس نام فایل و مسیر پوشه آن، نوع مدرک، بند ISO مرتبط و ساختار احتمالی آن را با ذکر اینکه «بر اساس نام فایل طبقه‌بندی شده است» برگردانید.`,
        });
      }

      const createWithRetry = async () => {
        let lastErr: unknown;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            return await ai.interactions.create({
              model: GEMINI_MODEL,
              system_instruction: systemInstruction,
              input: userInputBlocks as never,
              store: false,
              generation_config: { thinking_level: 'low' },
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: {
                  type: 'object',
                  properties: {
                    docCode: { type: 'string' },
                    title: { type: 'string' },
                    docType: {
                      type: 'string',
                      enum: ['POLICY', 'MANUAL', 'SOP', 'WI', 'FORM', 'RECORD', 'STANDARD', 'OTHER'],
                    },
                    department: { type: 'string' },
                    revision: { type: 'string' },
                    isoClauses: { type: 'array', items: { type: 'string' } },
                    owner: { type: 'string' },
                    summary: { type: 'string' },
                    keyRequirements: { type: 'array', items: { type: 'string' } },
                    isFormTemplate: { type: 'boolean' },
                    suggestedForm: {
                      type: 'object',
                      properties: {
                        title: { type: 'string' },
                        description: { type: 'string' },
                        fields: {
                          type: 'array',
                          items: {
                            type: 'object',
                            properties: {
                              key: { type: 'string' },
                              label: { type: 'string' },
                              type: {
                                type: 'string',
                                enum: ['text', 'textarea', 'number', 'date', 'select', 'checklist'],
                              },
                              required: { type: 'boolean' },
                              options: { type: 'array', items: { type: 'string' } },
                            },
                            required: ['key', 'label', 'type', 'required'],
                          },
                        },
                      },
                      required: ['title', 'description', 'fields'],
                    },
                  },
                  required: [
                    'docCode',
                    'title',
                    'docType',
                    'department',
                    'revision',
                    'isoClauses',
                    'owner',
                    'summary',
                    'keyRequirements',
                    'isFormTemplate',
                  ],
                },
              },
            });
          } catch (err) {
            lastErr = err;
            const msg = err instanceof Error ? err.message : String(err);
            const transient = msg.includes('429') || msg.includes('503') || msg.includes('500') || msg.includes('UNAVAILABLE');
            if (!transient || attempt === 1) throw err;
            await new Promise((r) => setTimeout(r, 1200));
          }
        }
        throw lastErr;
      };

      const interaction = await createWithRetry();

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        return res.status(502).json({ error: 'پاسخی از سرویس هوش مصنوعی دریافت نشد.' });
      }

      const analysis = JSON.parse(rawJson);
      return res.json({
        analysis,
        extractionMethod: extracted.method,
        extractedChars: extracted.text?.length || 0,
      });
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // Gap analysis against ISO 9001:2015 based on real scanned documents
  app.post('/api/qms/gap-analysis', async (req: Request, res: Response) => {
    try {
      const documents = Array.isArray(req.body?.documents) ? req.body.documents : [];
      const forms = Array.isArray(req.body?.forms) ? req.body.forms : [];
      const customModules = Array.isArray(req.body?.customModules) ? req.body.customModules : [];

      const compactDocs = documents.slice(0, 80).map((d: Record<string, unknown>) => ({
        code: d.docCode,
        title: d.title,
        type: d.docType,
        dept: d.department,
        iso: d.isoClauses,
        summary: d.summary,
      }));

      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        generation_config: { thinking_level: 'medium' },
        system_instruction: `شما سرممیز ISO 9001:2015 هستید. فقط بر اساس مدارک، فرم‌ها و ماژول‌های واقعی زیر، میزان پوشش بندهای ۴ تا ۱۰ استاندارد ISO 9001:2015 را به فارسی دقیق و واقع‌بینانه تحلیل کنید. هیچ مدرک فرضی اضافه نکنید.`,
        input: JSON.stringify({
          documents: compactDocs,
          formCount: forms.length,
          formTitles: forms.slice(0, 30).map((f: Record<string, unknown>) => f.title),
          customModules: customModules.slice(0, 20).map((m: Record<string, unknown>) => m.name),
        }),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overallReadinessNote: { type: 'string' },
              clauses: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    clause: { type: 'string' },
                    title: { type: 'string' },
                    coverage: { type: 'string', enum: ['کامل', 'ناقص', 'مفقود'] },
                    matchedDocCodes: { type: 'array', items: { type: 'string' } },
                    gapSummary: { type: 'string' },
                    recommendation: { type: 'string' },
                  },
                  required: [
                    'clause',
                    'title',
                    'coverage',
                    'matchedDocCodes',
                    'gapSummary',
                    'recommendation',
                  ],
                },
              },
            },
            required: ['overallReadinessNote', 'clauses'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) return res.status(502).json({ error: 'پاسخ تحلیل شکاف خالی بود.' });
      return res.json(JSON.parse(raw));
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // QMS Architect assistant: answers questions and proposes new forms/modules to expand the system
  app.post('/api/qms/architect', async (req: Request, res: Response) => {
    try {
      const { message, history = [], qmsContext = {} } = req.body || {};
      if (!message || typeof message !== 'string') {
        return res.status(400).json({ error: 'پیام کاربر وارد نشده است.' });
      }

      const systemInstruction = `شما معمار ارشد سیستم مدیریت کیفیت (ISO 9001:2015) در همین سامانه هستید.
کاربر می‌خواهد سیستم تضمین کیفیت خود را بر اساس مدارک اسکن‌شده از گوگل درایو طراحی، تحلیل و به مرور توسعه دهد.
به فارسی حرفه‌ای، دقیق و کاربردی پاسخ دهید.
اگر کاربر درخواست ساخت یک فرم/چک‌لیست جدید کرد، فیلد hasProposedForm را true بگذارید و ساختار کامل آن را در proposedForm قرار دهید.
اگر کاربر درخواست افزودن یک ماژول/رجیستر جدید (مثل کالیبراسیون، ارزیابی تامین‌کنندگان، مدیریت ریسک، آموزش، شکایت مشتری، نگهداری تعمیرات PM و...) کرد، فیلد hasProposedModule را true بگذارید و ساختار کامل آن را در proposedModule قرار دهید.
اگر هیچ فرم یا ماژولی درخواست نشده، فقط پاسخ تخصصی بدهید و آرایه proposedActions را با گام‌های عملی کوتاه پر کنید.

وضعیت فعلی سامانه کاربر:
${JSON.stringify(qmsContext).slice(0, 12000)}`;

      const transcript = Array.isArray(history)
        ? history
            .slice(-6)
            .map((m: { role?: string; text?: string }) =>
              `${m.role === 'user' ? 'کاربر' : 'معمار کیفیت'}: ${m.text || ''}`,
            )
            .join('\n\n')
        : '';

      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        input: transcript ? `${transcript}\n\nکاربر: ${message}` : message,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: { type: 'string' },
              hasProposedForm: { type: 'boolean' },
              proposedForm: {
                type: 'object',
                properties: {
                  code: { type: 'string' },
                  title: { type: 'string' },
                  description: { type: 'string' },
                  department: { type: 'string' },
                  isoClauses: { type: 'array', items: { type: 'string' } },
                  fields: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        key: { type: 'string' },
                        label: { type: 'string' },
                        type: {
                          type: 'string',
                          enum: ['text', 'textarea', 'number', 'date', 'select', 'checklist'],
                        },
                        required: { type: 'boolean' },
                        options: { type: 'array', items: { type: 'string' } },
                      },
                      required: ['key', 'label', 'type', 'required'],
                    },
                  },
                },
                required: ['code', 'title', 'description', 'department', 'isoClauses', 'fields'],
              },
              hasProposedModule: { type: 'boolean' },
              proposedModule: {
                type: 'object',
                properties: {
                  code: { type: 'string' },
                  name: { type: 'string' },
                  description: { type: 'string' },
                  isoClause: { type: 'string' },
                  statuses: { type: 'array', items: { type: 'string' } },
                  fields: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        key: { type: 'string' },
                        label: { type: 'string' },
                        type: {
                          type: 'string',
                          enum: ['text', 'textarea', 'number', 'date', 'select', 'checklist'],
                        },
                        required: { type: 'boolean' },
                        options: { type: 'array', items: { type: 'string' } },
                      },
                      required: ['key', 'label', 'type', 'required'],
                    },
                  },
                },
                required: ['code', 'name', 'description', 'isoClause', 'statuses', 'fields'],
              },
              proposedActions: { type: 'array', items: { type: 'string' } },
            },
            required: ['reply', 'hasProposedForm', 'hasProposedModule'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) return res.status(502).json({ error: 'پاسخ معمار کیفیت خالی بود.' });
      return res.json(JSON.parse(raw));
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QMS Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
