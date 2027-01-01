# Energy Forecast

[Intervyu sahifasi](https://abbosov-ml-portfolio.static.hf.space/lab.html#energy) · [Web ilova](https://abbosov-energy-forecast.static.hf.space/) · [Kod](energy.py)

UCI Tetuan elektr iste’moli. 10 daqiqalik qatorlar soatlik o‘rtachaga aylantirilgan. Keyingi sutka uchun faqat kamida 24 soat oldingi kuzatuvlar va kalendar ishlatiladi. Birinchi ikki hududda o‘tgan haftadagi qiymatni takrorlash usuli yaxshiroq MAE bergan. O‘zbekistonga qo‘llashdan oldin mahalliy kuzatuvlar kerak.

## 2026-yil 22-dekabr

| Ko‘rsatkich | Qiymat |
|---|---:|
| records | 52416 |
| hours | 8736 |
| holdout_hours | 672 |
| mae | 672.99 |

## Ishga tushirish

[Web demo](https://abbosov-energy-forecast.static.hf.space/) · [Terminal qo‘llanmasi](WEB.md) · [Model va datasetlar](sources.json)

Compare hourly demand across three zones or forecast the next 24 hours from a CSV history.

```bash
./start-web.sh
```

## Python tajribasi

Linux va Python 3.12. Katta fayllar birinchi ishga tushishda yuklanadi. Natija `runs/report.json` ichiga yoziladi.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python experiment.py
```

## Manbalar

- [data/power.zip](https://archive.ics.uci.edu/static/public/849/power+consumption+of+tetouan+city.zip)

## Uch usul bilan bir kunlik prognoz

“Prognoz usuli”dan “Aralash”ni tanlang. Daraxtlar prognozi va bir hafta oldingi talab teng vaznda qo‘shiladi. Grafik, yuklama chegarasi va CSV tanlangan usulni ishlatadi. Har bir kun uchun faqat undan oldingi 336 soat olinadi. Saqlangan 28 kunlik sinovda uch hudud bo‘yicha o‘rtacha MAE daraxtlarda 672,99, haftalik usulda 689,29, aralash usulda 595,22 bo‘ldi. Aralash usul uchinchi hududda daraxtlardan yomonroq chiqdi (416,36 va 397,60).

Bu avval ko‘rilgan tarixdagi taqqoslash. Yangi davrda sinov kerak. Asosiy usul o‘zgarmadi.

```bash
node --test test_forecast.mjs
```


## 2026-yil 27-dekabr · CSV xavfsizligi va alohida validatsiya

Yuklangan foydalanuvchi qatori Tetuan hududiga tegishli deb taxmin qilinmaydi. Mahalliy o‘qitish mavjud bo‘lmagani uchun CSV prognozi oxirgi 14 kun ichidagi bir hafta oldingi mos 24 soatni takrorlaydi; hudud va model tanlash vaqtincha o‘chiriladi. Tarixiy Tetuan sinovidagi uch usul o‘zgarmaydi. CSV vaqt maydoni UTC kalendar shaklida, to‘liq va ketma-ket soatlik bo‘lishi kerak; yetishmayotgan, takrorlangan, manfiy va noma’lum qiymatlar rad etiladi. Bu mahalliy o‘qitilgan model yoki O‘zbekiston talabi prognozi emas.

### Chronological CPU diagnostic

The pinned public [UCI Tetouan dataset](https://archive.ics.uci.edu/dataset/849/power+consumption+of+tetouan+city) (CC BY 4.0; SHA-256 checked against `sources.json`) contains 52,416 ten-minute records and 8,736 complete hourly averages. The raw ingest now rejects gaps within hours (formerly silently averaged), duplicates, unordered records, non-finite and negative demand. Date labels retain the source calendar convention; no timezone conversion is inferred. No new demand observations were added.

A fixed HGB model was fitted on 7,056 eligible hours through 2017-11-04; per-zone method selection used Nov 5–Dec 2 (672h). The Dec 3–30 (672h) historical test was evaluated after choosing the method. Every next-day prediction uses only earlier observed demand. Test dates were already seen in previous reports, so this is not independent evidence of future performance.

| Zone | Selected method | Validation MAE (selected) | Historical test MAE (selected) | Weekly test MAE |
|---|---|---:|---:|---:|
| 1 | Fixed 50/50 blend | 761.36 | 634.22 | 730.38 |
| 2 | Fixed 50/50 blend | 927.24 | 622.81 | 781.87 |
| 3 | HGB tree model | 1269.98 | 461.16 | 555.61 |
| Mean | | | 572.73 | 689.29 |

The selected policy is an offline diagnostic, not a replacement for browser model weights, a guarantee, or a fresh benchmark. The prior all-tree and equal-blend results on that period (672.99 / 595.22) used a different training cutoff, so comparisons are descriptive only. The model has not seen any new chronological time window; production promotion requires independent later aggregate readings. Toy CSV with values 2–25 was previously forced onto Tetouan's historical absolute-scale model (zone 1 output approximately 20,544–21,114); now the weekly baseline returns 2–25 with no domain assumption. The toy CSV is a regression fixture, not new training data.

Run the reproducible local diagnostic (downloads and verifies pinned dataset only if unavailable; tested with NumPy 2.3.5, pandas 2.2.3, scikit-learn 1.8.0):

```bash
OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2 python energy.py
python -m unittest test_energy.py
node --test test_forecast.mjs
```

### Prognoz noaniqligini alohida tekshirish

[Kunlik kalibrlash hisoboti](INTERVAL_DIAGNOSTIC.md) model tanlash, interval kalibrlash va tarixiy testni ajratadi. Tanlangan usullar eski testda haftalik sodda usuldan yomonroq MAE berdi (725,62 va 689,29). Har ikkala interval 84 hudud-kundan 83 tasini to‘liq qamradi, lekin intervallar juda keng va kelgusi talabni kafolatlamaydi. Shu sababli saqlangan model, brauzer prognozi va quvvat chegarasi hisobi o‘zgarmadi; yangi real davrda mustaqil tekshirish kerak.

### 2026-yil 28-dekabr · Chegara va CSV aniqligi

Chegara bilan solishtirish prognozning asl JavaScript son qiymatida (`forecast > limit`) bajariladi, teng qiymat oshish hisoblanmaydi. Jadval va grafik o‘qishni osonlashtirish uchun yaxlitlanadi. `forecast.csv` va `peak.csv` asl hisob qiymatlarini son ko‘rinishida saqlaydi; oxirgi fayldagi `excess` asl prognozdan chegarani ayirish natijasidir (floating-point aniqligi). Ikkala eksportda `source` manbani bildiradi: `uploaded_csv` yoki `tetouan_history_zone_1/2/3`. Mahalliy CSV va Tetuan tarixiy haftalik prognozlari endi ajratiladi.

Sintetik 24 soatlik takrorlanuvchi misolda 100.004 va 100.0099 qiymatlari 100.001 chegarasidan oshadi, teng 100.001 va 100.0009 esa oshmaydi. Avvalgi ikki kasrli yaxlitlash faqat 100.0099 qiymatli soatni ko‘rsatgan va maksimal qiymatga teng chegarada ham noto‘g‘ri ogohlantirgan; tuzatish asl ikkita soatni saqlaydi. Model, tarixiy ma’lumotlar va oldingi prognoz funksiyalari o‘zgarmadi. Bu prognoz xatosi yaxshilanishi emas, hisob va eksport aniqligining regressiya tuzatishidir.


### Tarixiy chegara hodisalari

Tarixiy sinovda quvvat chegarasi kiritilsa, alohida qator prognoz va haqiqiy talabning qat’iy `>` bo‘yicha soatlarini, to‘g‘ri ogohlantirish, o‘tkazib yuborilgan va noto‘g‘ri ogohlantirishlarni ko‘rsatadi. Masalan, saqlangan model va 2017-12-28, 1-hudud, 42 956.74 chegarasida uchala usul nol oshishni prognoz qilgan, ammo 18:00 da haqiqiy talab 43 571.10266 bo‘lgan. Bu tarixda aniqlangan bitta o‘tkazib yuborilgan hodisa, yangi davr aniqligi emas. Yuklangan CSV uchun keyingi kunning haqiqiy talabi noma’lum: u yerda tarixiy to‘g‘ri/xato hisoblanmaydi. Prognoz, chegara hisoblari va har ikkala CSV formati/qiymatlari o‘zgarmaydi. Operatsion kafolat emas.

### CSV talab qiymati formati

`load` ustunida oddiy o‘nlik son (masalan `12.125`) yoki ilmiy yozuv (`1e2`) ishlatiladi. `0xDEAD`, `0b1010` va `0o52` kabi JavaScript son yozuvlari talab deb qabul qilinmaydi; nolga yaxlitlanib ketadigan noldan farqli qiymat ham xato sifatida rad etiladi. Shu tariqa bunday qator noto‘g‘ri yuklama yoki soxta nol prognoziga aylanmaydi. Haqiqiy nol, yaroqli kasr va ilmiy yozuvlar avvalgidek saqlanadi. Bu ma’lumot kiritish tuzatishi; tarixiy model, metrikalar va prognoz formulalari o‘zgarmaydi.

### 2027-yil 1-yanvar · Kun va hudud kesimidagi xato, ma’lumotning tayyor bo‘lish vaqti

[Saqlangan tarixiy hisobot](https://github.com/abbosov1/EnergyForecast/blob/fa9d74ef007197d00582513d23759c53dc1e32d1/webapp/report.json) uch hudud uchun 28 kunlik MAE/MAPE va 2017-12-30 kuni bo‘yicha 24 tadan yaxlitlangan daraxt prognozi, haqiqiy va haftalik qiymatlarni beradi. Hisobotdagi mavjud sonlardan `mean(abs(pred−actual))` va `mean(pred−actual)` hisoblandi; bu yangi model sinovi yoki inferensiya emas.

| Hudud | 28 kunlik MAE: daraxt / haftalik | Oxirgi kun MAE: daraxt / haftalik |
|---|---:|---:|
| 1 | 778.18 / 730.38 | 488.75 / 839.17 |
| 3 | 397.60 / 555.61 | 551.00 / 260.42 |

1-hududda 28 kunlik va oxirgi kunlik usul tartibi teskari; 3-hududda ham shunday. 3-hudud oxirgi kunida daraxt 22/24 soatda haqiqiy qiymatdan past, o‘rtacha ishorali xato −539.42; haftalik 21/24 soatda past, o‘rtacha ishorali xato −244.08. Ikkalasi haqiqiy cho‘qqi soatini (20:00) topgan, lekin cho‘qqi 16 999 o‘rniga 16 627 va 16 456 bo‘lgan. Oxirgi kun hisoblari yaxlitlangan sonlardan, butun 28 kunlik ishorali xato hisoblanmagan. 3-hudud daraxtining 28 kunlik MAE pastroq bo‘lsa ham (397.60 va 778.18), 3-hudud MAPE 3.78%, 1-hududniki 2.66%. [Python hisobida](https://github.com/abbosov1/EnergyForecast/blob/fa9d74ef007197d00582513d23759c53dc1e32d1/energy.py#L57-L69) MAPE faqat musbat haqiqiy qiymatlarda o‘lchanadi; musbat soatlar soni hisobotda yo‘q. Mutlaq xato va nisbiy xato hududlarni bir xil tartibda baholashi shart emas.

[Day-ahead brauzer hisobida](https://github.com/abbosov1/EnergyForecast/blob/fa9d74ef007197d00582513d23759c53dc1e32d1/webapp/forecast.mjs#L37-L48) 24 soatlik lag prognoz qilinayotgan soatga nisbatan olinadi, chiqarish vaqtiga emas: keyingi 23:00 prognozi kechagi 23:00 soatlik o‘rtachaga bog‘liq. Soat boshi bilan belgilangan ushbu bin 23:00–23:50 kuzatuvlarini o‘z ichiga oladi. Demak, yarim tunda 00:00 da chiqariladigan prognoz oldingi oxirgi to‘liq soatning ma’lumoti allaqachon tayyor bo‘lishini taxmin qiladi; Tetuan uchun haqiqiy e’lon qilish vaqti, kechikish va reviziyalar o‘lchanmagan. Haftalik lagning eng yangi qiymati bundan oldinroq. Operatsion sinovda yangi mustaqil davr, haqiqiy chiqarish vaqtida mavjud bo‘lgan kuzatuvlar, hudud/kun/soat kesimi va ishorali hamda nisbiy xato oldindan belgilanishi kerak. Germaniyadagi kechikishli tajriba Tetuan natijasini tasdiqlamaydi. Eski holdout, model, chegara, CSV va demo o‘zgarmadi.

