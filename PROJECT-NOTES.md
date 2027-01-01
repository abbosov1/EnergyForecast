# Loyiha yangiliklari

## 2027-01-01 · Kunlik xato va ma’lumotning chiqarish vaqti

[Tarixiy hisobot](https://github.com/abbosov1/EnergyForecast/blob/fa9d74ef007197d00582513d23759c53dc1e32d1/webapp/report.json)dagi 2017-12-30 kuni 3-hududning yaxlitlangan 24 juft sonidan daraxt MAE 551.00, haftalik MAE 260.42 hisoblandi (28 kunlik 397.60 va 555.61 ning teskari tartibi). Daraxt 22/24 soatda past bashorat qilgan. 24 soatlik lag target soatiga nisbatan; so‘nggi bin kechagi 23:00–23:50 kuzatuvlarini o‘z ichiga oladi, chiqarish vaqtida tayyor bo‘lishi tekshirilmagan. [README](README.md)da denominator va kelajakdagi mustaqil baholash chegaralari qayd etildi. Yangi ma’lumot/inferensiya, model, hisob yoki demo o‘zgarishi yo‘q; lokal HTML nashri kutilmoqda.

## 2026-12-26 · Uch usul bilan bir kunlik prognoz

“Prognoz usuli”dan “Aralash”ni tanlang. Daraxtlar prognozi va bir hafta oldingi talab teng vaznda qo‘shiladi. Grafik, yuklama chegarasi va CSV tanlangan usulni ishlatadi. Har bir kun uchun faqat undan oldingi 336 soat olinadi. Saqlangan 28 kunlik sinovda uch hudud bo‘yicha o‘rtacha MAE daraxtlarda 672,99, haftalik usulda 689,29, aralash usulda 595,22 bo‘ldi. Aralash usul uchinchi hududda daraxtlardan yomonroq chiqdi (416,36 va 397,60).

Tekshirish uchun `node --test test_forecast.mjs` buyrug‘ini bajaring. Bu avval ko‘rilgan tarixdagi taqqoslash. Yangi davrda sinov kerak. Asosiy usul o‘zgarmadi.

## 2026-12-22 · Amaliy sinov

Talab chegarasini kiriting. Keyingi 24 soatda prognoz qaysi soatlarda undan oshishi va eng katta farqni ko‘ring. Tanlangan soatlarni CSV faylga saqlang.

Brauzerda 320, 390 va 1 300 px kengliklarda sinov o‘tdi. Model qayta o‘qitilmadi.
