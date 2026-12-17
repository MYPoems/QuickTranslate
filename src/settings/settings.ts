import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { organizeSettings, loadAppearance, appearanceFromForm, selectSettingsPanel } from "./layout";
import { attachShortcutRecorder } from "./shortcut";
import { formatCapture } from "./diagnostics";
import { mountOnboarding } from "./onboarding";
import { formatGlossary, languageNames, languages, parseGlossary } from "../languages";
import type {
  AppError,
  DiagnosticsView,
  PaddleOcrPluginStatus,
  SettingsBackup,
  SettingsView,
  UpdateInfo,
  UpdateSettings,
  UpdateProgress,
  Language,
} from "../types";
import "./settings.css";

const root = document.querySelector<HTMLElement>("#app")!;
let apiKeyConfigured = false;
let cloudOcrApiKeyConfigured = false;
let paddleOcrInstalled = false;
let updateState: UpdateProgress = { phase: "idle", version: "", downloaded: 0, message: "", releaseNotes: "" };
let formBusy = false;
let keyStatusTimer = 0;
// Each category's field values as last loaded or saved; a difference means unsaved changes.
let cleanState = new Map<string, string>();
const cloudOcrApiKeyUrl = "https://bailian.console.aliyun.com/?tab=model#/api-key";
const providerPresets: Record<string, { baseUrl: string; model: string }> = {
  "OpenAI Compatible": { baseUrl: "https://api.openai.com/v1", model: "gpt-4.1-mini" },
  "阿里云百炼": {
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen3.8-flash",
  },
  "Anthropic Claude": { baseUrl: "https://api.anthropic.com/v1", model: "claude-haiku-5-5" },
  DeepSeek: { baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  Ollama: { baseUrl: "http://localhost:11434/v1", model: "qwen2.5:3b" },
  "LM Studio": { baseUrl: "http://localhost:1234/v1", model: "local-model" },
};

export function mountSettings(): void {
  root.innerHTML = `
    <section class="settings-shell">
      <header>
        <p class="eyebrow">QUICKTRANSLATE</p>
        <h1>设置</h1>
        <p class="subtitle">配置 OpenAI-compatible 翻译服务。API Key 仅保存到 Windows 凭据管理器。</p>
      </header>
      <form id="settings-form">
        <label>服务商
          <select name="provider">
            <option>OpenAI Compatible</option>
            <option>阿里云百炼</option>
            <option>Anthropic Claude</option>
            <option>DeepSeek</option>
            <option>Ollama</option>
            <option>LM Studio</option>
            <option>自定义</option>
          </select>
        </label>
        <label>服务地址<input name="baseUrl" type="url" required placeholder="https://api.openai.com/v1" /></label>
        <label>模型<input name="model" required placeholder="gpt-4.1-mini" /></label>
        <label>API Key<input name="apiKey" type="password" autocomplete="off" placeholder="留空则不修改；本地模型可留空" /></label>
        <section class="ocr-card translation-card">
          <strong>语言与用词</strong>
          <div class="language-pair">
            <label>我阅读的语言<select name="primaryLanguage"></select></label>
            <label>它译成<select name="secondaryLanguage"></select></label>
          </div>
          <p>其他语言的文字都会译成你阅读的语言；这种语言的文字译成右边选的语言。在悬浮窗的“更多”里可以为单次翻译另选目标语言。</p>
          <label>术语表<textarea name="glossary" rows="4" spellcheck="false" placeholder="每行一条：原文 = 译文&#10;pipeline = 流水线"></textarea></label>
          <p>只有出现在原文里的术语才会随请求发送，最多 200 条。</p>
          <label>附加翻译要求<textarea name="translationInstructions" rows="2" maxlength="600" placeholder="例如：使用正式书面语；人名保留原文"></textarea></label>
          <p>会附加在固定的翻译指令之后，不改变输出格式。修改术语表或附加要求后，已缓存的译文不会再被使用。</p>
        </section>
        <div class="shortcut-field"><label>划词翻译快捷键<input name="globalShortcut" required readonly placeholder="Alt+Q" aria-describedby="globalShortcut-hint" /></label><p id="globalShortcut-hint" class="field-hint" role="status"></p></div>
        <div class="shortcut-field"><label>截图翻译快捷键<input name="ocrShortcut" required readonly placeholder="Alt+W" aria-describedby="ocrShortcut-hint" /></label><p id="ocrShortcut-hint" class="field-hint" role="status"></p></div>
        <section class="ocr-card">
          <div>
            <strong>OCR 识别引擎</strong>
            <p>推荐云端视觉 OCR；Windows OCR 与本地插件用于离线或云端不可用时手动切换。</p>
          </div>
          <label>识别方案
            <select name="ocrEngine">
              <option value="cloud">云端视觉 OCR（推荐，自备 API Key）</option>
              <option value="windows">Windows OCR（内置离线替代）</option>
              <option value="paddle">PP-OCRv6 Small（本地离线替代）</option>
            </select>
          </label>
          <div id="windows-ocr-options" class="ocr-options">
            <label>Windows OCR 语言
              <select name="ocrLanguage">
                <option value="auto">自动（跟随 Windows 语言）</option>
                <option value="chinese">简体中文 + 英文</option>
                <option value="english">英文</option>
              </select>
            </label>
            <p>应用会自动放大小字，并对原图与增强图进行双路识别。</p>
          </div>
          <div id="paddle-ocr-options" class="ocr-options" hidden>
            <div class="plugin-row">
              <div>
                <strong>PP-OCRv6 Small 插件</strong>
                <p id="paddle-plugin-status">正在读取插件状态…</p>
              </div>
              <button id="toggle-paddle-plugin" type="button" class="secondary">安装插件</button>
            </div>
            <p>模型在本机运行，截图不会上传；首次初始化可能需要数秒。</p>
          </div>
          <div id="cloud-ocr-options" class="ocr-options" hidden>
            <p class="privacy-warning">云端模式会把所选截图发送给你配置的服务商，仅在已配置 Key 且你主动框选截图时发送。不希望上传时请改用离线方案。</p>
            <label>云端 OCR 服务地址<input name="cloudOcrBaseUrl" type="url" placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1" /></label>
            <label>云端 OCR 模型<input name="cloudOcrModel" placeholder="qwen3.5-ocr" /></label>
            <label>云端 OCR API Key<input name="cloudOcrApiKey" type="password" autocomplete="off" placeholder="留空则不修改" /></label>
            <p id="cloud-key-status" class="key-status"></p>
            <label class="checkbox-row"><input name="clearCloudOcrApiKey" type="checkbox" />删除这个服务地址已保存的云端 OCR API Key</label>
            <div class="cloud-help">
              <button id="test-cloud-ocr" type="button" class="secondary">测试云端 OCR 连接</button>
              <button id="open-cloud-key-page" type="button" class="secondary">打开 API Key 申请页面</button>
            </div>
            <p>推荐阿里云百炼 qwen3.5-ocr。测试只发送一张内置的小图片，不会上传你的屏幕内容，可能产生少量费用。</p>
          </div>
        </section>
        <div class="preference-card">
          <label class="checkbox-row"><input name="autoStartEnabled" type="checkbox" />开机自动启动</label>
          <p>登录 Windows 后在后台启动 QuickTranslate，不主动显示窗口。</p>
        </div>
        <div class="maintenance-card">
          <div>
            <strong>本地翻译缓存</strong>
            <p>最多保留 1000 条译文，用来加快重复翻译。清理缓存不会删除翻译历史和收藏。</p>
          </div>
          <button id="clear-cache" type="button" class="secondary">清理缓存</button>
        </div>
        <details class="diagnostics-card">
          <summary>诊断信息（不包含 API Key）</summary>
          <pre id="diagnostics">展开后读取诊断信息</pre>
          <button id="copy-diagnostics" type="button" class="secondary">复制诊断信息</button>
        </details>
        <div class="maintenance-card">
          <div>
            <strong>应用更新</strong>
            <p id="update-status">从 GitHub Releases 检查正式版本。</p>
            <progress id="update-progress" hidden></progress>
            <details id="release-notes" hidden><summary>更新说明</summary><p id="release-notes-text"></p></details>
          </div>
          <div class="update-actions">
            <button id="check-update" type="button" class="secondary">检查更新</button>
            <button id="download-update" type="button" class="secondary" hidden>下载并校验</button>
            <button id="cancel-update" type="button" class="secondary" hidden>取消下载</button>
            <button id="install-update" type="button" class="primary" hidden>安装更新…</button>
          </div>
        </div>
        <dialog id="install-dialog">
          <h2>确认安装更新</h2><p id="install-confirm-text"></p>
          <p>签名校验已通过。安装前会自动备份设置、悬浮窗尺寸及翻译历史。安装时应用会退出，完成后重新启动。API Key 保留在 Windows 凭据管理器，不写入备份。</p>
          <div class="backup-actions"><button id="defer-install" type="button" class="secondary">暂不安装</button><button id="confirm-install" type="button" class="primary">确认安装</button></div>
        </dialog>
        <details class="backup-card">
          <summary>设置备份与恢复（不包含 API Key）</summary>
          <textarea id="settings-backup" rows="8" spellcheck="false" placeholder="导出的 JSON 会显示在这里；也可粘贴备份后载入表单。"></textarea>
          <div class="backup-actions">
            <button id="export-settings" type="button" class="secondary">导出并复制</button>
            <button id="import-settings" type="button" class="secondary">载入到表单</button>
          </div>
        </details>
        <label class="checkbox-row"><input name="clearApiKey" type="checkbox" />删除这个服务地址已保存的 API Key</label>
        <p id="key-status" class="key-status"></p>
        <p id="status" class="status" role="status"></p>
        <div id="translation-actions" class="cloud-help"><button id="test" type="button" class="secondary">测试连接</button></div>
        <div class="form-actions">
          <button id="discard" type="button" class="secondary" hidden>放弃更改</button>
          <button id="save" type="submit" class="primary">保存</button>
        </div>
      </form>
    </section>`;

  const form = root.querySelector<HTMLFormElement>("#settings-form")!;
  for (const name of ["primaryLanguage", "secondaryLanguage"]) {
    const select = form.elements.namedItem(name) as HTMLSelectElement;
    for (const language of languages) select.add(new Option(languageNames[language], language));
  }
  organizeSettings(root, form);
  root.querySelector("#test-cloud-ocr")!.addEventListener("click", () => void testCloudOcr(form));
  for (const [name, other] of [["globalShortcut", "ocrShortcut"], ["ocrShortcut", "globalShortcut"]]) {
    attachShortcutRecorder(form.elements.namedItem(name) as HTMLInputElement, form.elements.namedItem(other) as HTMLInputElement, root.querySelector<HTMLElement>(`#${name}-hint`)!);
  }
  form.addEventListener("input", () => refreshDirty(form));
  form.addEventListener("change", () => refreshDirty(form));
  root.querySelector("#discard")!.addEventListener("click", () => void discard(form));
  (form.elements.namedItem("cloudOcrBaseUrl") as HTMLInputElement).addEventListener("input", () => scheduleKeyStatus(form));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const invalid = Array.from(form.querySelectorAll<HTMLInputElement>("input, select, textarea")).find(input => !input.disabled && !input.validity.valid);
    if (invalid) { selectSettingsPanel(form, invalid.closest<HTMLElement>("[data-settings-panel]")?.dataset.settingsPanel || "translation"); form.reportValidity(); return; }
    void save(form);
  });
  root.querySelector<HTMLButtonElement>("#test")!.addEventListener("click", () => void test(form));
  (form.elements.namedItem("provider") as HTMLSelectElement).addEventListener("change", () =>
    applyProviderPreset(form),
  );
  (form.elements.namedItem("baseUrl") as HTMLInputElement).addEventListener("input", () => {
    refreshKeyStatus(form);
    scheduleKeyStatus(form);
  });
  (form.elements.namedItem("ocrEngine") as HTMLSelectElement).addEventListener("change", () =>
    refreshOcrPanels(form),
  );
  root
    .querySelector<HTMLButtonElement>("#toggle-paddle-plugin")!
    .addEventListener("click", () => void togglePaddlePlugin());
  root
    .querySelector<HTMLButtonElement>("#open-cloud-key-page")!
    .addEventListener("click", () => void openKeyPage());
  root
    .querySelector<HTMLButtonElement>("#clear-cache")!
    .addEventListener("click", () => void clearCache());
  root
    .querySelector<HTMLDetailsElement>(".diagnostics-card")!
    .addEventListener("toggle", (event) => {
      if ((event.currentTarget as HTMLDetailsElement).open) void loadDiagnostics();
    });
  root
    .querySelector<HTMLButtonElement>("#copy-diagnostics")!
    .addEventListener("click", () => void copyDiagnostics());
  root
    .querySelector<HTMLButtonElement>("#check-update")!
    .addEventListener("click", () => void checkUpdates());
  root.querySelector("#download-update")!.addEventListener("click", () => void downloadUpdate());
  root.querySelector("#cancel-update")!.addEventListener("click", () => void invoke("cancel_update_download").catch(error => setStatus(errorMessage(error), "error")));
  root.querySelector("#install-update")!.addEventListener("click", () => {
    root.querySelector("#install-confirm-text")!.textContent = `即将从当前版本升级到 v${updateState.version}。是否现在安装？未保存的表单更改不会进入备份，请先保存。`;
    root.querySelector<HTMLDialogElement>("#install-dialog")!.showModal();
  });
  root.querySelector("#defer-install")!.addEventListener("click", () => root.querySelector<HTMLDialogElement>("#install-dialog")!.close());
  root.querySelector("#confirm-install")!.addEventListener("click", () => void confirmInstall());
  void listen<UpdateProgress>("update-progress", ({ payload }) => renderUpdate(payload)).then(() => invoke<UpdateProgress>("get_update_state").then(renderUpdate)).catch(error => setStatus(errorMessage(error), "error"));
  root
    .querySelector<HTMLButtonElement>("#export-settings")!
    .addEventListener("click", () => void exportSettings());
  root
    .querySelector<HTMLButtonElement>("#import-settings")!
    .addEventListener("click", () => void importSettings(form));
  void load(form).then(async () => {
    await mountOnboarding(root, {
      providers: Object.keys(providerPresets),
      isLocal: provider => isLocalBaseUrl(providerPresets[provider]?.baseUrl || ""),
      chooseProvider: provider => { setInput(form, "provider", provider); applyProviderPreset(form); refreshDirty(form); },
      enterKey: key => { setInput(form, "apiKey", key); refreshDirty(form); },
      formValue: () => formValue(form),
      save: () => save(form),
    });
  });
}

