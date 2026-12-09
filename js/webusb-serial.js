/**
 * Self-hosted WebUSB Serial Polyfill Bundle for Android Chrome & Non-WebSerial Hosts
 * Derived from esphome/esp-web-tools v10.5.2 (Apache-2.0 License)
 * Supports CP210x, CH340/CH341, FTDI, and USB CDC-ACM (CH343/CH9102/ESP32-S2/S3/C3) over navigator.usb.
 */

/**
 * Building blocks shared by all USB-UART bridge drivers.
 *
 * A driver knows how to talk to one family of chips over WebUSB: which
 * interface to claim, how to initialise the chip, how to program baud rate and
 * modem lines. The generic `UsbSerialPort` (port.ts) turns any driver into the
 * Web Serial API surface that esptool-js, the Improv SDK and the console use.
 */
const matchesFilter = (device, filter) => {
    if (filter.vendorId !== undefined && filter.vendorId !== device.vendorId) {
        return false;
    }
    if (filter.productId !== undefined && filter.productId !== device.productId) {
        return false;
    }
    if (filter.classCode === undefined) {
        return true;
    }
    if (device.deviceClass === filter.classCode) {
        return true;
    }
    return device.configurations.some((config) => config.interfaces.some((iface) => iface.alternates.some((alt) => alt.interfaceClass === filter.classCode)));
};
export const matchesDefinition = (device, definition) => definition.filters.some((f) => matchesFilter(device, f));
/** Find the first interface (alternate 0) of the active configuration. */
export const findInterface = (device, classCode) => { var _a; return (_a = device.configuration) === null || _a === void 0 ? void 0 : _a.interfaces.find((iface) => { var _a; return ((_a = iface.alternates[0]) === null || _a === void 0 ? void 0 : _a.interfaceClass) === classCode; }); };
/** Find the bulk IN and OUT endpoints of an interface (alternate 0). */
export const findBulkEndpoints = (iface) => {
    const endpoints = iface.alternates[0].endpoints.filter((ep) => ep.type === "bulk");
    const inEp = endpoints.find((ep) => ep.direction === "in");
    const outEp = endpoints.find((ep) => ep.direction === "out");
    if (!inEp || !outEp) {
        throw new Error(`Interface ${iface.interfaceNumber} has no bulk IN and OUT endpoints`);
    }
    return { in: inEp, out: outEp };
};
/** controlTransferOut that throws when the device does not ACK. */
export const controlOut = async (device, setup, data) => {
    const result = await device.controlTransferOut(setup, data);
    if (result.status !== "ok") {
        throw new Error(`USB control request 0x${setup.request.toString(16)} failed: ${result.status}`);
    }
};
/** controlTransferIn that throws when the device does not ACK. */
export const controlIn = async (device, setup, length) => {
    const result = await device.controlTransferIn(setup, length);
    if (result.status !== "ok" || !result.data) {
        throw new Error(`USB control request 0x${setup.request.toString(16)} failed: ${result.status}`);
    }
    return result.data;
};
const VENDOR_CLASS = 0xff;

/**
 * Silicon Labs CP210x (CP2101/2/3/4/5/8 and CP2102N). The chip exposes a
 * vendor specific interface and is configured with vendor control requests
 * addressed to that interface.
 */
