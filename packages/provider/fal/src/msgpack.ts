// Minimal MessagePack encoder/decoder for fal @fal.realtime WebSocket frames.
// Supports the full MessagePack data model (nil, booleans, 8/16/32/64-bit
// signed and unsigned integers, float32/float64, UTF-8 strings, binary blobs,
// arrays, and maps) with zero runtime dependencies.

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: true });

const MAX_DEPTH = 64;

class ByteWriter {
  private buf = new Uint8Array(256);
  private view = new DataView(this.buf.buffer);
  private offset = 0;

  private ensure(extra: number): void {
    const needed = this.offset + extra;
    if (needed <= this.buf.length) return;
    let nextLen = this.buf.length * 2;
    while (nextLen < needed) nextLen *= 2;
    const next = new Uint8Array(nextLen);
    next.set(this.buf.subarray(0, this.offset));
    this.buf = next;
    this.view = new DataView(this.buf.buffer);
  }

  u8(v: number): void {
    this.ensure(1);
    this.buf[this.offset++] = v & 0xff;
  }

  i8(v: number): void {
    this.ensure(1);
    this.view.setInt8(this.offset, v);
    this.offset += 1;
  }

  u16(v: number): void {
    this.ensure(2);
    this.view.setUint16(this.offset, v, false);
    this.offset += 2;
  }

  i16(v: number): void {
    this.ensure(2);
    this.view.setInt16(this.offset, v, false);
    this.offset += 2;
  }

  u32(v: number): void {
    this.ensure(4);
    this.view.setUint32(this.offset, v, false);
    this.offset += 4;
  }

  i32(v: number): void {
    this.ensure(4);
    this.view.setInt32(this.offset, v, false);
    this.offset += 4;
  }

  u64(v: bigint): void {
    this.ensure(8);
    this.view.setBigUint64(this.offset, v, false);
    this.offset += 8;
  }

  i64(v: bigint): void {
    this.ensure(8);
    this.view.setBigInt64(this.offset, v, false);
    this.offset += 8;
  }

  f64(v: number): void {
    this.ensure(8);
    this.view.setFloat64(this.offset, v, false);
    this.offset += 8;
  }

  bytes(data: Uint8Array): void {
    this.ensure(data.byteLength);
    this.buf.set(data, this.offset);
    this.offset += data.byteLength;
  }

  finish(): Uint8Array {
    return this.buf.slice(0, this.offset);
  }
}

function encodeValue(writer: ByteWriter, value: unknown, depth: number): void {
  if (depth > MAX_DEPTH) {
    throw new RangeError("MessagePack nesting depth exceeded");
  }
  if (value === null || value === undefined) {
    writer.u8(0xc0);
    return;
  }
  if (typeof value === "boolean") {
    writer.u8(value ? 0xc3 : 0xc2);
    return;
  }
  if (typeof value === "number") {
    if (Number.isInteger(value) && Number.isSafeInteger(value)) {
      if (value >= 0) {
        if (value <= 0x7f) {
          writer.u8(value);
        } else if (value <= 0xff) {
          writer.u8(0xcc);
          writer.u8(value);
        } else if (value <= 0xffff) {
          writer.u8(0xcd);
          writer.u16(value);
        } else if (value <= 0xffffffff) {
          writer.u8(0xce);
          writer.u32(value);
        } else {
          writer.u8(0xcf);
          writer.u64(BigInt(value));
        }
      } else {
        if (value >= -32) {
          writer.i8(value);
        } else if (value >= -128) {
          writer.u8(0xd0);
          writer.i8(value);
        } else if (value >= -32768) {
          writer.u8(0xd1);
          writer.i16(value);
        } else if (value >= -2147483648) {
          writer.u8(0xd2);
          writer.i32(value);
        } else {
          writer.u8(0xd3);
          writer.i64(BigInt(value));
        }
      }
      return;
    }
    writer.u8(0xcb);
    writer.f64(value);
    return;
  }
  if (typeof value === "string") {
    const encoded = textEncoder.encode(value);
    const len = encoded.byteLength;
    if (len <= 31) {
      writer.u8(0xa0 | len);
    } else if (len <= 0xff) {
      writer.u8(0xd9);
      writer.u8(len);
    } else if (len <= 0xffff) {
      writer.u8(0xda);
      writer.u16(len);
    } else if (len <= 0xffffffff) {
      writer.u8(0xdb);
      writer.u32(len);
    } else {
      throw new RangeError("MessagePack string too long");
    }
    writer.bytes(encoded);
    return;
  }
  if (value instanceof Uint8Array) {
    const len = value.byteLength;
    if (len <= 0xff) {
      writer.u8(0xc4);
      writer.u8(len);
    } else if (len <= 0xffff) {
      writer.u8(0xc5);
      writer.u16(len);
    } else if (len <= 0xffffffff) {
      writer.u8(0xc6);
      writer.u32(len);
    } else {
      throw new RangeError("MessagePack binary payload too long");
    }
    writer.bytes(value);
    return;
  }
  if (Array.isArray(value)) {
    const len = value.length;
    if (len <= 15) {
      writer.u8(0x90 | len);
    } else if (len <= 0xffff) {
      writer.u8(0xdc);
      writer.u16(len);
    } else if (len <= 0xffffffff) {
      writer.u8(0xdd);
      writer.u32(len);
    } else {
      throw new RangeError("MessagePack array too long");
    }
    for (const item of value) {
      encodeValue(writer, item, depth + 1);
    }
    return;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(
      ([, v]) => v !== undefined
    );
    const len = entries.length;
    if (len <= 15) {
      writer.u8(0x80 | len);
    } else if (len <= 0xffff) {
      writer.u8(0xde);
      writer.u16(len);
    } else if (len <= 0xffffffff) {
      writer.u8(0xdf);
      writer.u32(len);
    } else {
      throw new RangeError("MessagePack map too large");
    }
    for (const [k, v] of entries) {
      encodeValue(writer, k, depth + 1);
      encodeValue(writer, v, depth + 1);
    }
    return;
  }
  throw new TypeError(`Unsupported MessagePack value type: ${typeof value}`);
}