async function load(form: HTMLFormElement): Promise<void> {
  setStatus("正在读取设置…", "neutral");
  try {
    const settings = await invoke<SettingsView>("get_settings");
    loadAppearance(form, settings.appearance);
    setInput(form, "provider", settings.provider);
    setInput(form, "baseUrl", settings.baseUrl);
    setInput(form, "model", settings.model);
    setInput(form, "globalShortcut", settings.globalShortcut);
    setInput(form, "ocrShortcut", settings.ocrShortcut);
    setInput(form, "ocrEngine", settings.ocrEngine);
    setInput(form, "ocrLanguage", settings.ocrLanguage);
    setInput(form, "cloudOcrBaseUrl", settings.cloudOcrBaseUrl);
    setInput(form, "cloudOcrModel", settings.cloudOcrModel);
    loadTranslation(form, settings.translation);
    setCheckbox(form, "autoStartEnabled", settings.autoStartEnabled);
    apiKeyConfigured = settings.apiKeyConfigured;
    cloudOcrApiKeyConfigured = settings.cloudOcrApiKeyConfigured;
    paddleOcrInstalled = settings.paddleOcrInstalled;
    updateKeyStatus(settings.apiKeyConfigured, isLocalBaseUrl(settings.baseUrl));
    updateCloudKeyStatus();
    updatePaddlePluginStatus({
      installed: settings.paddleOcrInstalled,
      version: "PP-OCRv6 Small",
      installedBytes: settings.paddleOcrInstalled ? 31_211_520 : 0,
      downloadBytes: 31_211_520,
    });
    refreshOcrPanels(form);
    clearKeyInputs(form);
    markClean(form);
    setStatus("", "neutral");
  } catch (error) {
    setStatus(errorMessage(error), "error");
  }
}

