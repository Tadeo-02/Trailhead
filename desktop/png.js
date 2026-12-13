// A tiny decoder for the 8-bit RGBA PNGs in desktop/icons, so the Linux tray can
// hand raw pixels to the panel without an image library.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

/** @returns {{ width: number, height: number, rgba: Buffer }} */
export function decodePng(file) {
	const data = readFileSync(file);
	let offset = 8;
	let width = 0;
	let height = 0;
	const idat = [];
	while (offset < data.length) {
		const length = data.readUInt32BE(offset);
		const type = data.toString('ascii', offset + 4, offset + 8);
		const body = data.subarray(offset + 8, offset + 8 + length);
		if (type === 'IHDR') {
			width = body.readUInt32BE(0);
			height = body.readUInt32BE(4);
			const [depth, colorType, , , interlace] = body.subarray(8, 13);
			if (depth !== 8 || colorType !== 6 || interlace !== 0) {
				throw new Error(`${file}: only 8-bit RGBA, non-interlaced PNGs are supported`);
			}
		} else if (type === 'IDAT') {
			idat.push(body);
		} else if (type === 'IEND') {
			break;
		}
		offset += 12 + length;
	}

	const raw = inflateSync(Buffer.concat(idat));
	const stride = width * 4;
	const rgba = Buffer.alloc(stride * height);
	for (let y = 0; y < height; y++) {
		const filter = raw[y * (stride + 1)];
		const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
		const out = rgba.subarray(y * stride, (y + 1) * stride);
		const prev = y > 0 ? rgba.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride);
		for (let x = 0; x < stride; x++) {
			const a = x >= 4 ? out[x - 4] : 0;
			const b = prev[x];
			const c = x >= 4 ? prev[x - 4] : 0;
			let value = line[x];
			if (filter === 1) value += a;
			else if (filter === 2) value += b;
			else if (filter === 3) value += (a + b) >> 1;
			else if (filter === 4) value += paeth(a, b, c);
			out[x] = value & 0xff;
		}
	}
	return { width, height, rgba };
}

function paeth(a, b, c) {
	const p = a + b - c;
	const pa = Math.abs(p - a);
	const pb = Math.abs(p - b);
	const pc = Math.abs(p - c);
	if (pa <= pb && pa <= pc) return a;
	return pb <= pc ? b : c;
}

/** RGBA to the ARGB32 (network byte order) layout StatusNotifierItem expects. */
export function toArgb({ rgba }) {
	const argb = Buffer.alloc(rgba.length);
	for (let i = 0; i < rgba.length; i += 4) {
		argb[i] = rgba[i + 3];
		argb[i + 1] = rgba[i];
		argb[i + 2] = rgba[i + 1];
		argb[i + 3] = rgba[i + 2];
	}
	return argb;
}
