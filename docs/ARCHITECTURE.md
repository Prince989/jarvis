# سند جامع معماری و مسیر ساخت: Jarvis AI Company OS

> **ماهیت پروژه:** سیستم‌عامل شخصی، ۱۰۰٪ سرور-محور (Server-First) و سلسله‌مراتبی برای مدیریت یک «شرکت هوش مصنوعی کامل» مبتنی بر **Google Antigravity (`agy`)**
>
> **مدل اقتصادی:** `Subscription-First` (۱۰۰٪ کارهای عملیاتی روی اشتراک Google AI Pro؛ بدون هزینه API — به همراه لایه‌ی `Emergency Fallback` صرفاً با API Keyهای **Free Tier** برای اطلاع‌رسانی و عیب‌یابی بحران)
>
> **کاربرد:** کاملاً شخصی، همیشه در دسترس از گوشی و لپ‌تاپ، مهندسی‌شده برای تولید واقعی محصول (محصول، دیزاین، مهندسی، QA لایو، بازاریابی بومی ایران، محتوا، برنامه‌ریزی، سخت‌افزار، مشاوره و عملیات حساس مثل `shiadata`)

---

## ۱. چشم‌انداز و اصول غیرقابل‌مذاکره (Core Principles)

1. **۱۰۰٪ سرور-محور (`Server-First`):** کل سیستم (`Control Plane`، کانتینرهای `agy`، ساختار پوشه‌ای `workspaces/`، محیط‌های Staging و دیتای `shiadata`) روی یک **سرور اروپایی ۲۴/۷** قرار می‌گیرد تا هیچ وابستگی به روشن بودن سیستم شخصی نباشد و از گوشی، لپ‌تاپ و پی‌سی همیشه در دسترس باشد.
2. **صفر ریال هزینه API (`Subscription-First`):** کل عملیات اجرایی روی باینری رسمی `agy` (ورژن `>= 1.5.20`) با لاگین اشتراک Pro اجرا می‌شود. کلیدهای **Free Tier API** فقط و فقط نقش **آژیر اضطراری و گزارش‌گر بحران** دارند، نه اجرای تسک.
3. **سلسله‌مراتب واقعی (Virtual Company):** جارویس کارگر نیست؛ مدیرعامل (CEO & Strategic Governor) است. هر حوزه یک **مدیر تیم (Department Lead)** و تیمی از **Subagentها** و **Skillهای ایزوله** دارد.
4. **هوشمندی حداکثری برای جارویس + حفظ کیفیت در کارهای حساس:**
   * مغز مرکزی **جارویس** حتماً روی **باهوش‌ترین مدل پرچم‌دار** (Frontier Reasoning Model) اجرا می‌شود.
   * در پروژه‌های حساس مثل **`shiadata`**، کیفیت خط‌قرمز است: مدل آن روی **`Hydrogen` با سطح تلاش `High`** قفل می‌ماند و هرگز دانگرید نمی‌شود؛ مدیریت مصرف از طریق **سهمیه‌بندی هوشمند و زمان‌بندی نسبی** انجام می‌شود، نه افت کیفیت.
5. **معماری ضدتنبلی، ضدِ کارِ دم‌دستی و ضدِ توهم (Anti-Mediocrity & Reality-Grounded):** هیچ خروجی سطحی، کلیشه‌ای، ترجمه‌ای یا «حداقلِ دم‌دستی» (به‌ویژه در دیزاین، ایده‌پردازی محصول، بازاریابی و محتوا) اجازه عبور ندارد و توسط گیت‌های ساختاری و Critic خصمانه با برچسب `BLOCKING` رد می‌شود.
6. **مصرف توکن بهینه با معماری فایل‌محور (ICM + Zero-Token Control Plane):**
   * هسته مانیتورینگ و اجرای قوانین (**Control Plane**) کد خالص است (**۰ توکن**).
   * ساختار پوشه‌ها بر پایه متدولوژی **ICM** چیده می‌شود تا هر Subagent در هر مرحله فقط **۲ تا ۸ هزار توکن** کانتکست دقیق بخواند.
   * سیستم‌پرامپت و ابزارها ثابت می‌مانند تا **Prompt Cache Prefix** نشکند.
7. **ایزوله‌سازی کامل حافظه:** اطلاعات هر دپارتمان (به‌ویژه روانشناسی و پزشکی) در Vault اختصاصی خودش قفل است و هیچ دپارتمان دیگری به آن دسترسی ندارد.

---