const IFC_ENABLE = 0x00;
const SET_LINE_CTL = 0x03;
const SET_BREAK = 0x05;
const SET_MHS = 0x07;
const SET_BAUDRATE = 0x1e;
const UART_ENABLE = 0x0001;
const UART_DISABLE = 0x0000;
// SET_MHS value: bits 0/1 carry the DTR/RTS levels, bits 8/9 say which of
// them the request is allowed to change.
const MHS_DTR = 0x0001;
const MHS_RTS = 0x0002;
const MHS_WRITE_DTR = 0x0100;
const MHS_WRITE_RTS = 0x0200;
/** SET_LINE_CTL value: data bits in 11:8, parity in 7:4, stop bits in 3:0. */
export const cp210xLineControl = (config) => {
    const parity = { none: 0x00, odd: 0x10, even: 0x20 }[config.parity];
    const stop = config.stopBits === 2 ? 0x02 : 0x00;
    return (config.dataBits << 8) | parity | stop;
};
/** SET_MHS value that sets both DTR and RTS to the given levels. */
export const cp210xModemControl = (dtr, rts) => MHS_WRITE_DTR | MHS_WRITE_RTS | (dtr ? MHS_DTR : 0) | (rts ? MHS_RTS : 0);
class Cp210xDriver {
    constructor(_device) {
        this._device = _device;
        this._interfaceNumber = 0;
    }
    _out(request, value, data) {
        return controlOut(this._device, {
            requestType: "vendor",
            recipient: "interface",
            request,
            value,
            index: this._interfaceNumber,
        }, data);
    }
    async open() {
        const iface = findInterface(this._device, VENDOR_CLASS);
        if (!iface) {
            throw new Error("No vendor specific interface found");
        }
        this._interfaceNumber = iface.interfaceNumber;
        await this._device.claimInterface(iface.interfaceNumber);
        await this._out(IFC_ENABLE, UART_ENABLE);
        return findBulkEndpoints(iface);
    }
    async setLineConfig(config) {
        const baud = new Uint8Array(4);
        new DataView(baud.buffer).setUint32(0, config.baudRate, true);
        await this._out(SET_BAUDRATE, 0, baud);
        await this._out(SET_LINE_CTL, cp210xLineControl(config));
    }
    setSignals(dataTerminalReady, requestToSend) {
        return this._out(SET_MHS, cp210xModemControl(dataTerminalReady, requestToSend));
    }
    setBreak(enabled) {
        return this._out(SET_BREAK, enabled ? 1 : 0);
    }
    async close() {
        await this._out(IFC_ENABLE, UART_DISABLE);
    }
}
export const createCp210xDriver = (device) => new Cp210xDriver(device);

/**
 * WCH CH340 / CH341 in serial mode. Vendor control requests are addressed to
 * the device. CH343 / CH9102 are not covered here: they mostly enumerate as
 * CDC-ACM and use that driver.
 */
const REQ_READ_VERSION = 0x5f;
const REQ_WRITE_REG = 0x9a;
const REQ_SERIAL_INIT = 0xa1;
const REQ_MODEM_CTRL = 0xa4;
// Modem control bits, written inverted (0 = asserted).
const BIT_DTR = 1 << 5;
const BIT_RTS = 1 << 6;
// Line control register bits.
const LCR_ENABLE_RX = 0x80;
const LCR_ENABLE_TX = 0x40;
const LCR_PAR_EVEN = 0x10;
const LCR_ENABLE_PAR = 0x08;
const LCR_STOP_BITS_2 = 0x04;
const CLOCK_RATE = 48000000;
const MIN_BPS = 46;
const MAX_BPS = 3000000;
// Base clock divisor for prescaler `ps` and factor `fact`.
const clockDivisor = (ps, fact) => 1 << (12 - 3 * ps - fact);
// Lowest rate each prescaler can produce with fact = 1.
const MIN_RATES = [0, 1, 2, 3].map((ps) => Math.floor(CLOCK_RATE / (clockDivisor(ps, 1) * 512)));
/**
 * Compute the 16 bit value for registers 0x12 (prescaler) and 0x13 (divisor)
 * for a baud rate. Mirrors the algorithm of the Linux ch341 driver: pick the
 * largest base clock that keeps the divisor below 512, round to the nearest
 * divisor, then prefer the lower base clock when the divisor is even.
 */
