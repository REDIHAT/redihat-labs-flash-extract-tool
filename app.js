// REDIHAT LABS Flash & Extract Tool Controller
// Self-hosted Web Serial (Desktop Windows/Linux & macOS) + WebUSB Serial (Android Chrome USB-OTG)

const customDropzone = document.getElementById('custom-dropzone');
const customFilePicker = document.getElementById('custom-file-picker');
const customBinRowsEl = document.getElementById('custom-bin-rows');
const customAddRowBtn = document.getElementById('custom-add-row-btn');
const customClearRowsBtn = document.getElementById('custom-clear-rows-btn');
const customTotalSizeEl = document.getElementById('custom-total-size');
const customFlashSizeEl = document.getElementById('custom-flash-size');
const customFlashModeEl = document.getElementById('custom-flash-mode');
const customFlashFreqEl = document.getElementById('custom-flash-freq');
const customEraseCheckbox = document.getElementById('custom-erase-checkbox');
const customFlashBtn = document.getElementById('custom-flash-btn');
const customEraseBtn = document.getElementById('custom-erase-btn');
const customUnsupportedMsg = document.getElementById('custom-serial-unsupported-msg');
const customLivePanel = document.getElementById('custom-live-panel');
const customBootPill = document.getElementById('custom-boot-pill');
const customStageText = document.getElementById('custom-stage-text');
const customPctText = document.getElementById('custom-pct-text');
const customProgressFill = document.getElementById('custom-progress-fill');
const customErrorActions = document.getElementById('custom-error-actions');
const customErrorReason = document.getElementById('custom-error-reason');
const customRetrySafeBtn = document.getElementById('custom-retry-safe-btn');
const customFlashConsole = document.getElementById('custom-flash-console');

const espExtractRangeRow = document.getElementById('esp-extract-range-row');
const espExtractStartInput = document.getElementById('esp-extract-start-input');
const espExtractLenInput = document.getElementById('esp-extract-len-input');
const espExtractFlashSizeEl = document.getElementById('esp-extract-flash-size');
const espExtractIncludeFs = document.getElementById('esp-extract-include-fs');
const espExtractFsWrap = document.getElementById('esp-extract-fs-wrap');
const espExtractBtn = document.getElementById('esp-extract-btn');
const espExtractClearBtn = document.getElementById('esp-extract-clear-btn');
const espExtractLivePanel = document.getElementById('esp-extract-live-panel');
const espExtractBootPill = document.getElementById('esp-extract-boot-pill');
const espExtractStageText = document.getElementById('esp-extract-stage-text');
const espExtractPctText = document.getElementById('esp-extract-pct-text');
const espExtractProgressFill = document.getElementById('esp-extract-progress-fill');
const espExtractErrorActions = document.getElementById('esp-extract-error-actions');
const espExtractErrorReason = document.getElementById('esp-extract-error-reason');
const espExtractRetryFastBtn = document.getElementById('esp-extract-retry-fast-btn');
const espExtractRetrySafeBtn = document.getElementById('esp-extract-retry-safe-btn');
const espExtractConsole = document.getElementById('esp-extract-console');
const espExtractOutputEl = document.getElementById('esp-extract-output');
const espOutChipEl = document.getElementById('esp-out-chip');
const espOutFlashEl = document.getElementById('esp-out-flash');
const espOutMd5El = document.getElementById('esp-out-md5');
const espOutSizeEl = document.getElementById('esp-out-size');
const espOutStagesEl = document.getElementById('esp-out-stages');
const espOutDownloadMergedBtn = document.getElementById('esp-out-download-merged-btn');
const espOutZipBtn = document.getElementById('esp-out-zip-btn');
const espOutSendBtn = document.getElementById('esp-out-send-btn');

let isFlashing = false;
let esptoolModulePromise = null;
let webusbModulePromise = null;
let webusbModuleResolved = null;

let extractMode = 'smart';
let extractBaudrateVal = 921600;
let extractSpeedLabel = 'FASTER';

let customBaudrateVal = 921600;
let customSpeedLabel = 'FASTER';

function isAndroidBrowser() {
    const uadPlatform = (navigator.userAgentData && navigator.userAgentData.platform) ? navigator.userAgentData.platform : '';
    return /Android/i.test(navigator.userAgent) || /Android/i.test(uadPlatform);
}

function useWebUsbSerial() {
    // Android Chrome exposes navigator.serial only for Bluetooth SPP; USB-OTG serial bridges require WebUSB
    return ('usb' in navigator) && (!('serial' in navigator) || isAndroidBrowser());
}

function isFlasherSupported() {
    return ('serial' in navigator) || ('usb' in navigator);
}

function getEsptoolModule() {
    if (!esptoolModulePromise) {
        esptoolModulePromise = import(new URL('./js/esptool-js.js?v=0.7.2', import.meta.url).href);
    }
    return esptoolModulePromise;
}

function getWebUsbSerialModule() {
    if (!webusbModulePromise) {
        webusbModulePromise = import(new URL('./js/webusb-serial.js?v=10.5.3', import.meta.url).href)
            .then(mod => {
                webusbModuleResolved = mod;
                return mod;
            })
            .catch(err => {
                webusbModulePromise = null;
                throw err;
            });
    }
    return webusbModulePromise;
}

if (!isFlasherSupported()) {
    if (customFlashBtn) customFlashBtn.disabled = true;
    if (customEraseBtn) customEraseBtn.disabled = true;
    if (espExtractBtn) espExtractBtn.disabled = true;
    if (customUnsupportedMsg) customUnsupportedMsg.classList.remove('hidden');
} else if (useWebUsbSerial()) {
    getWebUsbSerialModule().catch(() => {});
}

function setCustomFlashSpeed(baud, label) {
    const parsed = Number(baud);
    customBaudrateVal = (parsed === 115200 || parsed === 460800) ? parsed : 921600;
    customSpeedLabel = label || (customBaudrateVal === 115200 ? 'SAFE' : (customBaudrateVal === 460800 ? 'FAST' : 'FASTER'));
    document.querySelectorAll('[data-custom-baud]').forEach(btn => {
        btn.classList.toggle('active', Number(btn.dataset.customBaud) === customBaudrateVal);
    });
    if (customFlashBtn && !isFlashing) {
        customFlashBtn.disabled = !isFlasherSupported();
        customFlashBtn.textContent = `Flash Custom .bin (${customSpeedLabel} ${customBaudrateVal})`;
    }
}

function setExtractSpeed(baud, label) {
    const parsed = Number(baud);
    extractBaudrateVal = (parsed === 115200 || parsed === 460800) ? parsed : 921600;
    extractSpeedLabel = label || (extractBaudrateVal === 115200 ? 'SAFE' : (extractBaudrateVal === 460800 ? 'FAST' : 'FASTER'));
    document.querySelectorAll('[data-extract-baud]').forEach(btn => {
        btn.classList.toggle('active', Number(btn.dataset.extractBaud) === extractBaudrateVal);
    });
    if (espExtractBtn && !isFlashing) {
        espExtractBtn.disabled = !isFlasherSupported();
        espExtractBtn.textContent = `Extract Firmware from ESP32 (${extractSpeedLabel} ${extractBaudrateVal})`;
    }
}

function setExtractMode(mode) {
    extractMode = (mode === 'full' || mode === 'range') ? mode : 'smart';
    document.querySelectorAll('[data-extract-mode]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.extractMode === extractMode);
    });
    if (espExtractRangeRow) espExtractRangeRow.classList.toggle('hidden', extractMode !== 'range');
    if (espExtractFsWrap) espExtractFsWrap.classList.toggle('hidden', extractMode !== 'smart');
}

document.querySelectorAll('[data-custom-baud]').forEach(btn => {
    btn.addEventListener('click', () => {
        if (!isFlashing) setCustomFlashSpeed(btn.dataset.customBaud, btn.dataset.speedLabel);
    });
});

document.querySelectorAll('[data-extract-baud]').forEach(btn => {
    btn.addEventListener('click', () => {
        if (!isFlashing) setExtractSpeed(btn.dataset.extractBaud, btn.dataset.speedLabel);
    });
});

document.querySelectorAll('[data-extract-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
        if (!isFlashing) setExtractMode(btn.dataset.extractMode);
    });
});

