# REDIHAT LABS Flash & Extract Tool

Zero-install, 100% client-side browser utility for **flashing custom `.bin` images** and **extracting firmware directly from ESP32 hardware** across **Windows, Linux, macOS, and Android (USB-OTG)** — with zero backend uploads and zero native drivers or apps required on Android.

Built for **ESP32 / ESP32-S2 / ESP32-S3 / ESP32-C3 / ESP32-C6** boards.

---

## Features

### 1. Custom `.BIN` Flash Tool
- **Single & Multi-Offset Flashing:** Drop a single merged firmware binary (`0x0`), or add rows for split images (`bootloader.bin` @ `0x1000`, `partitions.bin` @ `0x8000`, `boot_app0.bin` @ `0xe000`, `app.bin` @ `0x10000`). Filenames are auto-detected to suggest standard offsets.
- **SPI Flash Options & Full Chip Erase:** Configure Flash Size (`keep`, `detect`, `2MB`–`16MB`), Flash Mode (`dio`, `qio`, `dout`, `qout`), Flash Frequency (`40m`, `80m`, `26m`, `20m`), and optional full chip erase before writing.
- **3 Speed Modes + Auto-Recovery:** Defaults to **`FASTER` (`921,600` baud)** with compressed stub writes (`zlib`), **`FAST` (`460,800` baud)**, and one-click **`Switch to SAFE (115,200) & Retry`** fallback.
- **Erase Flash Only:** Dedicated full-flash wipe utility.
- **Clean Auto-Reboot:** Hardware `pulseHardReset()` DTR/RTS pulse sequence resets the ESP32 cleanly after flashing completes.

### 2. ESP32 USB Hardware Firmware Extractor
- **SMART MERGED Mode:** Reads the first `64 KB`, locates the bootloader (`0x1000` on ESP32 or `0x0` on S2/S3/C3/C6) and partition table (`0x8000`+), parses active segment headers (`parseEspImageAt`), reads populated `app`/`ota` partitions stopping right at exact segment + SHA-256 digest boundaries, and reconstructs a clean flashable `0x0` merged `.bin`.
- **Optional SPIFFS / LittleFS / NVS Extraction:** Optionally captures and trims populated data partitions (`0xff` tail stripped to 4 KB erase boundaries).
- **FULL FLASH DUMP Mode:** Reads `0x0` through detected (or overridden) flash chip size (`1 MB`–`32 MB`) and automatically splits detected partitions alongside the raw full backup.
- **CUSTOM RANGE Mode:** Extracts any hex offset + length with hardware MD5 verification.
- **Local Export & Re-Flash Workflow:**
  - Hardware MD5 checksum verification against the chip (`flashMd5sum` vs browser RFC 1321 `md5Hex`).
  - Individual per-partition `.bin` downloads, complete PKZIP `.zip` export (`buildStoreZipBlob` + `flash_offsets.txt` manifest), or **one-click `Load Merged .bin into Flasher ↑`** to clone/flash straight onto another ESP32.

---

## How Cross-Platform Flashing & Extraction Work Seamlessly

Traditional browser flashers only call `navigator.serial`, which breaks completely on Android phones. This tool unifies **two browser hardware APIs** behind one `esptool-js` session engine (`executeEspSession` in `app.js`):

```
                   +-----------------------------------+
                   |     Browser Feature Detection     |
                   |         useWebUsbSerial()         |
                   +-----------------+-----------------+
                                     |
          +--------------------------+--------------------------+
          | Desktop (Win / macOS / Linux)                       | Android Chrome (USB-OTG)
          v                                                     v
+-----------------------------+               +-------------------------------------+
| Native Web Serial API       |               | WebUSB-to-Web-Serial Shim           |
| navigator.serial            |               | js/webusb-serial.js (navigator.usb) |
+--------------+--------------+               +------------------+------------------+
               |                                                 |
    OS Kernel VCP Driver                             In-Browser USB Driver Stack
 (COMx / /dev/cu.* / ttyUSB*)                   (CP210x, CH34x, FTDI, ESP CDC-ACM)
               |                                                 |
               +--------------------------+----------------------+
                                          v
                    +-------------------------------------------+
                    |      esptool-js Stub Protocol Engine      |
                    |  O(N) SLIP Framing · MD5 · Flash R/W      |
                    +-------------------------------------------+
```

### 1. Desktop (Windows & Linux)
- Uses the native **Web Serial API** (`navigator.serial`) in Chrome, Edge, or Opera over standard OS serial drivers (`COM*` on Windows, `/dev/ttyUSB*` or `/dev/ttyACM*` on Linux).
- Flashing uses **zlib-compressed upload blocks** (`writeFlash({ compress: true })`), while hardware extraction streams **`4096 B` SLIP packets** with a **`4096 B` sliding window** up to **`921,600` baud**.
- On completion, `pulseHardReset()` drives `DTR=false`, pulses `RTS=true` (`EN` LOW for `180 ms`), and releases `RTS=false`, immediately booting the flashed firmware.

