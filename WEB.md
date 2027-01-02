# Energy Forecast · web

[Online demo](https://abbosov-energy-forecast.static.hf.space/) · [ML Studio](https://abbosov-ml-portfolio.static.hf.space/lab.html#energy) · [GitHub](https://github.com/abbosov1/EnergyForecast)

Uch hududdagi soatlik talabni taqqoslang yoki o‘z CSV faylingizdan keyingi 24 soatni hisoblang.

Compare hourly demand across three zones or forecast the next 24 hours from a CSV history.

## CSV vaqt belgilari

`time,load` faylida `time` — o‘lchangan soatning UTC bo‘yicha boshlanishi. Masalan, `2026-12-15 00:00` 00:00–01:00 UTC oralig‘ini bildiradi. Kamida 336 ta ketma-ket soat va to‘liq UTC kalendar kunlari (00:00 dan 23:00 gacha) kerak.

Soat **oxiri** yorlig‘i ishlatiladigan manbada (masalan, [EIA-930 vaqt hisoboti](https://www.eia.gov/electricity/930-content/about.html#time-reporting)) manba hujjatidagi vaqt zonasiga ko‘ra belgini UTC ga o‘tkazing, keyin 1 soat ayiring; faqat undan so‘ng to‘liq UTC kunlarini tanlang. Masalan, soat oxiri bo‘yicha `2026-12-15 01:00` UTC belgisi `2026-12-15 00:00` boshlanish belgisiga aylanadi. Ilova qiymatlardan soat boshi yoki oxirini aniqlay olmaydi va belgilarni o‘zi siljitmaydi. Tetuan tarixiy sinovi va namuna manba kalendarini saqlaydi; namuna faqat CSV tuzilmasini ko‘rsatadi, UTC mosligi tasdiqlanmagan.

## Run the web app

Python 3.11+ and curl are sufficient. Run from the repository root.

```bash
./start-web.sh
```

Open http://127.0.0.1:8919/ in a recent browser. Ctrl+C stops this server. To change the port use `PORT=9000 ./start-web.sh`. Windows users can run `python serve_web.py`.

Large browser assets live outside Git. The launcher retrieves missing assets on demand from [the manifest](web-assets.json) and checks SHA-256. `./start-web.sh --prepare` downloads and verifies the declared files in advance. Third-party models, maps and voice services loaded directly by browser code can still require an internet connection. The server listens on loopback only. The demo processes inputs in the browser. Optional browser speech recognition can use the platform's voice service.

See [webapp/README.md](webapp/README.md) for deployment notes and credits.
