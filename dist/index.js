//#region src/tokens.ts
var e = "embedded";
function t(e) {
	return e?.startsWith("assign:") && e.length > 7 ? {
		kind: "assign",
		profileId: e.slice(7)
	} : { kind: "embedded" };
}
function n(e) {
	return e === "embedded" ? null : `assign:${e}`;
}
function r(n) {
	let r = t(n);
	return r.kind === "assign" ? r.profileId : e;
}
//#endregion
//#region src/menu.ts
var i = /\.(jpe?g|jfif|png|webp|avif|tiff?|ppm|pgm|pbm|pnm)$/i, a = (e) => i.test(e);
function o(t, n, r, i) {
	let a = [{ items: [{
		value: e,
		label: n
	}] }, {
		title: i("Built-in"),
		items: t.filter((e) => !e.user).map((e) => ({
			value: e.id,
			label: e.label
		}))
	}], o = t.filter((e) => e.user);
	return o.length && a.push({
		title: i("Your profiles"),
		items: o.map((e) => ({
			value: e.id,
			label: e.label
		}))
	}), r !== "embedded" && !t.some((e) => e.id === r) && a.push({ items: [{
		value: r,
		label: i("Missing profile"),
		disabled: !0
	}] }), a;
}
//#endregion
//#region src/containers.ts
var s = class extends Error {};
function c(e) {
	return {
		size: e.size,
		async read(t, n) {
			if (t < 0 || n < 0 || t + n > e.size) throw new s();
			return new Uint8Array(await e.slice(t, t + n).arrayBuffer());
		}
	};
}
var l = (e, t, n) => String.fromCharCode(...e.subarray(t, t + n)), u = (e, t) => e[t] << 8 | e[t + 1], d = (e, t) => (e[t] << 24 | e[t + 1] << 16 | e[t + 2] << 8 | e[t + 3]) >>> 0, f = (e, t) => (e[t + 3] << 24 | e[t + 2] << 16 | e[t + 1] << 8 | e[t]) >>> 0;
function p(e) {
	let t = new Uint8Array(e.reduce((e, t) => e + t.length, 0)), n = 0;
	for (let r of e) t.set(r, n), n += r.length;
	return t;
}
var m = (e) => ({
	kind: "icc",
	bytes: e
}), h = "ICC_PROFILE\0", g = 218, _ = 217;
async function v(e) {
	let t = /* @__PURE__ */ new Map(), n = 0, r = 2;
	for (; r + 4 <= e.size;) {
		let i = await e.read(r, 4);
		if (i[0] !== 255) return null;
		let a = i[1];
		if (a === 255) {
			r += 1;
			continue;
		}
		if (a === g || a === _) break;
		if (a >= 208 && a <= 215 || a === 1) {
			r += 2;
			continue;
		}
		let o = u(i, 2);
		if (o < 2) return null;
		if (a === 226 && o >= 16) {
			let i = await e.read(r + 4, o - 2);
			if (l(i, 0, 12) === h) {
				let e = i[12];
				n = i[13], t.set(e, i.subarray(14));
			}
		}
		r += 2 + o;
	}
	if (n === 0) return null;
	let i = [];
	for (let e = 1; e <= n; e++) {
		let n = t.get(e);
		if (!n) return null;
		i.push(n);
	}
	return m(p(i));
}
async function y(e) {
	let t = new Blob([e]).stream().pipeThrough(new DecompressionStream("deflate"));
	return new Uint8Array(await new Response(t).arrayBuffer());
}
async function b(e) {
	let t = 8;
	for (; t + 8 <= e.size;) {
		let n = await e.read(t, 8), r = d(n, 0), i = l(n, 4, 4);
		if (i === "IDAT" || i === "IEND") return null;
		if (i === "iCCP") {
			let n = await e.read(t + 8, r), i = n.indexOf(0);
			return i < 1 || n[i + 1] !== 0 ? null : m(await y(n.subarray(i + 2)));
		}
		t += 12 + r;
	}
	return null;
}
async function ee(e) {
	let t = 12;
	for (; t + 8 <= e.size;) {
		let n = await e.read(t, 8), r = f(n, 4);
		if (l(n, 0, 4) === "ICCP") return m(await e.read(t + 8, r));
		t += 8 + r + r % 2;
	}
	return null;
}
var x = 34675;
async function S(e, t) {
	let n = (e, n) => t ? e[n] | e[n + 1] << 8 : u(e, n), r = (e, n) => t ? f(e, n) : d(e, n), i = r(await e.read(4, 4), 0), a = n(await e.read(i, 2), 0), o = await e.read(i + 2, a * 12);
	for (let t = 0; t < a; t++) {
		let i = t * 12;
		if (n(o, i) !== x) continue;
		let a = r(o, i + 4);
		return a > 4 ? m(await e.read(r(o, i + 8), a)) : null;
	}
	return null;
}
async function C(e, t, n) {
	let r = [], i = t;
	for (; i + 8 <= n;) {
		let t = await e.read(i, 8), a = d(t, 0), o = 8;
		if (a === 1) {
			let t = await e.read(i + 8, 8);
			a = d(t, 0) * 2 ** 32 + d(t, 4), o = 16;
		} else a === 0 && (a = n - i);
		if (a < o || i + a > n) throw new s();
		r.push({
			type: l(t, 4, 4),
			start: i + o,
			end: i + a
		}), i += a;
	}
	return r;
}
async function w(e, t, n, r = 0) {
	return (await C(e, t.start + r, t.end)).find((e) => e.type === n) ?? null;
}
async function te(e) {
	let t = (await C(e, 0, e.size)).find((e) => e.type === "meta");
	if (!t) return null;
	let n = await w(e, t, "iprp", 4), r = n && await w(e, n, "ipco");
	if (!r) return null;
	let i = null;
	for (let t of await C(e, r.start, r.end)) {
		if (t.type !== "colr" || t.end - t.start < 4) continue;
		let n = l(await e.read(t.start, 4), 0, 4);
		if (n === "prof" || n === "rICC") return m(await e.read(t.start + 4, t.end - t.start - 4));
		if (n === "nclx" && !i && t.end - t.start >= 8) {
			let n = await e.read(t.start + 4, 4);
			i = {
				kind: "nclx",
				primaries: u(n, 0),
				transfer: u(n, 2)
			};
		}
	}
	return i;
}
async function T(e) {
	if (e.size < 12) return null;
	let t = c(e);
	try {
		let e = await t.read(0, 12);
		return e[0] === 255 && e[1] === 216 ? await v(t) : d(e, 0) === 2303741511 ? await b(t) : l(e, 0, 4) === "RIFF" && l(e, 8, 4) === "WEBP" ? await ee(t) : l(e, 0, 4) === "II*\0" ? await S(t, !0) : l(e, 0, 4) === "MM\0*" ? await S(t, !1) : l(e, 4, 4) === "ftyp" ? await te(t) : null;
	} catch {
		return null;
	}
}
//#endregion
//#region src/profile.ts
var E = {
	notIcc: "This file isn't an ICC profile, or it's damaged.",
	colorSpace: "This profile isn't for RGB or greyscale images.",
	noMatrix: "This profile has no matrix and tone curves. Profiles made as \"curves + matrix\" or \"single curve + matrix\" work.",
	noGrayCurve: "This greyscale profile has no tone curve.",
	curveType: "This profile uses a tone curve type Safelight can't read.",
	primaries: "This profile's primaries don't describe red, green and blue. Profiles built with a swapped matrix aren't supported."
}, ne = 128, re = 256, ie = [
	1,
	3,
	4,
	5,
	7
], D = (e, t) => String.fromCharCode(e[t], e[t + 1], e[t + 2], e[t + 3]), ae = (e) => Math.min(1, Math.max(0, e));
function oe(e, t, n) {
	let r = t.getUint32(ne);
	if (132 + r * 12 > n) return null;
	let i = /* @__PURE__ */ new Map();
	for (let a = 0; a < r; a++) {
		let r = 132 + a * 12, o = {
			offset: t.getUint32(r + 4),
			size: t.getUint32(r + 8)
		};
		if (o.offset + o.size > n) return null;
		i.set(D(e, r), o);
	}
	return i;
}
function se(e, t, n) {
	if (n.size < 20 || D(e, n.offset) !== "XYZ ") return null;
	let r = n.offset + 8;
	return [
		t.getInt32(r) / 65536,
		t.getInt32(r + 4) / 65536,
		t.getInt32(r + 8) / 65536
	];
}
function ce(e, t, n) {
	let r = n.offset;
	if (n.size < 12) return E.notIcc;
	let i = D(e, r);
	if (i === "curv") {
		let e = t.getUint32(r + 8);
		if (n.size < 12 + e * 2) return E.notIcc;
		if (e === 0) return (e) => e;
		if (e === 1) {
			let e = t.getUint16(r + 12) / 256;
			return (t) => t ** +e;
		}
		let i = Array.from({ length: e }, (e, n) => t.getUint16(r + 12 + n * 2) / 65535);
		return (t) => {
			let n = ae(t) * (e - 1), r = Math.min(e - 2, Math.floor(n));
			return i[r] + (i[r + 1] - i[r]) * (n - r);
		};
	}
	if (i !== "para") return E.curveType;
	let a = t.getUint16(r + 8), o = ie[a];
	if (o === void 0) return E.curveType;
	if (n.size < 12 + o * 4) return E.notIcc;
	let [s, c, l, u, d, f, p] = Array.from({ length: o }, (e, n) => t.getInt32(r + 12 + n * 4) / 65536);
	switch (a) {
		case 0: return (e) => e ** +s;
		case 1: return (e) => e >= -l / c ? (c * e + l) ** +s : 0;
		case 2: return (e) => e >= -l / c ? (c * e + l) ** +s + u : u;
		case 3: return (e) => e >= d ? (c * e + l) ** +s : u * e;
		default: return (e) => e >= d ? (c * e + l) ** +s + f : u * e + p;
	}
}
function le(e, t, n) {
	if (!n || n.size < 12) return "";
	let r = n.offset, i = "", a = D(e, r);
	if (a === "desc") {
		let a = t.getUint32(r + 8);
		if (12 + a > n.size) return "";
		for (let t = 0; t < Math.min(a, re); t++) i += String.fromCharCode(e[r + 12 + t]);
	} else if (a === "mluc") {
		if (n.size < 28 || t.getUint32(r + 8) < 1) return "";
		let e = Math.min(t.getUint32(r + 20), re * 2), a = t.getUint32(r + 24);
		if (a + e > n.size) return "";
		for (let n = 0; n + 1 < e; n += 2) i += String.fromCharCode(t.getUint16(r + a + n));
	}
	return i.split("\0")[0].trim();
}
function O([e, t, n]) {
	let r = e + t + n;
	return r > 0 ? [e / r, t / r] : [NaN, NaN];
}
function ue(e, t, n) {
	let [r, i] = O(e), [a, o] = O(t), [s, c] = O(n);
	return r > a && r > s && o > i && o > c && c < i;
}
function de(e, t, n) {
	let r = [];
	for (let i of n) {
		let n = ce(e, t, i);
		if (typeof n == "string") return n;
		r.push(n);
	}
	return r;
}
function k(e) {
	if (e.length < 132) return "";
	let t = new DataView(e.buffer, e.byteOffset, e.byteLength), n = t.getUint32(0);
	if (D(e, 36) !== "acsp" || n > e.length) return "";
	let r = oe(e, t, n);
	return r ? le(e, t, r.get("desc")) : "";
}
function A(e) {
	let t = (e) => ({
		ok: !1,
		error: e
	});
	if (e.length < 132) return t(E.notIcc);
	let n = new DataView(e.buffer, e.byteOffset, e.byteLength), r = n.getUint32(0);
	if (D(e, 36) !== "acsp" || r < 132 || r > e.length) return t(E.notIcc);
	let i = oe(e, n, r);
	if (!i) return t(E.notIcc);
	let a = le(e, n, i.get("desc")), o = D(e, 16);
	if (o === "GRAY") {
		let r = i.get("kTRC");
		if (!r) return t(E.noGrayCurve);
		let o = ce(e, n, r);
		return typeof o == "string" ? t(o) : {
			ok: !0,
			profile: {
				kind: "gray",
				description: a,
				curves: [
					o,
					o,
					o
				]
			}
		};
	}
	if (o !== "RGB ") return t(E.colorSpace);
	let s = [
		"rXYZ",
		"gXYZ",
		"bXYZ"
	].map((e) => i.get(e)), c = [
		"rTRC",
		"gTRC",
		"bTRC"
	].map((e) => i.get(e));
	if (s.some((e) => !e) || c.some((e) => !e)) return t(E.noMatrix);
	let l = [];
	for (let r of s) {
		let i = se(e, n, r);
		if (!i) return t(E.notIcc);
		l.push(i);
	}
	let u = de(e, n, c);
	if (typeof u == "string") return t(u);
	let [d, f, p] = l;
	return ue(d, f, p) ? {
		ok: !0,
		profile: {
			kind: "rgb",
			description: a,
			colorants: [
				d,
				f,
				p
			],
			curves: [
				u[0],
				u[1],
				u[2]
			]
		}
	} : t(E.primaries);
}
//#endregion
//#region src/spaces.ts
var j = [
	[
		.436026,
		.222478,
		.013926
	],
	[
		.385098,
		.716899,
		.097091
	],
	[
		.143088,
		.060623,
		.714172
	]
], M = [
	[
		.5151,
		.241181,
		-.001049
	],
	[
		.291962,
		.692238,
		.041882
	],
	[
		.157149,
		.066581,
		.784356
	]
], fe = [
	[
		.60972,
		.311103,
		.019473
	],
	[
		.205262,
		.625671,
		.060884
	],
	[
		.14923,
		.063226,
		.74483
	]
], pe = [
	[
		.797667,
		.288037,
		0
	],
	[
		.135192,
		.711877,
		0
	],
	[
		.031353,
		86e-6,
		.825188
	]
], N = [
	[
		.673459,
		.279033,
		-.001931
	],
	[
		.165661,
		.675338,
		.029979
	],
	[
		.125092,
		.045626,
		.797134
	]
], P = (e) => e <= .04045 ? e / 12.92 : ((e + .055) / 1.055) ** 2.4, me = (e) => e ** (563 / 256), he = (e) => e < 1 / 32 ? e / 16 : e ** 1.8, F = (e) => e < .081242858 ? e / 4.5 : ((e + .099) / 1.099) ** (1 / .45), I = (e) => e, L = (e) => (t) => t ** +e, R = (e, t, n) => ({
	kind: "rgb",
	description: e,
	colorants: t,
	curves: [
		n,
		n,
		n
	]
}), z = "srgb", B = [
	{
		id: z,
		label: "sRGB",
		profile: R("sRGB", j, P)
	},
	{
		id: "display-p3",
		label: "Display P3",
		profile: R("Display P3", M, P)
	},
	{
		id: "adobe-rgb",
		label: "Adobe RGB (1998)",
		profile: R("Adobe RGB (1998)", fe, me)
	},
	{
		id: "prophoto-rgb",
		label: "ProPhoto RGB",
		profile: R("ProPhoto RGB", pe, he)
	},
	{
		id: "rec2020",
		label: "Rec. 2020",
		profile: R("Rec. 2020", N, F)
	},
	{
		id: "linear-srgb",
		label: "Linear sRGB",
		profile: R("Linear sRGB", j, I)
	}
];
function ge(e) {
	return B.find((t) => t.id === e)?.profile ?? null;
}
var _e = {
	1: {
		name: "sRGB",
		colorants: j,
		usual: [13]
	},
	9: {
		name: "Rec. 2020",
		colorants: N,
		usual: [
			1,
			6,
			14,
			15
		]
	},
	12: {
		name: "Display P3",
		colorants: M,
		usual: [13]
	}
}, ve = {
	1: {
		name: "Rec. 709 curve",
		curve: F
	},
	4: {
		name: "gamma 2.2",
		curve: L(2.2)
	},
	5: {
		name: "gamma 2.8",
		curve: L(2.8)
	},
	6: {
		name: "Rec. 709 curve",
		curve: F
	},
	8: {
		name: "linear",
		curve: I
	},
	13: {
		name: "sRGB curve",
		curve: P
	},
	14: {
		name: "Rec. 709 curve",
		curve: F
	},
	15: {
		name: "Rec. 709 curve",
		curve: F
	}
};
function V({ primaries: e, transfer: t }) {
	let n = _e[e], r = ve[t];
	return !n || !r ? null : R(n.usual.includes(t) ? n.name : `${n.name}, ${r.name}`, n.colorants, r.curve);
}
//#endregion
//#region src/library.ts
var H = "userProfiles", U = "user:";
function ye(e) {
	let t = "";
	for (let n = 0; n < e.length; n += 32768) t += String.fromCharCode(...e.subarray(n, n + 32768));
	return btoa(t);
}
function be(e) {
	try {
		return Uint8Array.from(atob(e), (e) => e.charCodeAt(0));
	} catch {
		return null;
	}
}
async function W(e) {
	let t = await crypto.subtle.digest("SHA-1", e);
	return Array.from(new Uint8Array(t), (e) => e.toString(16).padStart(2, "0")).join("");
}
var xe = (e) => typeof e == "object" && !!e && typeof e.id == "string" && typeof e.label == "string" && typeof e.data == "string", Se = B.map(({ id: e, label: t, profile: n }) => ({
	id: e,
	label: t,
	profile: n,
	user: !1
})), Ce = class {
	settings;
	userEntries = [];
	constructor(e) {
		this.settings = e, this.reload();
	}
	reload() {
		this.userEntries = [];
		for (let e of this.stored()) {
			let t = be(e.data), n = t && A(t);
			n?.ok && this.userEntries.push({
				id: e.id,
				label: e.label,
				profile: n.profile,
				user: !0
			});
		}
	}
	list() {
		return [...Se, ...this.userEntries];
	}
	get(e) {
		return this.list().find((t) => t.id === e) ?? null;
	}
	async add(e, t) {
		let n = A(e);
		if (!n.ok) return n;
		let r = `${U}${await W(e)}`, i = this.get(r);
		if (i) return {
			ok: !0,
			entry: i
		};
		let a = k(e) || t.replace(/\.(icc|icm)$/i, "");
		return this.settings.set(H, [...this.stored(), {
			id: r,
			label: a,
			data: ye(e)
		}]), this.reload(), {
			ok: !0,
			entry: this.get(r)
		};
	}
	remove(e) {
		e.startsWith(U) && (this.settings.set(H, this.stored().filter((t) => t.id !== e)), this.reload());
	}
	stored() {
		let e = this.settings.get(H, []);
		return Array.isArray(e) ? e.filter(xe) : [];
	}
}, G = 4096, K = [
	1,
	0,
	0,
	0,
	1,
	0,
	0,
	0,
	1
], we = (e, t, n) => [
	e[0],
	t[0],
	n[0],
	e[1],
	t[1],
	n[1],
	e[2],
	t[2],
	n[2]
];
function Te(e, t) {
	let n = [];
	for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) {
		let a = 0;
		for (let n = 0; n < 3; n++) a += e[r * 3 + n] * t[n * 3 + i];
		n.push(a);
	}
	return n;
}
function Ee(e) {
	let [t, n, r, i, a, o, s, c, l] = e, u = a * l - o * c, d = o * s - i * l, f = i * c - a * s, p = t * u + n * d + r * f;
	return [
		u / p,
		(r * c - n * l) / p,
		(n * o - r * a) / p,
		d / p,
		(t * l - r * s) / p,
		(r * i - t * o) / p,
		f / p,
		(n * s - t * c) / p,
		(t * a - n * i) / p
	];
}
var De = ge(z), Oe = Ee(we(...De.colorants));
function q(e) {
	let t = new Float32Array(G);
	for (let n = 0; n < G; n++) t[n] = e(n / 4095);
	return t;
}
function ke(e) {
	let [t, n, r] = e.curves;
	return {
		trc: [
			q(t),
			q(n),
			q(r)
		],
		toRec709: e.kind === "gray" ? [...K] : Te(Oe, we(...e.colorants))
	};
}
var Ae = .002, je = .001, Me = ke(De).trc[0];
function Ne(e) {
	return !e.toRec709.some((e, t) => Math.abs(e - K[t]) > Ae) && e.trc.every((e) => e.every((e, t) => Math.abs(e - Me[t]) <= je));
}
//#endregion
//#region src/resolver.ts
var Pe = 32;
async function Fe(e) {
	if (e.kind === "nclx") return {
		key: `nclx:${e.primaries}/${e.transfer}`,
		profile: V(e)
	};
	let t = A(e.bytes);
	return {
		key: `icc:${await W(e.bytes)}`,
		profile: t.ok ? t.profile : null
	};
}
function Ie({ library: e, untaggedProfileId: n }) {
	let r = /* @__PURE__ */ new Map();
	function i({ key: e, profile: t }) {
		let n = r.get(e);
		if (n) return n;
		let i = ke(t), a = {
			transform: i,
			srgb: Ne(i)
		};
		return r.size >= Pe && r.delete(r.keys().next().value), r.set(e, a), a;
	}
	let a = (t) => {
		let n = e.get(t);
		return n ? {
			key: `id:${n.id}`,
			profile: n.profile
		} : null;
	};
	return { async resolve(e, r) {
		let o = await T(r), s = o ? await Fe(o) : null;
		if (s && !s.profile) return null;
		let c = s?.profile ? i({
			key: s.key,
			profile: s.profile
		}) : null, l = t(e.inputProfile), u = (l.kind === "assign" ? a(l.profileId) : null) ?? (s?.profile ? null : a(n())), d = u ? i(u) : c;
		if (!d) return null;
		let f = !c || c.srgb;
		return d.srgb && f ? null : d.transform;
	} };
}
var Le = "Colour codes", Re = "They describe HDR or a space this extension doesn't read.";
async function ze(e) {
	let t = await T(e);
	if (!t) return { kind: "none" };
	if (t.kind === "nclx") {
		let e = V(t);
		return e ? {
			kind: "profile",
			name: e.description
		} : {
			kind: "unsupported",
			name: Le,
			reason: Re
		};
	}
	let n = A(t.bytes), r = k(t.bytes) || "Unnamed profile";
	return n.ok ? {
		kind: "profile",
		name: r
	} : {
		kind: "unsupported",
		name: r,
		reason: n.error
	};
}
//#endregion
//#region src/rt.ts
var J, Y;
function Be(e) {
	Y = e, J = e.react;
}
//#endregion
//#region src/Panel.tsx
var X = "input-colour-profiles-note", Ve = 12;
function He(e) {
	return `:where(.${X}) { padding: ${Ve}px; font-size: 11px; color: ${e.textMuted}; }
html.sl-larger-text .${X} { font-size: 13px !important; line-height: 1.45 !important; }
`;
}
function Ue(e) {
	return J.useSyncExternalStore(e.subscribe, e.revision);
}
function We(e) {
	let [t, n] = J.useState(null), r = e?.id;
	return J.useEffect(() => {
		if (!e?.fileHandle || !a(e.filename)) return;
		let t = !0;
		return e.fileHandle.getFile().then(ze).then((r) => t && n({
			id: e.id,
			description: r
		})).catch(() => {}), () => {
			t = !1;
		};
	}, [r]), t && t.id === r ? t.description : null;
}
function Ge(e, t) {
	return e === "Colour codes" || e === "Unnamed profile" ? t(e) : e;
}
function Ke(e, t, n) {
	return e ? e.kind === "none" ? n("No profile: read as {profile}", { profile: t }) : n("Embedded: {profile}", { profile: Ge(e.name, n) }) : n("Embedded profile");
}
function qe({ controller: e }) {
	Ue(e);
	let { Select: t, Button: n, Field: i, Stack: s, Row: c, alertDialog: l, confirmDialog: u } = Y.ui, d = Y.catalog.useActivePhoto(), f = We(d), p = Y.i18n.useT(), m = (e) => /* @__PURE__ */ J.createElement("div", { className: X }, e);
	if (!d) return m(p("No photo is open."));
	if (!a(d.filename)) return m(p("RAW photos take their colour from the camera, not from a profile."));
	let h = r(d.inputProfile), g = e.entries(), _ = o(g, Ke(f, e.library.get(e.untagged())?.label ?? "sRGB", p), h, p), v = g.find((e) => e.id === h), y = f?.kind === "unsupported", b = y ? p("{profile}: {reason} Safelight's standard decode shows this photo.", {
		profile: Ge(f.name, p),
		reason: p(f.reason)
	}) : h !== "embedded" && !v ? p("Missing profile: it was removed, so the embedded profile is used.") : void 0;
	async function ee() {
		let t = await Y.presets.pickFile(".icc,.icm");
		if (!t) return;
		let n = await e.addFromFile(t);
		n.ok ? d && await e.assign([d.id], n.entry.id) : await l({
			title: p("Couldn't add this profile"),
			message: p(n.error)
		});
	}
	async function x() {
		v?.user && await u({
			title: p("Remove {profile}?", { profile: v.label }),
			message: p("Photos given this profile go back to their embedded profile."),
			confirmLabel: p("Remove"),
			variant: "danger"
		}) && e.remove(v.id);
	}
	return /* @__PURE__ */ J.createElement("div", { style: { padding: Ve } }, /* @__PURE__ */ J.createElement(s, { gap: 8 }, /* @__PURE__ */ J.createElement(i, { label: p("Input profile") }, /* @__PURE__ */ J.createElement(t, {
		value: h,
		title: b,
		groups: _,
		disabled: y,
		ariaLabel: p("Input profile"),
		onChange: (t) => void e.assign([d.id], t)
	})), /* @__PURE__ */ J.createElement(c, { gap: 6 }, /* @__PURE__ */ J.createElement(n, {
		size: "sm",
		variant: "secondary",
		onClick: () => void ee()
	}, p("Add profile…")), v?.user ? /* @__PURE__ */ J.createElement(n, {
		size: "sm",
		variant: "ghost",
		onClick: () => void x()
	}, p("Remove")) : null)));
}
//#endregion
//#region src/AssignDialog.tsx
function Je({ controller: t, ids: n, close: r }) {
	Ue(t);
	let [i, a] = J.useState(e), { Select: s, Button: c } = Y.ui, { Dialog: l } = Y.components, u = Y.i18n.useT();
	async function d() {
		await t.assign(n, i), r();
	}
	return /* @__PURE__ */ J.createElement(l, {
		title: u("Input profile for {count} photos", { count: n.length }),
		onClose: r,
		onSubmit: () => void d(),
		footer: /* @__PURE__ */ J.createElement(J.Fragment, null, /* @__PURE__ */ J.createElement(c, {
			variant: "ghost",
			onClick: r
		}, u("Cancel")), /* @__PURE__ */ J.createElement(c, {
			variant: "primary",
			onClick: () => void d()
		}, u("Assign")))
	}, /* @__PURE__ */ J.createElement(s, {
		value: i,
		groups: o(t.entries(), u("Embedded profile"), i, u),
		ariaLabel: u("Input profile"),
		onChange: a
	}));
}
function Ye(e, t) {
	t.length && Y.ui.openDialog(({ close: n }) => /* @__PURE__ */ J.createElement(Je, {
		controller: e,
		ids: t,
		close: n
	}));
}
//#endregion
//#region src/controller.ts
var Z = "input-colour-profiles", Q = "untagged", Xe = "This profile is over 1 MB. Safelight reads only a profile's matrix and tone curves, so use a matrix profile.";
function Ze(e) {
	let t = new Ce(e.settings), r = () => {
		let n = e.settings.get(Q, z);
		return t.get(n) ? n : z;
	}, i = Ie({
		library: t,
		untaggedProfileId: r
	}), o = /* @__PURE__ */ new Set(), s = 0, c = () => {
		s++;
		for (let e of o) e();
	}, l = e.settings.onChange((n) => {
		n === "userProfiles" && t.reload(), (n === "userProfiles" || n === "untagged") && (e.develop.invalidateInputProfiles(), c());
	});
	return {
		library: t,
		resolver: i,
		untagged: r,
		entries: () => t.list(),
		assign: (t, r) => e.catalog.setInputProfile(t, n(r)),
		convertible(t) {
			let n = new Set(t);
			return e.stores.useCatalogStore.getState().photos.filter((e) => n.has(e.id) && a(e.filename)).map((e) => e.id);
		},
		async addFromFile(e) {
			return e.size > 1048576 ? {
				ok: !1,
				error: Xe
			} : t.add(new Uint8Array(await e.arrayBuffer()), e.name);
		},
		remove: (e) => t.remove(e),
		subscribe(e) {
			return o.add(e), () => void o.delete(e);
		},
		revision: () => s,
		dispose() {
			l(), o.clear();
		}
	};
}
//#endregion
//#region src/index.tsx
var Qe = `${Z}.panel`, $e = `${Z}.assign`, et = `${Z}.styles`, $ = null;
function tt(e, t) {
	e.registerSettings({
		title: "Input Colour Profiles",
		fields: [{
			key: Q,
			label: "Files without a profile",
			hint: "The profile a photo with no embedded profile is read as.",
			type: "select",
			default: z,
			options: t.entries().map((e) => ({
				value: e.id,
				label: e.label
			}))
		}]
	});
}
function nt(e) {
	Be(e), $?.dispose();
	let t = Ze(e);
	$ = t, e.develop.registerInputProfiles(t.resolver), tt(e, t), t.subscribe(() => tt(e, t)), e.registerStylesheet({
		id: et,
		css: He(e.ui.tokens)
	}), e.registerPanel({
		id: Qe,
		title: "Input Profile",
		component: () => /* @__PURE__ */ J.createElement(qe, { controller: t }),
		defaultDock: {
			module: "develop",
			direction: "right"
		},
		modules: ["develop"]
	}), e.registerGridMenuItem({
		id: $e,
		label: (n) => {
			let r = t.convertible(n).length;
			return r > 1 ? e.i18n.t("Assign input profile… ({count})", { count: r }) : e.i18n.t("Assign input profile…");
		},
		enabled: (e) => t.convertible(e).length > 0,
		onClick: (e) => Ye(t, t.convertible(e))
	});
}
function rt() {
	$?.dispose(), $ = null;
}
//#endregion
export { $e as MENU_ID, Qe as PANEL_ID, et as STYLESHEET_ID, nt as activate, rt as deactivate };

//# sourceMappingURL=index.js.map