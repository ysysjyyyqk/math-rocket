#!/usr/bin/env python3
"""
scripts/ui-gate.py — 算术小飞船 · 发布前真机多分辨率 UI 自动验收门禁（零第三方依赖）

使用本机 Google Chrome + CDP 真机移动仿真，在每次正式部署前自动校验：
1. 零横向/纵向滚动条（16:9 横屏/竖屏、矮屏手机 360x520 / 390x580、平板 1280x720 / 720x1280）
2. 零元素裁切与零重叠（算式 vs 提示条 vs 提示框 vs 4行数字键盘）
3. 数字键盘每个按钮内的文字精确垂直居中（Range 真实字形盒检测，防止数字下沉错位）
4. 系统深色模式下背景色严格锁定（不被反色替换）
5. 零前端控制台 JS 报错
"""

from __future__ import annotations

import base64
import functools
import http.server
import json
import os
import socket
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
CHROME_BIN = os.environ.get(
    "CHROME_BIN",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
)
OUT_DIR = Path(os.environ.get("UI_GATE_OUT_DIR", "/tmp/math-rocket-ui-gate"))


def pick_free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        return


def start_local_static_server() -> tuple[http.server.ThreadingHTTPServer, str]:
    port = pick_free_port()
    handler = functools.partial(QuietHandler, directory=str(ROOT_DIR))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, f"http://127.0.0.1:{port}/"