### 2. macOS (Apple Silicon & Intel)
- Uses the same **Web Serial API** (`navigator.serial`) in Chrome, Edge, or Opera backed by macOS **IOKit `/dev/cu.*`** callout ports.
- Modern macOS ships built-in Apple drivers for **Silicon Labs CP210x**, **FTDI**, **native ESP32-S2/S3/C3/C6 USB-Serial/JTAG (CDC-ACM)**, and newer **WCH CH34x** bridges (for older CH340 adapters, install the WCH/Silicon Labs macOS VCP driver linked in the UI).
- Identical compressed flashing (`921,600` baud), stub upload, MD5 check, partition parsing, and `pulseHardReset()` sequence run without any native binary or Python setup.

> **Browser note:** Apple Safari (macOS and iOS) does not implement Web Serial or WebUSB. Use Chrome, Edge, or Opera on Windows/macOS/Linux, or Google Chrome on Android.

### 3. Android (Chrome via USB-OTG)
Android Chrome presents a well-known trap: `'serial' in navigator` evaluates `true` on Android, **but Android's Web Serial API only supports Bluetooth SPP devices** — USB-OTG cables and USB-UART chips never appear in `navigator.serial`.

This tool solves Android USB flashing & extraction end-to-end without any app install:

1. **Smart Transport Routing (`useWebUsbSerial()`):**
   Detects Android Chrome (`('usb' in navigator) && (!('serial' in navigator) || isAndroidBrowser())`) and automatically routes requests through **`js/webusb-serial.js`**, bypassing the Bluetooth-only `navigator.serial` stub on Android.
2. **In-Browser USB-UART Drivers (`js/webusb-serial.js`):**
   Implements a full Web-Serial-compatible `ReadableStream` / `WritableStream` / `setSignals` / `setBaudRate` device wrapper over WebUSB `transferIn` / `transferOut` / `controlTransferOut` for:
   - **Silicon Labs CP210x** (`0x10C4`)
   - **WCH CH340 / CH341 / CH34x** (`0x1A86`)
   - **FTDI FT232 / FT2232** (`0x0403`)
   - **Espressif / Standard USB CDC-ACM** (native ESP32-S2 / S3 / C3 / C6 USB)
3. **High-Speed Android Flash Read Stability (`921,600` baud & Fallback):**
   Extracting raw uncompressed flash over Android USB-OTG is far harder than compressed flashing because continuous ESP32 -> phone RX streams can overflow small CP2102/CH340 FIFOs during mobile JS scheduling jitter. Several targeted optimizations eliminate Android stalls:
   - **`16 KB` USB IN Queue Buffer:** `DEFAULT_BUFFER_SIZE = 16384` in `js/webusb-serial.js` avoids 255-byte fragmentation stalls during bulk `transferIn()` bursts.
   - **Linear `O(N)` SLIP Frame Decoder:** `Transport.read()` in `js/esptool-js.js` accumulates incoming SLIP payload bytes in a dynamic array instead of `O(N^2)` per-byte `Uint8Array` reallocations, avoiding GC stutter and framing corruption (`Invalid SLIP escape`).
   - **Tuned Sliding Window (`512 B` packets / `2048 B` in-flight):** Smaller 512-byte bursts stay comfortably inside hardware UART FIFOs while `2048 B` pipelining eliminates per-packet stop-and-wait pauses.
   - **`6s` Packet Watchdog & Chunk Step-Down (`readFlashChunked`):** Replaces `esptool-js`'s default `100s` read timeout with a `6,000 ms` WebUSB packet timeout, attempts in-session stub recovery (`drainInput` + `isResponsive`), and offers instant **`Retry at FAST (460,800)`** and **`Switch to SAFE (115,200) & Retry`** controls.
   - **OTG-Safe Reset:** `pulseHardReset(tport, true)` toggles signals cleanly without triggering spurious USB-OTG host disconnects.

---

## Hardware Safety Notice

If your ESP32 hardware (e.g., HackBox or Slender CYD) includes a physical **power toggle switch**, keep the toggle switch in the **OFF** position before connecting USB or flashing. USB will power the MCU bootloader directly and safely without battery/radio back-feed.

---

## Quick Start (Self-Hosting or Local Run)

Web Serial and WebUSB require a **secure context** (`https://` or `http://localhost` / `http://127.0.0.1`):

```bash
git clone https://github.com/REDIHAT/redihat-labs-flash-extract-tool.git
cd redihat-labs-flash-extract-tool
python3 -m http.server 8080
```

Open `http://localhost:8080` in Chrome/Edge/Opera, or enable **GitHub Pages** on your repository (`Settings -> Pages -> Deploy from main branch`) to run directly over HTTPS on Desktop, macOS, and Android.

---

## Project Structure

```text
redihat-labs-flash-extract-tool/
├── index.html          # Flash & Extract UI (Desktop, macOS & Android mobile layout)
├── style.css           # Dark cyber glassmorphic UI & responsive mobile rules
├── app.js              # Web Serial / WebUSB router, multi-row flasher, extractor & ZIP builder
├── js/
│   ├── esptool-js.js   # Self-hosted esptool-js library with O(N) SLIP decoder
│   └── webusb-serial.js# WebUSB-to-Web-Serial bridge (CP210x, CH34x, FTDI, CDC-ACM)
├── README.md           # Documentation & cross-platform architecture overview
└── LICENSE             # MIT License
```

---

## License

MIT License — Copyright (c) 2026 REDIHAT LABS. Built by [REDIHAT LABS](https://redihatlabs.in).