## ۲. معماری کلان سیستم و زیرساخت سرور

### توپولوژی زیرساخت (فاز فعلی: تک‌سرور اروپایی)

* **سرور اصلی (European VPS):**
  * **مشخصات پیشنهادی:** `4 vCPU` | `8 GB RAM` | `80–100 GB NVMe SSD` (لوکیشن اروپا با IP تمیز؛ برای اجرای همزمان Staging، Playwright و کانتینرهای `agy`، رم ۸ گیگابایت نقطه بهینه است).
  * **دسترسی و امنیت:** دامنه شخصی با **HTTPS (Reverse Proxy)** + احراز هویت سفت (Passkey یا JWT + 2FA TOTP). پورت‌های داخلی Docker، Redis، دیتابیس و MCP صرفاً روی شبکه داخلی سرور (`loopback`) بسته می‌مانند.

```text
┌─────────────────────────────────────────────────────────────────────────┐
│  کلاینت‌ها: گوشی (PWA) + لپ‌تاپ/دسکتاپ (Web/Tauri) + پیجر تلگرام        │
│  دفتر کار تعاملی زنده | پنل Inspector | War Room | مرکز نوتیفیکیشن      │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ HTTPS / WSS (Auth + 2FA)
┌───────────────────────────────────▼─────────────────────────────────────┐
│  سرور اروپایی ۲۴/۷ — Control Plane (NestJS + SQLite/Postgres + BullMQ)  │
│  [مصرف توکن: ۰ — مجریِ دستوراتِ سهمیه‌بندی جارویس]                      │
│  • Quota Telemetry (خواندن زنده agy usage --json)                       │
│  • Quota Enforcer & Scheduler (اجرای بودجه تخصیص‌یافته توسط جارویس)     │
│  • Alert & Notification Hub (ارسال همزمان BLOCKING به تلگرام + اپ)      │
│  • Emergency Fallback Router (اتصال به Free Tier API صرفاً در بحران)    │
│  • Council Engine v2 (ماشین حالت روی دیسک، ناشناس‌سازی، قفل مدل)        │
│  • Memory & History Manager (مدیریت حافظه ۴لایه و آرشیو سرد چت‌ها)      │
│  • Spatial Event Bus (تبدیل وضعیت ایجنت‌ها به رویدادهای دفتر کار زنده)  │
└───────────────────┬───────────────────────────────────┬─────────────────┘
                    │ Docker Exec (stream-json)         │ Local MCP & Staging
┌───────────────────▼───────────────────────────────────▼─────────────────┐
│  Execution Layer (Docker Containers + Local MCP + Staging Preview)      │
│  • کانتینرهای ایزوله لینوکسی با agy >= 1.5.20 و مونت دائمی ~/.gemini    │
│  • MCP Server پروژه shiadata (لوکال روی همین سرور)                      │
│  • کانتینرهای Staging + Playwright/HTTP Runner برای QA لایو            │
└───────────────────┬───────────────────────────────────┬─────────────────┘
                    │                                   │
┌───────────────────▼───────────────────────────────────▼─────────────────┐
│  سازمان و فایل‌سیستم ICM (.agents/ + workspaces/) روی دیسک سرور         │
│  JARVIS (CEO) ──▶ Planner & Product Factory & Ops & Advisors            │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## ۳. ساختار سازمانی و دپارتمان‌ها

### مغز مرکزی: جارویس (دو نیمکره‌ای)

* **نیمکره مکانیکی (Control Plane — کد خالص، ۰ توکن):** ۲۴ ساعته بیدار است، آمار `agy usage --json` را می‌خواند، بودجه‌های جارویس را اعمال می‌کند، گیت‌های دترمینستیک QA را ران می‌کند، رویدادهای دفتر کار زنده را استریم می‌کند و آژیرهای `BLOCKING` را همزمان به تلگرام و اپ می‌فرستد.
* **نیمکره هوشمند (Jarvis CEO LLM — بالاترین مدل هوشمندی):** فقط در ۵ حالت بیدار می‌شود: (۱) چت مستقیم تو، (۲) **تخصیص هوشمند سهمیه** بین `shiadata` و بقیه تیم‌ها، (۳) تغذیه و بررسی خروجی **ایجنت برنامه‌ریز**، (۴) داوری سطح ۱ در شوراها، (۵) شکستن بن‌بست‌ها و Escalationهای `BLOCKING`.

### دپارتمان‌های شرکت

| دپارتمان | الگوی فعالیت | مدل / قید کیفیت | Subagentهای کلیدی | تمرکز و ویژگی‌های خاص |
|---|---|---|---|---|
| **۱. ایجنت برنامه‌ریز (Chief Planner)** | روزانه / هفتگی + On-Demand | مدل استدلالی دقیق | Roadmap Architect، Daily Time-Boxer، Bottleneck Detector | دریافت دیتای تجمیع‌شده از جارویس و تولید برنامه روزانه، هفتگی و اولویت‌بندی واقعی. |
| **۲. عملیات `shiadata`** | زمان‌بندی‌شده و سهمیه‌بندی‌شده (نه ۲۴/۷) | **قفل روی `Hydrogen` با `Effort: High`** | Executor، QA/Validator | متصل به **Skill** و **MCP لوکال `shiadata`**؛ دارای Checkpoint و Pause/Resume خودکار طبق سهمیه جارویس. |
| **۳. تیم محصول (Product)** | پروژه‌ای / قبل از ساخت | مدل استدلالی عمیق | Product Strategist، User-Flow Designer، Ruthless Scope Critic | تبدیل ایده به `PRD.md`، تعریف `Non-Goals`، و نوشتن معیارهای پذیرش تست‌پذیر (`Given/When/Then`). |
| **۴. تیم دیزاین (Design & UX)** | پروژه‌ای / قبل از کدنویسی | مدل‌های قوی بصری و UI | Art Director، UX/UI Architect، Visual Critic (Screenshot Auditor) | تولید Design System واقعی، پروتوتایپ تعاملی، قوانین **RTL-First** و ممیزی بصری اسکرین‌شات‌های لایو. |
| **۵. مهندسی نرم‌افزار** | پروژه‌ای / تعاملی | مدل‌های سنگین کدنویسی | Architect، Backend، Frontend، DevOps | پیاده‌سازی دقیق طبق قراردادها + Unit/Integration Test + بالا آوردن محیط Staging ایزوله. |
| **۶. تیم QA و راستی‌آزمایی** | بعد از هر تحویل Dev | **مدل متفاوت از Dev** برای Diff Audit + ایجنت Black-Box | Cross-Model Diff Auditor، Live API Tester (`curl`)، Live UI Tester (Playwright) | **هرم ۳لایه کم‌توکن**؛ QA لایو حق خواندن سورس‌کد را ندارد و فقط خروجی زنده را شخم می‌زند. |
| **۷. بازاریابی و رشد (بومی ایران)** | برنامه‌ریزی‌شده + تعاملی | ترکیبی | Iran Market Researcher، Growth Strategist، Iran Reality Critic | **`iran-market-os`**، قیف‌های اینستاگرام/تلگرام/سئو فارسی، پرداخت شاپرک/کارت‌به‌کارت، قیمت‌گذاری تورمی. |
| **۸. تولید محتوا (بومی ایران)** | برنامه‌ریزی‌شده + تعاملی | ترکیبی | Angle & Hook Specialist، Persian Copywriter، Anti-Slop Editor | `brand-voice-fa`، هوک‌های غیرکلیشه‌ای، ادیتور ضدِ ترجمه و ضدِ متن هوش‌مصنوعی‌طور. |
| **۹. برق و مکانیک** | On-Demand | مدل مهندسی/تحلیلی | Circuit/Firmware، CAD/Mech، BOM Analyst | بررسی دیتاشیت، پین‌اوت، توان و هزینه قطعات. |
| **۱۰. مشاوران (کاریابی، روانشناس، پزشک)** | On-Demand | مدل استدلالی/پژوهشی | Resume/Interview، CBT/Pattern، Clinical/Fitness | **Vaultهای کاملاً ایزوله** (غیرقابل‌دسترسی برای سایر دپارتمان‌ها). |

---

## ۴. خط تولید محصول (Product Factory) و هرم ۳لایه QA

هر پروژه یا فیچر بزرگ از این ۶ ایستگاه استاندارد عبور می‌کند:

1. **`01_product` (تعریف دقیق):** تولید `PRD.md` شامل مسئله واقعی، `Non-Goals` و معیارهای پذیرش `Given/When/Then` (تأیید اجباری توسط تو).
2. **`02_design` (طراحی غیرکلیشه‌ای):** تولید Design Tokens، پروتوتایپ تعاملی و مشخص کردن همه‌ی حالت‌های مرزی (`Empty`, `Loading`, `Error`, `Mobile`, `RTL`).
3. **`03_architecture` (تصمیم‌گیری و مشورت):** تصمیم‌های عادی مستقیم به Dev می‌روند؛ اما تصمیم‌های برگشت‌ناپذیر (دیتابیس، Auth، پرداخت، کش) وارد **موتور شورایی (`Council v2`)** می‌شوند تا `IMPLEMENT.md` قفل شود. موارد وابسته به اولویت بیزینسی از طریق جارویس به تو ارجاع می‌شوند.
4. **`04_engineering` (پیاده‌سازی و Staging):** کدنویسی + تست خودکار + بالا آوردن محیط **Staging ایزوله داکری** با دیتابیس Seedشده (شامل دیتای واقعی و بلند فارسی). تحویل به QA فقط شامل: **لینک Staging + فایل OpenAPI/Swagger + یادداشت تغییرات**.
5. **`05_qa_verify` (هرم ۳لایه کم‌توکن):**
   * **لایه ۱ — گیت دترمینستیک (۰ توکن):** اجرای خودکار Build، Typecheck، Linter، Migration و تست‌های Unit/Integration توسط Control Plane. در صورت خطا، برگشت مستقیم به Dev بدون مصرف حتی یک توکن QA.
   * **لایه ۲ — ممیزِ صرفاً Diff با مدل متفاوت (Cross-Model Diff Auditor):** ایجنتی از **خانواده مدل متفاوت با دولوپر** فقط `git diff` + `PRD.md` را می‌خواند (۲ تا ۵ هزار توکن) تا Race Condition، حفره‌های امنیتی و **تقلب دولوپر** (تضعیف Assertion یا قورت دادن Exception) را شکار کند.
   * **لایه ۳ — QA لایو جعبه‌سیاه (بدون خواندن حتی یک خط کد):** دسترسی ایجنت به سورس‌کد کاملاً مسدود است. فقط بر اساس `PRD.md` و `OpenAPI` روی محیط Staging تست می‌گیرد:
     * *بک‌اند:* تست زنده با `curl`/اسکریپت HTTP روی Happy Path و ورودی‌های سمی (بدون توکن، تایپ غلط، ریکوئست تکراری).
     * *فرانت‌اند:* تست زنده با **Playwright** (کلیک روی جریان‌های کاربری، شکار Console/Network Error، و گرفتن اسکرین‌شات دسکتاپ/موبایل برای چک شدن توسط Visual Critic).
6. **`06_release` (دمو و تأیید نهایی):** ارسال لینک Staging تأییدشده + گزارش QA + اسکرین‌شات‌ها برای تأیید ۵ دقیقه‌ای تو.

### قفل‌های مهندسی ضدِ تله‌های شرکت AI

* **سقف سخت ۳ راند (`Max 3 Cycles`) در چرخه Dev $\leftrightarrow$ QA:** جلوگیری از پینگ‌پنگ بی‌نهایت و سوختن سهمیه. اگر راند ۳ هم باگ حل نشد، لوپ متوقف شده و آژیر `BLOCKING` به جارویس و تو ارسال می‌شود.
* **تبدیل هر باگ به تست رگرسیون دائمی (۰ توکن):** هر باگی که QA لایو پیدا کند باید تبدیل به اسکریپت تست دائمی در پوشه رگرسیون (غیرقابل‌ویرایش توسط Dev) شود تا باگ‌های قبلی هرگز برنگردند.
* **قانون ۴ گیت دخالت تو:** (۱) تأیید `PRD` و دیزاین قبل از کدنویسی، (۲) تصمیم‌های `BLOCKING` یا کلان شورا، (۳) صفر دخالت وسط چرخه Dev $\leftrightarrow$ QA (مگر Escalation)، (۴) تأیید ۵ دقیقه‌ای روی Staging قبل از ریلیز.

---

## ۵. معماری ضدِ سطحی‌نگری و کارِ دم‌دستی (Anti-Mediocrity Engine)

1. **قفل ضدِ دیزاینِ «تخماتیک و دم‌دستی» (در تیم دیزاین):**
   * **لیست سیاه کلیشه‌های AI (`Banned Clichés`):** ممنوعیت چیدمان‌های تخت و پیش‌فرض (کارت‌های سفید بی‌روح روی خاکستری، گرادیان‌های بنفش-آبی تکراری، فونت‌های بی‌سلسله‌مراتب، و LTR که آخرش `dir="rtl"` خورده).
   * **واگرایی قبل از انتخاب (`Divergent Concepts`):** اجبار به ارائه ۲ تا ۳ کانسپت کاملاً متمایز قبل از قفل کردن طرح.
   * **ممیز بصری واقعی (`Visual Critic`):** بررسی اسکرین‌شات‌های واقعی Playwright (دسکتاپ و موبایل) و رد کردن با برچسب `BLOCKING` در صورت شکستگی RTL یا حس دم‌دستی.
2. **قفل ضدِ ایده‌های سطحی (در تیم محصول):**
   * **خط زدن ایده‌های بدیهی (`Ban the Obvious First`):** نوشتن و خط زدن ۵ ایده کلیشه‌ای پیش از ایده‌پردازی از اصول اولیه (First Principles).
   * **ایده‌کش بدبین (`Idea Killer`):** فیلتر کردن هر ایده با این سؤال که «چرا کاربر ایرانی واقعاً برای این پول یا وقت بگذارد؟».
3. **قفل بومی‌سازی واقعی ایران و ضدِ ترجمه (در بازاریابی و محتوا):**
   * **پلی‌بوک `iran-market-os`:** تسلط بر کانال‌های واقعی ایران (اینستاگرام، تلگرام، سئو فارسی، ترب/دیجی‌کالا/باسلام/دیوار، پیامک، اینفلوئنسر)، پرداخت شاپرک/کارت‌به‌کارت/دایرکت، قیمت‌گذاری تومانی/تورمی و تقویم فرهنگی ایران.
   * **ادیتور ضدِ ترجمه (`Anti-AI-Slop Critic`):** رد خودکار متن‌های کلیشه‌ای، انگیزشیِ توخالی یا ترجمه‌شده از انگلیسی.

---

## ۶. سیستم نوتیفیکیشن، آژیر `BLOCKING` و لایه‌ی `Emergency Fallback`

### مرکز نوتیفیکیشن (`Alert & Notification Hub`)
هر رویداد با سطح **`BLOCKING`** (مانند بن‌بست شورا، رد شدن در راند ۳ QA، شکستن گاردریل، اتمام غیرمنتظره سهمیه، یا نیاز به تأیید PRD/ریلیز) همزمان از ۳ کانال ارسال می‌شود:
1. **پیجر تلگرام (فوری):** پیام ساختاریافته شامل دپارتمان، علت دقیق `BLOCKING` و لینک مستقیم باز کردن اتاق جلسه در اپ.
2. **Push Notification روی گوشی (PWA):** آلارم مستقیم روی موبایل.
3. **بنر قرمز و نشانگر زنده در دفتر کار (UI):** نمایش وضعیت `Blocked` بالای سر کاراکتر مربوطه در دفتر کار زنده.

### لایه‌ی `Emergency Fallback` (صرفاً اطلاع‌رسانی بحران)
* اگر به هر دلیلی سهمیه Google AI Pro پیش از مدیریت جارویس صفر شود، Control Plane به‌صورت خودکار یک درخواست تک‌نوبتی از طریق **API Keyهای Free Tier گوگل (`Hydrogen`)** ارسال می‌کند.
* **کاربرد انحصاری:** خواندن آخرین لاگ‌ها، تشخیص دقیق علت (مثلاً کوبیدن `shiadata`، لوپ یک تیم، یا تغییر ناگهانی سهمیه) و ارسال گزارش علت بحران به تلگرام و اپ. هیچ تسک اجرایی روی این کلیدها ران نمی‌شود.

---

## ۷. موتور شورایی (`Council Engine v2` — بر پایه `disk-gated-council`)

برای جلوگیری از خطای تک‌مغزی مدیران تیم در تصمیم‌های کلان:
* **ماشین حالت روی دیسک:** وضعیت هر جلسه (`draft` $\leftarrow$ `awaiting-confirm` $\leftarrow$ `confirmed` $\leftarrow$ `round-1-recorded` $\leftarrow$ `round-2-ready` $\leftarrow$ `needs-human`/`needs-arbiter` $\leftarrow$ `locked`) توسط Control Plane مدیریت می‌شود.
* **ممنوعیت اکتشاف برای اعضا (`pack/`):** فقط یک ایجنت شواهد را در پوشه `pack/` جمع می‌کند؛ ۳ صندلی شورا `readonly` هستند.
* **ناشناس‌سازی و ۲ راند کور:** در راند ۱ هر ۳ صندلی (با تنوع مدل + تنوع لنز تخصصی) موازی و بی‌خبر از هم نظر می‌دهند؛ بین راند ۱ و ۲ ترتیب بر می‌خورد (`S1..S3`) و اسامی مدل‌ها سانسور می‌شوند؛ راند ۲ برای **ابطال (Falsify)** گزینه پیشتاز اجرا می‌شود.
* **ابطال‌پذیری اجباری (`falsifier`):** هیچ اعتراض `blocking` یا `major` بدون ارائه تست ابطال‌پذیر پذیرفته نمی‌شود.
* **مداخله در War Room و پین کردن گاردریل:** امکان مداخله مستقیم تو یا جارویس بین راندها و ذخیره نکات کلیدی در `GUARDRAILS.md` دائمی آن تیم.

### Multi-Mode Meeting Engine

Meetings are a separate disk-backed engine from Council v2. One session has a convener, a chair, and one or more seats. `MEETING_MIN_SEATS` is 1. The same path runs a single specialist or a small team.

* **`founder-interactive`:** the Founder convenes. The chair department is `jarvis`. Each Founder turn runs the seats blind, then the chair. The session waits at `awaiting-founder`.
* **`jarvis-cross-team`:** Jarvis is diligent and high-ownership, never a passive router. When an issue or misalignment is visible, Jarvis convenes the relevant teams (`issue-detected`, `cross-team-alignment`, or `handoff`) with an explicit `triggerReason`. The chair is Jarvis. Seats may span departments. The chair must write non-empty `## Team Briefings`. Genuine blockers only go out as `BLOCKING` on `telegram`, `pwa-push`, and `in-app-banner`.
* **`team-internal`:** the Team Lead convenes that department. The chair department equals the session department. Every seat stays inside that department. These meetings are mandatory for alignment, review, and problem-solving.
* **Founder Drop-in:** `speaker: 'founder'` can post a turn on any `open` or `awaiting-founder` session, including autonomous modes.
* **Cross-Team `shiadata` Lock:** a `shiadata` seat always uses `Hydrogen (High)`. If the session department is `shiadata` or any seat is `shiadata`, the chair model is also `Hydrogen (High)`. That meeting never uses Emergency Fallback; exhaustion is `pause-checkpoint`.

