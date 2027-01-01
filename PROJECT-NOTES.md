# Loyiha yangiliklari

## 2027-01-01 · RTE hududiy ma’lumotida kuzgi vaqt almashinuvi

[ODRÉ/RTE tarixiy hududiy éCO2mix katalogi](https://odre.opendatasoft.com/explore/dataset/eco2mix-regional-cons-def/), [Etalab Open Licence v2.0](https://ecologie.data.gouv.fr/datasets/donnees-eco2mix-regionales-consolidees-et-definitives), 27-hudud (Bourgogne-Franche-Comté). Katalogdagi haqiqiy yarim soatlik iste’mol MW bilan ifodalanadi, MWh emas. [RTE izohi](https://www.rte-france.com/en/data-publications/eco2mix/download-indicators) bo‘yicha yozuvlar keyinchalik hisoblagich ma’lumotlari bilan tekshiriladi va yakunlanadi; bu prognoz chiqarish paytida qaysi ma’lumot tayyor bo‘lganini ko‘rsatmaydi.

Oldindan tanlangan UTC oraliq: 2025-10-25 00:00 (kiradi) – 2025-10-27 00:00 (kirmaydi), 96 yarim soat. Rasmiy API’ga faqat bitta [filtrlangan GET so‘rovi](https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/eco2mix-regional-cons-def/records?select=code_insee_region%2Cdate_heure%2Cnature%2Cconsommation&where=code_insee_region+%3D+%2227%22+AND+date_heure+%3E%3D+%222025-10-25T00%3A00%3A00Z%22+AND+date_heure+%3C+%222025-10-27T00%3A00%3A00Z%22&order_by=date_heure+asc&limit=100&timezone=UTC) yuborildi: `code_insee_region,date_heure,nature,consommation`, hudud 27, UTC vaqt bo‘yicha o‘suvchi tartib, limit 100, qayta yo‘naltirishsiz va 1 MB chegarasi. HTTP 200 JSON javobi 12 910 bayt, SHA-256 `ab538421d28e7be93d1190047e8d9b127f2c04303e037e5f676e1a78814e5da0`. Javobdagi total_count 94 va amalda 94 qator, barchasi `Données définitives`. UTC dublikatlari, oraliqdan tashqari vaqt, aralash vintage, null, manfiy yoki chekli bo‘lmagan iste’mol qiymati yo‘q.

96 kutilgan kuzatuvdan 94 tasi bor. 26-oktabr 00:00 va 00:30 UTC (02:00 va 02:30 CEST, +02:00) aynan shu javobda yo‘q; takrorlangan mahalliy 02:00 va 02:30 ning CET (+01:00, 01:00 va 01:30 UTC) variantlari bor. Offsetlar bo‘yicha +02:00 da 48, +01:00 da 46 qator; javobda takrorlangan mahalliy vaqt belgisi yo‘q. Sabab yoki provayder mexanizmi aniqlanmagan. Har bir to‘liq UTC soatda ikki haqiqiy yarim soat qiymatidan arifmetik o‘rtacha MW olinadi: 48 soatdan 47 tasi to‘liq. Soatni siqish, yo‘q qiymatni to‘ldirish yoki MW qiymatlarini energiya sifatida yig‘ish mumkin emas.

Bu faqat bir hududning ikki kunlik ma’lumot to‘liqligi diagnostikasi, mustaqil model sinovi emas. Keyingi tadqiqotda UTC uzluksizligini va yetishmayotgan binlarni saqlab, vaqt bo‘yicha ajratilgan yangi mustaqil train/validation/test davrlarini oldindan belgilash, yil va hududlar bo‘yicha DST/holiday holatlarini ham tekshirish kerak. Xom javob repoga qo‘shilmadi; imputation, yangi prognoz, trening, model/threshold, app yoki demo o‘zgarishi yo‘q.

## 2027-01-01 · Kunlik xato va ma’lumotning chiqarish vaqti

[Tarixiy hisobot](https://github.com/abbosov1/EnergyForecast/blob/fa9d74ef007197d00582513d23759c53dc1e32d1/webapp/report.json)dagi 2017-12-30 kuni 3-hududning yaxlitlangan 24 juft sonidan daraxt MAE 551.00, haftalik MAE 260.42 hisoblandi (28 kunlik 397.60 va 555.61 ning teskari tartibi). Daraxt 22/24 soatda past bashorat qilgan. 24 soatlik lag target soatiga nisbatan; so‘nggi bin kechagi 23:00–23:50 kuzatuvlarini o‘z ichiga oladi, chiqarish vaqtida tayyor bo‘lishi tekshirilmagan. [README](README.md)da denominator va kelajakdagi mustaqil baholash chegaralari qayd etildi. Yangi ma’lumot/inferensiya, model, hisob yoki demo o‘zgarishi yo‘q; lokal HTML nashri kutilmoqda.

## 2026-12-26 · Uch usul bilan bir kunlik prognoz

“Prognoz usuli”dan “Aralash”ni tanlang. Daraxtlar prognozi va bir hafta oldingi talab teng vaznda qo‘shiladi. Grafik, yuklama chegarasi va CSV tanlangan usulni ishlatadi. Har bir kun uchun faqat undan oldingi 336 soat olinadi. Saqlangan 28 kunlik sinovda uch hudud bo‘yicha o‘rtacha MAE daraxtlarda 672,99, haftalik usulda 689,29, aralash usulda 595,22 bo‘ldi. Aralash usul uchinchi hududda daraxtlardan yomonroq chiqdi (416,36 va 397,60).

Tekshirish uchun `node --test test_forecast.mjs` buyrug‘ini bajaring. Bu avval ko‘rilgan tarixdagi taqqoslash. Yangi davrda sinov kerak. Asosiy usul o‘zgarmadi.

## 2026-12-22 · Amaliy sinov

Talab chegarasini kiriting. Keyingi 24 soatda prognoz qaysi soatlarda undan oshishi va eng katta farqni ko‘ring. Tanlangan soatlarni CSV faylga saqlang.

Brauzerda 320, 390 va 1 300 px kengliklarda sinov o‘tdi. Model qayta o‘qitilmadi.