class MiniCDP:
    def __init__(self, ws_url: str) -> None:
        parsed = urllib.parse.urlparse(ws_url)
        self.sock = socket.create_connection((parsed.hostname, parsed.port), timeout=20)
        key = base64.b64encode(os.urandom(16)).decode()
        req = (
            f"GET {parsed.path} HTTP/1.1\r\n"
            f"Host: {parsed.hostname}:{parsed.port}\r\n"
            f"Upgrade: websocket\r\nConnection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.sock.recv(4096)
        self.recv_buf = bytearray(buf.split(b"\r\n\r\n", 1)[1])
        self.msg_id = 0
        self.console_errors: list[str] = []

    def _send(self, obj: dict) -> None:
        data = json.dumps(obj).encode()
        mask = os.urandom(4)
        header = bytearray([0x81])
        n = len(data)
        if n < 126:
            header.append(0x80 | n)
        elif n < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", n))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", n))
        header.extend(mask)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
        self.sock.sendall(bytes(header) + masked)

    def _recv_exact(self, n: int) -> bytes:
        while len(self.recv_buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise EOFError("CDP WebSocket closed")
            self.recv_buf.extend(chunk)
        out = bytes(self.recv_buf[:n])
        del self.recv_buf[:n]
        return out

    def _recv_json(self) -> dict:
        while True:
            b1, b2 = self._recv_exact(2)
            opcode = b1 & 0x0F
            length = b2 & 0x7F
            if length == 126:
                length = struct.unpack("!H", self._recv_exact(2))[0]
            elif length == 127:
                length = struct.unpack("!Q", self._recv_exact(8))[0]
            payload = self._recv_exact(length)
            if opcode == 1:
                return json.loads(payload.decode())

    def call(self, method: str, params: dict | None = None) -> dict:
        self.msg_id += 1
        cid = self.msg_id
        self._send({"id": cid, "method": method, "params": params or {}})
        while True:
            resp = self._recv_json()
            if resp.get("method") == "Runtime.exceptionThrown":
                desc = resp.get("params", {}).get("exceptionDetails", {}).get("text", "JS exception")
                self.console_errors.append(desc)
            if resp.get("id") == cid:
                return resp.get("result", {})

    def close(self) -> None:
        try:
            self.sock.close()
        except Exception:
            pass


AUDIT_JS = """(() => {
  const r = el => el ? el.getBoundingClientRect() : null;
  const stage = r(document.querySelector('#quiz-stage'));
  const prompt = r(document.querySelector('#quiz-prompt'));
  const bar = r(document.querySelector('.quiz-hint-bar'));
  const hboxEl = document.querySelector('#quiz-hint-box');
  const hint = (hboxEl && !hboxEl.hidden) ? r(hboxEl) : null;
  const pad = r(document.querySelector('#quiz-numpad'));
  const bodyBg = getComputedStyle(document.body).backgroundColor;
  const isPortrait = window.innerHeight > window.innerWidth;

  // 检查每个数字按键内文字的真实渲染居中偏移与防贴边
  let maxOffsetY = 0;
  let worstKey = '';
  let keyTextClipped = false;
  let minKeyH = 9999;

  for (const btn of document.querySelectorAll('.num-key')) {
    const br = btn.getBoundingClientRect();
    minKeyH = Math.min(minKeyH, br.height);
    const range = document.createRange();
    range.selectNodeContents(btn);
    const tr = range.getBoundingClientRect();
    const btnCenterY = br.top + br.height / 2;
    const textCenterY = tr.top + tr.height / 2;
    const offset = Math.abs(textCenterY - btnCenterY);
    if (offset > maxOffsetY) {
      maxOffsetY = offset;
      worstKey = btn.textContent.trim();
    }
    if (tr.top < br.top + 1 || tr.bottom > br.bottom - 1) {
      keyTextClipped = true;
    }
  }

  return {
    vw: window.innerWidth,
    vh: window.innerHeight,
    sw: document.documentElement.scrollWidth,
    sh: document.documentElement.scrollHeight,
    bodyBg,
    isPortrait,
    topClipped: prompt.top < stage.top - 1,
    promptVsBarOverlap: prompt.bottom > bar.top + 1,
    barVsPadOverlap: isPortrait ? (bar.bottom > pad.top + 1) : false,
    hintVsPadOverlap: (isPortrait && hint) ? (hint.bottom > pad.top + 1) : false,
    padBottomClipped: pad.bottom > stage.bottom + 1.5,
    minKeyH: Math.round(minKeyH),
    maxDigitOffsetY: Number(maxOffsetY.toFixed(1)),
    worstKey,
    keyTextClipped,
  };
})()"""


COMP_AUDIT_JS = """(() => {
  const r = el => el ? el.getBoundingClientRect() : null;
  const card = r(document.querySelector('.comp-arena-card'));
  const prompt = r(document.querySelector('#comp-q-prompt'));
  const actionBar = r(document.querySelector('.comp-action-bar'));
  const opts = [...document.querySelectorAll('#comp-options .comp-opt-btn')].map(el => el.getBoundingClientRect());
  const grid = r(document.querySelector('.comp-tap-grid'));
  const bodyBg = getComputedStyle(document.body).backgroundColor;
  const anyOptClipped = opts.some(o => o.bottom > card.bottom + 2 || o.right > card.right + 2);
  const gridClipped = grid ? (grid.bottom > card.bottom + 2 || grid.right > card.right + 2) : false;
  return {
    vw: window.innerWidth,
    vh: window.innerHeight,
    sw: document.documentElement.scrollWidth,
    sh: document.documentElement.scrollHeight,
    bodyBg,
    promptClipped: prompt ? (prompt.top < card.top - 1) : false,
    actionClipped: actionBar ? (actionBar.bottom > card.bottom + 2) : false,
    anyOptClipped,
    gridClipped,
  };
})()"""

SCENARIOS = [
    # (name, width, height, mobile, click_hint, dark_mode)
    ("mobile_390x580_clean", 390, 580, True, False, False),
    ("mobile_390x580_hint_dark", 390, 580, True, True, True),
    ("mobile_360x520_hint_dark", 360, 520, True, True, True),
    ("mobile_844x390_landscape_hint", 844, 390, True, True, True),
    ("tablet_1280x720_landscape_hint", 1280, 720, True, True, True),
    ("tablet_720x1280_portrait_hint", 720, 1280, True, True, False),
    ("desktop_1440x900_hint", 1440, 900, False, True, False),
]

COMP_SCENARIOS = [
    ("comp_mobile_390x844_portrait", 390, 844, True),
    ("comp_mobile_390x580_short", 390, 580, True),
    ("comp_mobile_360x520_tiny", 360, 520, True),
    ("comp_mobile_844x390_landscape", 844, 390, True),
    ("comp_tablet_1280x720_landscape", 1280, 720, True),
    ("comp_tablet_720x1280_portrait", 720, 1280, True),
    ("comp_desktop_1440x900", 1440, 900, False),
]


def main() -> int:
    if not Path(CHROME_BIN).exists():
        print(f"[UI-GATE] 未找到 Google Chrome: {CHROME_BIN}", file=sys.stderr)
        return 2

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    httpd, base_url = start_local_static_server()
    cdp_port = pick_free_port()
    user_dir = tempfile.mkdtemp(prefix="math-rocket-gate-")
    chrome = subprocess.Popen(
        [
            CHROME_BIN,
            "--headless=new",
            "--disable-gpu",
            f"--remote-debugging-port={cdp_port}",
            f"--user-data-dir={user_dir}",
            "--no-first-run",
            "--no-default-browser-check",
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    failures: list[str] = []
    try:
        ws_url = None
        for _ in range(40):
            try:
                tabs = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{cdp_port}/json").read().decode())
                if tabs and "webSocketDebuggerUrl" in tabs[0]:
                    ws_url = tabs[0]["webSocketDebuggerUrl"]
                    break
            except Exception:
                time.sleep(0.15)
        if not ws_url:
            print("[UI-GATE] 无法连接 Headless Chrome CDP", file=sys.stderr)
            return 2

        cdp = MiniCDP(ws_url)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")

        print(f"[UI-GATE] 开始多端真机视口验收（截图输出至 {OUT_DIR}）")
        for name, w, h, mobile, click_hint, dark_mode in SCENARIOS:
            cdp.console_errors.clear()
            cdp.call(
                "Emulation.setDeviceMetricsOverride",
                {"width": w, "height": h, "deviceScaleFactor": 2, "mobile": mobile},
            )
            cdp.call("Emulation.setTouchEmulationEnabled", {"enabled": mobile})
            cdp.call(
                "Emulation.setEmulatedMedia",
                {
                    "features": [
                        {"name": "prefers-color-scheme", "value": "dark" if dark_mode else "light"}
                    ]
                },
            )
            cdp.call("Page.navigate", {"url": base_url})
            time.sleep(0.65)
            cdp.call("Runtime.evaluate", {"expression": "document.querySelector('[data-home-page=\"arith\"]')?.click(); document.querySelector('[data-home-practice=\"carry20\"]')?.click()"})
            time.sleep(0.2)

            arith_help_errs = []
            if click_hint:
                cdp.call("Runtime.evaluate", {"expression": "document.querySelector('#btn-quiz-hint').click()"})
                time.sleep(0.18)
                ah_js = """
                (() => {
                  const dlg = document.querySelector('#arith-help-dialog');
                  const content = dlg?.querySelector('.comp-help-dialog-content');
                  const box = document.querySelector('#arith-coach-box');
                  const rungs = [];
                  for (let i = 0; i < 3; i++) {
                    if (i > 0) document.querySelector('#btn-arith-escalate')?.click();
                    const dr = dlg?.getBoundingClientRect();
                    rungs.push({
                      rung: i + 1,
                      boxOver: box ? Math.ceil(box.scrollHeight - box.clientHeight) : 0,
                      contentOver: content ? Math.ceil(content.scrollHeight - content.clientHeight) : 0,
                      dlgBottom: dr ? Math.round(dr.bottom) : 0,
                    });
                  }
                  const open = Boolean(dlg?.open);
                  return {
                    open,
                    maxBoxOver: Math.max(...rungs.map(r => r.boxOver)),
                    maxContentOver: Math.max(...rungs.map(r => r.contentOver)),
                    maxDlgBottom: Math.max(...rungs.map(r => r.dlgBottom)),
                  };
                })()
                """
                ah = cdp.call("Runtime.evaluate", {"returnByValue": True, "expression": ah_js})["result"]["value"]
                if name in ("mobile_390x580_hint_dark", "mobile_844x390_landscape_hint"):
                    shot_ah = cdp.call("Page.captureScreenshot", {"format": "png"})
                    (OUT_DIR / f"{name}_arith_help.png").write_bytes(base64.b64decode(shot_ah["data"]))
                cdp.call("Runtime.evaluate", {"expression": "document.querySelector('#arith-help-dialog')?.close()"})
                time.sleep(0.08)
                if not ah["open"]:
                    arith_help_errs.append("算术点击小提示未弹出浮层")
                if ah["maxBoxOver"] > 1 or ah["maxContentOver"] > 1:
                    arith_help_errs.append(f"算术帮助弹窗内部滚动(boxOver={ah['maxBoxOver']},contentOver={ah['maxContentOver']})")
                if ah["maxDlgBottom"] > h + 1:
                    arith_help_errs.append(f"算术帮助弹窗超视口({ah['maxDlgBottom']}>{h})")

            res = cdp.call("Runtime.evaluate", {"returnByValue": True, "expression": AUDIT_JS})
            m = res["result"]["value"]

            shot = cdp.call("Page.captureScreenshot", {"format": "png"})
            (OUT_DIR / f"{name}.png").write_bytes(base64.b64decode(shot["data"]))

            errs: list[str] = list(arith_help_errs)
            if m["sw"] > m["vw"]:
                errs.append(f"横向溢出({m['sw']}>{m['vw']})")
            if m["sh"] > m["vh"]:
                errs.append(f"纵向溢出({m['sh']}>{m['vh']})")
            if m["topClipped"]:
                errs.append("顶部算式被裁切")
            if m["promptVsBarOverlap"]:
                errs.append("算式与操作栏重叠")
            if m["barVsPadOverlap"]:
                errs.append("操作栏与数字键盘重叠")
            if m["hintVsPadOverlap"]:
                errs.append("提示框与数字键盘重叠")
            if m["padBottomClipped"]:
                errs.append("数字键盘底部被裁切")
            if m["keyTextClipped"]:
                errs.append("按键文字贴边被裁切")
            if m["maxDigitOffsetY"] > 4.0:
                errs.append(f"按键文字垂直偏移过大({m['worstKey']}: {m['maxDigitOffsetY']}px)")
            if m["bodyBg"] != "rgb(250, 247, 240)":
                errs.append(f"深色模式下背景被篡改({m['bodyBg']})")
            if cdp.console_errors:
                errs.append(f"JS异常({'; '.join(cdp.console_errors)})")

            status = "PASS" if not errs else "FAIL"
            print(
                f"  [{status}] {name:30s} {w}x{h} | keyH={m['minKeyH']}px | digitOffsetY={m['maxDigitOffsetY']}px | bg={m['bodyBg']}"
                + (f" | 原因: {', '.join(errs)}" if errs else "")
            )
            if errs:
                failures.append(f"{name}: {', '.join(errs)}")

        print(f"[UI-GATE] 开始「🧩 综合练习」多端横竖屏一屏零滚动验收...")
        for name, w, h, mobile in COMP_SCENARIOS:
            cdp.console_errors.clear()
            cdp.call(
                "Emulation.setDeviceMetricsOverride",
                {"width": w, "height": h, "deviceScaleFactor": 2, "mobile": mobile},
            )
            cdp.call("Emulation.setTouchEmulationEnabled", {"enabled": mobile})
            cdp.call(
                "Emulation.setEmulatedMedia",
                {"features": [{"name": "prefers-color-scheme", "value": "light"}]},
            )
            cdp.call("Page.navigate", {"url": base_url})
            time.sleep(0.6)
            cdp.call("Runtime.evaluate", {"expression": "document.querySelector('[data-home-page=\"comp\"]')?.click(); document.querySelector('[data-home-comp=\"all\"]')?.click()"})
            time.sleep(0.25)

            res = cdp.call("Runtime.evaluate", {"returnByValue": True, "expression": COMP_AUDIT_JS})
            m = res["result"]["value"]

            shot = cdp.call("Page.captureScreenshot", {"format": "png"})
            (OUT_DIR / f"{name}.png").write_bytes(base64.b64decode(shot["data"]))

            # 同时验证点击「💡 帮帮我」后三级温柔扶梯（第1级 → 点「还是不会」第2级+划掉2错项魔法 → 点「告诉我答案」第3级）全部零滚动！
            cdp.call("Runtime.evaluate", {"expression": "window.ComprehensiveHub?.practiceKind?.('num', 'maxFillBlank')"})
            time.sleep(0.15)
            cdp.call("Runtime.evaluate", {"expression": "document.querySelector('#btn-comp-coach')?.click()"})
            time.sleep(0.18)
            help_audit_js = """
            (() => {
              const dlg = document.querySelector('#comp-help-dialog');
              const content = dlg?.querySelector('.comp-help-dialog-content');
              const box = document.querySelector('#comp-coach-box');
              const rungs = [];
              for (let i = 0; i < 3; i++) {
                if (i > 0) document.querySelector('#btn-coach-escalate')?.click();
                const dr = dlg?.getBoundingClientRect();
                rungs.push({
                  rung: i + 1,
                  boxOver: box ? Math.ceil(box.scrollHeight - box.clientHeight) : 0,
                  contentOver: content ? Math.ceil(content.scrollHeight - content.clientHeight) : 0,
                  dlgBottom: dr ? Math.round(dr.bottom) : 0,
                });
              }
              return {
                helpOpen: Boolean(dlg?.open),
                modeBarHidden: Boolean(document.querySelector('#coach-mode-bar')?.hidden),
                eliminatedCnt: document.querySelectorAll('#comp-options .comp-opt-btn.is-eliminated').length,
                guideGlowCnt: document.querySelectorAll('#comp-options .comp-opt-btn.is-guide-glow').length,
                sw: document.documentElement.scrollWidth,
                sh: document.documentElement.scrollHeight,
                maxBoxOver: Math.max(...rungs.map(s => s.boxOver)),
                maxContentOver: Math.max(...rungs.map(s => s.contentOver)),
                maxDlgBottom: Math.max(...rungs.map(s => s.dlgBottom)),
              };
            })()
            """
            # 依次演练全部 3 级并校验零滚动、第2级划掉2错项、第3级温柔引路光环
            help_res = cdp.call("Runtime.evaluate", {"returnByValue": True, "expression": help_audit_js})
            hm = help_res["result"]["value"]
            # 切到第 2 级（带微互动+魔法划错项条）截图验收
            cdp.call("Runtime.evaluate", {"expression": "document.querySelector('#coach-step-dots [data-step-jump=\"1\"]')?.click()"})
            time.sleep(0.18)
            if name in ("comp_mobile_844x390_landscape", "comp_mobile_390x580_short", "comp_mobile_360x520_tiny"):
                shot_h = cdp.call("Page.captureScreenshot", {"format": "png"})
                (OUT_DIR / f"{name}_help.png").write_bytes(base64.b64decode(shot_h["data"]))

            errs: list[str] = []
            if m["sw"] > m["vw"]:
                errs.append(f"横向溢出({m['sw']}>{m['vw']})")
            if m["sh"] > m["vh"]:
                errs.append(f"纵向溢出({m['sh']}>{m['vh']})")
            if m["promptClipped"]:
                errs.append("题目被顶部裁切")
            if m["anyOptClipped"] or m["gridClipped"]:
                errs.append("选项或九宫格被底部裁切")
            if m["actionClipped"]:
                errs.append("底部操作按钮被裁切")
            if not hm["helpOpen"]:
                errs.append("点击帮助未弹出独立浮层")
            if not hm["modeBarHidden"]:
                errs.append("AI/语音模式栏未隐藏")
            if hm["eliminatedCnt"] < 2:
                errs.append(f"第2级划掉错项魔法未生效(eliminated={hm['eliminatedCnt']})")
            if hm["guideGlowCnt"] < 1:
                errs.append("第3级正确答案引路光环未生效")
            if hm["maxBoxOver"] > 1 or hm["maxContentOver"] > 1:
                errs.append(f"帮助弹窗内部需要滚动(boxOver={hm['maxBoxOver']}px,contentOver={hm['maxContentOver']}px)")
            if hm["maxDlgBottom"] > m["vh"] + 1:
                errs.append(f"帮助弹窗底部超出视口({hm['maxDlgBottom']}>{m['vh']})")
            if hm["sh"] > m["vh"] or hm["sw"] > m["vw"]:
                errs.append(f"打开帮助后页面溢出({hm['sw']}x{hm['sh']})")
            if cdp.console_errors:
                errs.append(f"JS异常({'; '.join(cdp.console_errors)})")

            status = "PASS" if not errs else "FAIL"
            print(
                f"  [{status}] {name:30s} {w}x{h} | sw={m['sw']}/{m['vw']} sh={m['sh']}/{m['vh']}"
                + (f" | 原因: {', '.join(errs)}" if errs else "")
            )
            if errs:
                failures.append(f"{name}: {', '.join(errs)}")

        print(f"[UI-GATE] 开始「🏠 手机/平板首页翻页菜单」一屏零滚动验收...")
        HOME_SCENARIOS = [
            ("home_mobile_390x844_portrait", 390, 844, True),
            ("home_mobile_360x520_tiny", 360, 520, True),
            ("home_mobile_844x390_landscape", 844, 390, True),
            ("home_tablet_1280x720_landscape", 1280, 720, True),
            ("home_tablet_720x1280_portrait", 720, 1280, True),
        ]
        for name, w, h, mobile in HOME_SCENARIOS:
            cdp.console_errors.clear()
            cdp.call("Emulation.setDeviceMetricsOverride", {"width": w, "height": h, "deviceScaleFactor": 2, "mobile": mobile})
            cdp.call("Emulation.setTouchEmulationEnabled", {"enabled": mobile})
            cdp.call("Page.navigate", {"url": base_url})
            time.sleep(0.55)
            errs: list[str] = []
            for pkey in ("main", "arith", "comp"):
                if pkey != "main":
                    cdp.call("Runtime.evaluate", {"expression": f"document.querySelector('[data-home-page=\"{pkey}\"]')?.click()"})
                    time.sleep(0.12)
                hm = cdp.call("Runtime.evaluate", {"returnByValue": True, "expression": "(() => ({ vw: window.innerWidth, vh: window.innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight }))()"})["result"]["value"]
                if hm["sw"] > hm["vw"] or hm["sh"] > hm["vh"]:
                    errs.append(f"{pkey}溢出({hm['sw']}x{hm['sh']}>{hm['vw']}x{hm['vh']})")
                if pkey == "main" and name in ("home_mobile_390x844_portrait", "home_mobile_844x390_landscape"):
                    shot_home = cdp.call("Page.captureScreenshot", {"format": "png"})
                    (OUT_DIR / f"{name}.png").write_bytes(base64.b64decode(shot_home["data"]))
                if pkey == "arith" and name == "home_mobile_390x844_portrait":
                    shot_a = cdp.call("Page.captureScreenshot", {"format": "png"})
                    (OUT_DIR / f"{name}_arith.png").write_bytes(base64.b64decode(shot_a["data"]))
                if pkey != "main":
                    cdp.call("Runtime.evaluate", {"expression": "document.querySelector('#home-page-' + '" + pkey + "' + ' [data-home-page=\"main\"]')?.click()"})
                    time.sleep(0.08)
            if cdp.console_errors:
                errs.append(f"JS异常({'; '.join(cdp.console_errors)})")
            status = "PASS" if not errs else "FAIL"
            print(f"  [{status}] {name:30s} {w}x{h} (main + arith + comp 3页)" + (f" | 原因: {', '.join(errs)}" if errs else ""))
            if errs:
                failures.append(f"{name}: {', '.join(errs)}")

        cdp.close()
    finally:
        chrome.terminate()
        try:
            chrome.wait(timeout=5)
        except Exception:
            chrome.kill()
        httpd.shutdown()

    if failures:
        print("\n[UI-GATE] 验收未通过，已拦截发布！", file=sys.stderr)
        return 1

    total_cases = len(SCENARIOS) + len(COMP_SCENARIOS) + len(HOME_SCENARIOS)
    print(f"\n[UI-GATE] 全部 {total_cases} 组真机视口（算术 + 综合 + 首页3页菜单 + 深色模式）一屏零滚动验收通过！可以正式发布。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