### Meeting Token-Optimization Policy

* **O(1) rolling context.** For turn N greater than 1, a seat receives only the chair synthesis from turn N-1, read from disk, plus a deduplicated bullet list of still-open falsifiers from turns 1 through N-2. Full syntheses from those earlier turns are not replayed. Seats never see other seats' replies from the current turn. The chair reads the current seat files from disk.
* **Concise budgets.** A seat stays within about 250–300 words: Position, candid critiques and blind spots, concrete alternative. No flattery and no restating the prompt. The chair stays within about 400–450 words and uses the required headings.
* **Tiered models.** Outside `shiadata`, routine syncs and specialist seats use `flash` or `argon`. The strategic Jarvis chair uses `hydrogen-high`. `shiadata` stays on `hydrogen-high` for every seat and for the chair.
* **Early exit and lean seating.** Autonomous runs stop on `CONSENSUS: YES`. Seat only the 2–3 people who matter. Every session records `trigger` and `triggerReason`. A `throttle` result finishes the current round, then stops, so optional later rounds are not burned. Artifacts are cited by relative path (reference-by-pointer), not pasted back in full.

---

## ۸. الگوریتم زمان‌بندی و مدیریت سهمیه هوشمند

* **نظارت ۰-توکن:** Control Plane هر چند دقیقه `agy usage --json` را می‌خواند و سهمیه ۵ ساعته و هفتگی هر استخر مدل را پایش می‌کند.
* **تخصیص هوشمند توسط جارویس:** به‌جای قوانین خشک ثابت، **جارویس** بر اساس اولویت‌های روزانه، ترافیک تیم‌ها و برنامه **Chief Planner**، سهمیه نسبی بین `shiadata` (قفل روی `Hydrogen High`) و سایر دپارتمان‌ها را تعیین می‌کند.
* **اعمال توسط Control Plane:**
  * `shiadata` دیگر ۲۴/۷ نیست؛ صرفاً در پنجره‌های سهمیه‌بندی‌شده اجرا می‌شود و به محض رسیدن به سقف تخصیصی جارویس، Checkpoint گرفته و `Pause` می‌شود.
  * اولویت `P0` همیشه با درخواست‌های تعاملی تو و جلسات فعال است.
  * در ۳۰ دقیقه پایانی هر پنجره ۵ ساعته، در صورت وجود سهمیه مازاد، قانون **Scavenging** اجازه استفاده بهینه از باقی‌مانده سهمیه را می‌دهد تا هدر نرود.