export const ch34xBaudDivisor = (baudRate) => {
    const speed = Math.min(Math.max(baudRate, MIN_BPS), MAX_BPS);
    let fact = 1;
    let ps = 3;
    while (ps > 0 && speed <= MIN_RATES[ps]) {
        ps--;
    }
    let clkDiv = clockDivisor(ps, fact);
    let div = Math.floor(CLOCK_RATE / (clkDiv * speed));
    if (div < 9 || div > 255) {
        div = Math.floor(div / 2);
        clkDiv *= 2;
        fact = 0;
    }
    // Use the next divisor when it gives a closer rate.
    if ((16 * CLOCK_RATE) / (clkDiv * div) - 16 * speed >=
        16 * speed - (16 * CLOCK_RATE) / (clkDiv * (div + 1))) {
        div++;
    }
    if (fact === 1 && div % 2 === 0) {
        div /= 2;
        fact = 0;
    }
    return ((0x100 - div) << 8) | (fact << 2) | ps;
};
/** Line control register value (the chip always keeps RX and TX enabled). */
export const ch34xLineControl = (config) => {
    let lcr = LCR_ENABLE_RX | LCR_ENABLE_TX | (config.dataBits - 5);
    if (config.parity !== "none") {
        lcr |= LCR_ENABLE_PAR;
        if (config.parity === "even") {
            lcr |= LCR_PAR_EVEN;
        }
    }
    if (config.stopBits === 2) {
        lcr |= LCR_STOP_BITS_2;
    }
    return lcr;
};
/** Value for the modem control request: DTR/RTS bits, inverted. */
export const ch34xModemControl = (dtr, rts) => ~((dtr ? BIT_DTR : 0) | (rts ? BIT_RTS : 0)) & 0xffff;
class Ch34xDriver {
    constructor(_device) {
        this._device = _device;
    }
    _out(request, value, index) {
        return controlOut(this._device, {
            requestType: "vendor",
            recipient: "device",
            request,
            value,
            index,
        });
    }
    async open() {
        const iface = findInterface(this._device, VENDOR_CLASS);
        if (!iface) {
            throw new Error("No vendor specific interface found");
        }
        await this._device.claimInterface(iface.interfaceNumber);
        // The vendor init sequence; the version read doubles as a liveness check.
        await controlIn(this._device, {
            requestType: "vendor",
            recipient: "device",
            request: REQ_READ_VERSION,
            value: 0,
            index: 0,
        }, 2);
        await this._out(REQ_SERIAL_INIT, 0, 0);
        return findBulkEndpoints(iface);
    }
    async setLineConfig(config) {
        // Bit 7 makes the chip forward data right away instead of buffering
        // until a full packet has arrived.
        await this._out(REQ_WRITE_REG, 0x1312, ch34xBaudDivisor(config.baudRate) | 0x80);
        await this._out(REQ_WRITE_REG, 0x2518, ch34xLineControl(config));
    }
    setSignals(dataTerminalReady, requestToSend) {
        return this._out(REQ_MODEM_CTRL, ch34xModemControl(dataTerminalReady, requestToSend), 0);
    }
}
export const createCh34xDriver = (device) => new Ch34xDriver(device);

/**
 * FTDI FT232R/FT232H/FT2232/FT4232/FT-X (and clones). Vendor control requests
 * addressed to the device, with the port selected in the low byte of wIndex.
 * Every bulk IN packet starts with 2 modem status bytes that must be removed.
 */
const REQ_SET_MODEM_CTRL = 0x01;
const REQ_SET_FLOW_CTRL = 0x02;
const REQ_SET_BAUDRATE = 0x03;
const REQ_SET_DATA = 0x04;
const MODEM_DTR_HIGH = 0x0001;
const MODEM_RTS_HIGH = 0x0002;
const MODEM_DTR_MASK = 0x0100;
const MODEM_RTS_MASK = 0x0200;
const DATA_BREAK = 1 << 14;
/** Modem status bytes the chip prepends to every bulk IN packet. */
const STATUS_BYTES = 2;
/**
 * Classify a chip from its bcdDevice (and whether it has several interfaces).
 * Returns undefined for the ancient SIO/FT8U232AM parts.
 */
