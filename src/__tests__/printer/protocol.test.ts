import { describe, expect, it } from 'vitest';
import {
  ADV_SERVICE_UUID,
  CMD,
  CTRL_CHAR_UUID,
  DATA_CHAR_UUID,
  GATT_SERVICE_UUID,
  MODE_1BPP,
  MODE_4BPP,
  MODE_LABEL_1BPP,
  NOTIFY_CHAR_UUID,
  clampIntensity,
  crc8,
  makeCalibrateLabelCommand,
  makeCoarseFeedCommand,
  makeCommand,
  makeGetBatteryCommand,
  makePrintRequestCommand,
  parseBatteryPayload,
  parseNotification,
  parseStatusPayload,
  parseVersionPayload,
  verifyPrintCompleteCrc,
} from '../../printer/protocol';

describe('MXW01 protocol constants', () => {
  it('exposes exact BLE UUIDs and print modes', () => {
    expect(ADV_SERVICE_UUID).toBe('0000af30-0000-1000-8000-00805f9b34fb');
    expect(GATT_SERVICE_UUID).toBe('0000ae30-0000-1000-8000-00805f9b34fb');
    expect(CTRL_CHAR_UUID).toBe('0000ae01-0000-1000-8000-00805f9b34fb');
    expect(NOTIFY_CHAR_UUID).toBe('0000ae02-0000-1000-8000-00805f9b34fb');
    expect(DATA_CHAR_UUID).toBe('0000ae03-0000-1000-8000-00805f9b34fb');
    expect(MODE_1BPP).toBe(0x00);
    expect(MODE_4BPP).toBe(0x02);
    expect(MODE_LABEL_1BPP).toBe(0x03);
  });

  it('builds label calibration (0xB2) and next-label feed (0xA3) commands', () => {
    const cal = makeCalibrateLabelCommand();
    expect(cal[2]).toBe(CMD.CALIBRATE_LABEL);
    expect(cal[cal.length - 1]).toBe(0x00);

    const feed = makeCoarseFeedCommand(0);
    expect(feed[2]).toBe(CMD.COARSE_FEED);
    expect(feed[6]).toBe(0x00);
    expect(feed[7]).toBe(0x00);
    expect(feed[feed.length - 1]).toBe(0xff);
  });
});

describe('crc8', () => {
  it('matches standard CRC-8/SMBUS vector "123456789" === 0xF4', () => {
    const bytes = new TextEncoder().encode('123456789');
    expect(crc8(bytes)).toBe(0xf4);
  });

  it('returns 0x00 for empty input', () => {
    expect(crc8(new Uint8Array(0))).toBe(0x00);
  });
});

describe('makeCommand', () => {
  it('uses tail 0x00 for A9, AD, B2', () => {
    const a9 = makeCommand(CMD.PRINT_REQUEST, new Uint8Array([0x5a, 0x00, 0x30, MODE_1BPP]));
    const ad = makeCommand(CMD.FLUSH, new Uint8Array([0x00]));
    const b2 = makeCommand(CMD.CALIBRATE_LABEL, new Uint8Array([0x00]));

    expect(a9[0]).toBe(0x22);
    expect(a9[1]).toBe(0x21);
    expect(a9[2]).toBe(CMD.PRINT_REQUEST);
    expect(a9[a9.length - 1]).toBe(0x00);

    expect(ad[ad.length - 1]).toBe(0x00);
    expect(b2[b2.length - 1]).toBe(0x00);
  });

  it('uses tail 0xFF for control commands A1, A2, AB', () => {
    const a1 = makeCommand(CMD.GET_STATUS, new Uint8Array([0x00]));
    const a2 = makeCommand(CMD.SET_INTENSITY, new Uint8Array([98]));
    const ab = makeCommand(CMD.GET_BATTERY, new Uint8Array([0x00]));

    expect(a1[a1.length - 1]).toBe(0xff);
    expect(a2[a2.length - 1]).toBe(0xff);
    expect(ab[ab.length - 1]).toBe(0xff);
  });

  it('embeds little-endian length and crc8(payload)', () => {
    const payload = new TextEncoder().encode('123456789');
    const pkt = makeCommand(CMD.GET_VERSION, payload);
    expect(pkt[4]).toBe(9);
    expect(pkt[5]).toBe(0);
    expect(pkt[6 + payload.length]).toBe(0xf4);
    expect(pkt[7 + payload.length]).toBe(0xff);
  });

  it('builds valid print request packet', () => {
    const pkt = makePrintRequestCommand(300, MODE_4BPP);
    expect(pkt[2]).toBe(CMD.PRINT_REQUEST);
    expect(pkt[4]).toBe(4);
    expect(pkt[5]).toBe(0);
    expect(pkt[6]).toBe(300 & 0xff);
    expect(pkt[7]).toBe((300 >> 8) & 0xff);
    expect(pkt[8]).toBe(0x30);
    expect(pkt[9]).toBe(MODE_4BPP);
    expect(pkt[pkt.length - 1]).toBe(0x00);
  });
});