---

## ۹. معماری پوشه‌ای `ICM` و لایه‌بندی `.abstract` / `.overview`

برای اینکه هر Subagent فقط **۲ تا ۸ هزار توکن** کانتکست بخواند و حافظه شرکت شفاف و قابل‌دیباگ روی دیسک بماند:
* **جداسازی `Factory` از `Product`:** قوانین ثابت، Skillها، `GUARDRAILS.md` و چک‌لیست‌ها در `_factory/` جدا از خروجی هر تسک/پروژه (`01_...` تا `06_...`) نگهداری می‌شوند.
* **سه‌لایه کردن خواندن (ایده OpenViking):** هر دپارتمان دارای `.abstract.md` (~۱۰۰ توکن برای دید سریع جارویس)، `.overview.md` (~۲۰۰۰ توکن) و فایل‌های کامل صرفاً در صورت نیاز است.
* **Walk Test:** هر ایجنت تازه‌نفس باید بتواند با خواندن `AGENTS.md` ریشه + حداکثر ۲ فایل دیگر، وضعیت دقیق کار را بفهمد و ادامه دهد.

---

## ۱۰. مدیریت چت هیستوری، حافظه ۴لایه و پروفایل تطبیقی (`Living Founder Profile`)

### مالکیت حافظه (چرا چت هیستوری `agy` منبع اصلی نیست؟)
سشن‌های داخلی `agy` صرفاً **میز کار موقت (Ephemeral Working Session)** هستند و با چاق شدن یا تغییر موضوع تخلیه و ریست می‌شوند تا Prompt Cache نشکند و مصرف توکن منفجر نشود. مالک واقعی تاریخچه، **دیتابیس Control Plane** و فایل‌های دیسک **ICM** هستند.

