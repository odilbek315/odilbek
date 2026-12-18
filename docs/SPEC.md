# MASTER SPEC — Private Web Analytics Platform

(Original requirements from the project owner, in Uzbek. The implementation plan in
`docs/superpowers/plans/2026-12-18-private-analytics.md` records the concrete decisions.)

Plausible Analytics konsepsiyasiga asoslangan, mustaqil serverda ishlaydigan, zamonaviy va xavfsiz **Private Web Analytics Platform**. Kurs ishi, lekin real veb-saytlarga ulash mumkin bo'lgan to'liq ishlaydigan dastur bo'lishi kerak.

## 1. Maqsad
1. Foydalanuvchi ro'yxatdan o'tadi. 2. Dashboard orqali yangi veb-sayt qo'shadi. 3. Tizim Website Tracking ID beradi. 4. Foydalanuvchi JS tracking kodini saytiga joylaydi. 5. SDK hodisalarni serverga yuboradi. 6. Backend tekshiradi, qayta ishlaydi, PostgreSQL'ga saqlaydi. 7. Analytics Engine statistikani hisoblaydi. 8. Dashboard ko'rsatadi.
Bir nechta mustaqil sayt; har bir foydalanuvchi faqat o'ziga ruxsat berilgan saytlarni ko'radi.

## 2. Stack
Frontend: React, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack Query, React Router, Recharts.
Backend: Node.js, Express.js, TypeScript, Prisma ORM, Zod, JWT, Pino.
DB: PostgreSQL. Testing: Vitest, Supertest, Playwright. Infra: Docker, Docker Compose, Nginx. npm workspaces monorepo.
Arxitektura: Modular Monolith. Redis, ClickHouse, microservices qo'shilmasin.

## 3. Arxitektura
apps/client, apps/server, packages/tracker, docs, docker.
Backend modullari: auth, users, websites, tracking, events, sessions, analytics, goals, reports, dashboard. Bitta katta fayl yo'q. Frontend qayta foydalaniladigan komponentlarga bo'lingan.

## 4. Database models
User, Website, WebsiteMember, Session, TrackingEvent, Goal, RefreshToken, DailyStats.
ID va timestamplar; User–Website relationship; har bir websitega alohida tracking ID; member role/permission; TrackingEvent website va session bilan bog'langan; indexlar; unique va FK cheklovlar; o'chirish va saqlash siyosati; migration va seed.

## 5. Auth
Register, login, logout, JWT access token, refresh token rotation, password hashing, current user endpoint, profil boshqarish. Website rollari: OWNER, VIEWER. Har bir API so'rovida ruxsat tekshiriladi. URL/ID o'zgartirish orqali boshqa foydalanuvchi ma'lumotiga kirib bo'lmasin.

## 6. Website management
Qo'shish, ro'yxat, tahrirlash, o'chirish, tracking ID ko'rish, tracking kodini nusxalash, ruxsat etilgan domainlar, statistikani ochish, o'rnatish ko'rsatmasi.

## 7. Tracking SDK (packages/tracker)
Pageview, SPA routing, referrer, UTM, minimal browser/OS, device turi, custom event, goal/conversion event.
Ulanish: `<script defer data-domain="example.com" data-api="https://analytics.example.com/api/track" src="https://analytics.example.com/tracker.js"></script>` — yoki `data-site-id` (tanlangan format hamma hujjatda bir xil).
sendBeacon + fetch fallback; keraksiz CORS preflight yo'q; takroriy eventlar nazorati; kichik payload; maxfiy ma'lumot yig'ilmaydi; production build.

## 8. Event Collection API — POST /api/track
Tracking ID tekshiruvi; domain/origin siyosati; schema validation; payload limit; rate limiting; noto'g'ri eventlarni rad etish; visitor identifikatori; session aniqlash/yaratish; saqlash; statistikani yangilash.
Tracking ID maxfiy emas — qo'shimcha himoya. Raw IP doimiy saqlanmaydi. Visitor ID: server tomonda HMAC asosidagi pseudonymous ID (buni "to'liq anonimlashtirish" deb ta'riflama). Origin/Host tekshiruvlari rate limitingning o'rnini bosmaydi.

## 9. Session
Faol session; 30 daqiqa faolliksiz → yangi session; start va last activity; pageview/eventlar hisobi; source va campaign saqlanadi.
Kunlik unique visitorlar yig'indisi ≠ range unique visitors — range bo'yicha qayta dedupe. Bir sahifali session duration noma'lum — noto'g'ri duration yaratilmasin. Bounce rate = single-page sessions / total sessions.

