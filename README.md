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