### معماری حافظه ۴لایه جارویس
| لایه حافظه | محتوا | مصرف توکن در هر پیام | مکانیزم کنترل |
|---|---|---|---|
| **L1 — پنجره داغ (`Hot Thread`)** | فقط ۱۰ تا ۱۵ پیام اخیرِ همین Thread جاری | ~۲ تا ۶ هزار توکن (با Cache) | تفکیک مکالمات بر اساس موضوع؛ پس از سقف ۲۰ پیام یا ~۲۵k توکن، ایجنت ارزان (`Flash`) خلاصه ۳۰۰ توکنی (`thread_summary`) می‌سازد و سشن `agy` تمیز ریست می‌شود. |
| **L2 — نبض شرکت (`ICM Abstracts`)** | فایل‌های `.abstract.md` تیم‌ها | ~۱ تا ۱.۵ هزار توکن | جارویس لاگ تیم‌ها را نمی‌خواند؛ فقط کارت وضعیت خلاصه را می‌بیند و در صورت نیاز سراغ `.overview.md` می‌رود. |
| **L3 — پروفایل تو (`Founder Profile`)** | خلقیات، سلایق، خط‌قرمزها و نبض هفته | ~۱ تا ۱.۵ هزار توکن (**Static Prefix**) | ثابت در طول روز تا Prompt Cache هرگز نشکند. |
| **L4 — آرشیو سرد (`Cold Chat DB`)** | کل تاریخچه کامل مکالمات از روز اول | **۰ توکن** (مگر با جستجو) | ذخیره در Postgres/SQLite با Full-Text + Vector Search؛ قابل بازیابی در صورت نیاز از طریق ابزار `search_history`. |