export const ftdiChipFromVersion = (bcdDevice, multiInterface) => {
    if (bcdDevice < 0x400) {
        return undefined;
    }
    if (multiInterface) {
        // FT2232C (full speed), FT2232H and FT4232H.
        const highSpeed = bcdDevice === 0x700 || bcdDevice === 0x800;
        return { highSpeed, shiftBaudIndex: true, maxBaud: highSpeed ? 12e6 : 3e6 };
    }
    switch (bcdDevice) {
        case 0x400: // FT232BM
        case 0x600: // FT232R
            return { highSpeed: false, shiftBaudIndex: false, maxBaud: 3e6 };
        case 0x500: // FT2232C/D
        case 0x1000: // FT-X
            return { highSpeed: false, shiftBaudIndex: true, maxBaud: 3e6 };
        default: // 0x700 FT2232H, 0x800 FT4232H, 0x900 FT232H, newer
            return { highSpeed: true, shiftBaudIndex: true, maxBaud: 12e6 };
    }
};
// Fractional divisor bits (1/8 steps) as the chip encodes them.
const DIV_FRAC = [0, 3, 2, 4, 1, 5, 6, 7];
const divRoundClosest = (n, d) => Math.floor((n + Math.floor(d / 2)) / d);
/**
 * 32 bit baud rate divisor: low 16 bits go in wValue, high 16 bits in wIndex.
 * Mirrors the Linux ftdi_sio algorithm.
 */
export const ftdiBaudDivisor = (baudRate, chip) => {
    const baud = Math.min(Math.max(baudRate, 1), chip.maxBaud);
    const divisor3 = chip.highSpeed
        ? divRoundClosest(8 * 120000000, 10 * baud)
        : divRoundClosest(48000000, 2 * baud);
    let divisor = (divisor3 >> 3) | (DIV_FRAC[divisor3 & 7] << 14);
    // Special cases for the highest rates.
    if (divisor === 1) {
        divisor = 0;
    }
    else if (divisor === 0x4001) {
        divisor = 1;
    }
    if (chip.highSpeed) {
        // Turn off the divide by 2.5 stage, needed above 1.2 Mbaud.
        divisor |= 0x20000;
    }
    return divisor;
};
/** SET_DATA value: data bits, parity (bits 8-10), stop bits (bits 11-13). */
export const ftdiDataBits = (config, brk = false) => {
    const parity = { none: 0, odd: 1, even: 2 }[config.parity];
    const stop = config.stopBits === 2 ? 2 : 0;
    return (config.dataBits | (parity << 8) | (stop << 11) | (brk ? DATA_BREAK : 0));
};
/** SET_MODEM_CTRL value that sets both DTR and RTS to the given levels. */
export const ftdiModemControl = (dtr, rts) => MODEM_DTR_MASK |
    MODEM_RTS_MASK |
    (dtr ? MODEM_DTR_HIGH : 0) |
    (rts ? MODEM_RTS_HIGH : 0);