function createFlashPanelUI(els) {
    return {
        show() {
            if (els.panelEl) els.panelEl.classList.remove('hidden');
        },
        hide() {
            if (els.panelEl) els.panelEl.classList.add('hidden');
        },
        resetConsole() {
            if (els.consoleEl) els.consoleEl.replaceChildren();
        },
        appendLog(text, tone = '') {
            if (!els.consoleEl) return;
            const clean = String(text || '').replace(/\r/g, '');
            if (!clean) return;
            clean.split('\n').forEach(lineText => {
                if (!lineText) return;
                const row = document.createElement('div');
                row.className = tone ? `flash-log-line ${tone}` : 'flash-log-line';
                row.textContent = lineText;
                els.consoleEl.appendChild(row);
            });
            while (els.consoleEl.children.length > 200) {
                els.consoleEl.removeChild(els.consoleEl.firstChild);
            }
            els.consoleEl.scrollTop = els.consoleEl.scrollHeight;
        },
        setStage(text, pct, mode = '') {
            if (els.stageEl) els.stageEl.textContent = text;
            if (typeof pct === 'number') {
                const clamped = Math.max(0, Math.min(100, Math.round(pct)));
                if (els.pctEl) els.pctEl.textContent = `${clamped}%`;
                if (els.fillEl) {
                    els.fillEl.style.width = `${clamped}%`;
                    els.fillEl.classList.toggle('done', mode === 'done');
                    els.fillEl.classList.toggle('error', mode === 'error');
                }
            }
        },
        setBootPill(state) {
            if (!els.bootPillEl) return;
            if (state === 'hold') {
                els.bootPillEl.className = 'flash-boot-pill hold';
                els.bootPillEl.textContent = '\u26A0\uFE0F HOLD BOOT BUTTON IF SYNCING STALLS';
            } else if (state === 'release') {
                els.bootPillEl.className = 'flash-boot-pill release';
                els.bootPillEl.textContent = '\u2713 CONNECTED \u2014 RELEASE BOOT BUTTON';
            } else if (state === 'done') {
                els.bootPillEl.className = 'flash-boot-pill release';
                els.bootPillEl.textContent = '\u2713 RESET PULSE SENT \u2014 BOOTING FIRMWARE';
            } else {
                els.bootPillEl.className = 'flash-boot-pill hidden';
            }
        },
        hideError() {
            if (els.errorActionsEl) els.errorActionsEl.classList.add('hidden');
        },
        showError(msg) {
            if (els.errorActionsEl && els.errorReasonEl) {
                els.errorReasonEl.textContent = msg;
                els.errorActionsEl.classList.remove('hidden');
            }
        },
        createTerminal() {
            let lineBuf = '';
            return {
                clean: () => { this.resetConsole(); lineBuf = ''; },
                writeLine: (line) => { this.appendLog(line); },
                write: (chunk) => {
                    lineBuf += String(chunk || '');
                    const parts = lineBuf.split('\n');
                    lineBuf = parts.pop() || '';
                    for (const p of parts) {
                        if (p.trim()) this.appendLog(p);
                    }
                }
            };
        }
    };
}

const customUi = createFlashPanelUI({
    panelEl: customLivePanel,
    bootPillEl: customBootPill,
    stageEl: customStageText,
    pctEl: customPctText,
    fillEl: customProgressFill,
    consoleEl: customFlashConsole,
    errorActionsEl: customErrorActions,
    errorReasonEl: customErrorReason
});

const extractUi = createFlashPanelUI({
    panelEl: espExtractLivePanel,
    bootPillEl: espExtractBootPill,
    stageEl: espExtractStageText,
    pctEl: espExtractPctText,
    fillEl: espExtractProgressFill,
    consoleEl: espExtractConsole,
    errorActionsEl: espExtractErrorActions,
    errorReasonEl: espExtractErrorReason
});

// RFC 1321 MD5 implementation for flash integrity verification
const MD5_S = [
    7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,
    5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,
    4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,
    6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21
];
const MD5_K = new Uint32Array(64);
for (let i = 0; i < 64; i++) {
    MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
}

function md5Hex(bytes) {
    const len = bytes.length;
    const wordCount = ((((len + 8) >>> 6) + 1) << 4);
    const words = new Uint32Array(wordCount);
    for (let i = 0; i < len; i++) {
        words[i >>> 2] |= bytes[i] << ((i & 3) << 3);
    }
    words[len >>> 2] |= 0x80 << ((len & 3) << 3);
    words[wordCount - 2] = (len << 3) >>> 0;
    words[wordCount - 1] = len >>> 29;

    let a0 = 0x67452301;
    let b0 = 0xefcdab89;
    let c0 = 0x98badcfe;
    let d0 = 0x10325476;

    for (let off = 0; off < wordCount; off += 16) {
        let a = a0, b = b0, c = c0, d = d0;
        for (let i = 0; i < 64; i++) {
            let f, g;
            if (i < 16) {
                f = (b & c) | ((~b) & d);
                g = i;
            } else if (i < 32) {
                f = (d & b) | ((~d) & c);
                g = (5 * i + 1) & 15;
            } else if (i < 48) {
                f = b ^ c ^ d;
                g = (3 * i + 5) & 15;
            } else {
                f = c ^ (b | (~d));
                g = (7 * i) & 15;
            }
            const tmp = d;
            d = c;
            c = b;
            const sum = (a + f + MD5_K[i] + words[off + g]) >>> 0;
            const s = MD5_S[i];
            b = (b + (((sum << s) | (sum >>> (32 - s))) >>> 0)) >>> 0;
            a = tmp;
        }
        a0 = (a0 + a) >>> 0;
        b0 = (b0 + b) >>> 0;
        c0 = (c0 + c) >>> 0;
        d0 = (d0 + d) >>> 0;
    }
    const outWords = [a0, b0, c0, d0];
    let hex = '';
    for (const w of outWords) {
        for (let j = 0; j < 4; j++) {
            hex += ((w >>> (j * 8)) & 0xff).toString(16).padStart(2, '0');
        }
    }
    return hex;
}

async function pulseHardReset(tport, usingUsbOtg = false) {
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    try {
        if (usingUsbOtg) {
            await sleep(200);
            await tport.setDTR(false);
            await tport.setSignals(false, false);
            await sleep(200);
            return;
        }
        await tport.setDTR(false);
        await tport.setSignals(false, false);
        await sleep(50);
        await tport.setSignals(false, true);
        await sleep(180);
        await tport.setSignals(false, false);
        await sleep(150);
        await tport.setDTR(false);
    } catch (_) {
        // Ignore expected disconnect if USB-Serial-JTAG / OTG re-enumerates immediately on reset
    }
}

function lockAllFlashControls(activeSource, activeText) {
    document.querySelectorAll('[data-custom-baud], [data-extract-baud], [data-extract-mode]').forEach(b => { b.disabled = true; });
    if (customEraseCheckbox) customEraseCheckbox.disabled = true;
    if (customAddRowBtn) customAddRowBtn.disabled = true;
    if (customClearRowsBtn) customClearRowsBtn.disabled = true;
    if (espExtractFlashSizeEl) espExtractFlashSizeEl.disabled = true;
    if (espExtractIncludeFs) espExtractIncludeFs.disabled = true;
    if (espExtractStartInput) espExtractStartInput.disabled = true;
    if (espExtractLenInput) espExtractLenInput.disabled = true;
    if (espExtractClearBtn) espExtractClearBtn.disabled = true;
    if (espOutSendBtn) espOutSendBtn.disabled = true;
    document.querySelectorAll('.custom-file-btn, .custom-remove-row-btn, .custom-offset-input, .custom-spi-select').forEach(el => {
        el.disabled = true;
    });
    if (customFlashBtn) {
        customFlashBtn.disabled = true;
        if (activeSource === 'custom-flash') customFlashBtn.textContent = activeText;
    }
    if (customEraseBtn) {
        customEraseBtn.disabled = true;
        if (activeSource === 'custom-erase') customEraseBtn.textContent = activeText;
    }
    if (espExtractBtn) {
        espExtractBtn.disabled = true;
        if (activeSource === 'esp-extract') espExtractBtn.textContent = activeText;
    }
}

function restoreFlashControls() {
    const flasherMissing = !isFlasherSupported();
    document.querySelectorAll('[data-custom-baud], [data-extract-baud], [data-extract-mode]').forEach(b => { b.disabled = false; });
    if (customEraseCheckbox) customEraseCheckbox.disabled = false;
    if (customAddRowBtn) customAddRowBtn.disabled = false;
    if (customClearRowsBtn) customClearRowsBtn.disabled = false;
    if (espExtractFlashSizeEl) espExtractFlashSizeEl.disabled = false;
    if (espExtractIncludeFs) espExtractIncludeFs.disabled = false;
    if (espExtractStartInput) espExtractStartInput.disabled = false;
    if (espExtractLenInput) espExtractLenInput.disabled = false;
    if (espExtractClearBtn) espExtractClearBtn.disabled = false;
    if (espOutSendBtn) espOutSendBtn.disabled = false;
    document.querySelectorAll('.custom-file-btn, .custom-offset-input, .custom-spi-select').forEach(el => {
        el.disabled = false;
    });
    updateCustomRemoveButtonsState();
    if (customFlashBtn) customFlashBtn.disabled = flasherMissing;
    if (customEraseBtn) {
        customEraseBtn.disabled = flasherMissing;
        customEraseBtn.textContent = 'Erase Flash Only';
    }
    if (espExtractBtn) espExtractBtn.disabled = flasherMissing;
    setCustomFlashSpeed(customBaudrateVal, customSpeedLabel);
    setExtractSpeed(extractBaudrateVal, extractSpeedLabel);
}

async function requestFlashPort(ui) {
    if (!isFlasherSupported()) {
        if (customUnsupportedMsg) customUnsupportedMsg.classList.remove('hidden');
        return null;
    }
    const usingWebUsb = useWebUsbSerial();
    try {
        if (usingWebUsb) {
            const usbMod = webusbModuleResolved || await getWebUsbSerialModule();
            return { port: await usbMod.requestUsbSerialPort(), usingWebUsb: true };
        }
        return { port: await navigator.serial.requestPort(), usingWebUsb: false };
    } catch (err) {
        if (!err || err.name === 'NotFoundError') {
            return null;
        }
        ui.show();
        ui.resetConsole();
        ui.setBootPill('none');
        ui.setStage('USB device access failed', null, 'error');
        ui.appendLog(`[!] ${err.message || err}`, 'err');
        return null;
    }
}

