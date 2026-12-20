import { useState } from 'react';
import { FolderSearch, Layers, FileCheck2, ShieldCheck } from 'lucide-react';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

const HERO_IMAGE = '/src/assets/images/qms_editorial_hero_1797748057830.jpg';

export function SignedOutLanding({ onSignIn, isSigningIn, notice }: SignedOutLandingProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Clean top bar */}
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            سامانه مدیریت کیفیت
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm text-slate-600">
            <span className="whitespace-nowrap shrink-0">اسکن گوگل درایو</span>
            <span className="whitespace-nowrap shrink-0">مرکز اسناد</span>
            <span className="whitespace-nowrap shrink-0">فرم‌ساز پویا</span>
            <span className="whitespace-nowrap shrink-0">عدم انطباق و ممیزی</span>
          </nav>
          <button
            onClick={onSignIn}
            disabled={isSigningIn}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {isSigningIn ? 'در حال اتصال...' : 'اتصال گوگل درایو'}
          </button>
        </div>
      </header>

      {/* Main split hero */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center">
          <p className="text-xs font-medium text-teal-700 mb-3 font-mono">
            ISO 9001:2015 · Mywork_Ksa
          </p>
          <h1
            className="text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-900 leading-[1.25] tracking-tight mb-5"
            style={{ textWrap: 'balance' }}
          >
            ساخت سیستم جامع مدیریت کیفیت از روی پوشه Mywork_Ksa
          </h1>
          <p className="text-base text-slate-600 leading-8 max-w-2xl mb-8">
            برنامه کل گوگل درایو شما را اسکن نمی‌کند؛ فقط یک‌بار به پوشه مشخص‌شده <span className="font-mono font-semibold text-slate-900">Mywork_Ksa</span> متصل می‌شود، مدارک و فرم‌های پایه آن را می‌خواند و یک سیستم مدیریت کیفیت پایدار می‌سازد تا پس از آن به بخش‌های دیگر برویم.
          </p>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-6">
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="gsi-material-button"
            >
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isSigningIn ? 'در حال برقراری اتصال...' : 'ورود با Google و اتصال درایو'}
                </span>
              </div>
            </button>
            <span className="text-xs text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
              دسترسی فقط‌خواندنی به Google Drive با اجازه شما
            </span>
          </div>

          {notice && (
            <div className="mb-6 p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-sm max-w-xl">
              {notice}
            </div>
          )}

          {/* Clean feature strip separated by hairlines */}
          <div className="pt-8 mt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1.5">
                <FolderSearch className="w-4 h-4 text-teal-700 shrink-0" />
                اسکن بازگشتی پوشه‌ها
              </div>
              <p className="text-xs text-slate-600 leading-6">
                خواندن مستقیم فایل‌های Docs، Sheets، PDF، Word و Excel از پوشه انتخابی شما.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1.5">
                <FileCheck2 className="w-4 h-4 text-teal-700 shrink-0" />
                ساخت فرم و فهرست اسناد
              </div>
              <p className="text-xs text-slate-600 leading-6">
                کدگذاری خودکار اسناد، تطبیق با بندهای ISO 9001 و تبدیل فرم‌ها به چک‌لیست دیجیتال.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1.5">
                <Layers className="w-4 h-4 text-teal-700 shrink-0" />
                توسعه نامحدود ماژول‌ها
              </div>
              <p className="text-xs text-slate-600 leading-6">
                افزودن رجیسترهای جدید مثل کالیبراسیون، تامین‌کنندگان، ریسک و آموزش به انتخاب شما.
              </p>
            </div>
          </div>
        </div>

        {/* Architectural visual panel */}
        <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-slate-200 bg-slate-200 min-h-[340px]">
          {!imgFailed ? (
            <img
              src={HERO_IMAGE}
              alt="دفتر مهندسی تضمین کیفیت و آزمایشگاه اندازه‌گیری"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-100 via-slate-200 to-teal-100 flex flex-col items-center justify-center p-8 text-center">
              <FileCheck2 className="w-12 h-12 text-teal-700 mb-3" />
              <p className="text-sm font-semibold text-slate-800">سامانه جامع مدیریت کیفیت</p>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-6 text-white">
            <p className="text-sm font-semibold mb-1">معماری مبتنی بر اسناد واقعی سازمان شما</p>
            <p className="text-xs text-slate-200 leading-6">
              پس از ورود، هیچ داده نمایشی جایگزین فایل‌های شما نمی‌شود؛ تمامی فهرست‌ها مستقیماً از گوگل درایو و ورودی‌های شما شکل می‌گیرند.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
