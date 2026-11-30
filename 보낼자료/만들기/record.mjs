// 미리보기 체험 장면 녹화: 장면(seg)마다 JPEG 프레임(파일명=경과 ms) + 클릭 위치 기록
const ROOT = "/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/보낼자료/만들기/recordings/";
const fs = await import("node:fs/promises");
await fs.mkdir(ROOT, { recursive: true });
try { await fs.rename(ROOT + "frames", ROOT + "frames.bak-1025-" + Date.now()); } catch (e) { if(e.code !== "ENOENT") throw e; }
const task = await taskSpace("자료 재작업 1025m HBM");
console.log("taskSpaceId", task.spaceId);
const p = task.page("p1");
const tabs = await task.tabs();
const t = tabs.some(x => x.label === "p2") ? task.page("p2") : await task.newPage();
const targetId = (await task.tabs()).find(x => x.label === p.label).targetId;
const { windowId } = await task.cdp("Browser.getWindowForTarget", { targetId });
await task.cdp("Browser.setWindowBounds", { windowId, bounds: { windowState: "normal" } });
await task.cdp("Browser.setWindowBounds", { windowId, bounds: { width: 1920, height: 1180 } });
const EMU = { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false };
const DPR = 1;
const events = [];
let rec = null;

async function startRec(page, seg) {
  await page.cdp("Page.bringToFront", {});
  await page.cdp("Emulation.setDeviceMetricsOverride", EMU);
  console.log("record",seg);
  const dir = ROOT + "frames/" + seg + "/";
  await fs.mkdir(dir, { recursive: true });
  const t0 = Date.now();
  let stop = false;
  const loop = (async () => {
    while (!stop) {
      const ts = Date.now() - t0;
      try {
        await page.cdp("Emulation.setDeviceMetricsOverride", EMU);
        const r = await page.cdp("Page.captureScreenshot", { format: "jpeg", quality: 88, captureBeyondViewport: false });
        await fs.writeFile(dir + String(ts).padStart(6, "0") + ".jpg", Buffer.from(r.data, "base64"));
      } catch (e) { /* 탭 전환 중 한 장 빠져도 괜찮음 */ }
    }
  })();
  rec = { seg, t0, page, stop: () => { stop = true; return loop; } };
}
async function stopRec() { await rec.stop(); console.log("saved",rec.seg); await fs.writeFile(ROOT + "events.json", JSON.stringify(events,null,1)); rec = null; }
const hold = (page, ms) => page.waitForTimeout(ms);

