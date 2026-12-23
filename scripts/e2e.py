# End-to-end browser check. Run against a server with an EMPTY database:
#   pip install playwright && playwright install chromium
#   npm run build && DATABASE_URL=file:./data/e2e.db npm run dev   (or npm start)
#   BASE_URL=http://localhost:5173 python3 scripts/e2e.py
import re, json
from playwright.sync_api import sync_playwright, expect
import os, pathlib, tempfile
B=os.environ.get("BASE_URL","http://localhost:3000"); R=str(pathlib.Path(__file__).resolve().parent.parent); S=os.environ.get("SHOTS") or tempfile.mkdtemp()
errors=[]
with sync_playwright() as p:
    br=p.chromium.launch()
    def user(name):
        c=br.new_context(viewport={"width":1200,"height":800}); pg=c.new_page()
        pg.on("pageerror",lambda e: errors.append(str(e)))
        pg.on("dialog",lambda d: d.accept())
        pg.goto(B)
        if name=="Alice Chen": pg.wait_for_selector(".account"); pg.screenshot(path=S+"/1-sign-in.png")
        pg.get_by_role("button",name=re.compile(name)).click()
        expect(pg.get_by_text("My documents")).to_be_visible(); return pg
    a=user("Alice Chen")
    a.get_by_role("button",name="New document").click()
    body=a.get_by_label("Document body"); body.wait_for()
    t=a.get_by_label("Document title"); t.fill("Q1 planning"); t.press("Enter")
    a.get_by_label("Text style").select_option("1"); a.keyboard.type("Quarterly plan"); a.keyboard.press("Enter")
    a.keyboard.press("Control+b"); a.keyboard.type("Bold "); a.keyboard.press("Control+b")
    a.keyboard.press("Control+i"); a.keyboard.type("italic "); a.keyboard.press("Control+i")
    a.get_by_role("button",name=re.compile("^Underline")).click(); a.keyboard.type("underlined"); a.keyboard.press("Enter")
    a.get_by_role("button",name="Bulleted list").click(); a.keyboard.type("First priority"); a.keyboard.press("Enter"); a.keyboard.type("Second priority"); a.keyboard.press("Enter"); a.keyboard.press("Enter")
    a.get_by_role("button",name="Numbered list").click(); a.keyboard.type("Step one"); a.keyboard.press("Enter"); a.keyboard.type("Step two")
    expect(a.get_by_role("status")).to_have_text("All changes saved")
    a.reload(); body.wait_for()
    for sel in ["h1","strong","em","u","ul li","ol li"]:
        assert body.locator(sel).count()>0, "lost "+sel
    assert t.input_value()=="Q1 planning"
    a.screenshot(path=S+"/2-editor.png")
    url=a.url; did=url.split("/")[-1]
    ver=lambda pg: pg.request.get(f"{B}/api/documents/{did}").json()["version"]
    v=ver(a); a.reload(); body.wait_for(); a.wait_for_timeout(1800); assert ver(a)==v, "opening a doc saved it"

    # share
    a.get_by_role("button",name="Share").click()
    a.get_by_label("Email",exact=True).fill("nobody@example.com"); a.locator("dialog form button").click()
    expect(a.locator("dialog .error")).to_contain_text("No user")
    a.get_by_label("Email",exact=True).fill("bob@example.com"); a.get_by_label("Permission",exact=True).select_option("editor"); a.locator("dialog form button").click()
    a.get_by_label("Email",exact=True).fill("carol@example.com"); a.get_by_label("Permission",exact=True).select_option("viewer"); a.locator("dialog form button").click()
    expect(a.locator(".shares li")).to_have_count(2)
    a.screenshot(path=S+"/3-share.png"); a.get_by_role("button",name="Done").click()

    b=user("Bob Martinez"); b.screenshot(path=S+"/4-shared-with-me.png")
    b.get_by_role("link",name=re.compile("Q1 planning")).click(); b.get_by_label("Document body").wait_for()
    assert b.get_by_role("button",name="Share").count()==0
    c=user("Carol Okafor"); c.goto(url); c.get_by_label("Document body").wait_for()
    assert c.get_by_role("toolbar").count()==0 and c.get_by_label("Document body").get_attribute("contenteditable")=="false"
    c.screenshot(path=S+"/5-view-only.png")

    # conflict: both edit from the same version
    b.get_by_label("Document body").locator("h1").click(); b.keyboard.press("End"); b.keyboard.type(" (Bob)")
    expect(b.get_by_role("status")).to_have_text("All changes saved")
    body.locator("h1").click(); a.keyboard.press("End"); a.keyboard.type(" (Alice)")
    expect(a.get_by_role("status")).to_have_text("Not saved: newer version exists")
    a.screenshot(path=S+"/6-conflict.png")
    a.get_by_role("button",name="Save mine as a copy").click()
    expect(t).to_have_value("Q1 planning (my copy)"); expect(body.locator("h1")).to_contain_text("(Alice)")
    a.goto(url); expect(body.locator("h1")).to_have_text("Quarterly plan (Bob)")

    # leave immediately after typing
    body.locator("h1").click(); a.keyboard.press("End"); a.keyboard.type(" quick")
    a.get_by_role("button",name="← Documents").click()
    a.goto(url); expect(body.locator("h1")).to_contain_text("quick")
    body.locator("h1").click(); a.keyboard.press("End"); a.keyboard.type(" back")
    a.go_back(); a.wait_for_timeout(500); a.goto(url); expect(body.locator("h1")).to_contain_text("back")

    # revoke while Bob is editing
    a.get_by_role("button",name="Share").click()
    a.locator(".shares li",has_text="Bob").get_by_role("button",name="Remove").click()
    expect(a.locator(".shares li")).to_have_count(1); a.get_by_role("button",name="Done").click()
    b.get_by_label("Document body").locator("h1").click(); b.keyboard.type("zzz")
    expect(b.get_by_role("status")).to_have_text("Not saved")
    expect(b.locator(".error")).to_contain_text("no longer have access")

    # imports
    for f in ["sample.docx","sample.md","sample.txt"]:
        a.goto(B); a.locator("input[type=file]").set_input_files(f"{R}/samples/{f}")
        body.wait_for(); a.wait_for_timeout(1500)
        d=a.request.get(f"{B}/api/documents/{a.url.split('/')[-1]}").json()
        print(f, d["version"], [n["type"] for n in d["content"]["content"]])
        if f=="sample.docx": a.screenshot(path=S+"/7-docx-import.png")
    pdf=os.path.join(tempfile.mkdtemp(),"x.pdf"); open(pdf,"w").write("x")
    a.goto(B); a.locator("input[type=file]").set_input_files(pdf); expect(a.locator(".error")).to_contain_text("Unsupported")
    a.screenshot(path=S+"/8-documents.png")
    # delete
    n=a.locator(".doclist li").count(); a.locator(".doclist a").first.click(); a.get_by_role("button",name="Delete").click()
    expect(a.locator(".doclist li")).to_have_count(n-1)
    m=br.new_context(viewport={"width":380,"height":750}).new_page(); m.goto(B); m.get_by_role("button",name=re.compile("Alice")).click(); m.get_by_role("link",name=re.compile("Q1 planning")).first.click(); m.get_by_label("Document body").wait_for()
    print("mobile overflow", m.evaluate("document.documentElement.scrollWidth - innerWidth")); m.screenshot(path=S+"/9-mobile.png")
    br.close()
print("ALL PASSED; page errors:",errors)