### سیستم یادگیری و تطبیق با تو (`Living Founder Profile`)
در مسیر `workspaces/jarvis/founder_profile/` سه فایل کوتاه و شفاف نگهداری می‌شود:
1. **`STYLE_AND_VALUES.md` (~۵۰۰ توکن):** لحن ارتباطی، سطح رک‌گویی، استانداردهای مهندسی و خط‌قرمزهای ثابت تو.
2. **`LEARNED_PREFERENCES.md` (~۵۰۰ توکن):** لیست تاریخ‌دار از ترجیحات یادگرفته‌شده از رفتارت (با **قانون Override**: هر تصمیم جدید، قانون قدیمی متناقض را جایگزین می‌کند).
3. **`WEEKLY_PULSE.md` (~۲۰۰ توکن):** نبض هفتگی پروژه‌ها، سطح انرژی و کارهای عقب‌افتاده.

* **مکانیزم یادگیری شبانه (`Nightly Consolidation`):** وسط روز هیچ ادیتی روی پروفایل انجام نمی‌شود (حفظ Cache). آخر هر شب یک جاب سبک روی **`Flash`** صرفاً پیام‌های خودت در آن روز را بررسی کرده و تذکرها، علایق و الگوهای خلقی را استخراج و پیشنهاد آپدیت می‌دهد.
* **تب «ذهن جارویس (`Jarvis's Mind`)» در UI:** کل مواردی که جارویس درباره تو یاد گرفته قابل مشاهده، ویرایش و حذف تک‌کلیکی است تا هیچ توهمی شکل نگیرد.
* **مرز حریم خصوصی:** پروفایل کامل فقط در اختیار جارویس است؛ تیم‌های تخصصی فقط برش مرتبط با حوزه خودشان (مثلاً سلیقه دیزاین یا استاندارد کدنویسی تو) را می‌بینند.

