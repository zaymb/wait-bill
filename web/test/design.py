"""Local browser checks. Run python3 web/test/design.py with Playwright and Chrome."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from subprocess import run
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "tmp"
OUT.mkdir(exist_ok=True)


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, url):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(5000)
    select = page.locator

    def capture(name):
        page.screenshot(path=OUT / (name + ".png"))

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.url

    for width in (320, 375, 390, 540, 760, 768, 900, 920, 1280):
        page.set_viewport_size(dict(width=width, height=844))
        page.goto(url + "how.html")
        fits()
        page.goto(url + "calculator.html")
        page.wait_for_selector("#bands li")
        fits()
        assert select(".bar").first.bounding_box()["width"] > 0
        if width == 390:
            select('a[href="#result"]').click()
            select('button[data-days="7"]').click()
            assert select("#coveredDays").inner_text() == "7"
            capture("calculator")
        page.goto(url)
        page.wait_for_selector(".lead")
        fits()
        buttons = select(".lead .actions button")
        assert buttons.count() == 3
        if width in (390, 1280):
            assert buttons.last.bounding_box()["y"] + buttons.last.bounding_box()["height"] < 844
            capture("shelter-" + str(width))
        buttons.last.click()
        assert select("#coTotal").inner_text() == "RM 91.35"
        assert select("#coSummary").inner_text().startswith("60 days")
        assert select("dialog").evaluate("d => d.scrollWidth <= d.clientWidth")
        if width == 390:
            capture("checkout")
        select('[value="cancel"]').click()
        assert select("#sumCovered").inner_text() == "0"
        print("Layouts", width, "OK")

    def gift(card, index=-1):
        before = select("#ledger li").count()
        select(card + " .actions button").nth(index).click()
        select('[value="pay"]').click()
        page.wait_for_selector(f"#ledger li:nth-child({before + 1})")
        page.wait_for_selector(card + " .receipt:visible")

    gift(".lead")
    assert "17 days" in buttons.last.inner_text()
    assert "No match" in buttons.last.inner_text()
    assert "+ 7 days" in buttons.nth(1).inner_text()
    capture("partial-match")
    gift("#pet-a11")
    for week in range(2):
        select("#advance").click()
        assert select("#payout").inner_text().startswith(f"Day {7 * (week + 1)}")
    assert select("#sumPaid").inner_text() == "RM 84"
    select("#pet-a11 .went-home").click()
    result = select("#home li").first.inner_text()
    assert "14 days went along" in result and "2 days moved to Uncle Lim" in result
    capture("adoption")
    page.reload()
    page.wait_for_selector("#home li")
    assert select("#home li").first.inner_text() == result
    select("#reset").click()
    assert select("#clock").inner_text() == "0"
    assert not select("#payout").is_visible()
    for i in range(6):
        card = ".lead" if i == 0 else f"#rest .pet:nth-child({i})"
        gift(card)
        if i < 3:
            gift(card, 1)
    assert select("#sumPool").inner_text() == "RM 0"
    assert not select(".badge").count()
    assert not errors, errors
    print("Payments, adoption, persistence, reset and pool exhaustion OK")


if __name__ == "__main__":
    run(["node", "--version"], check=True)
    run(["node", "web/test/ledger.mjs"], cwd=ROOT, check=True)
    handler = partial(Quiet, directory=str(ROOT / "web"))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="chrome")
        try:
            check(browser.new_page(), f"http://127.0.0.1:{server.server_port}/")
        finally:
            browser.close()
            server.shutdown()
