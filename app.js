(() => {
  "use strict";

  const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* =========================================================================
     Helpers
     ========================================================================= */
  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function detectOS() {
    const ua = (navigator.userAgent || "").toLowerCase();
    const plat = (navigator.platform || "").toLowerCase();
    if (ua.includes("win") || plat.includes("win")) {
      return { id: "win", label: "Windows" };
    }
    if (ua.includes("mac") || plat.includes("mac")) {
      return { id: "mac", label: "macOS" };
    }
    return { id: "linux", label: "Linux" };
  }

  /* =========================================================================
     ShellCode — dependency-free light-theme shell highlighter
     ========================================================================= */
  function highlightShellLine(line) {
    const trimmed = line.trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("#")) {
      return `<span class="sh-comment">${escapeHtml(line)}</span>`;
    }

    // Split trailing comment outside quotes
    let codePart = line;
    let commentPart = "";
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === "'" && !inDouble) {
        inSingle = !inSingle;
      } else if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
      } else if (ch === "#" && !inSingle && !inDouble && (i === 0 || /\s/.test(line[i - 1]))) {
        codePart = line.slice(0, i);
        commentPart = line.slice(i);
        break;
      }
    }

    // Tokenize codePart
    const tokenRe =
      /(\s+|"[^"]*"|'[^']*'|&&|\|\||>>|<<|\$\(|\||[;>()]|\$\{[^}]+\}|\$[A-Za-z_][A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*=[^\s|;&()]*|[^\s"'|;&()]+)/g;

    let out = "";
    let expectCmd = true;
    let match;

    while ((match = tokenRe.exec(codePart)) !== null) {
      const tok = match[0];

      if (/^\s+$/.test(tok)) {
        out += tok;
        continue;
      }

      if (tok === "|" || tok === "&&" || tok === "||" || tok === ";" || tok === "$(") {
        out += `<span class="sh-op">${escapeHtml(tok)}</span>`;
        expectCmd = true;
        continue;
      }

      if (tok === ">" || tok === ">>" || tok === "<<" || tok === "(" || tok === ")") {
        out += `<span class="sh-op">${escapeHtml(tok)}</span>`;
        continue;
      }

      if (
        (tok.startsWith('"') && tok.endsWith('"')) ||
        (tok.startsWith("'") && tok.endsWith("'"))
      ) {
        out += `<span class="sh-str">${escapeHtml(tok)}</span>`;
        expectCmd = false;
        continue;
      }

      if (/^\$[A-Za-z_{]/.test(tok)) {
        out += `<span class="sh-var">${escapeHtml(tok)}</span>`;
        expectCmd = false;
        continue;
      }

      // VAR=value assignment (optionally with $(...) handled separately)
      if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(tok) && !tok.startsWith("-")) {
        const eqIdx = tok.indexOf("=");
        const name = tok.slice(0, eqIdx + 1);
        const rest = tok.slice(eqIdx + 1);
        out += `<span class="sh-var">${escapeHtml(name)}</span>`;
        if (rest) {
          out += highlightShellLine(rest);
        }
        continue;
      }

      if (tok === "gopass" && expectCmd) {
        out += `<span class="sh-gopass">gopass</span>`;
        expectCmd = false;
        continue;
      }

      if (/^-[-\w=/.]*$/.test(tok)) {
        out += `<span class="sh-flag">${escapeHtml(tok)}</span>`;
        expectCmd = false;
        continue;
      }

      if (expectCmd) {
        if (tok === "sudo") {
          out += `sudo`;
          // Keep expectCmd true so the command after sudo is highlighted too
        } else if (tok === "export") {
          out += `<span class="sh-cmd">export</span>`;
          expectCmd = false;
        } else {
          out += `<span class="sh-cmd">${escapeHtml(tok)}</span>`;
          expectCmd = false;
        }
        continue;
      }

      out += escapeHtml(tok);
    }

    if (commentPart) {
      out += `<span class="sh-comment">${escapeHtml(commentPart)}</span>`;
    }

    return out;
  }

  function highlightShellBlock(raw, showPrompt) {
    const lines = raw.replace(/^\n+|\n+$/g, "").split("\n");
    let heredocEnd = null;

    return lines
      .map((line) => {
        if (heredocEnd !== null) {
          if (line.trim() === heredocEnd) {
            heredocEnd = null;
            return `<span class="sh-op">${escapeHtml(line)}</span>`;
          }
          return `<span class="sh-heredoc">${escapeHtml(line)}</span>`;
        }

        const hdMatch = line.match(/<<-?\s*['"]?([A-Za-z0-9_]+)['"]?/);
        if (hdMatch) {
          heredocEnd = hdMatch[1];
        }

        const trimmed = line.trim();
        if (!trimmed) return "";
        if (trimmed.startsWith("#")) {
          return `<span class="sh-comment">${escapeHtml(line)}</span>`;
        }

        const prefix = showPrompt ? `<span class="sh-prompt">$</span>` : "";
        return prefix + highlightShellLine(line);
      })
      .join("\n");
  }

  function hydrateCodeBlocks() {
    document.querySelectorAll("[data-shell]").forEach((el) => {
      const raw = el.dataset.raw !== undefined ? el.dataset.raw : el.textContent;
      el.dataset.raw = raw;
      const showPrompt = el.dataset.prompt !== "false";
      el.innerHTML = highlightShellBlock(raw, showPrompt);
    });
  }

  /* =========================================================================
     OS Detection & Adaptive Install Commands
     ========================================================================= */
  function applyOSDefaults() {
    const os = detectOS();

    const heroOsLabel = document.getElementById("hero-os-label");
    if (heroOsLabel) {
      heroOsLabel.textContent = os.label;
    }

    const heroInstallCode = document.getElementById("hero-install-code");
    const heroInstallCopy = document.getElementById("hero-install-copy");
    const ctaInstallCode = document.getElementById("cta-install-code");
    const ctaInstallCopy = document.getElementById("cta-install-copy");

    const singleCmd =
      os.id === "win"
        ? "winget install -e --source winget --id gopass.gopass"
        : "brew install gopass";
    const comboCmd = `${singleCmd} && gopass setup`;

    if (heroInstallCode) {
      heroInstallCode.dataset.raw = singleCmd;
      heroInstallCode.innerHTML = highlightShellBlock(singleCmd, true);
    }
    if (heroInstallCopy) {
      heroInstallCopy.dataset.copy = singleCmd;
    }
    if (ctaInstallCode) {
      ctaInstallCode.dataset.raw = comboCmd;
      ctaInstallCode.innerHTML = highlightShellBlock(comboCmd, true);
    }
    if (ctaInstallCopy) {
      ctaInstallCopy.dataset.copy = comboCmd;
    }

    // Select initial Step 1 tab based on OS
    if (os.id === "win") {
      activateTab("install-tabs", "tab-windows");
    }
  }

  /* =========================================================================
     Copy Button (Clipboard API + textarea fallback)
     ========================================================================= */
  const COPY_ICON = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
  const CHECK_ICON = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // fall through to textarea fallback
      }
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.pointerEvents = "none";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function initCopyButtons() {
    document.querySelectorAll(".copy-btn").forEach((btn) => {
      btn.innerHTML = COPY_ICON;
      let timer = null;

      btn.addEventListener("click", async () => {
        let text = btn.dataset.copy;
        if (!text) {
          const panel = btn.closest(".code-panel-body, .code-panel");
          const codeEl = panel && panel.querySelector("[data-raw], code");
          if (codeEl) {
            text = (codeEl.dataset.raw || codeEl.textContent || "").trim();
          }
        }
        if (!text) return;

        await copyText(text);
        btn.classList.add("is-copied");
        btn.innerHTML = CHECK_ICON;
        btn.setAttribute("aria-label", "Copied to clipboard");

        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          btn.classList.remove("is-copied");
          btn.innerHTML = COPY_ICON;
          btn.setAttribute("aria-label", "Copy command");
        }, 1500);
      });
    });
  }

  /* =========================================================================
     Accessible Pill Tabs
     ========================================================================= */
  function activateTab(groupId, tabId) {
    const group = document.getElementById(groupId);
    if (!group) return;
    const tabs = Array.from(group.querySelectorAll('[role="tab"]'));
    tabs.forEach((tab) => {
      const active = tab.id === tabId;
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.setAttribute("tabindex", active ? "0" : "-1");
      const panelId = tab.getAttribute("aria-controls");
      const panel = panelId && document.getElementById(panelId);
      if (panel) {
        panel.hidden = !active;
      }
    });
  }

  function initTabs() {
    document.querySelectorAll('[role="tablist"][data-tabs]').forEach((tablist) => {
      const groupId = tablist.id;
      const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));

      tabs.forEach((tab, idx) => {
        tab.addEventListener("click", () => {
          activateTab(groupId, tab.id);
        });

        tab.addEventListener("keydown", (e) => {
          let nextIdx = null;
          if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
          else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
          else if (e.key === "Home") nextIdx = 0;
          else if (e.key === "End") nextIdx = tabs.length - 1;

          if (nextIdx !== null) {
            e.preventDefault();
            const target = tabs[nextIdx];
            activateTab(groupId, target.id);
            target.focus();
          }
        });
      });
    });
  }

  /* =========================================================================
     Interactive Hero Terminal
     ========================================================================= */
  const TERMINAL_SCENES = [
    {
      id: "retrieve",
      lines: [
        { type: "cmd", text: "gopass find aws" },
        { type: "out", text: "work/aws/console" },
        { type: "out", text: "work/aws/deploy-key" },
        { type: "cmd", text: "gopass show -c work/aws/console" },
        { type: "ok", text: "Copied work/aws/console. Clipboard clears in 45s." },
        { type: "cmd", text: "gopass otp -c work/aws/console" },
        { type: "ok", text: "Copied one-time code to clipboard." },
      ],
    },
    {
      id: "generate",
      lines: [
        { type: "cmd", text: "gopass generate -c web/example.com 24" },
        { type: "ok", text: "Generated a 24 character password for web/example.com" },
        { type: "cmd", text: "gopass generate -p --generator xkcd laptop/disk 5" },
        { type: "out", text: "The generated password for laptop/disk is:" },
        { type: "chip", text: "pivot-lantern-quiet-ember-ocean" },
        { type: "cmd", text: "gopass history web/example.com" },
        { type: "out", text: "a1f3c9e  2 minutes ago  Save secret web/example.com" },
      ],
    },
    {
      id: "inject",
      lines: [
        { type: "cmd", text: "gopass env ci/aws ./deploy.sh" },
        { type: "out", text: "→ deploying to eu-west-1 … done" },
        {
          type: "cmd",
          text: "gopass env --stdin ci/registry docker login -u bot --password-stdin ghcr.io",
        },
        { type: "out", text: "Login Succeeded" },
        { type: "cmd", text: "export TOKEN=$(gopass show -o ci/github-token)" },
      ],
    },
    {
      id: "share",
      lines: [
        { type: "cmd", text: "gopass clone git@git.example.org:platform/secrets.git work" },
        { type: "ok", text: "Cloned and mounted as work/" },
        { type: "cmd", text: "gopass recipients add --store=work dana@example.org" },
        { type: "ok", text: "Re-encrypted 42 secrets for 4 recipients" },
        { type: "cmd", text: "gopass sync" },
        { type: "ok", text: "work: pushed 1 commit" },
      ],
    },
  ];

  function initTerminal() {
    const body = document.getElementById("hero-terminal-body");
    const tabEls = Array.from(document.querySelectorAll(".terminal-tab"));
    const replayBtn = document.getElementById("terminal-replay");
    if (!body || !tabEls.length) return;

    let currentIdx = 0;
    let autoPlay = !REDUCED_MOTION;
    let runId = 0;
    const timers = new Set();

    function clearAllTimers() {
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
    }

    function wait(ms) {
      return new Promise((resolve) => {
        const id = setTimeout(() => {
          timers.delete(id);
          resolve();
        }, ms);
        timers.add(id);
      });
    }

    function renderStaticLine(line) {
      const div = document.createElement("div");
      div.className = "term-line";
      if (line.type === "cmd") {
        div.innerHTML = `<span class="sh-prompt">$</span>${highlightShellLine(line.text)}`;
      } else if (line.type === "ok") {
        div.className += " term-out";
        div.innerHTML = `<span class="term-ok-check">✔</span>${escapeHtml(line.text)}`;
      } else if (line.type === "chip") {
        div.innerHTML = `<span class="term-chip">${escapeHtml(line.text)}</span>`;
      } else {
        div.className += " term-out";
        div.textContent = line.text;
      }
      return div;
    }

    function appendDonePrompt() {
      const div = document.createElement("div");
      div.className = "term-line";
      div.innerHTML = `<span class="sh-prompt">$</span><span class="term-caret" aria-hidden="true"></span>`;
      body.appendChild(div);
    }

    function setTabUI(idx) {
      tabEls.forEach((el, i) => {
        el.setAttribute("aria-selected", i === idx ? "true" : "false");
      });
    }

    async function playScene(idx) {
      clearAllTimers();
      const myRun = ++runId;
      currentIdx = idx;
      setTabUI(idx);
      body.innerHTML = "";

      const scene = TERMINAL_SCENES[idx];

      if (REDUCED_MOTION) {
        scene.lines.forEach((line) => body.appendChild(renderStaticLine(line)));
        return;
      }

      for (const line of scene.lines) {
        if (myRun !== runId) return;

        if (line.type === "cmd") {
          const row = document.createElement("div");
          row.className = "term-line";
          const promptSpan = document.createElement("span");
          promptSpan.className = "sh-prompt";
          promptSpan.textContent = "$";
          const cmdSpan = document.createElement("span");
          const caret = document.createElement("span");
          caret.className = "term-caret";
          caret.setAttribute("aria-hidden", "true");

          row.appendChild(promptSpan);
          row.appendChild(cmdSpan);
          row.appendChild(caret);
          body.appendChild(row);

          for (let c = 1; c <= line.text.length; c++) {
            if (myRun !== runId) return;
            cmdSpan.innerHTML = highlightShellLine(line.text.slice(0, c));
            const delay = 16 + Math.random() * 26;
            await wait(delay);
          }

          if (myRun !== runId) return;
          await wait(240);
          if (myRun !== runId) return;
          caret.remove();
        } else {
          await wait(170 + Math.random() * 30);
          if (myRun !== runId) return;
          body.appendChild(renderStaticLine(line));
        }
      }

      if (myRun !== runId) return;
      appendDonePrompt();

      if (autoPlay) {
        await wait(3600);
        if (myRun !== runId) return;
        playScene((idx + 1) % TERMINAL_SCENES.length);
      }
    }

    tabEls.forEach((btn, idx) => {
      btn.addEventListener("click", () => {
        autoPlay = false;
        playScene(idx);
      });
    });

    if (replayBtn) {
      replayBtn.addEventListener("click", () => {
        autoPlay = false;
        playScene(currentIdx);
      });
    }

    playScene(0);
  }

  /* =========================================================================
     Live GitHub Stats (Progressive Enhancement with sessionStorage cache)
     ========================================================================= */
  const STATS_KEY = "gopass-gh-stats";
  const STATS_TTL_MS = 15 * 60 * 1000;

  function formatStars(count) {
    if (typeof count !== "number" || !Number.isFinite(count)) return null;
    if (count >= 1000) {
      return `${(count / 1000).toFixed(1)}k`;
    }
    return String(count);
  }

  function applyStats(stats) {
    if (!stats) return;
    const starEl = document.getElementById("gh-stars-count");
    const relEl = document.getElementById("hero-release");
    if (starEl && stats.stars) {
      starEl.textContent = stats.stars;
    }
    if (relEl && stats.version) {
      relEl.textContent = `Latest release ${stats.version}`;
    }
  }

  async function fetchGithubStats() {
    try {
      const cached = sessionStorage.getItem(STATS_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && Date.now() - parsed.ts < STATS_TTL_MS) {
          applyStats(parsed);
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);

    try {
      const [repoRes, relRes] = await Promise.all([
        fetch("https://api.github.com/repos/gopasspw/gopass", {
          signal: controller.signal,
          headers: { Accept: "application/vnd.github+json" },
        }),
        fetch("https://api.github.com/repos/gopasspw/gopass/releases/latest", {
          signal: controller.signal,
          headers: { Accept: "application/vnd.github+json" },
        }),
      ]);

      const stats = { ts: Date.now() };
      if (repoRes.ok) {
        const repo = await repoRes.json();
        const formatted = formatStars(repo.stargazers_count);
        if (formatted) stats.stars = formatted;
      }
      if (relRes.ok) {
        const rel = await relRes.json();
        if (typeof rel.tag_name === "string" && rel.tag_name) {
          stats.version = rel.tag_name;
        }
      }

      if (stats.stars || stats.version) {
        applyStats(stats);
        try {
          sessionStorage.setItem(STATS_KEY, JSON.stringify(stats));
        } catch {
          // Ignore storage quota errors
        }
      }
    } catch {
      // Offline or rate-limited: fallback markup remains intact
    } finally {
      clearTimeout(timeout);
    }
  }

  /* =========================================================================
     Mobile Navigation
     ========================================================================= */
  function initMobileNav() {
    const btn = document.getElementById("nav-menu-btn");
    const drawer = document.getElementById("mobile-nav");
    if (!btn || !drawer) return;

    btn.addEventListener("click", () => {
      const open = drawer.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });

    drawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        drawer.classList.remove("is-open");
        btn.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* =========================================================================
     Boot
     ========================================================================= */
  document.addEventListener("DOMContentLoaded", () => {
    hydrateCodeBlocks();
    applyOSDefaults();
    initCopyButtons();
    initTabs();
    initTerminal();
    initMobileNav();
    fetchGithubStats();
  });
})();