async function executeEspSession({ ui, port, usingWebUsb, baudrate, lockSource, lockLabel, successLabel, onBeforeConnect, onTask, onError }) {
    isFlashing = true;
    lockAllFlashControls(lockSource, lockLabel);
    ui.show();
    ui.hideError();
    ui.resetConsole();
    ui.setBootPill('hold');

    let transport = null;
    const startTime = Date.now();

    try {
        if (usingWebUsb) {
            ui.appendLog('[+] Transport: WebUSB Serial (Android / USB-OTG)', 'info');
        }
        const preResult = onBeforeConnect ? await onBeforeConnect() : null;

        ui.setStage('Loading Web Serial flasher...', 6);
        const { ESPLoader, Transport } = await getEsptoolModule();

        ui.setStage('Connecting at 115,200 & uploading stub...', 10);
        ui.appendLog(`[+] Connecting at 115,200 baud (target speed: ${baudrate})...`, 'info');

        transport = new Transport(port, false);
        const esploader = new ESPLoader({
            transport,
            baudrate,
            romBaudrate: 115200,
            serialOptions: { bufferSize: 16384 },
            terminal: ui.createTerminal(),
            enableTracing: false,
            resetConstructors: {
                hardReset: (tport, uo) => ({
                    reset: () => pulseHardReset(tport, uo)
                })
            }
        });

        const chipName = await esploader.main('default_reset');
        ui.setBootPill('release');
        ui.appendLog(`[+] Connected: ${chipName} | Flash speed: ${baudrate} baud`, 'ok');

        await onTask(esploader, preResult);

        ui.setStage('Verifying & resetting board...', 99);
        await esploader.after('hard_reset');
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        ui.setBootPill('done');
        ui.setStage(`${successLabel} in ${elapsed}s!`, 100, 'done');
        ui.appendLog(`[\u2713] ${successLabel} in ${elapsed}s! Device rebooted.`, 'ok');
    } catch (err) {
        const msg = (err && err.message) ? err.message : String(err || 'Unknown flashing error');
        ui.setBootPill('none');
        ui.setStage('Operation failed', null, 'error');
        ui.appendLog(`[!] ERROR at ${baudrate} baud: ${msg}`, 'err');
        if (onError) {
            onError(msg, baudrate);
        } else {
            ui.showError(
                baudrate > 115200
                    ? `Error at ${baudrate} baud: ${msg}`
                    : 'Connection failed: hold BOOT button and check USB cable/driver.'
            );
        }
    } finally {
        if (transport) {
            try {
                await Promise.race([
                    transport.disconnect(),
                    new Promise(r => setTimeout(r, 2500))
                ]);
            } catch (_) {}
        }
        if (port && (port.readable || port.writable)) {
            try { await port.close(); } catch (_) {}
        }
        isFlashing = false;
        restoreFlashControls();
    }
}

// ===== CUSTOM .BIN FLASH TOOL CONTROLLER =====
let customRowSeq = 0;
const customRows = [];
const BLOCKED_EXT_RE = /\.(zip|rar|7z|png|jpg|jpeg|gif|webp|svg|pdf|txt|md|html|htm|js|css|json|3mf|stl|exe|apk|dmg)$/i;