async function find(page, q) {
  return page.evaluate(async ({ text, sel, nth, exact }) => {
    let els = [...document.querySelectorAll(sel || "button,a,label,input,textarea,select,summary")];
    const norm = (s) => (s || "").replace(/^(눌러요|🔒)\s*/, "").replace(/\s+/g, " ").trim();
    if (text) els = els.filter((e) => exact ? norm(e.innerText) === text : norm(e.innerText).includes(text));
    els = els.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    const e = els[nth || 0];
    if (!e) return null;
    const r0 = e.getBoundingClientRect();
    if (r0.top < 90 || r0.bottom > innerHeight - 40) {
      e.scrollIntoView({ block: "center", behavior: "smooth" });
      await new Promise((ok) => setTimeout(ok, 900));
    }
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, q);
}
async function click(page, q, label) {
  const c = await find(page, q);
  if (!c) throw new Error("못 찾음 " + JSON.stringify(q));
  await hold(page, 300);
  if (rec) events.push({ seg: rec.seg, t: Date.now() - rec.t0, type: "click", x: Math.round(c.x * DPR), y: Math.round(c.y * DPR), label });
  await page.mouse.click(c.x, c.y, { label });
  await hold(page, 150);
  await page.mouse.move(1900, 530);
}
async function type(page, q, text, label) {
  await click(page, q, label);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Backspace");
  for (let i = 0; i < text.length; i += 2) { await page.keyboard.insertText(text.slice(i, i + 2)); await hold(page, 25); }
}
async function scrollTo(page, y) {
  await page.evaluate((y) => scrollTo({ top: y, behavior: "smooth" }), y);
  await hold(page, 900);
}
const nav = (name) => click(p, { text: name, sel: "nav button, .v3-tabs button, button", exact: true }, name);

// 준비: 예시 데이터 처음 상태
await p.cdp("Page.bringToFront", {});
await p.cdp("Emulation.setDeviceMetricsOverride", EMU);
await p.goto("http://127.0.0.1:4320/preview");
await p.click("loc=css:.v3-reset");
await p.acceptDialog();
await p.waitForURL(/preview/);
await t.goto("about:blank");
await p.goto("http://127.0.0.1:4320/preview");
await p.waitForURL(/preview/);
await hold(p, 1500);

// 01 입장
await startRec(p, "01-join");
await hold(p, 2500);
await type(p, { sel: "input[placeholder='예: 1107']" }, "1107", "반 코드 1107");
await hold(p, 600);
await click(p, { text: "이름 고르기 →" }, "이름 고르기");
await hold(p, 1800);
await click(p, { text: "가온", sel: ".v3-name-grid button" }, "내 이름 누르기");
await hold(p, 2500);
await stopRec();

// 01b 내 캐릭터 고르기
await startRec(p, "01b-avatar");
await hold(p, 1200);
await click(p, { text: "카메라", exact: true }, "캐릭터 고르기");
await hold(p, 1200);
await click(p, { text: "이 캐릭터로 우리 팀에 들어가요 →" }, "우리 팀에 들어가기");
await hold(p, 2000);
await stopRec();

// 02 팀 공간에 내 생각 쓰기
await startRec(p, "02-write");
await hold(p, 1500);
await type(p, { sel: "textarea[placeholder='과제 날짜를 잊어 준비를 못 했어요.']" }, "수행평가 마감을 잊어서 아침에야 알았어요. 과목마다 날짜가 달라서 헷갈려요.", "내 생각 쓰기");
await hold(p, 800);
await click(p, { text: "내 기록 저장하기" }, "저장");
await hold(p, 2200);
await stopRec();

// 02b 우리 팀 주제 정하기
await startRec(p, "02b-topic");
await click(p, { text: "이 불편을 팀 주제로 골라요", nth: 0 }, "팀 주제로 고르기");
await hold(p, 2500);
await stopRec();

// 03 친구에게 의견
await startRec(p, "03-comment");
await type(p, { sel: "input[aria-label='나래에게 한 줄']" }, "버튼을 크게 하면 동생도 누르기 쉬울 것 같아!", "친구에게 한 줄");
await hold(p, 500);
await click(p, { text: "의견 보내기", nth: 0 }, "의견 보내기");
await hold(p, 2200);
await stopRec();

// 04 나래로 들어가 받은 의견 보기
await startRec(p, "04-friend");
await scrollTo(p, 0);
await click(p, { text: "다른 이름으로 입장" }, "다른 이름으로 입장");
await hold(p, 1200);
await click(p, { text: "나래", sel: ".v3-name-grid button" }, "나래로 입장");
await hold(p, 1200);
await click(p, { text: "이 캐릭터로 우리 팀에 들어가요 →" }, "우리 팀에 들어가기");
await hold(p, 1500);
const got = await find(p, { text: "나에게 온 의견", sel: "h2,h3,h4,b,strong,p" });
await hold(p, 3000);
await stopRec();

// 05 선생님 화면: 모두 공개 → 모아 보기
await startRec(p, "05-teacher");
await scrollTo(p, 0);
await nav("선생님 화면");
await hold(p, 1200);
await click(p, { text: "수업 당일 확인", sel: "summary" }, "수업 당일 확인");
await hold(p, 1200);
await click(p, { text: "명단 한 번에 넣기", sel: "summary" }, "명단 한 번에 넣기");
await hold(p, 1200);
await click(p, { text: "모두 공개", exact: true }, "모두 공개");
await hold(p, 1200);
await scrollTo(p, 0);
await nav("우리 반 모아 보기");
await hold(p, 2500);
await scrollTo(p, 350);
await hold(p, 2000);
await stopRec();

// 06 큰 화면(프로젝터) HBM 층 올리기
await t.goto("http://127.0.0.1:4320/preview/motion");
await startRec(t, "06-projector");
await hold(t, 2000);
await t.selectOption("loc=css:select[aria-label=\"모션 장면 선택\"]", "hbm");
await hold(t, 800);

await click(t, { text: "다음 ▶" }, "다음");
await click(t, { text: "선생님 도움말" }, "선생님 도움말");
await hold(t, 2500);
await click(t, { text: "선생님 도움말" }, "선생님 도움말 닫기");
await t.waitForFunction(() => !document.querySelector(".v3-projector-help[open]"));
await hold(t, 600);
await stopRec();

await startRec(p, "07-tap");
await scrollTo(p, 0);
await nav("이야기 질문");
await hold(p, 1500);
for (let i = 0; i < 15; i++) { await click(p, { text: "층 올리기 · 우리 반", nth: 0 }, "층 올리기"); await hold(p, i < 3 ? 900 : 250); }
await hold(p, 800);
await stopRec();

await startRec(t, "08-stack");
await hold(t, 5500);
await stopRec();

// 09 앱 전시: 주소 붙이기
await startRec(p, "09-gallery");
await scrollTo(p, 0);
await nav("우리 앱 전시");
await hold(p, 1500);
await type(p, { sel: "input[placeholder='예: https://우리앱주소']" }, "https://hy.alluser.kr/v3/examples/deadline.html", "앱 주소 붙이기");
await click(p, { text: "앱 주소 저장", sel: "button" }, "앱 주소 저장");
await hold(p, 1200);
await scrollTo(p, 500);
await hold(p, 2500);
await stopRec();

// 10 기록장: 선생님이 만들고 → 학생이 확인 → PDF
await startRec(p, "10-book");
await scrollTo(p, 0);
await nav("선생님 화면");
await hold(p, 1200);
await click(p, { text: "1주차 기록장 만들기", exact: true }, "1주차 기록장 만들기");
await hold(p, 1500);
await scrollTo(p, 0);
await nav("나의 기록장");
await hold(p, 2000);
await scrollTo(p, 600);
await hold(p, 1500);
await scrollTo(p, 0);
await click(p, { text: "이대로 좋아요", exact: true }, "이대로 좋아요");
await hold(p, 1200);
await click(p, { text: "PDF 받기", exact: true }, "PDF 받기");
await hold(p, 3000);
await stopRec();

// 11 도우미 켜기
await startRec(p, "11-helper");
await scrollTo(p, 0);
await click(p, { text: "도우미" }, "도우미 켜기");
await hold(p, 800);
await nav("우리 팀 공간");
await hold(p, 1500);
await find(p, { text: "그림을 골라도 좋아요", sel: "p" });
await hold(p, 3000);
await stopRec();

await fs.writeFile(ROOT + "events.json", JSON.stringify(events, null, 1));
console.log("done", events.length, "clicks");