class FtdiDriver {
    constructor(_device) {
        this._device = _device;
        this._index = 0;
        this._packetSize = 64;
    }
    _out(request, value, index) {
        return controlOut(this._device, {
            requestType: "vendor",
            recipient: "device",
            request,
            value,
            index,
        });
    }
    async open() {
        const iface = findInterface(this._device, VENDOR_CLASS);
        if (!iface) {
            throw new Error("No vendor specific interface found");
        }
        const multiInterface = this._device.configuration.interfaces.length > 1;
        const bcdDevice = (this._device.deviceVersionMajor << 8) |
            (this._device.deviceVersionMinor << 4) |
            this._device.deviceVersionSubminor;
        const chip = ftdiChipFromVersion(bcdDevice, multiInterface);
        if (!chip) {
            throw new Error("Unsupported FTDI chip");
        }
        this._chip = chip;
        // Multi-port chips address ports A, B, ... as 1, 2, ...
        this._index = multiInterface ? iface.interfaceNumber + 1 : 0;
        await this._device.claimInterface(iface.interfaceNumber);
        const endpoints = findBulkEndpoints(iface);
        this._packetSize = endpoints.in.packetSize;
        // No hardware flow control.
        await this._out(REQ_SET_FLOW_CTRL, 0, this._index);
        return endpoints;
    }
    async setLineConfig(config) {
        this._config = config;
        const divisor = ftdiBaudDivisor(config.baudRate, this._chip);
        const value = divisor & 0xffff;
        let index = (divisor >>> 16) & 0xffff;
        if (this._chip.shiftBaudIndex) {
            index = (index << 8) | this._index;
        }
        await this._out(REQ_SET_BAUDRATE, value, index);
        await this._out(REQ_SET_DATA, ftdiDataBits(config), this._index);
    }
    setSignals(dataTerminalReady, requestToSend) {
        return this._out(REQ_SET_MODEM_CTRL, ftdiModemControl(dataTerminalReady, requestToSend), this._index);
    }
    setBreak(enabled) {
        return this._out(REQ_SET_DATA, ftdiDataBits(this._config, enabled), this._index);
    }
    processRead(data) {
        return ftdiStripStatus(data, this._packetSize);
    }
}
/** Drop the 2 status bytes at the start of every packet in `data`. */
export const ftdiStripStatus = (data, packetSize) => {
    const out = new Uint8Array(data.byteLength);
    let length = 0;
    for (let start = 0; start < data.byteLength; start += packetSize) {
        const payload = data.subarray(start + STATUS_BYTES, Math.min(start + packetSize, data.byteLength));
        out.set(payload, length);
        length += payload.byteLength;
    }
    return out.subarray(0, length);
};
export const createFtdiDriver = (device) => new FtdiDriver(device);

/**
 * USB CDC-ACM (class 0x02 control + class 0x0A data interface). This is what
 * ESP chips with native USB (S2, S3, C3, C6, ...) present, and also what
 * CH343/CH9102 and some other bridges use in CDC mode.
 */
const CDC_CLASS = 0x02;
const CDC_DATA_CLASS = 0x0a;
const SET_LINE_CODING = 0x20;
const SET_CONTROL_LINE_STATE = 0x22;
const SEND_BREAK = 0x23;
const PARITY_INDEX = {
    none: 0,
    odd: 1,
    even: 2,
};
/** The 7 byte payload of SET_LINE_CODING (CDC 1.1, 6.2.12). */
export const cdcLineCoding = (config) => {
    const buffer = new Uint8Array(7);
    new DataView(buffer.buffer).setUint32(0, config.baudRate, true);
    buffer[4] = config.stopBits === 2 ? 2 : 0;
    buffer[5] = PARITY_INDEX[config.parity];
    buffer[6] = config.dataBits;
    return buffer;
};
class CdcAcmDriver {
    constructor(_device) {
        this._device = _device;
        this._controlNumber = 0;
    }
    async open() {
        var _a;
        const control = findInterface(this._device, CDC_CLASS);
        if (!control) {
            throw new Error("No CDC control interface found");
        }
        const data = (_a = findInterface(this._device, CDC_DATA_CLASS)) !== null && _a !== void 0 ? _a : control;
        this._controlNumber = control.interfaceNumber;
        await this._device.claimInterface(control.interfaceNumber);
        if (data !== control) {
            await this._device.claimInterface(data.interfaceNumber);
        }
        return findBulkEndpoints(data);
    }
    setLineConfig(config) {
        return controlOut(this._device, {
            requestType: "class",
            recipient: "interface",
            request: SET_LINE_CODING,
            value: 0,
            index: this._controlNumber,
        }, cdcLineCoding(config));
    }
    setSignals(dataTerminalReady, requestToSend) {
        return controlOut(this._device, {
            requestType: "class",
            recipient: "interface",
            request: SET_CONTROL_LINE_STATE,
            value: (dataTerminalReady ? 1 : 0) | (requestToSend ? 2 : 0),
            index: this._controlNumber,
        });
    }
    setBreak(enabled) {
        // 0xFFFF holds the break until a later request with 0 releases it.
        return controlOut(this._device, {
            requestType: "class",
            recipient: "interface",
            request: SEND_BREAK,
            value: enabled ? 0xffff : 0,
            index: this._controlNumber,
        });
    }
}
export const createCdcAcmDriver = (device) => new CdcAcmDriver(device);