describe('battery command & parsing (0xAB)', () => {
  it('builds 0xAB command with 0xFF tail', () => {
    const cmd = makeGetBatteryCommand();
    expect(cmd[2]).toBe(0xab);
    expect(cmd[cmd.length - 1]).toBe(0xff);
  });

  it('parses and clamps battery percentage 0..100', () => {
    expect(parseBatteryPayload(new Uint8Array([86]))).toBe(86);
    expect(parseBatteryPayload(new Uint8Array([0]))).toBe(0);
    expect(parseBatteryPayload(new Uint8Array([100]))).toBe(100);
    expect(parseBatteryPayload(new Uint8Array([150]))).toBe(100);
    expect(parseBatteryPayload(new Uint8Array([]))).toBeNull();
  });
});

describe('parseStatusPayload (0xA1)', () => {
  it('checks payload[9] === 7 (no paper) FIRST', () => {
    const payload = new Uint8Array([0, 0, 0, 84, 30, 0, 8, 0, 0, 7]);
    const parsed = parseStatusPayload(payload);
    expect(parsed.paperLoaded).toBe(false);
    expect(parsed.errorCode).toBe('no_paper');
    expect(parsed.lowBattery).toBe(true);
    expect(parsed.voltageRaw).toBe(84);
    expect(parsed.headTempC).toBe(30);
  });

  it('maps state, temp °C, overheat (4), and low battery (8)', () => {
    const idleOk = parseStatusPayload(new Uint8Array([0, 0, 0, 72, 29, 0, 0, 0, 0, 0]));
    expect(idleOk.state).toBe('idle');
    expect(idleOk.paperLoaded).toBe(true);
    expect(idleOk.errorCode).toBe('ok');
    expect(idleOk.lowBattery).toBe(false);

    const overheat = parseStatusPayload(new Uint8Array([1, 0, 0, 70, 49, 0, 4, 0, 0, 0]));
    expect(overheat.state).toBe('printing');
    expect(overheat.headTempC).toBe(49);
    expect(overheat.errorCode).toBe('overheat');

    const lowBat = parseStatusPayload(new Uint8Array([2, 0, 0, 61, 31, 0, 8, 0, 0, 0]));
    expect(lowBat.state).toBe('feeding');
    expect(lowBat.lowBattery).toBe(true);
    expect(lowBat.errorCode).toBe('low_battery');

    const ejecting = parseStatusPayload(new Uint8Array([3, 0, 0, 65, 32, 0, 0, 0, 0, 0]));
    expect(ejecting.state).toBe('ejecting');
  });

  it('treats errorFlag 1 or 9 as no_paper', () => {
    expect(parseStatusPayload(new Uint8Array([0, 0, 0, 0, 28, 0, 1, 0, 0, 0])).errorCode).toBe(
      'no_paper',
    );
    expect(parseStatusPayload(new Uint8Array([0, 0, 0, 0, 28, 0, 9, 0, 0, 0])).paperLoaded).toBe(
      false,
    );
  });
});

describe('clampIntensity', () => {
  it('rounds and clamps between 0 and 0xC0 (192)', () => {
    expect(clampIntensity(-10)).toBe(0);
    expect(clampIntensity(0)).toBe(0);
    expect(clampIntensity(87.6)).toBe(88);
    expect(clampIntensity(100)).toBe(100);
    expect(clampIntensity(192)).toBe(0xc0);
    expect(clampIntensity(255)).toBe(0xc0);
    expect(clampIntensity(Number.NaN)).toBe(0);
  });
});

describe('parseNotification & helpers', () => {
  it('round-trips a command packet and parses version string', () => {
    const versionBytes = new TextEncoder().encode('1.9.3.1.2\0');
    const packet = makeCommand(CMD.GET_VERSION, versionBytes);
    const parsed = parseNotification(packet);
    expect(parsed).not.toBeNull();
    expect(parsed?.cmdId).toBe(CMD.GET_VERSION);
    expect(parsed?.status).toBe(0x00);
    expect(parseVersionPayload(parsed!.payload)).toBe('1.9.3.1.2');
  });

  it('rejects malformed packets', () => {
    expect(parseNotification(new Uint8Array([0x00, 0x01]))).toBeNull();
    expect(parseNotification(new Uint8Array([0x11, 0x22, 0xa1, 0, 0, 0, 0, 0]))).toBeNull();
  });

  it('verifies print complete CRC', () => {
    const notif = {
      cmdId: CMD.PRINT_COMPLETE,
      status: 0x00,
      payload: new Uint8Array([0xab]),
    };
    expect(verifyPrintCompleteCrc(notif, 0xab)).toEqual({
      ok: true,
      crcOk: true,
      reportedCrc: 0xab,
    });
    expect(verifyPrintCompleteCrc(notif, 0xcd).crcOk).toBe(false);
  });
});