function clearKeyInputs(form: HTMLFormElement): void {
  for (const name of ["apiKey", "cloudOcrApiKey"]) setInput(form, name, "");
  for (const name of ["clearApiKey", "clearCloudOcrApiKey"]) setCheckbox(form, name, false);
}

// One string per category describing every field in it, so that categories with unsaved
// changes can be told apart.
function panelStates(form: HTMLFormElement): Map<string, string> {
  const states = new Map<string, string>();
  form.querySelectorAll<HTMLElement>("[data-settings-panel]").forEach(panel => {
    const fields = Array.from(panel.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input[name], select[name], textarea[name]"));
    states.set(panel.dataset.settingsPanel!, fields.map(field => `${field.name}=${field instanceof HTMLInputElement && field.type === "checkbox" ? field.checked : field.value}`).join("\n"));
  });
  return states;
}

function markClean(form: HTMLFormElement): void {
  cleanState = panelStates(form);
  refreshDirty(form);
}

function refreshDirty(form: HTMLFormElement): void {
  const current = panelStates(form);
  let dirty = false;
  form.querySelectorAll<HTMLElement>("[data-settings-tab]").forEach(tab => {
    const changed = current.get(tab.dataset.settingsTab!) !== cleanState.get(tab.dataset.settingsTab!);
    tab.dataset.dirty = String(changed);
    tab.setAttribute("aria-label", changed ? `${tab.textContent}（有未保存的更改）` : tab.textContent || "");
    dirty ||= changed;
  });
  root.querySelector<HTMLButtonElement>("#save")!.disabled = !dirty || formBusy;
  root.querySelector<HTMLButtonElement>("#discard")!.hidden = !dirty;
  form.dataset.dirty = String(dirty);
}

async function discard(form: HTMLFormElement): Promise<void> {
  form.querySelectorAll("[aria-invalid]").forEach(field => field.removeAttribute("aria-invalid"));
  await load(form);
  markClean(form);
  setStatus("已恢复为上次保存的设置", "neutral");
}

// The key shown as "saved" is the one for the address in the form, which changes as the
// user edits it or picks another provider.
function scheduleKeyStatus(form: HTMLFormElement): void {
  window.clearTimeout(keyStatusTimer);
  keyStatusTimer = window.setTimeout(() => void loadKeyStatus(form), 250);
}

async function loadKeyStatus(form: HTMLFormElement): Promise<void> {
  const value = formValue(form);
  try {
    const status = await invoke<{ apiKeyConfigured: boolean; cloudOcrApiKeyConfigured: boolean } | undefined>("get_key_status", { baseUrl: value.baseUrl, cloudOcrBaseUrl: value.cloudOcrBaseUrl });
    if (!status) return;
    apiKeyConfigured = status.apiKeyConfigured;
    cloudOcrApiKeyConfigured = status.cloudOcrApiKeyConfigured;
    refreshKeyStatus(form);
    updateCloudKeyStatus();
  } catch { /* The status line keeps what it showed; saving reports real problems. */ }
}

/** Saves the form; resolves to whether everything was saved. */
async function save(form: HTMLFormElement): Promise<boolean> {
  setBusy(true);
  setStatus("正在保存…", "neutral");
  try {
    const settings = await invoke<SettingsView>("save_settings", { update: formValue(form) });
    loadAppearance(form, settings.appearance);
    (form.elements.namedItem("apiKey") as HTMLInputElement).value = "";
    (form.elements.namedItem("clearApiKey") as HTMLInputElement).checked = false;
    (form.elements.namedItem("cloudOcrApiKey") as HTMLInputElement).value = "";
    (form.elements.namedItem("clearCloudOcrApiKey") as HTMLInputElement).checked = false;
    setCheckbox(form, "autoStartEnabled", settings.autoStartEnabled);
    apiKeyConfigured = settings.apiKeyConfigured;
    cloudOcrApiKeyConfigured = settings.cloudOcrApiKeyConfigured;
    paddleOcrInstalled = settings.paddleOcrInstalled;
    updateKeyStatus(settings.apiKeyConfigured, isLocalBaseUrl(settings.baseUrl));
    updateCloudKeyStatus();
    refreshOcrPanels(form);
    markClean(form);
    setStatus("设置已保存，快捷键和开机启动立即生效", "success");
    return true;
  } catch (error) {
    reportError(form, error);
    return false;
  } finally {
    setBusy(false);
  }
}

async function test(form: HTMLFormElement): Promise<void> {
  setBusy(true);
  setStatus("正在测试连接…", "neutral");
  try {
    await invoke<string>("test_provider", { update: formValue(form) });
    setStatus("连接成功", "success");
  } catch (error) {
    reportError(form, error);
  } finally {
    setBusy(false);
  }
}

async function clearCache(): Promise<void> {
  setBusy(true);
  setStatus("正在清理本地缓存…", "neutral");
  try {
    const removed = await invoke<number>("clear_translation_cache");
    setStatus(`已清理 ${removed} 条缓存`, "success");
  } catch (error) {
    setStatus(errorMessage(error), "error");
  } finally {
    setBusy(false);
  }
}

async function loadDiagnostics(): Promise<string> {
  const output = root.querySelector<HTMLElement>("#diagnostics")!;
  output.textContent = "正在读取…";
  try {
    const diagnostics = await invoke<DiagnosticsView>("get_diagnostics");
    const text = formatDiagnostics(diagnostics);
    output.textContent = text;
    return text;
  } catch (error) {
    const message = errorMessage(error);
    output.textContent = message;
    throw error;
  }
}

async function copyDiagnostics(): Promise<void> {
  setBusy(true);
  try {
    const text = await loadDiagnostics();
    await invoke("copy_translation", { text });
    setStatus("诊断信息已复制（不包含 API Key）", "success");
  } catch (error) {
    setStatus(errorMessage(error), "error");
  } finally {
    setBusy(false);
  }
}

async function checkUpdates(): Promise<void> {
  const output = root.querySelector<HTMLElement>("#update-status")!;
  setBusy(true);
  output.textContent = "正在检查 GitHub Releases…";
  try {
    const update = await invoke<UpdateInfo>("check_for_updates");
    if (update.updateAvailable) {
      output.textContent = `发现 v${update.latestVersion}，可下载并校验后安装。`;
    } else {
      output.textContent = `当前 v${update.currentVersion} 已是最新正式版。`;
    }
  } catch (error) {
    output.textContent = errorMessage(error);
  } finally {
    setBusy(false);
  }
}

async function exportSettings(): Promise<void> {
  setBusy(true);
  try {
    const backup = await invoke<string>("export_settings_backup");
    root.querySelector<HTMLTextAreaElement>("#settings-backup")!.value = backup;
    await invoke("copy_translation", { text: backup });
    setStatus("设置备份已复制（不包含 API Key）", "success");
  } catch (error) {
    setStatus(errorMessage(error), "error");
  } finally {
    setBusy(false);
  }
}

async function importSettings(form: HTMLFormElement): Promise<void> {
  const contents = root.querySelector<HTMLTextAreaElement>("#settings-backup")!.value.trim();
  if (!contents) {
    setStatus("请先粘贴设置备份 JSON", "error");
    return;
  }
  setBusy(true);
  try {
    const backup = await invoke<SettingsBackup>("import_settings_backup", { contents });
    setInput(form, "provider", backup.provider);
    setInput(form, "baseUrl", backup.baseUrl);
    setInput(form, "model", backup.model);
    setInput(form, "globalShortcut", backup.globalShortcut);
    setInput(form, "ocrShortcut", backup.ocrShortcut);
    setInput(form, "ocrEngine", backup.ocrEngine);
    setInput(form, "ocrLanguage", backup.ocrLanguage);
    setInput(form, "cloudOcrBaseUrl", backup.cloudOcrBaseUrl);
    setInput(form, "cloudOcrModel", backup.cloudOcrModel);
    loadTranslation(form, backup.translation);
    setCheckbox(form, "autoStartEnabled", backup.autoStartEnabled);
    loadAppearance(form, backup.appearance);
    refreshKeyStatus(form);
    refreshOcrPanels(form);
    refreshDirty(form);
    scheduleKeyStatus(form);
    setStatus("备份已载入表单，请确认后点击保存", "success");
  } catch (error) {
    reportError(form, error);
  } finally {
    setBusy(false);
  }
}

function formatDiagnostics(value: DiagnosticsView): string {
  const lines = [
    `QuickTranslate ${value.appVersion}`,
    `Provider: ${value.provider}`,
    `Base URL: ${value.baseUrl}`,
    `Model: ${value.model}`,
    `OCR engine: ${value.ocrEngine}`,
    `OCR language: ${value.ocrLanguage}`,
    `PaddleOCR installed: ${value.paddleOcrInstalled ? "yes" : "no"}`,
    `Cloud OCR model: ${value.cloudOcrModel}`,
    `Cloud OCR API Key configured: ${value.cloudOcrApiKeyConfigured ? "yes" : "no"}`,
    `API Key configured: ${value.apiKeyConfigured ? "yes" : "no"}`,
    `Cache entries: ${value.cacheEntries}`,
    `History entries: ${value.historyEntries ?? "?"}`,
    `Settings: ${value.settingsPath}`,
    `Cache: ${value.cachePath}`,
  ];
  if (value.lastError) lines.push(`Last error: ${value.lastError.code} - ${value.lastError.message}`);
  lines.push("", ...formatCapture(value.lastCapture));
  return lines.join("\n");
}

function formValue(form: HTMLFormElement): UpdateSettings {
  const data = new FormData(form);
  const apiKey = String(data.get("apiKey") || "").trim();
  const cloudOcrApiKey = String(data.get("cloudOcrApiKey") || "").trim();
  return {
    appearance: appearanceFromForm(form),
    translation: {
      primaryLanguage: String(data.get("primaryLanguage") || "chinese") as Language,
      secondaryLanguage: String(data.get("secondaryLanguage") || "english") as Language,
      glossary: parseGlossary(String(data.get("glossary") || "")),
      instructions: String(data.get("translationInstructions") || "").trim(),
    },
    provider: String(data.get("provider") || "OpenAI Compatible"),
    baseUrl: String(data.get("baseUrl") || "").trim(),
    model: String(data.get("model") || "").trim(),
    globalShortcut: String(data.get("globalShortcut") || "").trim(),
    ocrShortcut: String(data.get("ocrShortcut") || "").trim(),
    ocrEngine: String(data.get("ocrEngine") || "windows") as UpdateSettings["ocrEngine"],
    ocrLanguage: String(data.get("ocrLanguage") || "auto") as UpdateSettings["ocrLanguage"],
    cloudOcrBaseUrl: String(data.get("cloudOcrBaseUrl") || "").trim(),
    cloudOcrModel: String(data.get("cloudOcrModel") || "").trim(),
    apiKey: apiKey || undefined,
    clearApiKey: data.get("clearApiKey") === "on",
    cloudOcrApiKey: cloudOcrApiKey || undefined,
    clearCloudOcrApiKey: data.get("clearCloudOcrApiKey") === "on",
    autoStartEnabled: data.get("autoStartEnabled") === "on",
  };
}

function loadTranslation(form: HTMLFormElement, value: SettingsView["translation"]): void {
  setInput(form, "primaryLanguage", value?.primaryLanguage || "chinese");
  setInput(form, "secondaryLanguage", value?.secondaryLanguage || "english");
  setInput(form, "glossary", formatGlossary(value?.glossary));
  setInput(form, "translationInstructions", value?.instructions || "");
}

function setInput(form: HTMLFormElement, name: string, value: string): void {
  (form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value = value;
}

function setCheckbox(form: HTMLFormElement, name: string, checked: boolean): void {
  const input = form.elements.namedItem(name) as HTMLInputElement | null;
  if (input) input.checked = checked;
}

function updateKeyStatus(configured: boolean, localProvider: boolean): void {
  root.querySelector<HTMLElement>("#key-status")!.textContent = configured
    ? "已保存这个服务地址的 API Key"
    : localProvider
      ? "本地模型无需 API Key"
      : "这个服务地址尚未配置 API Key";
}

function applyProviderPreset(form: HTMLFormElement): void {
  const provider = (form.elements.namedItem("provider") as HTMLSelectElement).value;
  const preset = providerPresets[provider];
  if (preset) {
    setInput(form, "baseUrl", preset.baseUrl);
    setInput(form, "model", preset.model);
  }
  refreshKeyStatus(form);
  scheduleKeyStatus(form);
}

function refreshKeyStatus(form: HTMLFormElement): void {
  const baseUrl = (form.elements.namedItem("baseUrl") as HTMLInputElement).value;
  updateKeyStatus(apiKeyConfigured, isLocalBaseUrl(baseUrl));
}

function isLocalBaseUrl(value: string): boolean {
  try {
    const host = new URL(value).hostname.replace(/^\[|\]$/g, "");
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

function refreshOcrPanels(form: HTMLFormElement): void {
  const engine = (form.elements.namedItem("ocrEngine") as HTMLSelectElement).value;
  root.querySelector<HTMLElement>("#windows-ocr-options")!.hidden = engine !== "windows";
  root.querySelector<HTMLElement>("#paddle-ocr-options")!.hidden = engine !== "paddle";
  root.querySelector<HTMLElement>("#cloud-ocr-options")!.hidden = engine !== "cloud";
  updateCloudKeyStatus();
}

function updateCloudKeyStatus(): void {
  root.querySelector<HTMLElement>("#cloud-key-status")!.textContent = cloudOcrApiKeyConfigured
    ? "已保存这个服务地址的云端 OCR API Key"
    : "这个服务地址尚未配置云端 OCR API Key";
}

async function togglePaddlePlugin(): Promise<void> {
  setBusy(true);
  setStatus(
    paddleOcrInstalled ? "正在卸载 PP-OCRv6 Small…" : "正在下载并校验约 31.2 MB 模型…",
    "neutral",
  );
  try {
    const command = paddleOcrInstalled
      ? "uninstall_paddle_ocr_plugin"
      : "install_paddle_ocr_plugin";
    const status = await invoke<PaddleOcrPluginStatus>(command);
    paddleOcrInstalled = status.installed;
    updatePaddlePluginStatus(status);
    setStatus(status.installed ? "PP-OCRv6 Small 已安装，可离线使用" : "PP-OCRv6 Small 已卸载", "success");
  } catch (error) {
    setStatus(errorMessage(error), "error");
  } finally {
    setBusy(false);
  }
}

function updatePaddlePluginStatus(status: PaddleOcrPluginStatus): void {
  paddleOcrInstalled = status.installed;
  root.querySelector<HTMLElement>("#paddle-plugin-status")!.textContent = status.installed
    ? `已安装并通过完整性校验 · ${formatBytes(status.installedBytes)}`
    : `未安装 · 下载大小约 ${formatBytes(status.downloadBytes)}`;
  root.querySelector<HTMLButtonElement>("#toggle-paddle-plugin")!.textContent = status.installed
    ? "卸载插件"
    : "一键安装";
}

// Opens the provider's key page in the browser. If that fails, the address is copied
// instead so the user can still get there.
async function openKeyPage(): Promise<void> {
  try {
    await invoke("open_api_key_page");
    setStatus("已在浏览器中打开阿里云百炼的 API Key 页面", "success");
  } catch {
    try {
      await invoke("copy_translation", { text: cloudOcrApiKeyUrl });
      setStatus("无法打开浏览器，申请网址已复制到剪贴板", "neutral");
    } catch (error) {
      setStatus(errorMessage(error), "error");
    }
  }
}

async function testCloudOcr(form: HTMLFormElement): Promise<void> {
  setBusy(true);
  setStatus("正在测试云端 OCR（发送一张内置的小图片）…", "neutral");
  try {
    const result = await invoke<{ elapsedMs: number; recognized: boolean }>("test_cloud_ocr", { update: formValue(form) });
    setStatus(result.recognized
      ? `云端 OCR 连接成功，识别用时 ${result.elapsedMs} ms`
      : `云端 OCR 已连通（${result.elapsedMs} ms），但没有读出测试图片里的文字，请确认模型支持图片识别`, result.recognized ? "success" : "neutral");
  } catch (error) {
    reportError(form, error);
  } finally {
    setBusy(false);
  }
}

function formatBytes(value: number): string {
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function setBusy(busy: boolean): void {
  formBusy = busy;
  root.querySelectorAll<HTMLButtonElement>("button").forEach((button) => (button.disabled = busy));
  renderUpdate(updateState);
  const form = root.querySelector<HTMLFormElement>("#settings-form");
  if (form) refreshDirty(form);
}

function renderUpdate(progress: UpdateProgress): void {
  updateState = progress;
  const downloading = progress.phase === "downloading" || progress.phase === "verifying";
  const busy = downloading || progress.phase === "checking" || progress.phase === "installing";
  const check = root.querySelector<HTMLButtonElement>("#check-update")!;
  check.disabled = busy || formBusy;
  const download = root.querySelector<HTMLButtonElement>("#download-update")!;
  download.hidden = !["available", "cancelled", "error"].includes(progress.phase) || !progress.version;
  download.disabled = formBusy;
  const cancel = root.querySelector<HTMLButtonElement>("#cancel-update")!;
  cancel.hidden = !downloading; cancel.disabled = false;
  const install = root.querySelector<HTMLButtonElement>("#install-update")!;
  install.hidden = progress.phase !== "ready"; install.disabled = formBusy;
  const meter = root.querySelector<HTMLProgressElement>("#update-progress")!;
  meter.hidden = !downloading;
  if (progress.total) { meter.max = progress.total; meter.value = progress.downloaded; } else meter.removeAttribute("value");
  const output = root.querySelector("#update-status")!;
  output.textContent = progress.phase === "downloading" ? `下载 v${progress.version} · ${formatBytes(progress.downloaded)}${progress.total ? ` / ${formatBytes(progress.total)}` : ""}` : progress.phase === "verifying" ? "下载完成，正在校验签名与版本…" : progress.phase === "checking" ? "正在检查 GitHub Releases…" : progress.message || "从 GitHub Releases 检查正式版本。";
  root.querySelector<HTMLElement>("#release-notes")!.hidden = !progress.releaseNotes;
  root.querySelector("#release-notes-text")!.textContent = progress.releaseNotes;
}
async function downloadUpdate(): Promise<void> {
  try { await invoke("download_update"); }
  catch (error) { setStatus(errorMessage(error), "error"); }
}
async function confirmInstall(): Promise<void> {
  const button = root.querySelector<HTMLButtonElement>("#confirm-install")!;
  button.disabled = true;
  try { await invoke("install_update", { version: updateState.version, confirmed: true }); }
  catch (error) { setStatus(errorMessage(error), "error"); }
  finally { button.disabled = false; root.querySelector<HTMLDialogElement>("#install-dialog")!.close(); }
}

function setStatus(message: string, kind: "neutral" | "success" | "error"): void {
  const status = root.querySelector<HTMLElement>("#status")!;
  status.textContent = message;
  status.dataset.kind = kind;
}

const fieldSelectors: Record<string, string> = { settingsBackup: "#settings-backup" };

// Shows a failure and, when the backend names the form control it rejected, takes the user
// to it: opens its category, reveals it, marks it invalid and focuses it.
function reportError(form: HTMLFormElement, error: unknown): void {
  setStatus(errorMessage(error), "error");
  const field = (error as AppError | null)?.field;
  if (!field) return;
  const named = form.elements.namedItem(field);
  const control = (named instanceof HTMLElement ? named : null) ?? root.querySelector<HTMLElement>(fieldSelectors[field] || "[data-no-such-field]");
  if (!control) return;
  const panel = control.closest<HTMLElement>("[data-settings-panel]")?.dataset.settingsPanel;
  if (panel) selectSettingsPanel(form, panel);
  const details = control.closest("details");
  if (details) details.open = true;
  control.setAttribute("aria-invalid", "true");
  control.addEventListener("input", () => control.removeAttribute("aria-invalid"), { once: true });
  control.addEventListener("change", () => control.removeAttribute("aria-invalid"), { once: true });
  control.focus();
}

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "message" in error) {
    return String((error as AppError).message);
  }
  return typeof error === "string" ? error : "操作失败";
}