const DEFAULT_BUFFER_SIZE = 16384;
/** Fill defaults and validate Web Serial options, like native Web Serial. */
export const toLineConfig = (options) => {
    const { baudRate, dataBits = 8, stopBits = 1, parity = "none" } = options;
    if (!Number.isInteger(baudRate) || baudRate <= 0) {
        throw new RangeError(`invalid Baud Rate ${baudRate}`);
    }
    if (![5, 6, 7, 8].includes(dataBits)) {
        throw new RangeError(`invalid dataBits ${dataBits}`);
    }
    if (stopBits !== 1 && stopBits !== 2) {
        throw new RangeError(`invalid stopBits ${stopBits}`);
    }
    if (!["none", "even", "odd"].includes(parity)) {
        throw new RangeError(`invalid parity ${parity}`);
    }
    return { baudRate, dataBits, stopBits, parity };
};
/**
 * Web Serial `SerialPort` on top of a WebUSB device, for any registered
 * driver. Implements the surface esptool-js, the Improv SDK and the console
 * use. It is not structurally identical to the DOM `SerialPort` type.
 *
 * Behaviours that mirror native Web Serial (and that those consumers rely on):
 * - `readable` hands out a fresh stream after the previous one was cancelled,
 *   and a read that was in flight at cancel time is delivered to the next
 *   stream so no bytes get lost.
 * - Zero-length USB packets are skipped, never enqueued.
 * - DTR and RTS are deasserted after `open()`.
 */
