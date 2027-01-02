"""Native Chromium CSV timestamp-contract regression; only authored data."""
import csv
from datetime import datetime, timedelta, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO, StringIO
import os
from pathlib import Path
import subprocess
import tarfile
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent
START = datetime(2026, 12, 1, tzinfo=timezone.utc)


def fixture(first, count, label_shift):
    rows = ["time,load"]
    for i in range(first, first + count):
        label = START + timedelta(hours=i + label_shift)
        load = {186: 120, 191: 95}.get(i, 30)
        rows.append(f"{label:%Y-%m-%d %H:%M},{load}")
    return ("\n".join(rows) + "\n").encode()


def normalize_hour_end(payload):
    # Fixture is already UTC. Real providers need documented zone conversion first.
    rows = list(csv.DictReader(StringIO(payload.decode())))
    for row in rows:
        end = datetime.strptime(row["time"], "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc)
        row["time"] = (end - timedelta(hours=1)).strftime("%Y-%m-%d %H:%M")
    complete = [row for row in rows if "2026-12-01 00:00" <= row["time"] <= "2026-12-14 23:00"]
    out = StringIO(newline="")
    writer = csv.DictWriter(out, fieldnames=["time", "load"], lineterminator="\n")
    writer.writeheader()
    writer.writerows(complete)
    return out.getvalue().encode()


ARMS = {
    "start": fixture(0, 336, 0),
    "raw_end": fixture(0, 336, 1),
    "trimmed_end": fixture(-1, 336, 1),
    "normalized_end": normalize_hour_end(fixture(-1, 338, 1)),
}
assert ARMS["start"] == ARMS["normalized_end"]


def download(page, selector):
    with page.expect_download() as event:
        page.locator(selector).click()
    return event.value.path().read_bytes()


def parse_csv(payload):
    return list(csv.DictReader(StringIO(payload.decode("utf-8-sig"))))


def upload(page, payload):
    page.locator("#file").set_input_files({"name": "history.csv", "mimeType": "text/csv", "buffer": payload})


def exercise(browser, directory, candidate):
    handler = partial(SimpleHTTPRequestHandler, directory=str(directory))
    result = {}
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            page = browser.new_page(accept_downloads=True, viewport={"width": 390 if candidate else 1280, "height": 900})
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            expect(page.locator("#file")).to_be_visible()
            expect(page.locator("#plot")).to_contain_text("Tarixiy sinov")
            # Browser path loads actual vendored parser, not a substitute.
            assert page.evaluate("typeof Papa.parse === 'function'")
            guidance = page.locator("#work small").filter(has_text="Kamida 336 ta ketma-ket soat.")
            if candidate:
                expect(guidance).to_contain_text("o‘lchangan soatning UTC bo‘yicha boshlanishi")
                expect(guidance).to_contain_text("2026-12-15 00:00")
                expect(guidance).to_contain_text("00:00–01:00 UTC")
                expect(guidance).to_contain_text("1 soat ayiring; to‘liq UTC kunlarini shundan keyin tanlang")
                expect(guidance).to_contain_text("vaqtni o‘zi siljitmaydi")
                expect(guidance).to_contain_text("tarixiy vaqt zonasi tasdiqlanmagan")
                page.locator("#showGuide").click()
                expect(page.locator("#quickGuide")).to_be_visible()
                expect(page.locator("#quickGuide")).to_contain_text("o‘lchangan soatning UTC bo‘yicha boshlanishi")
                expect(page.locator("#quickGuide")).to_contain_text("keyin 1 soat ayiring")
                page.locator("#quickGuide .closer").click()
            else:
                expect(guidance).not_to_contain_text("o‘lchangan soatning UTC bo‘yicha boshlanishi")
            page.locator("#ceiling").fill("0")
            result["historical"] = [download(page, "#export"), download(page, "#peakCSV")]
            assert len(parse_csv(result["historical"][0])) == 24
            assert parse_csv(result["historical"][0])[0]["source"] == "tetouan_history_zone_1"
            assert "2017-" in parse_csv(result["historical"][0])[0]["time"]
            example = download(page, "#example")
            result["example"] = example
            rows = parse_csv(example)
            assert len(rows) == 336 and rows[0]["time"].endswith("00:00") and rows[-1]["time"].endswith("23:00")
            upload(page, example)
            expect(page.locator("#notice")).to_contain_text("haftalik sodda prognoz tayyor")
            sample_out = download(page, "#export")
            assert [float(row["forecast"]) for row in parse_csv(sample_out)] == [float(row["load"]) for row in rows[168:192]]
            result["example_roundtrip"] = [sample_out, download(page, "#peakCSV")]
            page.locator("#clear").click()
            expect(page.locator("#plot")).to_contain_text("Tarixiy sinov")
            page.locator("#ceiling").fill("80")
            for name, payload in ARMS.items():
                upload(page, payload)
                if name == "raw_end":
                    expect(page.locator("#notice")).to_contain_text("1-qator")
                    expect(page.locator("#plot")).to_contain_text("Tarixiy sinov")
                    expect(page.locator("#date")).to_be_enabled()
                    result[name] = [page.locator("#notice").inner_text(), download(page, "#export")]
                    print("raw hour-end cohort: rejected at first boundary")
                    continue
                expect(page.locator("#notice")).to_contain_text("haftalik sodda prognoz tayyor")
                expect(page.locator("#plot")).to_contain_text("2026-12-15")
                expect(page.locator("#forecastMethod")).to_be_disabled()
                expect(page.locator("#peakObserved")).to_contain_text("Haqiqiy keyingi kun talabi mavjud emas")
                forecast, peaks = download(page, "#export"), download(page, "#peakCSV")
                result[name] = [forecast, peaks]
                pred, alert = parse_csv(forecast), parse_csv(peaks)
                assert len(pred) == 24
                assert all(row["source"] == "uploaded_csv" and row["actual"] == "" and row["method"] == "weekly" for row in pred)
                expected = {"19:00": 120} if name == "trimmed_end" else {"18:00": 120, "23:00": 95}
                actual = {row["time"][-5:]: float(row["forecast"]) for row in alert}
                assert actual == expected, (name, actual)
                assert {row["time"][-5:]: float(row["forecast"]) for row in pred if float(row["forecast"]) > 80} == expected
                assert all(float(row["excess"]) == float(row["forecast"]) - 80 for row in alert)
                expect(page.locator("#peakHours")).to_contain_text(", ".join(expected))
                print(name, actual)
            assert result["start"] == result["normalized_end"]
            page.locator("#clear").click()
            expect(page.locator("#plot")).to_contain_text("Tarixiy sinov")
            page.locator("#ceiling").fill("0")
            assert result["historical"] == [download(page, "#export"), download(page, "#peakCSV")]
            assert not errors, errors
            page.close()
        finally:
            server.shutdown()
            thread.join()
    return result


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        candidate = exercise(browser, ROOT / "webapp", True)
        base = os.environ.get("ENERGY_BASE_SHA")
        if base == "45a1ccf80cb534a87494a0b95efd284ab45e24c9":
            # The exact PR base is available from the normal shallow checkout.
            with TemporaryDirectory() as directory:
                archive = subprocess.check_output(["git", "archive", base, "webapp"], cwd=ROOT)
                with tarfile.open(fileobj=BytesIO(archive)) as tar:
                    tar.extractall(directory, filter="data")
                baseline = exercise(browser, Path(directory) / "webapp", False)
                assert baseline == candidate, "legacy behavior or CSV bytes changed"
                print("Exact PR base/candidate paired browser outputs: all exports and rejection identical")
        browser.close()
    print("Native Chromium: guidance, four authored upload arms, example roundtrip, historical export/reset passed")