---

## ۱۱. رابط کاربری: دفتر کار زنده و تعاملی (`Interactive Virtual Office PWA`)

* **دسترسی:** وب‌اپلیکیشن **PWA** (نصب‌شونده روی گوشی و دسکتاپ با Push Notification؛ قابلیت بسته‌بندی با Tauri در آینده).
* **دفتر کار زنده (State-Driven Canvas):** رندر تعاملی با PixiJS/React که مستقیماً به **Spatial Event Bus** وصل است (نه عکس یا گیف تکراری). کاراکترها بر اساس وضعیت واقعی (`Working` پشت میز، `In Meeting` دور میز جلسه، `Handoff`، `Blocked` با آژیر قرمز، `Paused`) جابه‌جا می‌شوند.
* **نمای دوحالته (Responsive):** روی دسکتاپ نمای کامل Canvas + پنل Inspector + War Room؛ روی موبایل پیش‌فرض روی لیست سریع تیم‌ها، وضعیت سهمیه‌ها و اتاق جلسه (با تب جداگانه برای Canvas).
* **پنل‌های کلیدی:** Inspector زنده هر ایجنت (لاگ `stream-json`، توکن، دکمه‌های Pause/Interject)، اتاق جلسه **War Room** (مقایسه کارت‌های شورا + پین گاردریل)، داشبورد سهمیه‌ها و تب **Jarvis's Mind**.