export class UsbSerialPort {
    constructor(_device, _createDriver) {
        this._device = _device;
        this._createDriver = _createDriver;
        this._readable = null;
        this._writable = null;
        this._signals = { dataTerminalReady: false, requestToSend: false };
        this._break = false;
    }
    get _bufferSize() {
        var _a;
        var _b;
        return (_b = (_a = this._options) === null || _a === void 0 ? void 0 : _a.bufferSize) !== null && _b !== void 0 ? _b : DEFAULT_BUFFER_SIZE;
    }
    get readable() {
        if (this._readable || !this._device.opened || !this._endpoints) {
            return this._readable;
        }
        const stream = new ReadableStream({
            pull: async (controller) => {
                var _a;
                (_a = this._pendingRead) !== null && _a !== void 0 ? _a : (this._pendingRead = this._read(controller.desiredSize));
                this._pendingRead.catch(() => undefined);
                let chunk;
                try {
                    chunk = await this._pendingRead;
                }
                catch (err) {
                    this._pendingRead = undefined;
                    if (this._readable === stream) {
                        this._readable = null;
                    }
                    controller.error(err);
                    return;
                }
                if (this._readable !== stream) {
                    // Cancelled while reading, keep the chunk for the next stream.
                    return;
                }
                this._pendingRead = undefined;
                controller.enqueue(chunk);
            },
            cancel: () => {
                if (this._readable === stream) {
                    this._readable = null;
                }
            },
        }, new ByteLengthQueuingStrategy({ highWaterMark: this._bufferSize }));
        this._readable = stream;
        return stream;
    }
    get writable() {
        if (this._writable || !this._device.opened || !this._endpoints) {
            return this._writable;
        }
        const stream = new WritableStream({
            write: async (chunk) => {
                if (!chunk.byteLength) {
                    return;
                }
                try {
                    const result = await this._device.transferOut(this._endpoints.out.endpointNumber, chunk);
                    if (result.status !== "ok") {
                        throw new Error(`USB error: ${result.status}`);
                    }
                }
                catch (err) {
                    if (this._writable === stream) {
                        this._writable = null;
                    }
                    throw err;
                }
            },
        }, new ByteLengthQueuingStrategy({ highWaterMark: this._bufferSize }));
        this._writable = stream;
        return stream;
    }
    /** Read one non-empty, driver-processed chunk from the IN endpoint. */
    async _read(desiredSize) {
        var _a;
        const endpoint = this._endpoints.in;
        const driver = this._driver;
        const packetSize = endpoint.packetSize;
        const length = Math.max(1, Math.ceil((desiredSize !== null && desiredSize !== void 0 ? desiredSize : packetSize) / packetSize)) *
            packetSize;
        for (;;) {
            const result = await this._device.transferIn(endpoint.endpointNumber, length);
            if (result.status !== "ok") {
                throw new Error(`USB error: ${result.status}`);
            }
            if (!((_a = result.data) === null || _a === void 0 ? void 0 : _a.byteLength)) {
                continue;
            }
            let chunk = new Uint8Array(result.data.buffer, result.data.byteOffset, result.data.byteLength);
            if (driver.processRead) {
                chunk = driver.processRead(chunk);
            }
            // Skip empty packets (nothing to deliver).
            if (chunk.byteLength) {
                return chunk;
            }
        }
    }
    async open(options) {
        const config = toLineConfig(options);
        this._options = options;
        try {
            await this._device.open();
            if (this._device.configuration === null) {
                await this._device.selectConfiguration(1);
            }
            const driver = this._createDriver(this._device);
            this._driver = driver;
            this._endpoints = await driver.open();
            await driver.setLineConfig(config);
            // Start with DTR and RTS low like native Web Serial. On ESP boards they
            // drive IO0 and EN, so a stray DTR boots the ROM bootloader instead of
            // the firmware.
            this._signals = { dataTerminalReady: false, requestToSend: false };
            this._break = false;
            await driver.setSignals(false, false);
        }
        catch (err) {
            this._driver = undefined;
            this._endpoints = undefined;
            if (this._device.opened) {
                await this._device.close().catch(() => undefined);
            }
            throw new Error(`Error setting up device: ${err}`);
        }
    }
    async close() {
        var _a, _b, _c, _d, _e;
        // Streams may be locked by a consumer, which makes cancel/abort reject.
        await Promise.all([
            (_a = this._readable) === null || _a === void 0 ? void 0 : _a.cancel().catch(() => undefined),
            (_b = this._writable) === null || _b === void 0 ? void 0 : _b.abort().catch(() => undefined),
        ]);
        this._readable = null;
        this._writable = null;
        this._pendingRead = undefined;
        if (!this._device.opened) {
            return;
        }
        // The device may already be gone, closing must still succeed.
        try {
            await ((_c = this._driver) === null || _c === void 0 ? void 0 : _c.setSignals(false, false));
            await ((_e = (_d = this._driver) === null || _d === void 0 ? void 0 : _d.close) === null || _e === void 0 ? void 0 : _e.call(_d));
        }
        catch {
            // ignore
        }
        this._driver = undefined;
        this._endpoints = undefined;
        await this._device.close().catch(() => undefined);
    }
    forget() {
        return this._device.forget();
    }
    getInfo() {
        return {
            usbVendorId: this._device.vendorId,
            usbProductId: this._device.productId,
        };
    }
    /** Change line settings (baud rate, ...) of an open port. */
    async setBaudRate(baudRate) {
        await this.reconfigure({ baudRate });
    }
    async reconfigure(options) {
        const merged = { ...this._options, ...options };
        const config = toLineConfig(merged);
        this._options = merged;
        await this._requireDriver().setLineConfig(config);
    }
    async setSignals(signals) {
        var _a, _b;
        const driver = this._requireDriver();
        if (signals.dataTerminalReady !== undefined ||
            signals.requestToSend !== undefined) {
            this._signals = {
                dataTerminalReady: (_a = signals.dataTerminalReady) !== null && _a !== void 0 ? _a : this._signals.dataTerminalReady,
                requestToSend: (_b = signals.requestToSend) !== null && _b !== void 0 ? _b : this._signals.requestToSend,
            };
            await driver.setSignals(this._signals.dataTerminalReady, this._signals.requestToSend);
        }
        if (signals.break !== undefined && driver.setBreak) {
            this._break = signals.break;
            await driver.setBreak(this._break);
        }
    }
    _requireDriver() {
        if (!this._driver) {
            throw new DOMException("The port is not open.", "InvalidStateError");
        }
        return this._driver;
    }
}