## 10. Analytics Engine
Unique visitors, visits, pageviews, bounce rate, avg visit duration. Sources: direct, search, social, referral, UTM campaigns. Top/entry/exit pages. Browsers, OS, devices. Countries (faqat ishonchli GeoIP bo'lsa; aks holda country yaratilmasin). Goals: custom goals, conversion count, conversion rate.
Website ID va date range: today, yesterday, last 7 days, last 30 days, custom. Hisoblar aniq va testlangan.

## 11. Real-time
Polling har 5 soniya (WebSocket/Redis yo'q). Active visitors = oxirgi 5 daqiqadagi distinct visitorlar. Polling faqat dashboard ochiq bo'lganda; parallel so'rovlar nazorati.

## 12. Frontend
Sahifalar: Login, Register, Dashboard, Website list, Add website, Website overview, Pages, Sources, Technology, Geography, Goals, Settings, Profile.
Ko'rsatadi: unique visitors, visits, pageviews, bounce rate, avg duration, traffic chart, top pages, sources, countries, devices, browsers.
Responsive, loading/empty/error/skeleton state, toast, date range selector, website selector, dark/light mode, professional chartlar. UI inglizcha, keyin o'zbekcha lokalizatsiya oson qo'shiladigan tuzilma. Production'da mock data yo'q. Plausible'dan ilhom, nusxa emas.

## 13. Security
Password hashing, JWT xavfsizligi, refresh rotation va revoke, rate limiting, input validation, SQL injection, XSS, CORS, security headers, payload limit, authN/authZ, website isolation, sensitive data loglanmaydi, secretlar env orqali. Tracking endpoint abuse/spam himoyasi. IP, shaxsiy ma'lumot, fingerprint doimiy yig'ilmaydi.

## 14. Testing
Unit: visitor identification, session creation, session timeout, bounce rate, unique visitor calculation, aggregation, event validation.
Integration: auth, website CRUD, tracking API, event persistence, authorization, website isolation.
E2E: register, login, website yaratish, tracking kodini olish, tracking event yuborish, dashboardda statistikani ko'rish.

## 15. Deployment
Docker + Compose: client, server, postgres, nginx. Nginx reverse proxy, HTTPS imkoniyati, env config, migration, health check, logging, restart policy. `npm install`, `docker compose up -d`, `npm run db:migrate` — real konfiguratsiyaga moslashtirilgan; ishlamaydigan buyruqlar hujjatga yozilmaydi.

## 16. Docs
README.md, docs/ARCHITECTURE.md, DATABASE.md, API.md, TRACKING.md, DEPLOYMENT.md, SECURITY.md. README: loyiha, texnologiyalar, o'rnatish, ishga tushirish, env, migration, testlar, SDK ulash, API qisqacha.

## 17–18. Tartib va qoidalar
Bosqichlar: foundation → DB → auth → websites → SDK → tracking API → sessions → analytics → UI → realtime → security → tests → docker → docs/verification. Har bosqichdan keyin: kodni tekshir, typecheck, testlar, xatolarni tuzat.
Mavjud kodni sababsiz o'chirma; keraksiz dependency yo'q; `any` minimal; DRY; to'g'ri error handling; izchil API response; kerakli joyda transaction; xavfsizlik keyinga qoldirilmaydi; mock/placeholder yakuniy mahsulot emas; ishlamaydigan funksiya tayyor deb ko'rsatilmaydi; eng sodda xavfsiz yechim; scope kengaytirilmaydi. Tashqi API key kerak bo'lsa — konfiguratsiya orqali, yo'q bo'lsa tizim ishlashda davom etadi, hujjatlanadi.

## 19. Acceptance criteria
Register/login; website qo'shish; tracking kodi; SDK boshqa saytga o'rnatiladi; real eventlar keladi va PostgreSQL'da saqlanadi; sessionlar to'g'ri; analytics to'g'ri; dashboard haqiqiy statistika; date range filtrlari; real-time polling; website izolyatsiyasi; auth testlari; unit/integration/E2E o'tadi; Docker orqali ishga tushadi; README va hujjatlar; production build muvaffaqiyatli.

## 20. Final report
Funksiyalar, arxitektura, modellar, endpointlar, sahifalar, SDK ishlashi, test natijalari, build natijalari, Docker ko'rsatmalari, bajarilmagan/tashqi konfiguratsiya talab qiladigan ishlar — ochiq ko'rsatilsin.