---

## ۱۲. نقشه راه ساخت (فازبندی برش عمودی — Vertical Slice)

* **فاز ۰ — زیرساخت، اسکلت ریپو و اثبات زنده (`Proof of Life`):**
  * گام ۰.۱: ساخت Monorepo تمیز + `docs/ARCHITECTURE.md` + قوانین سخت‌گیرانه `GEMINI.md`.
  * گام ۰.۲: کانتینر Docker برای `agy >= 1.5.20` با مونت دائمی `~/.gemini` و تست `agy usage --json`.
  * گام ۰.۳: تست هدلس `stream-json` و اتصال زنده به Skill و MCP لوکال `shiadata` روی `Hydrogen (High)`.
  * گام ۰.۴: ساخت اسکلت اولیه پوشه‌های ICM (`jarvis` و `shiadata`) و اجرای Walk Test.
* **فاز ۱ — هسته Control Plane، سهمیه‌بندی و آلارم‌ها:**
  * سرویس NestJS برای تله‌متری زنده سهمیه، اعمال بودجه جارویس روی `shiadata`، مدیریت حافظه ۴لایه، ربات پیجر تلگرام و لایه `Emergency Fallback` روی Free Tier API.
* **فاز ۲ — موتور شورایی (`Council v2`) و خط تولید محصول (`Product Factory`):**
  * پیاده‌سازی موتور شورایی چنددپارتمانه + هرم ۳لایه QA (گیت ۰-توکن $\leftarrow$ Diff Auditor با مدل متفاوت $\leftarrow$ Live QA با `curl` و Playwright).
* **فاز ۳ — دفتر کار زنده (`Office PWA`) و War Room:**
  * ساخت فرانت‌اند PWA (نمای موبایل + Canvas تعاملی دسکتاپ)، اتصال WebSocket، اتاق جلسه War Room و تب `Jarvis's Mind`.
* **فاز ۴ — تکمیل دپارتمان‌های تخصصی:**
  * اضافه کردن پوشه‌های ICM، Playbookها و Skillهای تیم‌های محصول، دیزاین (Anti-Mediocrity)، بازاریابی و محتوای بومی ایران (`iran-market-os`)، Chief Planner، برق/مکانیک و مشاوران با Vault ایزوله.