/**
 * Registry of WebUSB serial drivers.
 *
 * To add support for another USB-UART bridge:
 *   1. Write `src/util/usb-serial/<chip>.ts` exporting a factory
 *      `(device: USBDevice) => UsbSerialDriver` (see driver.ts): an object that
 *      claims the interface, programs baud rate / modem lines and, if the chip
 *      frames its data, strips that framing in `processRead`. Keep the
 *      protocol maths in small exported pure functions.
 *   2. Add an entry to `usbSerialDrivers` below holding the USB filters that
 *      identify the chip and a lazy `load` that imports the driver file.
 * The device picker filters and the device-to-driver matching are generated
 * from this list, and `UsbSerialPort` (port.ts) does everything else.
 *
 * The filters live here, and the driver code is imported lazily, because the
 * picker needs the filters up front while the driver code is only needed for
 * the device that was picked. That keeps each driver (and port.ts) in its own
 * chunk that is fetched on demand.
 *
 * Order matters: the first definition whose filters match a device wins, so
 * put chip specific drivers before the generic CDC-ACM one.
 */
export const usbSerialDrivers = [
    {
        name: "CP210x",
        // Same product IDs as the Linux cp210x driver's default table.
        // Vendor ID 0x10c4 is Silicon Labs.
        filters: [0xea60, 0xea61, 0xea63, 0xea70, 0xea71].map((productId) => ({
            vendorId: 0x10c4,
            productId,
        })),
        load: async () => createCp210xDriver,
    },
    {
        name: "CH340/CH341",
        filters: [
            { vendorId: 0x1a86, productId: 0x7523 },
            { vendorId: 0x1a86, productId: 0x7522 },
            { vendorId: 0x1a86, productId: 0x5523 },
            { vendorId: 0x4348, productId: 0x5523 },
        ],
        load: async () => createCh34xDriver,
    },
    {
        name: "FTDI",
        // FT232R/BM/AM, FT2232, FT4232, FT232H, FT-X.
        filters: [0x6001, 0x6010, 0x6011, 0x6014, 0x6015].map((productId) => ({
            vendorId: 0x0403,
            productId,
        })),
        load: async () => createFtdiDriver,
    },
    {
        name: "CDC-ACM",
        // USB class 0x02 is the communications device class.
        filters: [{ classCode: 0x02 }],
        load: async () => createCdcAcmDriver,
    },
];
/** Filters for `navigator.usb.requestDevice`. */
export const usbSerialFilters = () => usbSerialDrivers.flatMap((driver) => driver.filters);
export const findUsbSerialDriver = (device) => usbSerialDrivers.find((driver) => matchesDefinition(device, driver));
/**
 * Let the user pick a USB serial device and wrap it as a Web Serial port.
 * Only the picked device's driver and port.ts are fetched.
 */
export const requestUsbSerialPort = async () => {
    const device = await navigator.usb.requestDevice({
        filters: usbSerialFilters(),
    });
    const definition = findUsbSerialDriver(device);
    if (!definition) {
        throw new Error("Unsupported USB serial device");
    }
    const create = await definition.load();
    // Not structurally identical to the DOM SerialPort type, but it implements
    // the surface esptool-js and the Improv SDK use.
    return new UsbSerialPort(device, create);
};