function formatFileSize(bytes) {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${bytes} B`;
}

function guessOffsetFromName(name) {
    const lower = String(name || '').toLowerCase();
    if (lower.includes('boot_app0')) return '0xe000';
    if (lower.includes('bootloader')) return '0x1000';
    if (lower.includes('partition')) return '0x8000';
    if (lower.includes('ota_data') || lower.includes('otadata')) return '0xd000';
    return '0x0';
}

function parseHexOffset(raw) {
    const clean = String(raw || '').trim();
    if (!/^(?:0x)?[0-9a-fA-F]{1,8}$/.test(clean)) return null;
    const normalized = clean.toLowerCase().startsWith('0x') ? clean : `0x${clean}`;
    const num = Number.parseInt(normalized, 16);
    if (!Number.isFinite(num) || num < 0 || num > 0x4000000) return null;
    return num;
}

function updateCustomRemoveButtonsState() {
    const disableSingleEmpty = isFlashing || (customRows.length <= 1 && !customRows[0]?.file);
    document.querySelectorAll('.custom-remove-row-btn').forEach(btn => {
        btn.disabled = disableSingleEmpty;
    });
}

function updateCustomSummary() {
    const loaded = customRows.filter(r => r.file);
    const totalBytes = loaded.reduce((acc, r) => acc + r.file.size, 0);
    if (customTotalSizeEl) {
        customTotalSizeEl.textContent = loaded.length
            ? `${loaded.length} file${loaded.length > 1 ? 's' : ''} ready (${formatFileSize(totalBytes)})`
            : '0 files selected';
    }
    updateCustomRemoveButtonsState();
}

function renderCustomRows() {
    if (!customBinRowsEl) return;
    customBinRowsEl.replaceChildren();

    customRows.forEach(rowData => {
        const rowEl = document.createElement('div');
        rowEl.className = 'custom-bin-row';
        rowEl.dataset.rowId = String(rowData.id);

        const offWrap = document.createElement('div');
        offWrap.className = 'custom-offset-wrap';
        const offLabel = document.createElement('label');
        offLabel.className = 'custom-offset-label';
        offLabel.textContent = 'Offset (Hex)';
        const offInput = document.createElement('input');
        offInput.type = 'text';
        offInput.className = 'custom-offset-input';
        offInput.value = rowData.offsetStr;
        offInput.placeholder = '0x0';
        offInput.setAttribute('list', 'esp-offset-presets');
        offInput.setAttribute('aria-label', 'Flash Offset in Hex');
        offInput.addEventListener('input', () => {
            rowData.offsetStr = offInput.value;
            offInput.classList.toggle('invalid', parseHexOffset(offInput.value) === null);
        });
        offWrap.append(offLabel, offInput);

        const fileCell = document.createElement('div');
        fileCell.className = 'custom-file-cell';
        const rowPicker = document.createElement('input');
        rowPicker.type = 'file';
        rowPicker.className = 'hidden';
        const pickBtn = document.createElement('button');
        pickBtn.type = 'button';
        pickBtn.className = 'custom-file-btn';
        pickBtn.textContent = rowData.file ? 'Change .bin' : 'Choose .bin';
        pickBtn.addEventListener('click', () => {
            if (!isFlashing) rowPicker.click();
        });

        const fileNameEl = document.createElement('span');
        fileNameEl.className = rowData.file ? 'custom-file-name has-file' : 'custom-file-name';
        fileNameEl.textContent = rowData.file
            ? `${rowData.file.name} (${formatFileSize(rowData.file.size)})`
            : 'No file chosen';

        rowPicker.addEventListener('change', () => {
            if (rowPicker.files && rowPicker.files.length) {
                handleCustomFiles(rowPicker.files, rowData.id);
            }
            rowPicker.value = '';
        });
        fileCell.append(rowPicker, pickBtn, fileNameEl);

        const remBtn = document.createElement('button');
        remBtn.type = 'button';
        remBtn.className = 'custom-remove-row-btn';
        remBtn.title = 'Remove row';
        remBtn.setAttribute('aria-label', 'Remove file row');
        remBtn.textContent = '\u00D7';
        remBtn.addEventListener('click', () => {
            if (isFlashing) return;
            if (customRows.length <= 1) {
                customRows[0].file = null;
                customRows[0].offsetStr = '0x0';
            } else {
                const idx = customRows.findIndex(r => r.id === rowData.id);
                if (idx !== -1) customRows.splice(idx, 1);
            }
            renderCustomRows();
        });

        rowEl.append(offWrap, fileCell, remBtn);
        customBinRowsEl.appendChild(rowEl);
    });

    updateCustomSummary();
}

function addCustomBinRow(offsetStr = '0x0', file = null) {
    customRows.push({ id: ++customRowSeq, offsetStr, file });
    renderCustomRows();
}

function validateCandidateFile(file) {
    if (!file || file.size <= 0) {
        return 'Selected file is empty (0 bytes).';
    }
    if (BLOCKED_EXT_RE.test(file.name)) {
        return `Unsupported file "${file.name}". Please select a compiled ESP32 .bin firmware file.`;
    }
    return null;
}

function handleCustomFiles(fileList, targetRowId = null) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    for (const f of files) {
        const err = validateCandidateFile(f);
        if (err) {
            customUi.show();
            customUi.resetConsole();
            customUi.setBootPill('none');
            customUi.setStage('Invalid file selected', null, 'error');
            customUi.appendLog(`[!] ${err}`, 'err');
            return;
        }
    }

    if (targetRowId !== null) {
        const target = customRows.find(r => r.id === targetRowId);
        if (target) {
            const first = files[0];
            target.file = first;
            if (target.offsetStr.trim().toLowerCase() === '0x0') {
                target.offsetStr = guessOffsetFromName(first.name);
            }
            for (let i = 1; i < files.length; i++) {
                addCustomBinRow(guessOffsetFromName(files[i].name), files[i]);
            }
            renderCustomRows();
            return;
        }
    }

    for (const f of files) {
        const emptyRow = customRows.find(r => !r.file);
        if (emptyRow) {
            emptyRow.file = f;
            emptyRow.offsetStr = guessOffsetFromName(f.name);
        } else {
            customRows.push({ id: ++customRowSeq, offsetStr: guessOffsetFromName(f.name), file: f });
        }
    }
    renderCustomRows();
}

if (customRows.length === 0) {
    addCustomBinRow('0x0', null);
}

if (customAddRowBtn) {
    customAddRowBtn.addEventListener('click', () => {
        if (!isFlashing) addCustomBinRow('0x10000', null);
    });
}

if (customClearRowsBtn) {
    customClearRowsBtn.addEventListener('click', () => {
        if (isFlashing) return;
        customRows.length = 0;
        addCustomBinRow('0x0', null);
        customUi.hide();
    });
}

if (customDropzone && customFilePicker) {
    customDropzone.addEventListener('click', () => {
        if (!isFlashing) customFilePicker.click();
    });
    customDropzone.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !isFlashing) {
            e.preventDefault();
            customFilePicker.click();
        }
    });
    customDropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (!isFlashing) customDropzone.classList.add('drag-over');
    });
    customDropzone.addEventListener('dragleave', () => {
        customDropzone.classList.remove('drag-over');
    });
    customDropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        customDropzone.classList.remove('drag-over');
        if (!isFlashing && e.dataTransfer && e.dataTransfer.files) {
            handleCustomFiles(e.dataTransfer.files, null);
        }
    });
    customFilePicker.addEventListener('change', () => {
        if (customFilePicker.files && customFilePicker.files.length) {
            handleCustomFiles(customFilePicker.files, null);
        }
        customFilePicker.value = '';
    });
}

function validateCustomFlashPlan() {
    const activeRows = customRows.filter(r => r.file);
    if (!activeRows.length) {
        const firstRow = customBinRowsEl && customBinRowsEl.querySelector('.custom-bin-row');
        if (firstRow) {
            firstRow.classList.add('row-missing');
            setTimeout(() => firstRow.classList.remove('row-missing'), 1600);
        }
        customUi.show();
        customUi.hideError();
        customUi.resetConsole();
        customUi.setBootPill('none');
        customUi.setStage('No .bin file selected', 0, 'error');
        customUi.appendLog('[!] Select at least one .bin file in the table above before clicking Flash.', 'warn');
        return null;
    }

    const seenOffsets = new Set();
    for (const row of activeRows) {
        const addr = parseHexOffset(row.offsetStr);
        if (addr === null) {
            customUi.show();
            customUi.resetConsole();
            customUi.setBootPill('none');
            customUi.setStage('Invalid hex offset', 0, 'error');
            customUi.appendLog(`[!] Invalid flash offset "${row.offsetStr}" for ${row.file.name}. Use hex format like 0x0 or 0x10000.`, 'err');
            return null;
        }
        if (seenOffsets.has(addr)) {
            customUi.show();
            customUi.resetConsole();
            customUi.setBootPill('none');
            customUi.setStage('Duplicate flash offset', 0, 'error');
            customUi.appendLog(`[!] Duplicate offset 0x${addr.toString(16)} \u2014 each .bin row must use a unique address.`, 'err');
            return null;
        }
        seenOffsets.add(addr);
    }

    return activeRows.map(r => ({
        file: r.file,
        address: parseHexOffset(r.offsetStr),
        hexAddr: `0x${parseHexOffset(r.offsetStr).toString(16)}`
    }));
}

async function startCustomFlash() {
    if (isFlashing) return;
    const plan = validateCustomFlashPlan();
    if (!plan) return;

    const picked = await requestFlashPort(customUi);
    if (!picked) return;

    const usedBaud = customBaudrateVal;
    const eraseFirst = Boolean(customEraseCheckbox && customEraseCheckbox.checked);
    const flashSize = customFlashSizeEl ? customFlashSizeEl.value : 'keep';
    const flashMode = customFlashModeEl ? customFlashModeEl.value : 'keep';
    const flashFreq = customFlashFreqEl ? customFlashFreqEl.value : 'keep';

    await executeEspSession({
        ui: customUi,
        port: picked.port,
        usingWebUsb: picked.usingWebUsb,
        baudrate: usedBaud,
        lockSource: 'custom-flash',
        lockLabel: `Flashing at ${usedBaud}...`,
        successLabel: 'Custom flash & MD5 verification complete',
        onBeforeConnect: async () => {
            customUi.setStage('Reading local .bin file(s)...', 3);
            const fileArray = [];
            for (const item of plan) {
                const data = new Uint8Array(await item.file.arrayBuffer());
                customUi.appendLog(`[+] Loaded ${item.file.name} (${formatFileSize(data.length)}) @ ${item.hexAddr}`, 'ok');
                fileArray.push({ data, address: item.address });
            }
            return fileArray;
        },
        onTask: async (esploader, fileArray) => {
            if (eraseFirst) {
                customUi.setStage('Erasing full flash chip...', 16);
                customUi.appendLog('[*] Full chip erase enabled \u2014 erasing entire flash...', 'warn');
            } else {
                customUi.setStage(`Writing ${fileArray.length} binary${fileArray.length > 1 ? 's' : ''} at ${usedBaud} baud...`, 18);
            }
            await esploader.writeFlash({
                fileArray,
                flashSize,
                flashMode,
                flashFreq,
                eraseAll: eraseFirst,
                compress: true,
                calculateMD5Hash: md5Hex,
                reportProgress: (idx, written, total) => {
                    const pct = total > 0 ? 18 + Math.round((written / total) * 80) : 18;
                    customUi.setStage(`Flashing image ${idx + 1}/${fileArray.length} at ${usedBaud} baud...`, Math.min(98, pct));
                }
            });
        }
    });
}

async function startCustomErase() {
    if (isFlashing) return;
    const picked = await requestFlashPort(customUi);
    if (!picked) return;

    const usedBaud = customBaudrateVal;
    await executeEspSession({
        ui: customUi,
        port: picked.port,
        usingWebUsb: picked.usingWebUsb,
        baudrate: usedBaud,
        lockSource: 'custom-erase',
        lockLabel: 'Erasing flash...',
        successLabel: 'Full chip erase complete',
        onTask: async (esploader) => {
            customUi.setStage('Erasing entire flash chip...', 45);
            customUi.appendLog('[*] Erasing entire ESP flash memory \u2014 this may take 10-20s...', 'warn');
            await esploader.eraseFlash();
            customUi.setStage('Flash erased cleanly', 95);
            customUi.appendLog('[+] Full flash chip erased.', 'ok');
        }
    });
}

if (customFlashBtn) customFlashBtn.addEventListener('click', startCustomFlash);
if (customEraseBtn) customEraseBtn.addEventListener('click', startCustomErase);
if (customRetrySafeBtn) {
    customRetrySafeBtn.addEventListener('click', () => {
        if (isFlashing) return;
        setCustomFlashSpeed(115200, 'SAFE');
        startCustomFlash();
    });
}

// ===== ESP32 USB HARDWARE FIRMWARE EXTRACTOR =====
const ESP_DATA_SUBTYPES = {
    0x00: 'ota',
    0x01: 'phy',
    0x02: 'nvs',
    0x03: 'coredump',
    0x04: 'nvs_keys',
    0x05: 'efuse',
    0x80: 'esphttpd',
    0x81: 'fatfs',
    0x82: 'spiffs'
};
const ESP_FLASH_SIZES_BYTES = {
    '1MB': 0x100000,
    '2MB': 0x200000,
    '4MB': 0x400000,
    '8MB': 0x800000,
    '16MB': 0x1000000,
    '32MB': 0x2000000
};

let lastHardwareDump = null;

function readU32LE(u8, off) {
    return (u8[off] | (u8[off + 1] << 8) | (u8[off + 2] << 16) | (u8[off + 3] << 24)) >>> 0;
}
function writeU32LE(view, off, val) {
    view.setUint32(off, val >>> 0, true);
}
function writeU16LE(view, off, val) {
    view.setUint16(off, val & 0xffff, true);
}

const CRC32_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        t[i] = c >>> 0;
    }
    return t;
})();

function crc32Bytes(u8) {
    let c = 0xffffffff;
    for (let i = 0; i < u8.length; i++) c = CRC32_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

function buildStoreZipBlob(entries) {
    const encoder = new TextEncoder();
    const localChunks = [];
    const centralChunks = [];
    let localOffset = 0;

    for (const entry of entries) {
        const nameBytes = encoder.encode(entry.name);
        const data = entry.data instanceof Uint8Array ? entry.data : encoder.encode(String(entry.data || ''));
        const crc = crc32Bytes(data);

        const lh = new Uint8Array(30 + nameBytes.length);
        const lv = new DataView(lh.buffer);
        writeU32LE(lv, 0, 0x04034b50);
        writeU16LE(lv, 4, 20);
        writeU16LE(lv, 6, 0x0800);
        writeU16LE(lv, 8, 0);
        writeU16LE(lv, 10, 0);
        writeU16LE(lv, 12, 0x5c21);
        writeU32LE(lv, 14, crc);
        writeU32LE(lv, 18, data.length);
        writeU32LE(lv, 22, data.length);
        writeU16LE(lv, 26, nameBytes.length);
        writeU16LE(lv, 28, 0);
        lh.set(nameBytes, 30);
        localChunks.push(lh, data);

        const cd = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(cd.buffer);
        writeU32LE(cv, 0, 0x02014b50);
        writeU16LE(cv, 4, 20);
        writeU16LE(cv, 6, 20);
        writeU16LE(cv, 8, 0x0800);
        writeU16LE(cv, 10, 0);
        writeU16LE(cv, 12, 0);
        writeU16LE(cv, 14, 0x5c21);
        writeU32LE(cv, 16, crc);
        writeU32LE(cv, 20, data.length);
        writeU32LE(cv, 24, data.length);
        writeU16LE(cv, 28, nameBytes.length);
        writeU16LE(cv, 30, 0);
        writeU16LE(cv, 32, 0);
        writeU16LE(cv, 34, 0);
        writeU16LE(cv, 36, 0);
        writeU32LE(cv, 38, 0);
        writeU32LE(cv, 42, localOffset);
        cd.set(nameBytes, 46);
        centralChunks.push(cd);
        localOffset += lh.length + data.length;
    }

    const centralLen = centralChunks.reduce((acc, c) => acc + c.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    writeU32LE(ev, 0, 0x06054b50);
    writeU32LE(ev, 4, 0);
    writeU16LE(ev, 8, entries.length);
    writeU16LE(ev, 10, entries.length);
    writeU32LE(ev, 12, centralLen);
    writeU32LE(ev, 16, localOffset);
    writeU16LE(ev, 20, 0);

    return new Blob([...localChunks, ...centralChunks, eocd], { type: 'application/zip' });
}

function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
}

function parseEspImageAt(u8, start) {
    if (!u8 || start + 24 > u8.length || u8[start] !== 0xe9) return null;
    const segCount = u8[start + 1];
    if (segCount < 1 || segCount > 32) return null;
    const appendDigest = u8[start + 23] === 1;
    const isAppDesc = (start + 36 <= u8.length) && (readU32LE(u8, start + 32) === 0xabcd5432);
    let pos = start + 24;
    for (let i = 0; i < segCount; i++) {
        if (pos + 8 > u8.length) return { incomplete: true, needAtLeast: pos + 8 };
        const segLen = readU32LE(u8, pos + 4);
        pos += 8 + segLen;
    }
    const rel = pos - start;
    const alignedRel = ((rel + 16) & ~15);
    const totalLen = alignedRel + (appendDigest ? 32 : 0);
    if (start + totalLen > u8.length) return { incomplete: true, needAtLeast: start + totalLen };
    return { incomplete: false, isAppDesc, length: totalLen };
}

function parsePartitionTableAt(u8, tableOffset) {
    const parts = [];
    const maxScan = Math.min(u8.length, tableOffset + 0x1000);
    let rawLen = 0;
    for (let off = tableOffset; off + 32 <= maxScan; off += 32) {
        if (u8[off] === 0xaa && u8[off + 1] === 0x50) {
            const type = u8[off + 2];
            const subtype = u8[off + 3];
            const pOffset = readU32LE(u8, off + 4);
            const pSize = readU32LE(u8, off + 8);
            let name = '';
            for (let j = 0; j < 16; j++) {
                const c = u8[off + 12 + j];
                if (c === 0) break;
                name += String.fromCharCode(c);
            }
            let subtypeLabel = `0x${subtype.toString(16)}`;
            if (type === 0x00) {
                subtypeLabel = subtype === 0x00 ? 'factory' : (subtype >= 0x10 && subtype <= 0x1f ? `ota_${subtype - 0x10}` : 'app');
            } else if (type === 0x01) {
                subtypeLabel = ESP_DATA_SUBTYPES[subtype] || `data_0x${subtype.toString(16)}`;
            }
            parts.push({
                name: name || subtypeLabel,
                type,
                subtype,
                typeLabel: type === 0x00 ? `app:${subtypeLabel}` : `data:${subtypeLabel}`,
                offset: pOffset,
                hexOffset: `0x${pOffset.toString(16)}`,
                size: pSize
            });
            rawLen = (off - tableOffset) + 32;
        } else if (u8[off] === 0xeb && u8[off + 1] === 0xeb) {
            rawLen = (off - tableOffset) + 32;
            break;
        } else {
            break;
        }
    }
    return { parts, rawLen };
}

function findPartitionTableOffset(u8) {
    if (u8.length >= 0x8020 && u8[0x8000] === 0xaa && u8[0x8001] === 0x50) return 0x8000;
    for (let off = 0x4000; off + 32 <= Math.min(u8.length, 0x10000); off += 0x1000) {
        if (u8[off] === 0xaa && u8[off + 1] === 0x50) return off;
    }
    return -1;
}

function hasNonFF(u8, start = 0, len = u8.length) {
    const end = Math.min(u8.length, start + len);
    for (let i = start; i < end; i++) {
        if (u8[i] !== 0xff) return true;
    }
    return false;
}

function lastNonFFIndex(u8, start, len) {
    const end = Math.min(u8.length, start + len);
    for (let i = end - 1; i >= start; i--) {
        if (u8[i] !== 0xff) return i;
    }
    return -1;
}

async function readFlashPacketized(esploader, addr, totalLen, usingWebUsb, onProgress) {
    if (!esploader.ESP_READ_FLASH || typeof esploader.checkCommand !== 'function') {
        return await esploader.readFlash(addr, totalLen, (_pkt, readSoFar) => {
            if (onProgress) onProgress(readSoFar, totalLen);
        });
    }
    const packetSize = usingWebUsb ? 512 : 4096;
    const maxInFlight = usingWebUsb ? 2048 : 4096;
    const packetTimeout = usingWebUsb ? 6000 : Math.min(15000, esploader.FLASH_READ_TIMEOUT || 15000);
    let payload = esploader._appendArray(esploader._intToByteArray(addr), esploader._intToByteArray(totalLen));
    payload = esploader._appendArray(payload, esploader._intToByteArray(packetSize));
    payload = esploader._appendArray(payload, esploader._intToByteArray(maxInFlight));
    const status = await esploader.checkCommand('read flash', esploader.ESP_READ_FLASH, payload);
    if (status != 0) throw new Error(`Failed to read flash memory (status ${status})`);

    const out = new Uint8Array(totalLen);
    let received = 0;
    while (received < totalLen) {
        const pkt = await esploader.transport.read(packetTimeout);
        if (!(pkt instanceof Uint8Array)) throw new Error(`Failed to read flash memory: ${pkt}`);
        if (pkt.length > 0) {
            const take = Math.min(pkt.length, totalLen - received);
            out.set(pkt.subarray(0, take), received);
            received += take;
            await esploader.transport.write(esploader._intToByteArray(received));
            if (onProgress) onProgress(received, totalLen);
        }
    }
    return out;
}

async function readFlashChunked(esploader, startAddr, totalLen, onProgress, opts = {}) {
    const usingWebUsb = Boolean(opts && opts.usingWebUsb);
    const ui = (opts && opts.ui) ? opts.ui : null;
    const CHUNK = usingWebUsb ? 0x4000 : 0x10000;
    const out = new Uint8Array(totalLen);
    let offset = 0;
    while (offset < totalLen) {
        const len = Math.min(CHUNK, totalLen - offset);
        let part = null;
        let lastErr = null;
        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                part = await readFlashPacketized(esploader, startAddr + offset, len, usingWebUsb, (chunkRead) => {
                    if (onProgress) onProgress(Math.min(totalLen, offset + chunkRead), totalLen);
                });
                lastErr = null;
                break;
            } catch (err) {
                lastErr = err;
                if (attempt >= 3) break;
                const msg = err && err.message ? err.message : String(err || '');
                const isSerialGlitch = /SLIP|noise|corrupt|No serial data|stream stopped/i.test(msg);
                if (!isSerialGlitch) break;

                if (esploader.transport && typeof esploader.transport.drainInput === 'function') {
                    await esploader.transport.drainInput(60, 320);
                }
                let alive = false;
                try {
                    if (typeof esploader.isResponsive === 'function') alive = await esploader.isResponsive(2);
                } catch (_) {}
                if (!alive) break;

                const curBaud = Number(esploader.baudrate || 460800);
                if (curBaud > 460800) {
                    esploader.baudrate = 460800;
                    await esploader.changeBaud();
                    if (ui) ui.appendLog('[!] Serial SLIP glitch \u2014 stepped down to 460,800 baud & retrying chunk...', 'warn');
                } else if (curBaud > 115200) {
                    esploader.baudrate = 115200;
                    await esploader.changeBaud();
                    if (ui) ui.appendLog('[!] Serial SLIP glitch \u2014 stepped down to 115,200 baud & retrying chunk...', 'warn');
                } else if (ui) {
                    ui.appendLog('[!] Retrying flash chunk...', 'warn');
                }
            }
        }
        if (lastErr) throw lastErr;
        out.set(part.subarray(0, len), offset);
        offset += len;
        if (esploader.transport && typeof esploader.transport.drainInput === 'function') {
            await esploader.transport.drainInput(20, 100);
        }
    }
    return out;
}

async function readEspAppImageSmart(esploader, startAddr, maxPartSize, maxAllowed, onProgress, opts = {}) {
    const usingWebUsb = Boolean(opts && opts.usingWebUsb);
    const probeSize = Math.min(0x1000, maxPartSize, maxAllowed);
    const firstPage = await readFlashChunked(esploader, startAddr, probeSize, null, opts);
    if (!hasNonFF(firstPage)) {
        return { populated: false, bytes: null };
    }
    if (firstPage[0] !== 0xe9) {
        const cap = Math.min(maxPartSize, maxAllowed);
        const rest = await readFlashChunked(esploader, startAddr + probeSize, cap - probeSize, (r) => {
            if (onProgress) onProgress(probeSize + r, cap);
        }, opts);
        const combined = new Uint8Array(cap);
        combined.set(firstPage, 0);
        combined.set(rest, probeSize);
        const last = lastNonFFIndex(combined, 0, combined.length);
        if (last < 0) return { populated: false, bytes: null };
        const trimmed = ((last + 1 + 0xfff) & ~0xfff);
        return { populated: true, bytes: combined.slice(0, Math.min(combined.length, trimmed)) };
    }

    const chunks = [firstPage];
    let totalLoaded = firstPage.length;
    const CHUNK = usingWebUsb ? 0x4000 : 0x10000;
    const cap = Math.min(maxPartSize, maxAllowed);

    while (true) {
        const combined = new Uint8Array(totalLoaded);
        let pos = 0;
        for (const c of chunks) { combined.set(c, pos); pos += c.length; }

        const parsed = parseEspImageAt(combined, 0);
        if (parsed && !parsed.incomplete) {
            return { populated: true, bytes: combined.slice(0, parsed.length) };
        }

        const need = (parsed && parsed.needAtLeast && parsed.needAtLeast <= cap)
            ? Math.min(CHUNK, parsed.needAtLeast - totalLoaded)
            : Math.min(CHUNK, cap - totalLoaded);

        if (need <= 0 || totalLoaded >= cap) {
            return { populated: true, bytes: combined };
        }

        const nextStart = startAddr + totalLoaded;
        const nextLen = need;
        const estFloor = Math.min(cap, 0x160000);
        const estTotal = (parsed && parsed.needAtLeast)
            ? Math.min(cap, Math.max(estFloor, parsed.needAtLeast))
            : Math.min(cap, Math.max(totalLoaded + nextLen, estFloor));
        const nextChunk = await readFlashChunked(esploader, nextStart, nextLen, (r) => {
            if (onProgress) onProgress(totalLoaded + r, estTotal);
        }, opts);
        chunks.push(nextChunk);
        totalLoaded += nextChunk.length;
    }
}

function parseHexOrDecSize(raw) {
    const clean = String(raw || '').trim();
    if (!clean) return null;
    if (/^0x[0-9a-fA-F]{1,8}$/i.test(clean)) return Number.parseInt(clean, 16);
    if (/^[0-9]{1,9}$/.test(clean)) return Number.parseInt(clean, 10);
    return null;
}

function clearEspExtractOutput() {
    lastHardwareDump = null;
    if (espExtractOutputEl) espExtractOutputEl.classList.add('hidden');
    if (espExtractClearBtn) espExtractClearBtn.classList.add('hidden');
    if (espOutStagesEl) espOutStagesEl.replaceChildren();
}

function renderEspExtractOutput(report) {
    lastHardwareDump = report;
    if (!espExtractOutputEl) return;

    if (espOutChipEl) espOutChipEl.textContent = `${report.chipName} (${report.mac || '-'})`;
    if (espOutFlashEl) espOutFlashEl.textContent = report.flashLabel;
    if (espOutMd5El) espOutMd5El.textContent = report.md5Note;
    if (espOutSizeEl) espOutSizeEl.textContent = `${formatFileSize(report.mergedBytes.length)} (${report.mergedBytes.length.toLocaleString()} B)`;

    if (espOutDownloadMergedBtn) {
        espOutDownloadMergedBtn.textContent = report.mode === 'range'
            ? `Download Region .bin (${formatFileSize(report.mergedBytes.length)})`
            : (report.mode === 'full' ? `Download Full Dump .bin (${formatFileSize(report.mergedBytes.length)})` : `Download Merged Firmware .bin (${formatFileSize(report.mergedBytes.length)})`);
    }

    const hasStages = Array.isArray(report.stages) && report.stages.length > 0;
    if (espOutZipBtn) espOutZipBtn.classList.toggle('hidden', !hasStages);
    if (espOutSendBtn) espOutSendBtn.classList.toggle('hidden', !hasStages);

    if (espOutStagesEl) {
        espOutStagesEl.replaceChildren();
        (report.stages || []).forEach(st => {
            const row = document.createElement('div');
            row.className = 'extractor-item-row';

            const infoCol = document.createElement('div');
            infoCol.className = 'extractor-item-info';

            const top = document.createElement('div');
            top.className = 'extractor-item-top';
            const rolePill = document.createElement('span');
            rolePill.className = 'extractor-role-pill';
            rolePill.textContent = st.name;
            const typePill = document.createElement('span');
            typePill.className = 'extractor-type-pill';
            typePill.textContent = st.typeLabel;
            top.append(rolePill, typePill);

            const sub = document.createElement('div');
            sub.className = 'extractor-item-sub';
            sub.textContent = `Offset: ${st.hexOffset} \u2192 0x${(st.offset + st.bytes.length).toString(16)} \u00B7 ${formatFileSize(st.bytes.length)} (${st.bytes.length.toLocaleString()} B)`;
            infoCol.append(top, sub);

            const actCol = document.createElement('div');
            actCol.className = 'extractor-item-act';
            const dlBtn = document.createElement('button');
            dlBtn.type = 'button';
            dlBtn.className = 'custom-mini-btn extractor-dl-btn';
            dlBtn.textContent = 'Download .bin';
            dlBtn.addEventListener('click', () => {
                triggerBlobDownload(new Blob([st.bytes], { type: 'application/octet-stream' }), st.filename);
            });
            actCol.appendChild(dlBtn);

            row.append(infoCol, actCol);
            espOutStagesEl.appendChild(row);
        });
    }

    espExtractOutputEl.classList.remove('hidden');
    if (espExtractClearBtn) espExtractClearBtn.classList.remove('hidden');
}

function parseExtractedStagesFromBuffer(fullDump, totalBytes, filePrefix, includeFs) {
    const ptOffset = findPartitionTableOffset(fullDump);
    if (ptOffset < 0) return [];
    const ptParsed = parsePartitionTableAt(fullDump, ptOffset);
    const stages = [];
    for (const c of [0x1000, 0x0]) {
        const bi = parseEspImageAt(fullDump, c);
        if (bi && !bi.incomplete && !bi.isAppDesc) {
            stages.push({
                name: 'bootloader',
                typeLabel: 'bootloader',
                offset: c,
                hexOffset: `0x${c.toString(16)}`,
                bytes: fullDump.slice(c, c + bi.length),
                filename: `${filePrefix}_0x${c.toString(16)}_bootloader.bin`
            });
            break;
        }
    }
    const ptLen = Math.min(fullDump.length - ptOffset, Math.max(0xc00, ptParsed.rawLen));
    stages.push({
        name: 'partitions',
        typeLabel: 'partition-table',
        offset: ptOffset,
        hexOffset: `0x${ptOffset.toString(16)}`,
        bytes: fullDump.slice(ptOffset, ptOffset + ptLen),
        filename: `${filePrefix}_0x${ptOffset.toString(16)}_partitions.bin`
    });
    for (const p of ptParsed.parts) {
        if (p.offset >= totalBytes) continue;
        const avail = Math.min(p.size, fullDump.length - p.offset);
        const last = lastNonFFIndex(fullDump, p.offset, avail);
        if (last < 0) continue;
        if (p.type === 0x00) {
            const ai = parseEspImageAt(fullDump, p.offset);
            const len = (ai && !ai.incomplete) ? ai.length : Math.min(avail, ((last - p.offset + 1 + 0xfff) & ~0xfff));
            stages.push({ name: p.name, typeLabel: p.typeLabel, offset: p.offset, hexOffset: p.hexOffset, bytes: fullDump.slice(p.offset, p.offset + len), filename: `${filePrefix}_${p.hexOffset}_${p.name}.bin` });
        } else if (p.subtype === 0x00) {
            stages.push({ name: p.name, typeLabel: p.typeLabel, offset: p.offset, hexOffset: p.hexOffset, bytes: fullDump.slice(p.offset, p.offset + Math.min(avail, 0x2000)), filename: `${filePrefix}_${p.hexOffset}_${p.name}.bin` });
        } else if (includeFs) {
            const len = Math.min(avail, ((last - p.offset + 1 + 0xfff) & ~0xfff));
            stages.push({ name: p.name, typeLabel: p.typeLabel, offset: p.offset, hexOffset: p.hexOffset, bytes: fullDump.slice(p.offset, p.offset + len), filename: `${filePrefix}_${p.hexOffset}_${p.name}.bin` });
        }
    }
    return stages.sort((a, b) => a.offset - b.offset);
}

async function startEsp32Extract() {
    if (isFlashing) return;

    let rangeStart = 0;
    let rangeLen = 0;
    if (extractMode === 'range') {
        rangeStart = parseHexOffset(espExtractStartInput ? espExtractStartInput.value : '0x0');
        rangeLen = parseHexOrDecSize(espExtractLenInput ? espExtractLenInput.value : '0x10000');
        if (rangeStart === null || rangeLen === null || rangeLen <= 0 || rangeLen > 32 * 1024 * 1024) {
            extractUi.show();
            extractUi.resetConsole();
            extractUi.setBootPill('none');
            extractUi.setStage('Invalid range offset or length', 0, 'error');
            extractUi.appendLog('[!] Enter valid hex start offset (e.g. 0x0) and length (1 B to 32 MB).', 'err');
            return;
        }
    }

    const picked = await requestFlashPort(extractUi);
    if (!picked) return;

    const usedBaud = extractBaudrateVal;
    const flashOverride = espExtractFlashSizeEl ? espExtractFlashSizeEl.value : 'auto';
    const includeFs = Boolean(espExtractIncludeFs && espExtractIncludeFs.checked);
    let extractReport = null;

    await executeEspSession({
        ui: extractUi,
        port: picked.port,
        usingWebUsb: picked.usingWebUsb,
        baudrate: usedBaud,
        lockSource: 'esp-extract',
        lockLabel: `Reading at ${usedBaud}...`,
        successLabel: 'ESP32 firmware extraction complete',
        onTask: async (esploader) => {
            extractUi.setStage('Detecting flash chip & MAC...', 14);
            let mac = '';
            try { mac = await esploader.chip.readMac(esploader); } catch (_) {}
            const detectedSizeStr = await esploader.detectFlashSize();
            const effectiveSizeStr = flashOverride !== 'auto' ? flashOverride : (detectedSizeStr || '4MB');
            const totalChipBytes = ESP_FLASH_SIZES_BYTES[effectiveSizeStr] || esploader.flashSizeBytes(effectiveSizeStr) || 0x400000;
            const chipSlug = String(esploader.chip.CHIP_NAME || 'esp32').toLowerCase().replace(/[^a-z0-9]+/g, '');
            const macSlug = (mac || 'chip').replace(/:/g, '').slice(-6);
            const filePrefix = `${chipSlug}_${macSlug}`;

            extractUi.appendLog(`[+] Target: ${esploader.chip.CHIP_NAME}${mac ? ` | MAC: ${mac}` : ''} | Flash: ${effectiveSizeStr} (${formatFileSize(totalChipBytes)})`, 'ok');

            const readOpts = { usingWebUsb: picked.usingWebUsb, ui: extractUi };
            if (picked.usingWebUsb) {
                extractUi.appendLog('[*] Android WebUSB paced mode (512 B SLIP packets / 16 KB USB buffer / 6s watchdog)', 'info');
            }

            if (extractMode === 'range') {
                extractUi.setStage(`Reading ${formatFileSize(rangeLen)} from 0x${rangeStart.toString(16)}...`, 20);
                const dump = await readFlashChunked(esploader, rangeStart, rangeLen, (r, tot) => {
                    const pct = tot > 0 ? 20 + Math.round((r / tot) * 70) : 20;
                    extractUi.setStage(`Reading flash: ${formatFileSize(r)} / ${formatFileSize(tot)}`, Math.min(92, pct));
                }, readOpts);
                let md5Note = 'Skipped';
                try {
                    extractUi.setStage('Verifying chip MD5...', 94);
                    const hwMd5 = await esploader.flashMd5sum(rangeStart, rangeLen);
                    const swMd5 = md5Hex(dump);
                    md5Note = (hwMd5 && hwMd5 === swMd5) ? `Verified (${swMd5.slice(0, 10)})` : 'Read complete';
                    extractUi.appendLog(`[+] MD5: hw=${hwMd5} | dump=${swMd5}`, hwMd5 === swMd5 ? 'ok' : 'warn');
                } catch (_) {
                    md5Note = 'Read complete';
                }
                extractReport = {
                    mode: 'range',
                    chipName: esploader.chip.CHIP_NAME,
                    mac,
                    flashLabel: effectiveSizeStr,
                    md5Note,
                    mergedFilename: `${filePrefix}_0x${rangeStart.toString(16)}_len_0x${rangeLen.toString(16)}.bin`,
                    mergedBytes: dump,
                    stages: []
                };
                return;
            }

            if (extractMode === 'full') {
                extractUi.setStage(`Dumping full ${effectiveSizeStr} flash (0x0 \u2192 0x${totalChipBytes.toString(16)})...`, 18);
                extractUi.appendLog(`[*] Reading full ${effectiveSizeStr} (${totalChipBytes.toLocaleString()} B) at ${usedBaud} baud...`, 'info');
                const fullDump = await readFlashChunked(esploader, 0, totalChipBytes, (r, tot) => {
                    const pct = tot > 0 ? 18 + Math.round((r / tot) * 75) : 18;
                    extractUi.setStage(`Dumping flash: ${formatFileSize(r)} / ${formatFileSize(tot)}`, Math.min(93, pct));
                }, readOpts);
                let md5Note = 'Dump complete';
                try {
                    extractUi.setStage('Verifying chip MD5...', 95);
                    const hwMd5 = await esploader.flashMd5sum(0, totalChipBytes);
                    const swMd5 = md5Hex(fullDump);
                    md5Note = (hwMd5 && hwMd5 === swMd5) ? `Verified (${swMd5.slice(0, 10)})` : 'MD5 unavailable';
                    extractUi.appendLog(`[+] MD5: hw=${hwMd5} | dump=${swMd5}`, hwMd5 === swMd5 ? 'ok' : 'warn');
                } catch (_) {}

                const stages = parseExtractedStagesFromBuffer(fullDump, totalChipBytes, filePrefix, true);
                extractReport = {
                    mode: 'full',
                    chipName: esploader.chip.CHIP_NAME,
                    mac,
                    flashLabel: effectiveSizeStr,
                    md5Note,
                    mergedFilename: `${filePrefix}_full_${effectiveSizeStr}.bin`,
                    mergedBytes: fullDump,
                    stages
                };
                return;
            }

            // SMART MERGED Mode
            extractUi.setStage('Reading bootloader & partition table (64 KB)...', 18);
            const head = await readFlashChunked(esploader, 0x0, 0x10000, null, readOpts);
            const ptOffset = findPartitionTableOffset(head);
            const ptParsed = ptOffset >= 0 ? parsePartitionTableAt(head, ptOffset) : { parts: [], rawLen: 0 };

            const isS3Family = /ESP32-(?:S2|S3|C2|C3|C6|H2|P4)/i.test(String(esploader.chip.CHIP_NAME || ''));
            const bootCands = isS3Family ? [0x0, 0x1000] : [0x1000, 0x0];
            let bootOffset = -1;
            let bootParsed = null;
            for (const c of bootCands) {
                const info = parseEspImageAt(head, c);
                if (info && !info.incomplete && !info.isAppDesc) {
                    bootOffset = c;
                    bootParsed = info;
                    break;
                }
            }

            if (ptOffset < 0 && bootOffset < 0) {
                extractUi.appendLog('[!] Partition table not found at 0x8000 \u2014 switching cleanly to Full Flash Dump...', 'warn');
                const fullDump = await readFlashChunked(esploader, 0, totalChipBytes, (r, tot) => {
                    const pct = 25 + Math.round((r / tot) * 68);
                    extractUi.setStage(`Dumping flash: ${formatFileSize(r)} / ${formatFileSize(tot)}`, Math.min(93, pct));
                }, readOpts);
                extractReport = {
                    mode: 'full',
                    chipName: esploader.chip.CHIP_NAME,
                    mac,
                    flashLabel: effectiveSizeStr,
                    md5Note: 'Raw backup (no PT)',
                    mergedFilename: `${filePrefix}_raw_${effectiveSizeStr}.bin`,
                    mergedBytes: fullDump,
                    stages: []
                };
                return;
            }

            const stages = [];
            if (bootParsed && bootOffset >= 0) {
                const bBytes = head.slice(bootOffset, bootOffset + bootParsed.length);
                stages.push({
                    name: 'bootloader',
                    typeLabel: 'bootloader',
                    offset: bootOffset,
                    hexOffset: `0x${bootOffset.toString(16)}`,
                    bytes: bBytes,
                    filename: `${filePrefix}_0x${bootOffset.toString(16)}_bootloader.bin`
                });
                extractUi.appendLog(`[+] Bootloader @ 0x${bootOffset.toString(16)} (${formatFileSize(bBytes.length)})`, 'ok');
            }

            if (ptOffset >= 0) {
                const ptLen = Math.min(head.length - ptOffset, Math.max(0xc00, ptParsed.rawLen));
                const ptBytes = head.slice(ptOffset, ptOffset + ptLen);
                stages.push({
                    name: 'partitions',
                    typeLabel: 'partition-table',
                    offset: ptOffset,
                    hexOffset: `0x${ptOffset.toString(16)}`,
                    bytes: ptBytes,
                    filename: `${filePrefix}_0x${ptOffset.toString(16)}_partitions.bin`
                });
                extractUi.appendLog(`[+] Partition Table @ 0x${ptOffset.toString(16)} (${ptParsed.parts.length} entries)`, 'ok');
            }

            const partsToCheck = ptParsed.parts.filter(p => p.offset < totalChipBytes);
            for (let idx = 0; idx < partsToCheck.length; idx++) {
                const p = partsToCheck[idx];
                const avail = Math.min(p.size, totalChipBytes - p.offset);
                if (p.offset + avail <= head.length) {
                    const lastIdx = lastNonFFIndex(head, p.offset, avail);
                    if (lastIdx >= 0 && (p.subtype === 0x00 || includeFs)) {
                        const len = p.subtype === 0x00 ? Math.min(avail, 0x2000) : avail;
                        const dBytes = head.slice(p.offset, p.offset + len);
                        stages.push({
                            name: p.name,
                            typeLabel: p.typeLabel,
                            offset: p.offset,
                            hexOffset: p.hexOffset,
                            bytes: dBytes,
                            filename: `${filePrefix}_${p.hexOffset}_${p.name}.bin`
                        });
                        extractUi.appendLog(`[+] ${p.name} @ ${p.hexOffset} (${formatFileSize(dBytes.length)})`, 'ok');
                    }
                    continue;
                }

                if (p.type === 0x00) {
                    let lastAppPct = 32 + idx * 12;
                    extractUi.setStage(`Reading ${p.name} @ ${p.hexOffset}...`, lastAppPct);
                    const appRes = await readEspAppImageSmart(esploader, p.offset, avail, totalChipBytes - p.offset, (r, tot) => {
                        const frac = tot > 0 ? r / tot : 0;
                        const nextPct = Math.min(90, 32 + Math.round(frac * 55));
                        if (nextPct > lastAppPct) lastAppPct = nextPct;
                        extractUi.setStage(`Extracting ${p.name}: ${formatFileSize(r)}...`, lastAppPct);
                    }, readOpts);
                    if (appRes.populated && appRes.bytes) {
                        stages.push({
                            name: p.name,
                            typeLabel: p.typeLabel,
                            offset: p.offset,
                            hexOffset: p.hexOffset,
                            bytes: appRes.bytes,
                            filename: `${filePrefix}_${p.hexOffset}_${p.name}.bin`
                        });
                        extractUi.appendLog(`[+] ${p.name} @ ${p.hexOffset} (${formatFileSize(appRes.bytes.length)})`, 'ok');
                    }
                } else if (includeFs && (p.subtype === 0x81 || p.subtype === 0x82 || p.subtype === 0x02)) {
                    extractUi.setStage(`Reading ${p.name} (${formatFileSize(avail)})...`, 84);
                    const fsDump = await readFlashChunked(esploader, p.offset, avail, (r, tot) => {
                        extractUi.setStage(`Reading ${p.name}: ${formatFileSize(r)} / ${formatFileSize(tot)}`, Math.min(93, 84 + Math.round((r / tot) * 8)));
                    }, readOpts);
                    const lastFs = lastNonFFIndex(fsDump, 0, fsDump.length);
                    if (lastFs >= 0) {
                        const trimmedLen = Math.min(fsDump.length, ((lastFs + 1 + 0xfff) & ~0xfff));
                        const fsBytes = fsDump.slice(0, trimmedLen);
                        stages.push({
                            name: p.name,
                            typeLabel: p.typeLabel,
                            offset: p.offset,
                            hexOffset: p.hexOffset,
                            bytes: fsBytes,
                            filename: `${filePrefix}_${p.hexOffset}_${p.name}.bin`
                        });
                        extractUi.appendLog(`[+] ${p.name} @ ${p.hexOffset} (${formatFileSize(fsBytes.length)})`, 'ok');
                    }
                }
            }

            stages.sort((a, b) => a.offset - b.offset);
            const mergedLen = stages.reduce((m, s) => Math.max(m, s.offset + s.bytes.length), 0);
            const mergedBytes = new Uint8Array(mergedLen);
            mergedBytes.fill(0xff);
            stages.forEach(s => mergedBytes.set(s.bytes, s.offset));

            let md5Note = 'Stages merged';
            try {
                extractUi.setStage('Verifying merged MD5 against chip...', 95);
                const lastStage = stages[stages.length - 1];
                if (lastStage) {
                    const hwAppMd5 = await esploader.flashMd5sum(lastStage.offset, lastStage.bytes.length);
                    const swAppMd5 = md5Hex(lastStage.bytes);
                    md5Note = (hwAppMd5 && hwAppMd5 === swAppMd5) ? `Verified (${swAppMd5.slice(0, 10)})` : 'Extracted';
                    extractUi.appendLog(`[+] ${lastStage.name} MD5 check: hw=${hwAppMd5} | extracted=${swAppMd5}`, hwAppMd5 === swAppMd5 ? 'ok' : 'warn');
                }
            } catch (_) {}

            extractReport = {
                mode: 'smart',
                chipName: esploader.chip.CHIP_NAME,
                mac,
                flashLabel: effectiveSizeStr,
                md5Note,
                mergedFilename: `${filePrefix}_merged.bin`,
                mergedBytes,
                stages
            };
        },
        onError: (msg, baud) => {
            extractUi.showError(
                baud > 115200
                    ? `Read error at ${baud} baud: ${msg}`
                    : 'Read failed: hold BOOT button and check USB cable/driver.'
            );
        }
    });

    if (extractReport) {
        renderEspExtractOutput(extractReport);
    }
}

if (espExtractBtn) espExtractBtn.addEventListener('click', startEsp32Extract);
if (espExtractRetryFastBtn) {
    espExtractRetryFastBtn.addEventListener('click', () => {
        if (isFlashing) return;
        setExtractSpeed(460800, 'FAST');
        startEsp32Extract();
    });
}
if (espExtractRetrySafeBtn) {
    espExtractRetrySafeBtn.addEventListener('click', () => {
        if (isFlashing) return;
        setExtractSpeed(115200, 'SAFE');
        startEsp32Extract();
    });
}
if (espExtractClearBtn) {
    espExtractClearBtn.addEventListener('click', () => {
        clearEspExtractOutput();
        extractUi.hide();
    });
}
if (espOutDownloadMergedBtn) {
    espOutDownloadMergedBtn.addEventListener('click', () => {
        if (!lastHardwareDump) return;
        triggerBlobDownload(new Blob([lastHardwareDump.mergedBytes], { type: 'application/octet-stream' }), lastHardwareDump.mergedFilename);
    });
}
if (espOutZipBtn) {
    espOutZipBtn.addEventListener('click', () => {
        if (!lastHardwareDump || !lastHardwareDump.stages || !lastHardwareDump.stages.length) return;
        const manifest = [
            `Chip: ${lastHardwareDump.chipName}`,
            `MAC: ${lastHardwareDump.mac || '-'}`,
            `Flash: ${lastHardwareDump.flashLabel}`,
            `MD5: ${lastHardwareDump.md5Note}`,
            '',
            'Offsets:',
            ...lastHardwareDump.stages.map(s => `${s.hexOffset.padEnd(10)} ${s.filename} (${s.bytes.length} bytes)`),
            `0x0        ${lastHardwareDump.mergedFilename} (${lastHardwareDump.mergedBytes.length} bytes)`
        ].join('\n') + '\n';
        const zip = buildStoreZipBlob([
            ...lastHardwareDump.stages.map(s => ({ name: s.filename, data: s.bytes })),
            { name: lastHardwareDump.mergedFilename, data: lastHardwareDump.mergedBytes },
            { name: 'flash_offsets.txt', data: manifest }
        ]);
        triggerBlobDownload(zip, `${lastHardwareDump.mergedFilename.replace(/\.bin$/i, '')}.zip`);
    });
}
if (espOutSendBtn) {
    espOutSendBtn.addEventListener('click', () => {
        if (isFlashing || !lastHardwareDump) return;
        customRows.length = 0;
        const mergedFile = new File([lastHardwareDump.mergedBytes], lastHardwareDump.mergedFilename, { type: 'application/octet-stream' });
        customRows.push({ id: ++customRowSeq, offsetStr: '0x0', file: mergedFile });
        renderCustomRows();
        const flashCard = document.querySelector('#custom-flash-tool .custom-tool-card');
        if (flashCard) flashCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
}

// Matrix Digital Rain canvas backdrop
const matrixCanvas = document.getElementById('matrix-canvas');
if (matrixCanvas) {
    const mctx = matrixCanvas.getContext('2d');
    const glyphs = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$#@%&+-/*<>[]'.split('');
    const fontSize = 14;
    let drops = [];

    function resetRain() {
        matrixCanvas.width = window.innerWidth;
        matrixCanvas.height = window.innerHeight;
        const cols = Math.floor(matrixCanvas.width / fontSize) + 1;
        drops = Array.from({ length: cols }, () => Math.random() * -80);
    }

    function drawRain() {
        mctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
        mctx.fillRect(0, 0, matrixCanvas.width, matrixCanvas.height);
        mctx.fillStyle = '#ff0000';
        mctx.font = `${fontSize}px monospace`;
        for (let i = 0; i < drops.length; i++) {
            const ch = glyphs[Math.floor(Math.random() * glyphs.length)];
            mctx.fillText(ch, i * fontSize, drops[i] * fontSize);
            if (drops[i] * fontSize > matrixCanvas.height && Math.random() > 0.975) drops[i] = 0;
            drops[i]++;
        }
    }

    resetRain();
    window.addEventListener('resize', resetRain);
    setInterval(drawRain, 55);
}