export function encodeMsgpack(value: unknown): Uint8Array {
  const writer = new ByteWriter();
  encodeValue(writer, value, 0);
  return writer.finish();
}

class ByteReader {
  private readonly view: DataView;
  offset = 0;

  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get remaining(): number {
    return this.bytes.byteLength - this.offset;
  }

  private need(n: number): void {
    if (this.offset + n > this.bytes.byteLength) {
      throw new RangeError("Truncated MessagePack payload");
    }
  }

  u8(): number {
    this.need(1);
    return this.bytes[this.offset++]!;
  }

  i8(): number {
    this.need(1);
    const v = this.view.getInt8(this.offset);
    this.offset += 1;
    return v;
  }

  u16(): number {
    this.need(2);
    const v = this.view.getUint16(this.offset, false);
    this.offset += 2;
    return v;
  }

  i16(): number {
    this.need(2);
    const v = this.view.getInt16(this.offset, false);
    this.offset += 2;
    return v;
  }

  u32(): number {
    this.need(4);
    const v = this.view.getUint32(this.offset, false);
    this.offset += 4;
    return v;
  }

  i32(): number {
    this.need(4);
    const v = this.view.getInt32(this.offset, false);
    this.offset += 4;
    return v;
  }

  u64(): number {
    this.need(8);
    const v = this.view.getBigUint64(this.offset, false);
    this.offset += 8;
    return Number(v);
  }

  i64(): number {
    this.need(8);
    const v = this.view.getBigInt64(this.offset, false);
    this.offset += 8;
    return Number(v);
  }

  f32(): number {
    this.need(4);
    const v = this.view.getFloat32(this.offset, false);
    this.offset += 4;
    return v;
  }

  f64(): number {
    this.need(8);
    const v = this.view.getFloat64(this.offset, false);
    this.offset += 8;
    return v;
  }

  slice(n: number): Uint8Array {
    this.need(n);
    const out = this.bytes.slice(this.offset, this.offset + n);
    this.offset += n;
    return out;
  }

  str(n: number): string {
    this.need(n);
    const sub = this.bytes.subarray(this.offset, this.offset + n);
    this.offset += n;
    return textDecoder.decode(sub);
  }
}

function decodeValue(reader: ByteReader, depth: number): unknown {
  if (depth > MAX_DEPTH) {
    throw new RangeError("MessagePack nesting depth exceeded");
  }
  const tag = reader.u8();

  // positive fixint: 0x00 - 0x7f
  if (tag <= 0x7f) return tag;
  // fixmap: 0x80 - 0x8f
  if (tag <= 0x8f) return readMap(reader, tag & 0x0f, depth);
  // fixarray: 0x90 - 0x9f
  if (tag <= 0x9f) return readArray(reader, tag & 0x0f, depth);
  // fixstr: 0xa0 - 0xbf
  if (tag <= 0xbf) return reader.str(tag & 0x1f);
  // negative fixint: 0xe0 - 0xff
  if (tag >= 0xe0) return tag - 256;

  switch (tag) {
    case 0xc0:
      return null;
    case 0xc2:
      return false;
    case 0xc3:
      return true;
    case 0xc4:
      return reader.slice(reader.u8());
    case 0xc5:
      return reader.slice(reader.u16());
    case 0xc6:
      return reader.slice(reader.u32());
    case 0xca:
      return reader.f32();
    case 0xcb:
      return reader.f64();
    case 0xcc:
      return reader.u8();
    case 0xcd:
      return reader.u16();
    case 0xce:
      return reader.u32();
    case 0xcf:
      return reader.u64();
    case 0xd0:
      return reader.i8();
    case 0xd1:
      return reader.i16();
    case 0xd2:
      return reader.i32();
    case 0xd3:
      return reader.i64();
    case 0xd9:
      return reader.str(reader.u8());
    case 0xda:
      return reader.str(reader.u16());
    case 0xdb:
      return reader.str(reader.u32());
    case 0xdc:
      return readArray(reader, reader.u16(), depth);
    case 0xdd:
      return readArray(reader, reader.u32(), depth);
    case 0xde:
      return readMap(reader, reader.u16(), depth);
    case 0xdf:
      return readMap(reader, reader.u32(), depth);
    default:
      throw new Error(
        `Unsupported MessagePack tag: 0x${tag.toString(16).padStart(2, "0")}`
      );
  }
}

function readArray(reader: ByteReader, len: number, depth: number): unknown[] {
  const out = new Array<unknown>(len);
  for (let i = 0; i < len; i++) {
    out[i] = decodeValue(reader, depth + 1);
  }
  return out;
}

function readMap(
  reader: ByteReader,
  len: number,
  depth: number
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (let i = 0; i < len; i++) {
    const rawKey = decodeValue(reader, depth + 1);
    const key = typeof rawKey === "string" ? rawKey : String(rawKey);
    const val = decodeValue(reader, depth + 1);
    Object.defineProperty(out, key, {
      value: val,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return out;
}

export function decodeMsgpack(data: Uint8Array): unknown {
  const reader = new ByteReader(data);
  const value = decodeValue(reader, 0);
  if (reader.remaining !== 0) {
    throw new Error(
      `Trailing bytes in MessagePack payload (${reader.remaining} remaining)`
    );
  }
  return value;
}
