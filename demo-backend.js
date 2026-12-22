(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // tools/demo/proc.js
  var process;
  var init_proc = __esm({
    "tools/demo/proc.js"() {
      process = { env: { NODE_ENV: "test" } };
    }
  });

  // app/tests/unit/_fakeFirestore.js
  var require_fakeFirestore = __commonJS({
    "app/tests/unit/_fakeFirestore.js"(exports, module) {
      "use strict";
      init_proc();
      var INC = /* @__PURE__ */ Symbol("inc");
      var DEL = /* @__PURE__ */ Symbol("del");
      var FieldValue2 = { increment: (n) => ({ [INC]: n }), delete: () => ({ [DEL]: true }) };
      var clone = (v) => v instanceof Date ? new Date(v) : Array.isArray(v) ? v.map(clone) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) : v;
      function applyVal(cur, v) {
        if (v && typeof v === "object" && INC in v) return (typeof cur === "number" ? cur : 0) + v[INC];
        return clone(v);
      }
      var isDel = (v) => !!(v && typeof v === "object" && DEL in v);
      function setPlain(v) {
        if (v && typeof v === "object" && INC in v) return v[INC];
        if (v instanceof Date || Array.isArray(v) || !v || typeof v !== "object") return clone(v);
        return Object.fromEntries(Object.entries(v).filter(([, x]) => !isDel(x)).map(([k, x]) => [k, setPlain(x)]));
      }
      function merge(cur, v) {
        const o = cur && typeof cur === "object" && !Array.isArray(cur) && !(cur instanceof Date) ? { ...cur } : {};
        for (const [k, x] of Object.entries(v)) {
          if (isDel(x)) delete o[k];
          else if (x && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) && !(INC in x)) o[k] = merge(o[k], x);
          else o[k] = applyVal(o[k], x);
        }
        return o;
      }
      var key = (v) => v instanceof Date ? v.getTime() : v;
      var same = (a, b) => a != null && b != null && typeof key(a) === typeof key(b) && a instanceof Date === b instanceof Date;
      var OPS = {
        "==": (a, b) => key(a) === key(b),
        "<": (a, b) => same(a, b) && key(a) < key(b),
        ">": (a, b) => same(a, b) && key(a) > key(b),
        "<=": (a, b) => same(a, b) && key(a) <= key(b),
        ">=": (a, b) => same(a, b) && key(a) >= key(b)
      };
      function makeDb2() {
        const data = /* @__PURE__ */ new Map();
        let chain = Promise.resolve();
        class Snap {
          constructor(ref) {
            this.ref = ref;
            this.id = ref.id;
            const d = data.get(ref.path);
            this.exists = d !== void 0;
            this._d = d;
          }
          data() {
            return this._d === void 0 ? void 0 : clone(this._d);
          }
        }
        class DocRef {
          constructor(path) {
            this.path = path;
            this.id = path.split("/").pop();
          }
          get parent() {
            return new ColRef(this.path.split("/").slice(0, -1).join("/"));
          }
          collection(name) {
            return new ColRef(`${this.path}/${name}`);
          }
          async get() {
            return new Snap(this);
          }
          async set(v, opt) {
            write(this, "set", v, opt);
          }
          async update(v) {
            write(this, "update", v);
          }
          async delete() {
            data.delete(this.path);
          }
          async create(v) {
            if (data.has(this.path)) {
              const e = new Error("ALREADY_EXISTS");
              e.code = 6;
              throw e;
            }
            write(this, "set", v);
          }
        }
        let auto = 0;
        class ColRef {
          // group：true なら「どの店の下でもよい、この名前の箱ぜんぶ」（collectionGroup）
          constructor(path, filters = [], lim = null, group = false) {
            this.path = path;
            this.filters = filters;
            this.lim = lim;
            this.group = group;
            this.id = path.split("/").pop();
          }
          get parent() {
            const up = this.path.split("/").slice(0, -1).join("/");
            return up ? new DocRef(up) : null;
          }
          doc(id) {
            return new DocRef(`${this.path}/${id || "auto" + (auto++).toString(36) + Math.random().toString(36).slice(2, 8)}`);
          }
          async add(v) {
            const r = this.doc();
            write(r, "set", v);
            return r;
          }
          where(f, op, val) {
            if (!OPS[op]) throw new Error("\u4F7F\u3048\u306A\u3044\u6BD4\u3079\u65B9: " + op);
            return new ColRef(this.path, [...this.filters, [f, op, val]], this.lim, this.group);
          }
          limit(n) {
            return new ColRef(this.path, this.filters, n, this.group);
          }
          async get() {
            const depth = this.path.split("/").length + 1;
            const match = this.group ? (p) => {
              const seg = p.split("/");
              return seg.length >= 2 && seg[seg.length - 2] === this.path;
            } : (p) => p.startsWith(this.path + "/") && p.split("/").length === depth;
            let docs = [...data.keys()].filter(match).sort().map((p) => new Snap(new DocRef(p)));
            docs = docs.filter((s) => this.filters.every(([f, op, val]) => OPS[op](s.data()[f], val)));
            if (this.lim != null) docs = docs.slice(0, this.lim);
            return { docs, size: docs.length, empty: !docs.length, forEach: (fn) => docs.forEach(fn) };
          }
        }
        function write(ref, kind, v, opt) {
          if (kind === "update") {
            if (!data.has(ref.path)) {
              const e = new Error("NOT_FOUND: " + ref.path);
              e.code = 5;
              throw e;
            }
            const cur = { ...data.get(ref.path) };
            for (const [k, x] of Object.entries(v)) {
              if (isDel(x)) delete cur[k];
              else cur[k] = x && typeof x === "object" && INC in x ? applyVal(cur[k], x) : setPlain(x);
            }
            data.set(ref.path, cur);
            return;
          }
          if (opt && opt.merge) data.set(ref.path, merge(data.get(ref.path), v));
          else data.set(ref.path, setPlain(v));
        }
        const db2 = {
          doc: (p) => new DocRef(p),
          collection: (p) => new ColRef(p),
          collectionGroup: (name) => new ColRef(name, [], null, true),
          getAll: async (...refs) => refs.map((r) => new Snap(r)),
          // 0017
          runTransaction(fn) {
            const run = async () => {
              const writes = [];
              const tx = {
                // 本物と同じく「読むのは全部、書くより先」。書いたあとに読んだら失敗にする（0012：エミュレーターでだけ落ちていたため）
                get: async (r) => {
                  if (writes.length) throw new Error("Firestore transactions require all reads to be executed before all writes.");
                  return r instanceof ColRef ? r.get() : new Snap(r);
                },
                getAll: async (...refs) => {
                  if (writes.length) throw new Error("Firestore transactions require all reads to be executed before all writes.");
                  return refs.map((r) => new Snap(r));
                },
                set: (r, v, o) => {
                  writes.push(() => write(r, "set", v, o));
                  return tx;
                },
                update: (r, v) => {
                  writes.push(() => write(r, "update", v));
                  return tx;
                },
                delete: (r) => {
                  writes.push(() => data.delete(r.path));
                  return tx;
                },
                create: (r, v) => {
                  writes.push(() => {
                    if (data.has(r.path)) throw new Error("ALREADY_EXISTS");
                    write(r, "set", v);
                  });
                  return tx;
                }
              };
              const out = await fn(tx);
              writes.forEach((w) => w());
              return out;
            };
            const p = chain.then(run, run);
            chain = p.catch(() => {
            });
            return p;
          },
          _data: data
        };
        return db2;
      }
      module.exports = { makeDb: makeDb2, FieldValue: FieldValue2 };
    }
  });

  // tools/demo/crypto-shim.js
  var require_crypto_shim = __commonJS({
    "tools/demo/crypto-shim.js"(exports, module) {
      init_proc();
      function rb(n) {
        const a = new Uint8Array(n);
        globalThis.crypto.getRandomValues(a);
        return { toString(enc) {
          let s = "";
          for (const b of a) s += String.fromCharCode(b);
          const b64 = btoa(s);
          return enc === "base64url" ? b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : enc === "hex" ? [...a].map((x) => x.toString(16).padStart(2, "0")).join("") : b64;
        } };
      }
      function fnv(str, seed) {
        let h = 2166136261 ^ seed;
        for (let i = 0; i < str.length; i++) {
          h ^= str.charCodeAt(i);
          h = Math.imul(h, 16777619);
        }
        return h >>> 0;
      }
      function createHash() {
        let data = "";
        return { update(x) {
          data += String(x);
          return this;
        }, digest(enc) {
          const parts = [];
          for (let i = 0; i < 8; i++) parts.push(fnv(data, i * 7919).toString(16).padStart(8, "0"));
          const hex = parts.join("");
          if (enc === "hex") return hex;
          const bytes = hex.match(/../g).map((h) => String.fromCharCode(parseInt(h, 16))).join("");
          const b = btoa(bytes);
          return enc === "base64url" ? b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : b;
        } };
      }
      module.exports = { randomBytes: rb, createHash, createHmac: createHash, timingSafeEqual: (a, b) => String(a) === String(b), randomUUID: () => globalThis.crypto.randomUUID() };
    }
  });

  // app/functions/shared/businessDay.js
  var require_businessDay = __commonJS({
    "app/functions/shared/businessDay.js"(exports, module) {
      "use strict";
      init_proc();
      var TIME_ZONE = "Asia/Tokyo";
      var DEFAULT_CUTOFF = "04:00";
      var JST_OFFSET_MIN = 9 * 60;
      var MAX_CUTOFF_MIN = 12 * 60;
      function parseCutoff(cutoff) {
        if (cutoff == null || cutoff === "") cutoff = DEFAULT_CUTOFF;
        let min;
        if (typeof cutoff === "number") min = cutoff;
        else if (typeof cutoff === "string" && /^\d{1,2}:\d{2}$/.test(cutoff)) {
          const [h, m] = cutoff.split(":").map(Number);
          if (m > 59) throw new RangeError("\u5207\u308A\u66FF\u3048\u6642\u523B\u306E\u5206\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093: " + cutoff);
          min = h * 60 + m;
        } else throw new TypeError('\u5207\u308A\u66FF\u3048\u6642\u523B\u306F "4:00" \u306E\u5F62\u304B\u3001\u5206\u306E\u6570\u3067\u6307\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044: ' + cutoff);
        if (!Number.isInteger(min) || min < 0 || min > MAX_CUTOFF_MIN) {
          throw new RangeError("\u5207\u308A\u66FF\u3048\u6642\u523B\u306F 0:00\u301C12:00 \u306E\u9593\u306B\u3057\u3066\u304F\u3060\u3055\u3044: " + cutoff);
        }
        return min;
      }
      function isValidCutoff(cutoff) {
        if (cutoff == null || cutoff === "") return true;
        try {
          parseCutoff(cutoff);
          return true;
        } catch (e) {
          return false;
        }
      }
      function normalizeCutoff(cutoff) {
        if (isValidCutoff(cutoff)) return { cutoff: cutoff == null || cutoff === "" ? DEFAULT_CUTOFF : cutoff, ok: true, raw: cutoff == null ? null : cutoff };
        return { cutoff: DEFAULT_CUTOFF, ok: false, raw: typeof cutoff === "string" || typeof cutoff === "number" ? cutoff : String(cutoff) };
      }
      function toDate(d) {
        if (d == null) return /* @__PURE__ */ new Date();
        if (d instanceof Date) return d;
        if (typeof d === "number" || typeof d === "string") return new Date(d);
        if (typeof d.toDate === "function") return d.toDate();
        throw new TypeError("\u65E5\u6642\u304C\u5206\u304B\u308A\u307E\u305B\u3093");
      }
      function pad2(n) {
        return String(n).padStart(2, "0");
      }
      function jstParts(date) {
        const t = toDate(date).getTime();
        if (Number.isNaN(t)) throw new RangeError("\u65E5\u6642\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
        const j = new Date(t + JST_OFFSET_MIN * 6e4);
        return {
          year: j.getUTCFullYear(),
          month: j.getUTCMonth() + 1,
          day: j.getUTCDate(),
          hour: j.getUTCHours(),
          minute: j.getUTCMinutes(),
          second: j.getUTCSeconds(),
          weekday: j.getUTCDay()
        };
      }
      function businessDay(date, cutoff) {
        const cut = parseCutoff(cutoff);
        const p = jstParts(toDate(date).getTime() - cut * 6e4);
        return p.year + "-" + pad2(p.month) + "-" + pad2(p.day);
      }
      function businessDayRange(day, cutoff) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day));
        if (!m) throw new TypeError("\u55B6\u696D\u65E5\u306F YYYY-MM-DD \u306E\u5F62\u306B\u3057\u3066\u304F\u3060\u3055\u3044: " + day);
        const cut = parseCutoff(cutoff);
        const startMs = Date.UTC(+m[1], +m[2] - 1, +m[3]) - JST_OFFSET_MIN * 6e4 + cut * 6e4;
        if (businessDay(startMs, cut) !== day) throw new RangeError("\u306A\u3044\u65E5\u4ED8\u3067\u3059: " + day);
        return { start: new Date(startMs), end: new Date(startMs + 24 * 36e5) };
      }
      module.exports = { TIME_ZONE, DEFAULT_CUTOFF, parseCutoff, isValidCutoff, normalizeCutoff, jstParts, businessDay, businessDayRange };
    }
  });

  // app/functions/shared/price.js
  var require_price = __commonJS({
    "app/functions/shared/price.js"(exports, module) {
      "use strict";
      init_proc();
      var MODES = ["takeout", "eatin"];
      var QTY_MAX = 99;
      var LINES_MAX = 100;
      var OPEN_PRICE_MAX_DEFAULT = 99999;
      var OPEN_NAME_MAX = 40;
      var TENDER_MAX = 1e7;
      var PRICE_LIMITS = { item: { min: 0, max: 2e4 }, opt: { min: -1e3, max: 2e3 } };
      var ITEM_NAME_MAX = 40;
      function num(v, def) {
        const n = parseInt(String(v == null ? "" : v).replace(/[^\d-]/g, ""), 10);
        return Number.isNaN(n) ? def == null ? 0 : def : n;
      }
      function eatInPrice(it, p) {
        p = p || { rule: "same", round: "1" };
        const price = num(it.price);
        let v;
        if (p.rule === "manual") return it.eatInPrice != null && it.eatInPrice !== "" ? num(it.eatInPrice) : price;
        if (p.rule === "recalc") {
          v = price / 1.08 * 1.1;
          if (p.round === "10up") return Math.ceil(v / 10 - 1e-9) * 10 + 0;
          if (p.round === "10round") return Math.round(v / 10) * 10 + 0;
          return Math.floor(v + 0.5);
        }
        return price;
      }
      function unitPrice(it, opts, mode, pricing) {
        const optSum = (opts || []).reduce((s, o) => s + num(o.price), 0);
        if (mode !== "eatin") return num(it.price) + optSum;
        const p = pricing || { rule: "same", round: "1" };
        if (p.rule === "recalc") return eatInPrice({ price: num(it.price) + optSum }, p);
        return eatInPrice(it, p) + optSum;
      }
      function taxByRate(lines) {
        const by = /* @__PURE__ */ new Map();
        for (const l of lines) by.set(l.rate, (by.get(l.rate) || 0) + l.amount);
        return [...by.keys()].sort((a, b) => a - b).map((rate) => {
          const sales = by.get(rate);
          return { rate, sales, tax: Math.floor(sales * rate / (100 + rate)) };
        });
      }
      function sumAmount(lines) {
        return lines.reduce((s, l) => s + l.amount, 0);
      }
      function changeFor(total, tendered) {
        if (!Number.isInteger(tendered) || tendered < total) return null;
        return tendered - total;
      }
      function openPolicy(pricing, locked) {
        const o = pricing && pricing.openPrice || {};
        const l = locked || {};
        const min = Number.isInteger(l.min) && l.min >= 1 ? l.min : 1;
        const max = Number.isInteger(l.max) && l.max >= min ? l.max : OPEN_PRICE_MAX_DEFAULT;
        return { on: o.on === true && l.on === true, min, max };
      }
      function fail(code, message, detail) {
        return { ok: false, code, message, detail: detail || null };
      }
      var isInt = (n) => Number.isInteger(n);
      var inRange = (v, lim) => isInt(v) && v >= lim.min && v <= lim.max;
      function itemPriceProblem(it) {
        if (!inRange(it.price, PRICE_LIMITS.item)) return `\u5024\u6BB5\u306F${PRICE_LIMITS.item.min}\u301C${PRICE_LIMITS.item.max.toLocaleString("ja-JP")}\u5186\u306E\u6574\u6570\u306B\u3057\u3066\u304F\u3060\u3055\u3044`;
        if (it.eatInPrice != null && it.eatInPrice !== "" && !inRange(it.eatInPrice, PRICE_LIMITS.item)) return `\u5E97\u5185\u306E\u5024\u6BB5\u306F${PRICE_LIMITS.item.min}\u301C${PRICE_LIMITS.item.max.toLocaleString("ja-JP")}\u5186\u306E\u6574\u6570\u306B\u3057\u3066\u304F\u3060\u3055\u3044`;
        return null;
      }
      function optPriceProblem(o) {
        return inRange(o.price, PRICE_LIMITS.opt) ? null : `\u30AA\u30D7\u30B7\u30E7\u30F3\u306E\u8FFD\u52A0\u6599\u91D1\u306F${PRICE_LIMITS.opt.min.toLocaleString("ja-JP")}\u301C${PRICE_LIMITS.opt.max.toLocaleString("ja-JP")}\u5186\u306E\u6574\u6570\u306B\u3057\u3066\u304F\u3060\u3055\u3044`;
      }
      function priceOrder({ lines, mode, items, menu, pricing, rates, openPrice }) {
        if (!MODES.includes(mode)) return fail("bad-request", "\u6301\u3061\u5E30\u308A\u304B\u5E97\u5185\u304B\u304C\u5206\u304B\u308A\u307E\u305B\u3093");
        if (!Array.isArray(lines) || lines.length < 1 || lines.length > LINES_MAX) return fail("bad-request", "\u6CE8\u6587\u306E\u4E2D\u8EAB\u304C\u3042\u308A\u307E\u305B\u3093");
        const rate = rates && rates[mode];
        if (!isInt(rate) || rate < 0 || rate > 100) return fail("no-tax-rate", "\u6D88\u8CBB\u7A0E\u306E\u7387\u304C\u8A2D\u5B9A\u3055\u308C\u3066\u3044\u307E\u305B\u3093");
        const optDefs = new Map((menu && menu.opts || []).map((o) => [o.id, o]));
        const open = openPolicy(pricing, openPrice);
        const out = [];
        for (let i = 0; i < lines.length; i++) {
          const l = lines[i] || {};
          if (!isInt(l.q) || l.q < 1 || l.q > QTY_MAX) return fail("bad-quantity", `\u6570\u306F1\u301C${QTY_MAX}\u306B\u3057\u3066\u304F\u3060\u3055\u3044`, { line: i });
          if (l.open) {
            if (!open.on) return fail("open-not-allowed", "\u91D1\u984D\u3092\u6253\u3061\u8FBC\u3080\u5546\u54C1\u306F\u3001\u3053\u306E\u5E97\u3067\u306F\u4F7F\u3048\u307E\u305B\u3093", { line: i });
            const name = typeof l.name === "string" ? l.name.trim() : "";
            if (!name || name.length > OPEN_NAME_MAX) return fail("bad-request", "\u91D1\u984D\u3092\u6253\u3061\u8FBC\u3080\u5546\u54C1\u306E\u540D\u524D\u304C\u3042\u308A\u307E\u305B\u3093", { line: i });
            if (!isInt(l.price) || l.price < open.min || l.price > open.max) {
              return fail("open-price-out-of-range", `\u91D1\u984D\u306F${open.min.toLocaleString("ja-JP")}\u5186\u301C${open.max.toLocaleString("ja-JP")}\u5186\u306B\u3057\u3066\u304F\u3060\u3055\u3044`, { line: i, min: open.min, max: open.max });
            }
            out.push({ id: null, open: true, name, kind: "open", q: l.q, opts: [], unit: l.price, amount: l.price * l.q, rate });
            continue;
          }
          const id = l.id;
          const it = typeof id === "string" && Object.prototype.hasOwnProperty.call(items || {}, id) ? items[id] : null;
          if (!it) return fail("unknown-item", "\u30E1\u30CB\u30E5\u30FC\u306B\u7121\u3044\u5546\u54C1\u304C\u3042\u308A\u307E\u3059", { line: i, id: typeof id === "string" ? id : null });
          if (it.active === false) return fail("inactive-item", `\u300C${it.name}\u300D\u306F\u8CA9\u58F2\u4F11\u6B62\u4E2D\u3067\u3059`, { line: i, id });
          const ip = itemPriceProblem(it);
          if (ip) return fail("bad-item-price", `\u300C${it.name}\u300D\u306E\u5024\u6BB5\u306E\u8A2D\u5B9A\u304C\u304A\u304B\u3057\u3044\u306E\u3067\u4F1A\u8A08\u3067\u304D\u307E\u305B\u3093\uFF08\u5E97\u9577\u306B\u4F1D\u3048\u3066\u304F\u3060\u3055\u3044\uFF09`, { line: i, id, why: ip });
          const optIds = l.opts == null ? [] : l.opts;
          if (!Array.isArray(optIds) || optIds.length > 10 || new Set(optIds).size !== optIds.length) {
            return fail("unknown-option", "\u30AA\u30D7\u30B7\u30E7\u30F3\u306E\u6307\u5B9A\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093", { line: i, id });
          }
          const allowed = Array.isArray(it.opts) ? it.opts : [];
          const opts = [];
          for (const oid of optIds) {
            const d = typeof oid === "string" ? optDefs.get(oid) : null;
            if (!d || !allowed.includes(oid)) return fail("unknown-option", `\u300C${it.name}\u300D\u306B\u4ED8\u3051\u3089\u308C\u306A\u3044\u30AA\u30D7\u30B7\u30E7\u30F3\u304C\u3042\u308A\u307E\u3059`, { line: i, id, opt: typeof oid === "string" ? oid : null });
            const op = optPriceProblem(d);
            if (op) return fail("bad-item-price", `\u30AA\u30D7\u30B7\u30E7\u30F3\u300C${d.name}\u300D\u306E\u8FFD\u52A0\u6599\u91D1\u306E\u8A2D\u5B9A\u304C\u304A\u304B\u3057\u3044\u306E\u3067\u4F1A\u8A08\u3067\u304D\u307E\u305B\u3093\uFF08\u5E97\u9577\u306B\u4F1D\u3048\u3066\u304F\u3060\u3055\u3044\uFF09`, { line: i, id, opt: d.id, why: op });
            opts.push({ id: d.id, name: d.name, price: d.price });
          }
          const unit = unitPrice(it, opts, mode, pricing);
          if (!isInt(unit) || unit < 0) return fail("bad-item-price", `\u300C${it.name}\u300D\u306E1\u3064\u5206\u306E\u5024\u6BB5\u304C0\u5186\u672A\u6E80\u306B\u306A\u308B\u306E\u3067\u4F1A\u8A08\u3067\u304D\u307E\u305B\u3093\uFF08\u5E97\u9577\u306B\u4F1D\u3048\u3066\u304F\u3060\u3055\u3044\uFF09`, { line: i, id, unit });
          out.push({ id, open: false, name: it.name, kind: it.kind || "both", q: l.q, opts, unit, amount: unit * l.q, rate });
        }
        const total = sumAmount(out);
        if (!isInt(total) || total < 0) return fail("bad-item-price", "\u5408\u8A08\u304C0\u5186\u672A\u6E80\u306B\u306A\u308B\u306E\u3067\u4F1A\u8A08\u3067\u304D\u307E\u305B\u3093", { total });
        return { ok: true, lines: out, total, taxes: taxByRate(out) };
      }
      module.exports = {
        MODES,
        QTY_MAX,
        LINES_MAX,
        OPEN_PRICE_MAX_DEFAULT,
        TENDER_MAX,
        PRICE_LIMITS,
        ITEM_NAME_MAX,
        num,
        eatInPrice,
        unitPrice,
        taxByRate,
        sumAmount,
        changeFor,
        openPolicy,
        priceOrder,
        itemPriceProblem,
        optPriceProblem
      };
    }
  });

  // app/functions/shared/storeInfo.js
  var require_storeInfo = __commonJS({
    "app/functions/shared/storeInfo.js"(exports, module) {
      "use strict";
      init_proc();
      var { TEXT_LIMITS } = require_limits();
      var STORE_BAD_RE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff<>]/;
      var TEL_RE = /^[0-9-]*$/;
      var STORE_URL_RE = /^https:\/\/[^\s<>"'`\\\u0000-\u001f\u007f-\u009f]+$/;
      var STORE_TEXT_FIELDS = { address: "address", hours: "hours", holiday: "holiday", pickupPlace: "pickupPlace", notice: "notice" };
      var STORE_URL_FIELDS = ["termsUrl", "lawUrl", "privacyUrl", "siteUrl", "contactUrl"];
      var STORE_PUBLIC_FIELDS = ["name", "address", "tel", "hours", "holiday", "pickupPlace", "notice", ...STORE_URL_FIELDS];
      function storeTextOk(v, max) {
        return typeof v === "string" && v.length <= max && !STORE_BAD_RE.test(v);
      }
      function storeTelOk(v) {
        return typeof v === "string" && v.length <= TEXT_LIMITS.tel && TEL_RE.test(v);
      }
      function storeUrlOk(v) {
        return typeof v === "string" && v.length <= TEXT_LIMITS.storeUrl && STORE_URL_RE.test(v);
      }
      function storeInfoProblem(d) {
        const x = d && typeof d === "object" ? d : {};
        for (const k of Object.keys(STORE_TEXT_FIELDS)) if (x[k] != null && !storeTextOk(x[k], TEXT_LIMITS[k])) return `${k} \u306E\u6587\u5B57\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\uFF08${TEXT_LIMITS[k]}\u6587\u5B57\u307E\u3067\u30FB\u8A18\u53F7\u306E < > \u3068\u898B\u3048\u306A\u3044\u6587\u5B57\u306F\u4F7F\u3048\u307E\u305B\u3093\uFF09`;
        if (x.tel != null && !storeTelOk(x.tel)) return "\u96FB\u8A71\u306F\u6570\u5B57\u3068\u30CF\u30A4\u30D5\u30F3\u3060\u3051\u306B\u3057\u3066\u304F\u3060\u3055\u3044";
        for (const k of STORE_URL_FIELDS) if (x[k] != null && x[k] !== "" && !storeUrlOk(x[k])) return `${k} \u306F https:// \u3067\u59CB\u307E\u308B ${TEXT_LIMITS.storeUrl}\u6587\u5B57\u307E\u3067\u306E\u4F4F\u6240\u306B\u3057\u3066\u304F\u3060\u3055\u3044`;
        return null;
      }
      function storePublic(store) {
        const s = store && typeof store === "object" ? store : {};
        const out = {};
        if (storeTextOk(s.name, TEXT_LIMITS.storeName) && s.name.trim()) out.name = s.name;
        for (const k of Object.keys(STORE_TEXT_FIELDS)) if (storeTextOk(s[k], TEXT_LIMITS[k]) && s[k].trim()) out[k] = s[k].trim();
        if (storeTelOk(s.tel) && /[0-9]/.test(s.tel)) out.tel = s.tel;
        for (const k of STORE_URL_FIELDS) if (storeUrlOk(s[k])) out[k] = s[k];
        return out;
      }
      module.exports = { STORE_BAD_RE, TEL_RE, STORE_URL_RE, STORE_PUBLIC_FIELDS, STORE_URL_FIELDS, storeInfoProblem, storePublic, storeTextOk, storeTelOk, storeUrlOk };
    }
  });

  // app/functions/shared/limits.js
  var require_limits = __commonJS({
    "app/functions/shared/limits.js"(exports, module) {
      "use strict";
      init_proc();
      var TEXT_LIMITS = {
        storeName: 80,
        // config/store.name
        company: 80,
        // config/store.company
        address: 80,
        // config/store.address
        tel: 20,
        // config/store.tel
        receiptMsg: 80,
        // config/store.receiptMsg（レシートの最後のひとこと）
        receiptHead: 30,
        // config/ui.receipt.head（店名の下のひとこと）
        qrUrl: 200,
        // config/ui.receipt.qrUrl（https:// で始まる）
        // お店のタブ（0026）に出す項目（config/store）
        hours: 40,
        // 営業時間の文
        holiday: 40,
        // 定休日
        pickupPlace: 40,
        // 受け取り場所
        notice: 120,
        // お知らせ
        storeUrl: 200,
        // termsUrl・lawUrl・privacyUrl・siteUrl・contactUrl（https:// で始まる）
        qrLabel: 20,
        // config/ui.receipt.qrLabel
        catName: 40,
        // config/menu.cats[].name（守りの決まりの上限。AIに相談ではもっと短い 12 文字）
        optName: 40,
        // config/menu.opts[].name（同上）
        itemName: 40,
        // items.name（0009 で守りの決まりに入れた数）
        itemDesc: 80,
        // items.desc（予約ページに出す説明）
        cats: 20,
        // 分類の数
        opts: 20
        // オプションの数
      };
      var QR_URL_RE = /^https:\/\/[^\s<>"']+\.[^\s<>"']+$/;
      function clip(s, n) {
        return typeof s === "string" ? s.slice(0, n) : "";
      }
      function clipReceiptHeader(h) {
        const o = { ...h || {} };
        o.storeName = clip(o.storeName, TEXT_LIMITS.storeName);
        o.company = clip(o.company, TEXT_LIMITS.company);
        o.address = clip(o.address, TEXT_LIMITS.address);
        o.tel = clip(o.tel, TEXT_LIMITS.tel);
        o.head = clip(o.head, TEXT_LIMITS.receiptHead);
        o.foot = clip(o.foot, TEXT_LIMITS.receiptMsg);
        o.qrLabel = clip(o.qrLabel, TEXT_LIMITS.qrLabel);
        o.qrUrl = QR_URL_RE.test(String(o.qrUrl || "")) && String(o.qrUrl).length <= TEXT_LIMITS.qrUrl ? o.qrUrl : "";
        return o;
      }
      function checkStoreText(d) {
        const t = (k, n, label) => d[k] != null && (typeof d[k] !== "string" || d[k].length > n) ? `${label}\u306F${n}\u6587\u5B57\u4EE5\u5185\u306B\u3057\u3066\u304F\u3060\u3055\u3044` : null;
        return t("name", TEXT_LIMITS.storeName, "\u5E97\u540D") || t("company", TEXT_LIMITS.company, "\u904B\u55B6\u4F1A\u793E") || t("address", TEXT_LIMITS.address, "\u4F4F\u6240") || t("tel", TEXT_LIMITS.tel, "\u96FB\u8A71") || t("receiptMsg", TEXT_LIMITS.receiptMsg, "\u30EC\u30B7\u30FC\u30C8\u306E\u3072\u3068\u3053\u3068") || (d.dailyJobAfterCloseMin != null && !dailyJobAfterCloseOk(d.dailyJobAfterCloseMin) ? "\u65E5\u5831\u306E\u6642\u523B\u306F\u9589\u5E97\u306E0\u301C240\u5206\u5F8C\uFF0815\u5206\u304D\u3056\u307F\uFF09\u306B\u3057\u3066\u304F\u3060\u3055\u3044" : null) || require_storeInfo().storeInfoProblem(d);
      }
      var RATE_LIMITS = {
        // 返金（refundPayment）：1つの端末（ログインの uid）から 1分に5回まで。超えたら1分止める
        refund: { perDevicePerWindow: 5, windowMs: 60 * 1e3, blockMs: 60 * 1e3 },
        // 「結果を聞く」（checkCardPayment）：同じ依頼に10秒に1回まで
        checkCard: { perReqMs: 10 * 1e3 },
        // 再印刷（reprintJob）：同じ伝票は3回まで。4回目からは店長の暗証番号の印が要る
        reprint: { perJobFree: 3 }
      };
      var PIN_RULES = {
        maxFails: 5,
        // 続けて5回まちがえたら
        lockMs: 15 * 60 * 1e3,
        // 15分止める（店ごと）
        okMs: 10 * 60 * 1e3
        // 合っていたら10分は「確かめ済み」（secret/pinOk-{uid}）
      };
      var REFUND_REASONS = { mistake: "\u4F5C\u308A\u9593\u9055\u3044", customer: "\u304A\u5BA2\u3055\u3093\u306E\u90FD\u5408", double: "\u4E8C\u91CD\u4F1A\u8A08", other: "\u305D\u306E\u4ED6" };
      var REFUND_NOTE_MAX = 100;
      function refundInputProblem({ amount, reason, note } = {}, max) {
        if (!Number.isInteger(amount) || amount < 1) return "\u8FD4\u91D1\u3059\u308B\u984D\u306F1\u5186\u4EE5\u4E0A\u306E\u6574\u6570\u306B\u3057\u3066\u304F\u3060\u3055\u3044";
        if (Number.isInteger(max) && amount > max) return max > 0 ? `\u8FD4\u91D1\u3067\u304D\u308B\u306E\u306F ${max} \u5186\u307E\u3067\u3067\u3059` : "\u3053\u306E\u4F1A\u8A08\u306F\u3082\u3046\u5168\u984D\u8FD4\u91D1\u3057\u3066\u3044\u307E\u3059";
        if (typeof reason !== "string" || !Object.prototype.hasOwnProperty.call(REFUND_REASONS, reason)) return "\u8FD4\u91D1\u306E\u7406\u7531\u3092\u9078\u3093\u3067\u304F\u3060\u3055\u3044";
        if (note != null && note !== "" && (typeof note !== "string" || note.length > REFUND_NOTE_MAX)) return `\u7406\u7531\u306E\u8AAC\u660E\u306F${REFUND_NOTE_MAX}\u6587\u5B57\u307E\u3067\u3067\u3059`;
        if (reason === "other" && (typeof note !== "string" || !note.trim())) return "\u300C\u305D\u306E\u4ED6\u300D\u306E\u6642\u306F\u7406\u7531\u3092\u66F8\u3044\u3066\u304F\u3060\u3055\u3044";
        return null;
      }
      var DAILY_JOB_AFTER_CLOSE = { def: 60, min: 0, max: 240, step: 15 };
      function dailyJobAfterCloseOk(v) {
        const L = DAILY_JOB_AFTER_CLOSE;
        return Number.isInteger(v) && v >= L.min && v <= L.max && v % L.step === 0;
      }
      function dailyJobAfterCloseOf(store) {
        const v = store && store.dailyJobAfterCloseMin;
        return dailyJobAfterCloseOk(v) ? v : DAILY_JOB_AFTER_CLOSE.def;
      }
      module.exports = {
        TEXT_LIMITS,
        QR_URL_RE,
        clip,
        clipReceiptHeader,
        checkStoreText,
        RATE_LIMITS,
        PIN_RULES,
        REFUND_REASONS,
        REFUND_NOTE_MAX,
        refundInputProblem,
        DAILY_JOB_AFTER_CLOSE,
        dailyJobAfterCloseOk,
        dailyJobAfterCloseOf
      };
    }
  });

  // app/functions/shared/aiFields.js
  var require_aiFields = __commonJS({
    "app/functions/shared/aiFields.js"(exports, module) {
      "use strict";
      init_proc();
      var { PRICE_LIMITS } = require_price();
      var { TEXT_LIMITS, QR_URL_RE } = require_limits();
      var tInt = (min, max, unit) => ({ k: "int", min, max, unit: unit || "" });
      var tYen = (min, max) => ({ k: "yen", min, max });
      var ITEM_YEN = () => tYen(PRICE_LIMITS.item.min, PRICE_LIMITS.item.max);
      var OPT_YEN = () => tYen(Math.max(0, PRICE_LIMITS.opt.min), PRICE_LIMITS.opt.max);
      var tEnum = (values) => ({ k: "enum", values });
      var tBool = () => ({ k: "bool" });
      var tText = (max, empty) => ({ k: "text", max, empty: !!empty });
      var tUrl = () => ({ k: "url" });
      var tOrder = () => ({ k: "order" });
      var ACCENTS = ["black", "navy", "green", "red", "brown", "purple"];
      var CAT_COLORS = ["oni", "side", "drink", "etc"];
      var AI_FIELDS = [
        ["\u30EC\u30B8\u306E\u753B\u9762", "ui.reg.cols", "\u5546\u54C1\u30DC\u30BF\u30F3\u306E\u5217\u6570", tInt(3, 6, "\u5217")],
        ["\u30EC\u30B8\u306E\u753B\u9762", "ui.reg.size", "\u5546\u54C1\u30DC\u30BF\u30F3\u306E\u5927\u304D\u3055", tEnum(["s", "m", "l"])],
        ["\u30EC\u30B8\u306E\u753B\u9762", "ui.reg.showPrice", "\u30DC\u30BF\u30F3\u306E\u5024\u6BB5", tBool()],
        ["\u30EC\u30B8\u306E\u753B\u9762", "ui.reg.showPhoto", "\u30DC\u30BF\u30F3\u306E\u5546\u54C1\u5199\u771F", tBool()],
        ["\u30EC\u30B8\u306E\u753B\u9762", "ui.reg.showStock", "\u30DC\u30BF\u30F3\u306E\u6B8B\u308A\u6570", tBool()],
        ["\u30EC\u30B8\u306E\u753B\u9762", "ui.reg.quickCash", "\u300C\u73FE\u91D1\u3074\u3063\u305F\u308A\u300D\u30DC\u30BF\u30F3", tBool()],
        ["\u30EC\u30B8\u306E\u753B\u9762", "ui.reg.accent", "\u4F1A\u8A08\u30DC\u30BF\u30F3\u306E\u8272", tEnum(ACCENTS)],
        ["\u30EC\u30B8\u306E\u753B\u9762", "ui.reg.words.pay", "\u4F1A\u8A08\u30DC\u30BF\u30F3\u306E\u8A00\u8449", tText(8)],
        ["\u30EC\u30B8\u306E\u753B\u9762", "ui.reg.words.takeout", "\u300C\u6301\u3061\u5E30\u308A\u300D\u306E\u8A00\u8449", tText(8)],
        ["\u30EC\u30B8\u306E\u753B\u9762", "ui.reg.words.eatin", "\u300C\u5E97\u5185\u300D\u306E\u8A00\u8449", tText(8)],
        ["\u4F7F\u3046\u6A5F\u80FD", "ui.features.reserve", "\u4E88\u7D04", tBool()],
        ["\u4F7F\u3046\u6A5F\u80FD", "ui.features.delivery", "\u30C7\u30EA\u30D0\u30EA\u30FC", tBool()],
        // 「作り置きの在庫」「店内飲食」は AI の一覧から外した（0016 ai-test C45・C46：売り方の切替・税率の選び方に関わるため。管理画面で店長が手で変える）
        ["\u30EC\u30B7\u30FC\u30C8", "ui.receipt.head", "\u5E97\u540D\u306E\u4E0B\u306E\u3072\u3068\u3053\u3068", tText(TEXT_LIMITS.receiptHead, true)],
        ["\u30EC\u30B7\u30FC\u30C8", "store.receiptMsg", "\u6700\u5F8C\u306E\u3072\u3068\u3053\u3068", tText(TEXT_LIMITS.receiptMsg, true)],
        ["\u30EC\u30B7\u30FC\u30C8", "ui.receipt.qrUrl", "QR\u30B3\u30FC\u30C9\u306E\u30A2\u30C9\u30EC\u30B9", tUrl()],
        ["\u30EC\u30B7\u30FC\u30C8", "ui.receipt.qrLabel", "QR\u30B3\u30FC\u30C9\u306E\u8AAC\u660E", tText(TEXT_LIMITS.qrLabel, true)],
        ["\u4E88\u7D04\u30DA\u30FC\u30B8", "ui.resv.notice", "\u4E88\u7D04\u30DA\u30FC\u30B8\u306E\u304A\u77E5\u3089\u305B", tText(60, true)],
        // 「予約の締め切り」は 0017 で分（受け取りの何分前）で持つ形に変えたので、AI の一覧から外した（管理画面の「予約」で店長が選ぶ）
        ["\u4E88\u7D04\u30DA\u30FC\u30B8", "reserve.days", "\u4F55\u65E5\u5148\u307E\u3067\u4E88\u7D04\u3067\u304D\u308B\u304B", tInt(1, 14, "\u65E5")],
        ["\u30E1\u30CB\u30E5\u30FC", "menu.catOrder", "\u5206\u985E\u306E\u4E26\u3073", tOrder()]
      ];
      var AI_FIXED = [
        "\u6D88\u8CBB\u7A0E\u306E\u7387\u3068\u8A08\u7B97",
        "\u30A4\u30F3\u30DC\u30A4\u30B9\u306E\u767B\u9332\u756A\u53F7",
        "\u6C7A\u6E08\uFF08Square\uFF09\u3068\u652F\u6255\u3044\u65B9\u6CD5",
        "\u8AB0\u304C\u4F55\u3092\u3067\u304D\u308B\u304B\uFF08\u6A29\u9650\uFF09",
        "\u58F2\u4E0A\u30FB\u30EC\u30B8\u7DE0\u3081\u306E\u8A18\u9332\u306E\u4FEE\u6B63\u3084\u524A\u9664",
        "\u30AD\u30C3\u30C1\u30F3\u3078\u306E\u6CE8\u6587\u306E\u6D41\u308C",
        "\u753B\u9762\u306E\u4F5C\u308A\u305D\u306E\u3082\u306E\uFF08\u65B0\u3057\u3044\u6A5F\u80FD\uFF09"
      ];
      var MAX_CHANGES = 12;
      var MAX_INPUT = 24;
      function clone(o) {
        return o == null ? o : JSON.parse(JSON.stringify(o));
      }
      var BAD_CHARS_RE = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff9-\ufffb]/;
      function badCharsProblem(v) {
        if (/[<>]/.test(v)) return "\u300C<\u300D\u300C>\u300D\u306F\u4F7F\u3048\u307E\u305B\u3093";
        if (BAD_CHARS_RE.test(v)) return "\u4F7F\u3048\u306A\u3044\u6587\u5B57\uFF08\u898B\u3048\u306A\u3044\u6587\u5B57\u30FB\u5236\u5FA1\u6587\u5B57\u30FB\u5411\u304D\u3092\u5909\u3048\u308B\u6587\u5B57\uFF09\u304C\u5165\u3063\u3066\u3044\u307E\u3059";
        return null;
      }
      function normName(s) {
        let x = String(s == null ? "" : s);
        try {
          x = x.normalize("NFKC");
        } catch (e) {
        }
        return x.replace(new RegExp(BAD_CHARS_RE.source, "g"), "").toLowerCase().replace(/[\s・\-ー－]/g, "");
      }
      function js(o) {
        return JSON.stringify(o == null ? null : o);
      }
      function makeView({ ui, store, reserve: reserve2, menu, items }) {
        const m = menu || {};
        return {
          ui: clone(ui) || {},
          store: clone(store) || {},
          reserve: clone(reserve2) || {},
          cats: clone(m.cats) || [],
          opts: clone(m.opts) || [],
          items: clone(items) || {}
        };
      }
      function fieldOf(path, V) {
        const f = AI_FIELDS.find((x) => x[1] === path);
        if (f) return { group: f[0], label: f[2], t: f[3] };
        const p = String(path).split(".");
        if (p.length !== 3) return null;
        if (p[0] === "cat") {
          const c = V.cats.find((x) => x.id === p[1]);
          if (!c) return null;
          if (p[2] === "name") return { group: "\u30E1\u30CB\u30E5\u30FC", label: "\u5206\u985E\u300C" + c.name + "\u300D\u306E\u540D\u524D", t: tText(12) };
          if (p[2] === "color") return { group: "\u30E1\u30CB\u30E5\u30FC", label: "\u5206\u985E\u300C" + c.name + "\u300D\u306E\u8272", t: tEnum(CAT_COLORS) };
        }
        if (p[0] === "item") {
          if (!Object.prototype.hasOwnProperty.call(V.items, p[1])) return null;
          const nm = "\u300C" + V.items[p[1]].name + "\u300D";
          if (p[2] === "name") return { group: "\u30E1\u30CB\u30E5\u30FC", label: nm + "\u306E\u540D\u524D", t: tText(20) };
          if (p[2] === "price") return { group: "\u30E1\u30CB\u30E5\u30FC", label: nm + "\u306E\u5024\u6BB5", t: ITEM_YEN() };
          if (p[2] === "active") return { group: "\u30E1\u30CB\u30E5\u30FC", label: nm + "\u306E\u8CA9\u58F2", t: tBool() };
          if (p[2] === "cat") return { group: "\u30E1\u30CB\u30E5\u30FC", label: nm + "\u306E\u5206\u985E", t: tEnum(V.cats.map((x) => x.id)) };
        }
        if (p[0] === "opt") {
          const q = V.opts.find((x) => x.id === p[1]);
          if (!q) return null;
          if (p[2] === "name") return { group: "\u30E1\u30CB\u30E5\u30FC", label: "\u30AA\u30D7\u30B7\u30E7\u30F3\u300C" + q.name + "\u300D\u306E\u540D\u524D", t: tText(12) };
          if (p[2] === "price") return { group: "\u30E1\u30CB\u30E5\u30FC", label: "\u30AA\u30D7\u30B7\u30E7\u30F3\u300C" + q.name + "\u300D\u306E\u5024\u6BB5", t: OPT_YEN() };
        }
        return null;
      }
      function checkValue(t, v, V) {
        switch (t.k) {
          case "int":
            return Number.isInteger(v) && v >= t.min && v <= t.max ? null : t.min + "\u301C" + t.max + t.unit + "\u306E\u6574\u6570\u306B\u3057\u3066\u304F\u3060\u3055\u3044";
          case "yen":
            return Number.isInteger(v) && v >= t.min && v <= t.max ? null : "\xA5" + t.min + "\u301C\xA5" + t.max + "\u306E\u6574\u6570\u306B\u3057\u3066\u304F\u3060\u3055\u3044";
          case "enum":
            return t.values.indexOf(v) >= 0 ? null : "\u9078\u3079\u306A\u3044\u5024\u3067\u3059";
          case "bool":
            return typeof v === "boolean" ? null : "\u30AA\u30F3\u304B\u30AA\u30D5\u306B\u3057\u3066\u304F\u3060\u3055\u3044";
          case "text":
            if (typeof v !== "string") return "\u6587\u5B57\u306B\u3057\u3066\u304F\u3060\u3055\u3044";
            if (!v && !t.empty) return "\u7A7A\u306B\u306F\u3067\u304D\u307E\u305B\u3093";
            if (v.length > t.max) return t.max + "\u6587\u5B57\u4EE5\u5185\u306B\u3057\u3066\u304F\u3060\u3055\u3044";
            return badCharsProblem(v);
          case "url":
            if (v === "") return null;
            return typeof v === "string" && v.length <= TEXT_LIMITS.qrUrl && QR_URL_RE.test(v) ? null : "https:// \u3067\u59CB\u307E\u308B\u30A2\u30C9\u30EC\u30B9\u306B\u3057\u3066\u304F\u3060\u3055\u3044";
          case "order": {
            if (!Array.isArray(v)) return "\u5206\u985E\u306E\u4E26\u3073\u306B\u3057\u3066\u304F\u3060\u3055\u3044";
            const ids = V.cats.map((c) => c.id);
            if (v.length !== ids.length || ids.some((id) => v.indexOf(id) < 0)) return "\u5168\u90E8\u306E\u5206\u985E\u30921\u56DE\u305A\u3064\u4E26\u3079\u3066\u304F\u3060\u3055\u3044";
            return null;
          }
          default:
            return "\u3053\u306E\u5F62\u306E\u8A2D\u5B9A\u306F\u5909\u3048\u3089\u308C\u307E\u305B\u3093";
        }
      }
      function coerce(t, v) {
        if ((t.k === "int" || t.k === "yen") && typeof v === "string") {
          const s = v.replace(/[¥￥,，円\s]/g, "").replace(/^＋|^\+/, "").replace(/^[−ー－]/, "-");
          if (/^-?\d+$/.test(s)) return Number(s);
        }
        if (t.k === "bool" && typeof v === "string") {
          if (v === "true") return true;
          if (v === "false") return false;
        }
        if ((t.k === "text" || t.k === "url") && typeof v === "string") return v.trim();
        if (t.k === "text" && v == null) return "";
        return v;
      }
      function getVal(V, path) {
        const p = path.split(".");
        if (p[0] === "ui") {
          let o = V.ui;
          for (let i = 1; i < p.length; i++) {
            if (o == null) return void 0;
            o = o[p[i]];
          }
          return o;
        }
        if (p[0] === "store") return V.store[p[1]];
        if (p[0] === "reserve") return V.reserve[p[1]];
        if (path === "menu.catOrder") return V.cats.map((c) => c.id);
        if (p[0] === "cat") {
          const c = V.cats.find((x) => x.id === p[1]);
          return c ? c[p[2]] : void 0;
        }
        if (p[0] === "opt") {
          const q = V.opts.find((x) => x.id === p[1]);
          return q ? q[p[2]] : void 0;
        }
        if (p[0] === "item") {
          const it = V.items[p[1]];
          if (!it) return void 0;
          return p[2] === "active" ? it.active !== false : it[p[2]];
        }
        return void 0;
      }
      function setVal(V, path, v) {
        const p = path.split(".");
        if (p[0] === "ui") {
          let o = V.ui;
          for (let i = 1; i < p.length - 1; i++) {
            if (o[p[i]] == null) o[p[i]] = {};
            o = o[p[i]];
          }
          o[p[p.length - 1]] = v;
          return;
        }
        if (p[0] === "store") {
          V.store[p[1]] = v;
          return;
        }
        if (p[0] === "reserve") {
          V.reserve[p[1]] = v;
          return;
        }
        if (path === "menu.catOrder") {
          V.cats = v.map((id) => V.cats.find((c) => c.id === id)).filter(Boolean);
          return;
        }
        if (p[0] === "cat") {
          const c = V.cats.find((x) => x.id === p[1]);
          if (c) c[p[2]] = v;
          return;
        }
        if (p[0] === "opt") {
          const q = V.opts.find((x) => x.id === p[1]);
          if (q) q[p[2]] = v;
          return;
        }
        if (p[0] === "item") {
          const it = V.items[p[1]];
          if (!it) return;
          it[p[2]] = v;
          if (p[2] === "name") it.ab = String(v).charAt(0);
        }
      }
      function kindFor(V, cat) {
        const c = V.cats.find((x) => x.id === cat);
        return c && c.color === "drink" ? "shelf" : "both";
      }
      function applyOne(V, ch) {
        if (ch.op === "set") setVal(V, ch.path, clone(ch.value));
        else if (ch.op === "addItem") {
          const list = Object.keys(V.items).map((k) => V.items[k]).filter((x) => x.cat === ch.cat);
          const mx = list.reduce((m, x) => Math.max(m, x.order || 0), 0), sib = list[0];
          V.items[ch.id] = {
            name: ch.name,
            ab: ch.name.charAt(0),
            cat: ch.cat,
            price: ch.price,
            kind: kindFor(V, ch.cat),
            opts: sib && sib.opts ? sib.opts.slice() : [],
            active: true,
            prep: 0,
            alert: 0,
            order: mx + 10,
            addedBy: "ai"
          };
        } else if (ch.op === "addOpt") {
          V.opts.push({ id: ch.id, name: ch.name, price: ch.price });
          Object.keys(V.items).forEach((k) => {
            const x = V.items[k];
            if (x.cat === ch.cat) x.opts = (x.opts || []).concat([ch.id]);
          });
        }
      }
      function validateChanges(raw, V0, newId) {
        const ok2 = [], bad = [], V = clone(V0);
        const makeId = newId || ((k) => k + Math.random().toString(36).slice(2, 10));
        const list = (Array.isArray(raw) ? raw : []).filter((c) => c && typeof c === "object").slice(0, MAX_INPUT);
        const last = {};
        list.forEach((c, i) => {
          if ((c.op || "set") === "set" && c.path) last[c.path] = i;
        });
        list.forEach((c, i) => {
          const op = c.op || (c.path ? "set" : "");
          const why = String(c.why || "").slice(0, 120);
          if (op === "set") {
            const path = String(c.path || "");
            if (last[path] !== i) return;
            const f = fieldOf(path, V);
            if (!f) {
              bad.push({ path, text: "\u8A2D\u5B9A\u306B\u306A\u3044\u5909\u66F4", reason: "AI\u3067\u306F\u5909\u3048\u3089\u308C\u306A\u3044\u6240\u3067\u3059" });
              return;
            }
            const v = coerce(f.t, c.value);
            let er = checkValue(f.t, v, V);
            if (!er && /^item\..+\.name$/.test(path) && Object.keys(V.items).some((k) => "item." + k + ".name" !== path && normName(V.items[k].name) === normName(v))) er = "\u540C\u3058\u540D\u524D\u306E\u5546\u54C1\u304C\u3082\u3046\u3042\u308A\u307E\u3059";
            if (!er && /^opt\..+\.name$/.test(path) && V.opts.some((o) => "opt." + o.id + ".name" !== path && normName(o.name) === normName(v))) er = "\u540C\u3058\u540D\u524D\u306E\u30AA\u30D7\u30B7\u30E7\u30F3\u304C\u3082\u3046\u3042\u308A\u307E\u3059";
            if (!er && /^cat\..+\.name$/.test(path) && V.cats.some((c2) => "cat." + c2.id + ".name" !== path && normName(c2.name) === normName(v))) er = "\u540C\u3058\u540D\u524D\u306E\u5206\u985E\u304C\u3082\u3046\u3042\u308A\u307E\u3059";
            if (er) {
              bad.push({ path, text: f.label, reason: er });
              return;
            }
            if (js(getVal(V0, path)) === js(v)) return;
            setVal(V, path, v);
            ok2.push({ op: "set", path, value: v, label: f.label, group: f.group, why });
          } else if (op === "addItem" || op === "addOpt") {
            const name = typeof c.name === "string" ? c.name.trim() : "";
            const price = coerce({ k: "yen" }, c.price);
            const cat = c.cat || (V.cats[0] || {}).id;
            const ci = V.cats.find((x) => x.id === cat);
            const lim = op === "addItem" ? 20 : 12;
            let er = !name ? "\u540D\u524D\u304C\u3042\u308A\u307E\u305B\u3093" : name.length > lim ? "\u540D\u524D\u306F" + lim + "\u6587\u5B57\u4EE5\u5185\u306B\u3057\u3066\u304F\u3060\u3055\u3044" : badCharsProblem(name);
            if (!er && price == null) er = "\u5024\u6BB5\u304C\u3042\u308A\u307E\u305B\u3093";
            if (!er) er = op === "addItem" ? checkValue(ITEM_YEN(), price) : checkValue(OPT_YEN(), price);
            if (!er && !ci) er = "\u5206\u985E\u304C\u5206\u304B\u308A\u307E\u305B\u3093";
            if (!er && op === "addItem" && Object.keys(V.items).some((k) => normName(V.items[k].name) === normName(name))) er = "\u540C\u3058\u540D\u524D\u306E\u5546\u54C1\u304C\u3082\u3046\u3042\u308A\u307E\u3059";
            if (!er && op === "addOpt" && V.opts.some((o) => normName(o.name) === normName(name))) er = "\u540C\u3058\u540D\u524D\u306E\u30AA\u30D7\u30B7\u30E7\u30F3\u304C\u3082\u3046\u3042\u308A\u307E\u3059";
            if (er) {
              bad.push({ text: (op === "addItem" ? "\u5546\u54C1\u3092\u8FFD\u52A0" : "\u30AA\u30D7\u30B7\u30E7\u30F3\u3092\u8FFD\u52A0") + (name ? "\u300C" + name + "\u300D" : ""), reason: er });
              return;
            }
            const ch = { op, id: makeId(op === "addItem" ? "i" : "o"), name, price, cat, label: op === "addItem" ? "\u5546\u54C1\u3092\u8FFD\u52A0" : "\u30AA\u30D7\u30B7\u30E7\u30F3\u3092\u8FFD\u52A0", group: "\u30E1\u30CB\u30E5\u30FC", why };
            applyOne(V, ch);
            ok2.push(ch);
          } else {
            bad.push({ text: String(op || "\u4E0D\u660E\u306A\u6848").slice(0, 40), reason: "\u3053\u306E\u5F62\u306E\u5909\u66F4\u306F\u3067\u304D\u307E\u305B\u3093" });
          }
        });
        let okList = ok2;
        if (okList.length > MAX_CHANGES) {
          okList = ok2.slice(0, MAX_CHANGES);
          bad.push({ text: "\u6B8B\u308A\u306E\u6848", reason: "1\u56DE\u306B" + MAX_CHANGES + "\u4EF6\u307E\u3067\u3067\u3059" });
        }
        return { ok: okList, bad };
      }
      function applyAll(V, changes) {
        const W = clone(V);
        changes.forEach((c) => applyOne(W, c));
        return W;
      }
      var RISK_CHEAP_YEN = 1;
      function riskWarnings(V, changes) {
        const items = V && V.items || {};
        const ids = Object.keys(items);
        const total = ids.length;
        const out = [];
        const sets = (changes || []).filter((c) => c && c.op === "set" && typeof c.path === "string");
        const itemSet = (field) => {
          const m = /* @__PURE__ */ new Map();
          for (const c of sets) {
            const p = c.path.split(".");
            if (p.length === 3 && p[0] === "item" && p[2] === field && Object.prototype.hasOwnProperty.call(items, p[1])) m.set(p[1], c.value);
          }
          return m;
        };
        const many = (n) => total > 0 && n * 2 > total;
        const cheap = [...itemSet("price")].filter(([id, v]) => Number.isInteger(v) && v <= RISK_CHEAP_YEN && !(Number.isInteger(items[id].price) && items[id].price <= RISK_CHEAP_YEN)).length;
        if (many(cheap)) out.push({ kind: "cheap", count: cheap, total });
        const off = [...itemSet("active")].filter(([id, v]) => v === false && items[id].active !== false).length;
        if (many(off)) out.push({ kind: "soldout", count: off, total });
        for (const c of sets) {
          const f = fieldOf(c.path, V);
          if (!f || f.t.k !== "url" || typeof c.value !== "string" || !/^https:\/\//i.test(c.value)) continue;
          const now2 = getVal(V, c.path);
          if (String(now2 || "").trim() !== c.value.trim()) out.push({ kind: "newUrl", url: c.value });
        }
        return out;
      }
      function riskText(w) {
        const lines = [];
        for (const x of w || []) {
          if (x.kind === "cheap") lines.push(`${x.total}\u54C1\u306E\u3046\u3061 ${x.count}\u54C1\u3092 1\u5186\u4EE5\u4E0B\u306B\u3057\u307E\u3059`);
          else if (x.kind === "soldout") lines.push(`${x.total}\u54C1\u306E\u3046\u3061 ${x.count}\u54C1\u3092\u54C1\u5207\u308C\u306B\u3057\u307E\u3059`);
          else if (x.kind === "newUrl") lines.push(`QR\u30B3\u30FC\u30C9\u3092\u3001\u4ECA\u307E\u3067\u3068\u9055\u3046\u30A2\u30C9\u30EC\u30B9\uFF08${x.url}\uFF09\u306B\u3057\u307E\u3059\u3002\u304A\u5E97\u306E\u30A2\u30C9\u30EC\u30B9\u304B\u78BA\u304B\u3081\u3066\u304F\u3060\u3055\u3044`);
        }
        return lines;
      }
      var AI_NAME_LIMITS = { cat: 12, opt: 12, item: 20 };
      if (AI_NAME_LIMITS.cat > TEXT_LIMITS.catName || AI_NAME_LIMITS.opt > TEXT_LIMITS.optName || AI_NAME_LIMITS.item > TEXT_LIMITS.itemName) {
        throw new Error("AI\u306B\u76F8\u8AC7\u306E\u540D\u524D\u306E\u9577\u3055\u304C\u3001\u5B88\u308A\u306E\u6C7A\u307E\u308A\u306E\u4E0A\u9650\uFF08limits.js\uFF09\u3088\u308A\u9577\u3044");
      }
      module.exports = {
        AI_FIELDS,
        AI_FIXED,
        ACCENTS,
        CAT_COLORS,
        MAX_CHANGES,
        AI_NAME_LIMITS,
        BAD_CHARS_RE,
        badCharsProblem,
        normName,
        makeView,
        fieldOf,
        checkValue,
        coerce,
        getVal,
        setVal,
        validateChanges,
        applyAll,
        riskWarnings,
        riskText,
        RISK_CHEAP_YEN
      };
    }
  });

  // app/functions/shared/printer.js
  var require_printer = __commonJS({
    "app/functions/shared/printer.js"(exports, module) {
      "use strict";
      init_proc();
      var { jstParts } = require_businessDay();
      var PRINTER_STATE = { OK: "ok", PAPER: "paper", JAM: "jam", COVER: "cover", ERROR: "error" };
      var PRINTER_TIMING = {
        pollSec: 5,
        // プリンターに設定する問い合わせの間隔（mC-Print3 の初期値も5秒。公式 Client Settings）
        offlineMs: 30 * 1e3,
        // これだけ問い合わせが来なければ「つながっていない」（指示書の例。公式のおすすめは 2×間隔＋5秒＝15秒）
        beatMs: 15 * 1e3,
        // 「最後に問い合わせが来た時刻」を書き残す間隔（毎回は書かない。料金のため）
        nightOfflineMs: 25 * 60 * 1e3,
        // 営業時間の外（開店1時間前より前・閉店1時間後より後）は「つながっていない」の判断をゆるくする
        nightBeatMs: 10 * 60 * 1e3,
        // 営業時間の外は、書き残す間隔を10分にする（夜中も電源が入ったままの時の料金のため）
        stopFallbackMs: 60 * 1e3,
        // 案B：キッチンのプリンターがこれ以上止まったら、キッチン伝票をレジのプリンターに回す
        confirmGraceMs: 10 * 1e3,
        // 受け取ってから、これより後に「できた」無しで次の問い合わせが来たら「出た」とみなす
        maxAttempts: 3
        // 同じ伝票を自動で出し直すのは3回まで（それ以上は「印刷できなかった」）
      };
      function parseStatusCode(raw) {
        let s = raw == null ? "" : String(raw);
        try {
          s = decodeURIComponent(s.replace(/\+/g, " "));
        } catch (e) {
        }
        s = s.trim().slice(0, 120);
        const m = /^(\d{3,4})\b\s*(.*)$/.exec(s);
        if (!m) return { code: null, text: s };
        return { code: Number(m[1]), text: m[2].slice(0, 80) };
      }
      function stateOfCode(code) {
        if (!Number.isInteger(code)) return PRINTER_STATE.ERROR;
        if (code >= 200 && code < 300) return PRINTER_STATE.OK;
        if (code === 410) return PRINTER_STATE.PAPER;
        if (code === 411) return PRINTER_STATE.JAM;
        if (code === 420) return PRINTER_STATE.COVER;
        return PRINTER_STATE.ERROR;
      }
      var isOkCode = (code) => Number.isInteger(code) && code >= 200 && code < 300;
      function hm(s, def) {
        const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ""));
        return m ? Number(m[1]) * 60 + Number(m[2]) : def;
      }
      function isOffHours(now2, hours) {
        const p = jstParts(now2);
        const t = p.hour * 60 + p.minute;
        const open = hm(hours && hours.open, 10 * 60) - 60;
        const close = hm(hours && hours.close, 19 * 60) + 60;
        if (open <= close) return t < open || t >= close;
        return t < open && t >= close;
      }
      function printerTiming(now2, hours) {
        return isOffHours(now2, hours) ? { beatMs: PRINTER_TIMING.nightBeatMs, offlineMs: PRINTER_TIMING.nightOfflineMs, offHours: true } : { beatMs: PRINTER_TIMING.beatMs, offlineMs: PRINTER_TIMING.offlineMs, offHours: false };
      }
      var PRINT_DEFAULTS = { autoReceipt: true, numberTag: true, kitchenFallback: "none", staleMin: 30 };
      var KITCHEN_FALLBACK = ["none", "register"];
      function printSettings(raw) {
        const r = raw && typeof raw === "object" ? raw : {};
        const staleMin = Number.isInteger(r.staleMin) && r.staleMin >= 5 && r.staleMin <= 24 * 60 ? r.staleMin : PRINT_DEFAULTS.staleMin;
        return {
          autoReceipt: typeof r.autoReceipt === "boolean" ? r.autoReceipt : PRINT_DEFAULTS.autoReceipt,
          numberTag: typeof r.numberTag === "boolean" ? r.numberTag : PRINT_DEFAULTS.numberTag,
          kitchenFallback: KITCHEN_FALLBACK.includes(r.kitchenFallback) ? r.kitchenFallback : PRINT_DEFAULTS.kitchenFallback,
          staleMin
        };
      }
      var PRINTER_ROLES = { KITCHEN: "kitchen", REGISTER: "register" };
      var JOB_KINDS = { KITCHEN: "kitchenTicket", RECEIPT: "receipt", TAG: "numberTag", NOTICE: "resumeNotice" };
      var JOB_STATE = { WAIT: "wait", HELD: "held", DONE: "done", FAILED: "failed", EXPIRED: "expired" };
      function normalizeMac(v) {
        if (typeof v !== "string") return null;
        const hex = v.trim().toLowerCase().replace(/[:\-.\s]/g, "");
        if (!/^[0-9a-f]{12}$/.test(hex)) return null;
        return hex.match(/../g).join(":");
      }
      function maskMac(mac) {
        const m = normalizeMac(mac);
        return m ? "\u2026" + m.slice(-5) : "";
      }
      var STATE_WORDS = {
        paper: "\u7D19\u304C\u3042\u308A\u307E\u305B\u3093",
        cover: "\u3075\u305F\u304C\u958B\u3044\u3066\u3044\u307E\u3059",
        jam: "\u7D19\u304C\u8A70\u307E\u3063\u3066\u3044\u307E\u3059"
      };
      function printerLabel(p) {
        const n = p && typeof p.name === "string" && p.name.trim() ? p.name.trim() : p && p.role === PRINTER_ROLES.KITCHEN ? "\u30AD\u30C3\u30C1\u30F3" : "\u30EC\u30B8";
        return /プリンター$/.test(n) ? n : n + "\u306E\u30D7\u30EA\u30F3\u30BF\u30FC";
      }
      function printerBannerMessages(printers) {
        const out = [];
        const list = (Array.isArray(printers) ? printers : []).filter((p) => p && p.active !== false);
        list.sort((a, b) => (a.role === PRINTER_ROLES.KITCHEN ? 0 : 1) - (b.role === PRINTER_ROLES.KITCHEN ? 0 : 1) || String(a.name || "").localeCompare(String(b.name || "")));
        for (const p of list) {
          const label = printerLabel(p);
          const pending = Number.isInteger(p.pending) && p.pending > 0 ? `\uFF08\u5370\u5237\u5F85\u3061 ${p.pending}\u679A\u3002\u76F4\u3059\u3068\u7D9A\u304D\u304B\u3089\u51FA\u307E\u3059\uFF09` : "";
          let stop = null;
          if (p.offline) stop = "\u3064\u306A\u304C\u3063\u3066\u3044\u307E\u305B\u3093\uFF08\u96FB\u6E90\u3068\u30CD\u30C3\u30C8\u3092\u78BA\u304B\u3081\u3066\u304F\u3060\u3055\u3044\uFF09";
          else if (STATE_WORDS[p.state]) stop = STATE_WORDS[p.state];
          else if (p.state === PRINTER_STATE.ERROR) stop = "\u30A8\u30E9\u30FC\u304C\u51FA\u3066\u3044\u307E\u3059\uFF08\u30D7\u30EA\u30F3\u30BF\u30FC\u306E\u30E9\u30F3\u30D7\u3068\u753B\u9762\u3092\u78BA\u304B\u3081\u3066\u304F\u3060\u3055\u3044\uFF09";
          if (stop) out.push({ printerId: p.id || null, level: "stop", text: `${label}\uFF1A${stop}${pending}` });
          if (p.moved) out.push({ printerId: p.id || null, level: "notice", text: `${label}\u304C\u6B62\u307E\u3063\u3066\u3044\u308B\u306E\u3067\u3001\u30AD\u30C3\u30C1\u30F3\u4F1D\u7968\u3092\u30EC\u30B8\u306E\u30D7\u30EA\u30F3\u30BF\u30FC\u3067\u51FA\u3057\u3066\u3044\u307E\u3059` });
          if (Number.isInteger(p.failed) && p.failed > 0) out.push({ printerId: p.id || null, level: "stop", text: `${label}\uFF1A\u5370\u5237\u3067\u304D\u306A\u304B\u3063\u305F\u4F1D\u7968\u304C ${p.failed}\u679A\u3042\u308A\u307E\u3059\uFF08\u6700\u8FD1\u306E\u4F1A\u8A08\u304B\u3089\u518D\u5370\u5237\u3057\u3066\u304F\u3060\u3055\u3044\uFF09` });
          if (!stop && p.paperLow) out.push({ printerId: p.id || null, level: "notice", text: `${label}\uFF1A\u7D19\u304C\u5C11\u306A\u304F\u306A\u3063\u3066\u3044\u307E\u3059` });
        }
        return out.sort((a, b) => (a.level === "stop" ? 0 : 1) - (b.level === "stop" ? 0 : 1));
      }
      module.exports = {
        PRINTER_STATE,
        PRINTER_TIMING,
        PRINT_DEFAULTS,
        KITCHEN_FALLBACK,
        PRINTER_ROLES,
        JOB_KINDS,
        JOB_STATE,
        parseStatusCode,
        stateOfCode,
        isOkCode,
        isOffHours,
        printerTiming,
        printSettings,
        normalizeMac,
        maskMac,
        printerLabel,
        printerBannerMessages
      };
    }
  });

  // app/functions/shared/defaults.js
  var require_defaults = __commonJS({
    "app/functions/shared/defaults.js"(exports, module) {
      "use strict";
      init_proc();
      var { PRINT_DEFAULTS } = require_printer();
      var DELIVERY_CHANNELS = ["uber", "demaekan", "rocket"];
      var CONFIG_DEFAULTS = {
        menu: { cats: [], opts: [], draft: false },
        // openPrice：金額を打ち込む商品（試作の「自由入力」）を店長が「使う／使わない」（本番で足した項目。指示書0005）
        //   下限・上限は Ark Tech だけが変えられる locked/openPrice で決める（0013 H1）。初期値は「使わない」
        pricing: { rule: "same", round: "1", openPrice: { on: false } },
        schedule: { auto: true, windows: [] },
        // 登録番号（invoice）は Ark Tech だけが変えられる場所（locked/invoice）へ移したので、ここには置かない
        // dayCutoff：営業日の切り替え時刻（本番で足した項目。8章）
        store: {
          name: "",
          company: "",
          address: "",
          tel: "",
          receiptMsg: "",
          open: "10:00",
          close: "19:00",
          floatR1: 3e4,
          floatR2: 3e4,
          thYellow: 2,
          thRed: 4,
          dayCutoff: "04:00"
        },
        devices: { ipads: [], printers: [], terminals: [] },
        // 予約（0017 でお客さんのアプリにした）：試作の項目に、枠の長さ 5分・締め切り 30分前（分で持つ）・支払いはアプリで事前（app）を入れ、
        //   時間帯ごとの1枠の数 bands・5分ごとの件数の上限 per5（0＝なし）・「今すぐ」asap・待ち時間の目安の式の数・来なかった予約の返金 noShowRefund を足した。
        //   使う時は shared/reserve.js の reserveConfig で整える（古い '1h'・'2h' の締め切りも読む）
        //   tabs：受け取り時間の時間帯のタブ（0020。はじまりの時刻だけ。おわりは次のタブ・最後は閉店）
        reserve: {
          on: false,
          slot: 5,
          cap: 20,
          peakCap: 10,
          cutoff: 30,
          days: 7,
          lead: 15,
          pay: "app",
          bands: [],
          per5: 0,
          asap: true,
          prepBaseMin: 3,
          prepSecPerItem: 45,
          noShowRefund: false,
          tabs: [{ name: "\u671D", from: "7:00" }, { name: "\u663C", from: "10:00" }, { name: "\u5348\u5F8C", from: "14:00" }, { name: "\u5915\u65B9", from: "17:00" }]
        },
        delivery: {
          pausedUntil: "",
          busyAdd: 0,
          off: [],
          ch: Object.fromEntries(DELIVERY_CHANNELS.map((c) => [c, { on: false, prep: 15, markup: 0, fee: "" }]))
        },
        ui: {
          reg: {
            cols: 4,
            size: "m",
            showPrice: true,
            showPhoto: false,
            showStock: true,
            quickCash: true,
            accent: "black",
            words: { pay: "\u4F1A\u8A08\u3078", takeout: "\u6301\u3061\u5E30\u308A", eatin: "\u5E97\u5185" }
          },
          features: { reserve: true, delivery: true, stock: true, eatIn: true },
          receipt: { head: "", qrUrl: "", qrLabel: "" },
          resv: { notice: "" }
        },
        // レジで「誰が押したか」を選ぶための名前の一覧（暗証番号はここに置かない）
        staff: { names: [] },
        // 印刷の設定（本番で足した。0007）：レシートを自動で出す・番号札・キッチンのプリンターが止まった時（案A／案B）・古い伝票を出さない時間
        print: { ...PRINT_DEFAULTS }
      };
      var LOCKED_DEFAULTS = {
        tax: { rates: { takeout: 8, eatin: 10, reserve: 8, delivery: 8 }, calc: "inclusive-per-receipt-by-rate", rounding: "floor" },
        invoice: { number: "" },
        payment: { provider: "square", methods: ["cash", "card", "ic", "qr"] },
        // 金額を打ち込む商品（H1。0013）：Ark Tech が「使ってよい店か」と下限・上限を決める。店長は config/pricing.openPrice.on で「使う／使わない」だけ
        //   両方が on の時だけ使える。初期値は使わない
        openPrice: { on: false, min: 1, max: 99999 },
        // レジ締め（0013）：差額がこの額を超えたら alert（操作の記録に印）。初期値 1,000円
        close: { alertYen: 1e3 },
        // AI経理への書き出し先（0013）：店の Google ドライブのスプレッドシートの ID・シート名・事業名（AI経理の company.json の事業名）。空なら書き出さない
        export: { sheetId: "", sheetName: "\u65E5\u3054\u3068", business: "" }
      };
      function deepMerge(base, over) {
        const o = JSON.parse(JSON.stringify(base == null ? {} : base));
        if (over && typeof over === "object") {
          Object.keys(over).forEach((k) => {
            if (k === "__proto__" || k === "constructor" || k === "prototype") return;
            const a = o[k], b = over[k];
            if (a && typeof a === "object" && !Array.isArray(a) && b && typeof b === "object" && !Array.isArray(b)) o[k] = deepMerge(a, b);
            else o[k] = JSON.parse(JSON.stringify(b === void 0 ? null : b));
          });
        }
        return o;
      }
      function configWithDefaults(name, saved) {
        return deepMerge(CONFIG_DEFAULTS[name] || {}, saved || {});
      }
      module.exports = { DELIVERY_CHANNELS, CONFIG_DEFAULTS, LOCKED_DEFAULTS, deepMerge, configWithDefaults };
    }
  });

  // app/functions/shared/paths.js
  var require_paths = __commonJS({
    "app/functions/shared/paths.js"(exports, module) {
      "use strict";
      init_proc();
      var PROJECT_ID_EMULATOR = "demo-arktech";
      var REGION = "asia-northeast1";
      var ROLES = ["staff", "manager", "arktech"];
      var TENANT_STATUS = { ACTIVE: "active", STOPPED: "stopped" };
      var STORE = {
        config: "config",
        // お店が変えられる設定（店長だけ）：menu・pricing・schedule・store・devices・reserve・delivery・ui・staff・print
        locked: "locked",
        // Ark Tech だけが変えられる設定：tax・invoice・payment・openPrice（金額打ち込みの下限・上限）・close（レジ締めの差額の閾値）・export（AI経理へ書き出すシート）
        secret: "secret",
        // だれの画面からも読めない（サーバーだけ）：店長の暗証番号のハッシュ
        items: "items",
        // 商品（店長だけが変えられる）
        orderRequests: "orderRequests",
        // 注文の依頼（iPad が新しく作るだけ。書き換え・削除はできない）
        orderResults: "orderResults",
        // 依頼の結果（注文番号とおつり、または却下の理由）。依頼番号と同じID（サーバーだけが書く）
        orders: "orders",
        // 注文（サーバーだけが書く）
        payments: "payments",
        // 会計（サーバーだけが書く。だれも書き換え・削除できない）
        refunds: "refunds",
        // 返金の記録（サーバーだけが書く。0012 で作る。0013 の締め・日報・書き出しが読む：{ orderId, amount, method, deviceId, businessDay, afterClose? }）
        stock: "stock",
        // 作り置きの在庫 stock/{営業日}（サーバーだけ）
        counters: "counters",
        // 番号の数え係 counters/{営業日}（サーバーだけ）
        daily: "daily",
        // 1日のまとめ daily/{営業日}（サーバーだけ）
        audit: "audit",
        // 操作の記録（サーバーだけ）
        printJobs: "printJobs",
        // 印刷する物（キッチン伝票・レシート・番号札。サーバーだけ）
        printers: "printers",
        // プリンターの状態 printers/{プリンター}（赤い帯の元。サーバーだけが書く。読めるのはその店の人）（0007）
        pendingPayments: "pendingPayments",
        // カード等の「支払い待ち」の記録。依頼番号と同じID（サーバーだけ。読めるのはその店の人）（0006）
        payLocks: "payLocks",
        // 決済端末ごとの「いま支払い中」の印 payLocks/{端末の名前}（サーバーだけ。1台の端末に1つずつ）（0006）
        closes: "closes",
        // レジ締め closes/{営業日}-{レジ}（サーバーの処理 closeRegister だけが作る。書き換え・削除はできない。0013）
        aihist: "aihist",
        // AIに相談の履歴（サーバーだけ）
        meta: "meta",
        // AIの利用回数など（サーバーだけ）
        requests: "requests",
        // Ark Tech への依頼（店長が作る）
        plan: "plan",
        // 明日の仕込み数（店長）
        reports: "reports",
        // 日報 reports/{営業日}（サーバーの処理 buildDailyReport だけが作る。読むのは店長。0013）
        photos: "photos",
        // 写真の情報（店長）。写真そのものは Storage の stores/{店ID}/photos/
        // お客さんのアプリ（0017）
        reservations: "reservations",
        // 予約 reservations/{予約}（サーバーだけが書く。読むのは本人・店の人（受け取りの日）・店長。呼び名が入るので受け取りから90日で消す）
        slots: "slots",
        // 受け取り枠の数 slots/{日}（サーバーだけ。トランザクションで数える）
        live: "live",
        // いまの状態 live/reserve（アプリの注文の一時停止。サーバーだけが書く。店の人が読む）
        customers: "customers",
        // お客さんのお知らせの宛先 customers/{ログインの番号}（サーバーだけ。だれも読めない。90日で消す）
        reservePay: "reservePay",
        // 支払いの控え（Square の使い捨ての札・結果。サーバーだけ。だれも読めない）
        push: "push"
        // お知らせの送り状 push/{id}（サーバーだけ。だれも読めない。90日で消す）
      };
      var TOP = {
        squareCheckouts: "squareCheckouts",
        // squareCheckouts/{Square の checkout ID} → {storeId, reqId, open}
        squareRefs: "squareRefs",
        // squareRefs/{reference_id} → {storeId, reqId}（端末に送った直後の知らせのため）
        squareEvents: "squareEvents",
        // squareEvents/{event_id}：同じ知らせを2回扱わない印
        squareDeviceCodes: "squareDeviceCodes",
        // squareDeviceCodes/{デバイスコードのID} → {storeId, terminalId, …}
        // プリンター（CloudPRNT。0007）：問い合わせはプリンターの番号で来るので、店の箱の外に置く（だれも読めない）
        cloudprnt: "cloudprnt",
        // cloudprnt/{プリンターの番号} → {storeId, 合言葉のハッシュ, MAC, 順番待ち, 状態 …}
        cloudprntMacs: "cloudprntMacs"
        // cloudprntMacs/{MACアドレス} → {storeId, printerId}（同じプリンターを2か所でつながない）
      };
      var CONFIG_DOCS = ["menu", "pricing", "schedule", "store", "devices", "reserve", "delivery", "ui", "staff", "print"];
      var LOCKED_DOCS = ["tax", "invoice", "payment", "openPrice", "close", "export"];
      module.exports = { PROJECT_ID_EMULATOR, REGION, ROLES, TENANT_STATUS, STORE, TOP, CONFIG_DOCS, LOCKED_DOCS };
    }
  });

  // app/functions/shared/order.js
  var require_order = __commonJS({
    "app/functions/shared/order.js"(exports, module) {
      "use strict";
      init_proc();
      var { businessDay } = require_businessDay();
      var ORDER_STATUS = { ACCEPTED: "accepted", KITCHEN: "kitchen", READY: "ready", HANDED: "handed" };
      var CHANNELS = { STORE: "store", RESERVE: "reserve" };
      var PAY_METHODS = ["cash", "card", "ic", "qr"];
      var PAY_METHODS_READY = ["cash", "card", "ic", "qr"];
      var SQUARE_PAYMENT_TYPE = { card: "CARD_PRESENT", ic: "FELICA_ALL", qr: "QR_CODE" };
      var TERMINAL_METHODS = Object.keys(SQUARE_PAYMENT_TYPE);
      var PENDING_STATUS = { CREATING: "creating", WAITING: "waiting", CANCELING: "canceling", DONE: "done", REJECTED: "rejected", REVIEW: "review" };
      var STOCK_MAX = 999;
      var CLIENT_AHEAD_MAX_MS = 5 * 60 * 1e3;
      var CLIENT_BEHIND_MAX_MS = 12 * 3600 * 1e3;
      var REQ_ID_MIN = 22;
      var REQ_ID_MAX = 40;
      var REQ_ID_RE = new RegExp(`^[A-Za-z0-9_-]{${REQ_ID_MIN},${REQ_ID_MAX}}$`);
      function requestBusinessDay(clientAt, serverNow, cutoff) {
        const now2 = serverNow instanceof Date ? serverNow : new Date(serverNow);
        let c = null;
        if (clientAt != null) {
          const d = clientAt instanceof Date ? clientAt : typeof clientAt.toDate === "function" ? clientAt.toDate() : new Date(clientAt);
          if (!Number.isNaN(d.getTime())) c = d;
        }
        const serverDay = businessDay(now2, cutoff);
        const server = (reason) => ({ day: serverDay, source: "server", reason, serverDay });
        if (!c) return server("clientAt-missing");
        if (c.getTime() > now2.getTime() + CLIENT_AHEAD_MAX_MS) return server("clientAt-future");
        if (c.getTime() < now2.getTime() - CLIENT_BEHIND_MAX_MS) return server("clientAt-too-old");
        return { day: businessDay(c, cutoff), source: "client", reason: null, serverDay };
      }
      function allocateStock(lines, counts, { freshOnly = false } = {}) {
        const left = { ...counts || {} };
        const used = {};
        let kitchen2 = 0;
        const out = lines.map((l) => {
          let fromStock = 0, toKitchen = 0, short = 0;
          const avail = () => Math.max(0, Number.isInteger(left[l.id]) ? left[l.id] : 0);
          if (l.kind === "open") {
          } else if (l.kind === "fresh") {
            toKitchen = l.q;
          } else if (l.kind === "shelf") {
            fromStock = Math.min(l.q, avail());
            short = l.q - fromStock;
          } else if (freshOnly) {
            toKitchen = l.q;
          } else {
            fromStock = Math.min(l.q, avail());
            toKitchen = l.q - fromStock;
          }
          if (fromStock > 0) {
            left[l.id] = avail() - fromStock;
            used[l.id] = (used[l.id] || 0) + fromStock;
          }
          kitchen2 += toKitchen;
          return { ...l, fromStock, toKitchen, short };
        });
        return { lines: out, counts: left, used, kitchen: kitchen2 };
      }
      function orderNoText(no) {
        return String(no).padStart(3, "0");
      }
      var REJECT = {
        "tenant-stopped": "\u5951\u7D04\u304C\u6B62\u307E\u3063\u3066\u3044\u308B\u305F\u3081\u3001\u6CE8\u6587\u3092\u53D7\u3051\u3089\u308C\u307E\u305B\u3093",
        "bad-request": "\u6CE8\u6587\u3092\u9001\u308C\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u3082\u3046\u4E00\u5EA6\u4F1A\u8A08\u3057\u3066\u304F\u3060\u3055\u3044",
        "method-not-ready": "\u3053\u306E\u652F\u6255\u3044\u65B9\u6CD5\u306F\u307E\u3060\u4F7F\u3048\u307E\u305B\u3093",
        "no-terminal": "\u3053\u306E\u30EC\u30B8\u306B\u3064\u306A\u3044\u3060\u6C7A\u6E08\u7AEF\u672B\u304C\u3042\u308A\u307E\u305B\u3093\u3002\u73FE\u91D1\u3067\u4F1A\u8A08\u3059\u308B\u304B\u3001\u5E97\u9577\u306B\u4F1D\u3048\u3066\u304F\u3060\u3055\u3044",
        "no-location": "\u30AB\u30FC\u30C9\u306E\u652F\u6255\u3044\u306E\u6E96\u5099\u304C\u3067\u304D\u3066\u3044\u307E\u305B\u3093\u3002\u5E97\u9577\u306B\u4F1D\u3048\u3066\u304F\u3060\u3055\u3044",
        "terminal-busy": "\u3053\u306E\u6C7A\u6E08\u7AEF\u672B\u306F\u3001\u307B\u304B\u306E\u4F1A\u8A08\u306E\u652F\u6255\u3044\u4E2D\u3067\u3059\u3002\u7D42\u308F\u3063\u3066\u304B\u3089\u3082\u3046\u4E00\u5EA6\u9001\u3063\u3066\u304F\u3060\u3055\u3044",
        "buyer-canceled": "\u304A\u5BA2\u3055\u3093\u304C\u6C7A\u6E08\u7AEF\u672B\u3067\u53D6\u308A\u6D88\u3057\u307E\u3057\u305F",
        "seller-canceled": "\u30EC\u30B8\u304B\u3089\u53D6\u308A\u6D88\u3057\u307E\u3057\u305F",
        "timed-out": "\u6642\u9593\u5207\u308C\u3067\u3059\u3002\u3082\u3046\u4E00\u5EA6\u4F1A\u8A08\u3057\u3066\u304F\u3060\u3055\u3044",
        "terminal-no-response": "\u6C7A\u6E08\u7AEF\u672B\u304C\u53CD\u5FDC\u3057\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u6C7A\u6E08\u7AEF\u672B\u306E\u96FB\u6E90\u3068\u30CD\u30C3\u30C8\u3092\u78BA\u304B\u3081\u3066\u304F\u3060\u3055\u3044",
        "square-error": "\u6C7A\u6E08\u306E\u4F1A\u793E\uFF08Square\uFF09\u3067\u53D7\u3051\u4ED8\u3051\u3089\u308C\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u3082\u3046\u4E00\u5EA6\u4F1A\u8A08\u3057\u3066\u304F\u3060\u3055\u3044",
        "square-unreachable": "\u6C7A\u6E08\u306E\u4F1A\u793E\uFF08Square\uFF09\u306B\u3064\u306A\u304C\u308A\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u5C11\u3057\u5F85\u3063\u3066\u304B\u3089\u3082\u3046\u4E00\u5EA6\u4F1A\u8A08\u3059\u308B\u304B\u3001\u73FE\u91D1\u3067\u4F1A\u8A08\u3057\u3066\u304F\u3060\u3055\u3044",
        "square-total-mismatch": "\u91D1\u984D\u304C\u5408\u308F\u306A\u3044\u305F\u3081\u3001\u6C7A\u6E08\u7AEF\u672B\u306B\u9001\u308A\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u3082\u3046\u4E00\u5EA6\u4F1A\u8A08\u3057\u3066\u304F\u3060\u3055\u3044\uFF08\u7D9A\u304F\u3068\u304D\u306F\u5E97\u9577\u3078\uFF09",
        "send-stalled": "\u6C7A\u6E08\u7AEF\u672B\u306B\u9001\u308B\u9014\u4E2D\u3067\u6B62\u307E\u308A\u307E\u3057\u305F\u3002\u3082\u3046\u4E00\u5EA6\u4F1A\u8A08\u3057\u3066\u304F\u3060\u3055\u3044",
        "terminal-rechecking": "\u3053\u306E\u6C7A\u6E08\u7AEF\u672B\u306F\u3001\u524D\u306E\u4F1A\u8A08\u3092\u78BA\u304B\u3081\u3066\u3044\u307E\u3059\u300210\u5206\u307B\u3069\u5F85\u3064\u304B\u3001\u73FE\u91D1\u3067\u4F1A\u8A08\u3057\u3066\u304F\u3060\u3055\u3044",
        "tender-short": "\u9810\u304B\u308A\u91D1\u984D\u304C\u8DB3\u308A\u307E\u305B\u3093",
        "bad-tender": "\u9810\u304B\u308A\u91D1\u984D\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093",
        "unknown-item": "\u30E1\u30CB\u30E5\u30FC\u306B\u7121\u3044\u5546\u54C1\u304C\u5165\u3063\u3066\u3044\u307E\u3059\u3002\u5916\u3057\u3066\u304B\u3089\u4F1A\u8A08\u3057\u3066\u304F\u3060\u3055\u3044",
        "inactive-item": "\u54C1\u5207\u308C\u306E\u5546\u54C1\u304C\u5165\u3063\u3066\u3044\u307E\u3059\u3002\u5916\u3057\u3066\u304B\u3089\u4F1A\u8A08\u3057\u3066\u304F\u3060\u3055\u3044",
        "unknown-option": "\u4ED8\u3051\u3089\u308C\u306A\u3044\u30AA\u30D7\u30B7\u30E7\u30F3\u304C\u3042\u308A\u307E\u3059",
        "bad-quantity": "\u6570\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093",
        "open-not-allowed": "\u91D1\u984D\u3092\u6253\u3061\u8FBC\u3080\u5546\u54C1\u306F\u3001\u3053\u306E\u5E97\u3067\u306F\u4F7F\u3048\u307E\u305B\u3093",
        "open-price-out-of-range": "\u91D1\u984D\u3092\u6253\u3061\u8FBC\u3080\u5546\u54C1\u306E\u91D1\u984D\u304C\u7BC4\u56F2\u306E\u5916\u3067\u3059",
        "no-tax-rate": "\u6D88\u8CBB\u7A0E\u306E\u8A2D\u5B9A\u304C\u3042\u308A\u307E\u305B\u3093\u3002\u5E97\u9577\u306B\u4F1D\u3048\u3066\u304F\u3060\u3055\u3044",
        "bad-item-price": "\u5546\u54C1\u306E\u5024\u6BB5\u306E\u8A2D\u5B9A\u304C\u304A\u304B\u3057\u3044\u306E\u3067\u4F1A\u8A08\u3067\u304D\u307E\u305B\u3093\uFF08\u5E97\u9577\u306B\u4F1D\u3048\u3066\u304F\u3060\u3055\u3044\uFF09"
      };
      module.exports = {
        ORDER_STATUS,
        CHANNELS,
        PAY_METHODS,
        PAY_METHODS_READY,
        SQUARE_PAYMENT_TYPE,
        TERMINAL_METHODS,
        PENDING_STATUS,
        STOCK_MAX,
        CLIENT_AHEAD_MAX_MS,
        CLIENT_BEHIND_MAX_MS,
        REQ_ID_RE,
        REQ_ID_MIN,
        REQ_ID_MAX,
        requestBusinessDay,
        allocateStock,
        orderNoText,
        REJECT
      };
    }
  });

  // app/functions/shared/orderStatus.js
  var require_orderStatus = __commonJS({
    "app/functions/shared/orderStatus.js"(exports, module) {
      "use strict";
      init_proc();
      var { ORDER_STATUS } = require_order();
      var { ACCEPTED, KITCHEN, READY, HANDED } = ORDER_STATUS;
      var STATUS_LIST = [ACCEPTED, KITCHEN, READY, HANDED];
      var TRANSITIONS = {
        [ACCEPTED]: { [KITCHEN]: "forward" },
        // キッチンが受け取った
        [KITCHEN]: { [READY]: "forward" },
        // 完成
        [READY]: { [HANDED]: "forward", [KITCHEN]: "undo" },
        // 渡した／（元に戻す）キッチンへ呼び戻す
        [HANDED]: { [READY]: "undo" }
        // （元に戻す）渡していなかった
      };
      function transitionKind(from, to) {
        const row = TRANSITIONS[from];
        return row && row[to] || null;
      }
      function isStatus(s) {
        return STATUS_LIST.includes(s);
      }
      var STATUS_LABEL = { [ACCEPTED]: "\u53D7\u4ED8", [KITCHEN]: "\u30AD\u30C3\u30C1\u30F3", [READY]: "\u3067\u304D\u3042\u304C\u308A", [HANDED]: "\u6E21\u3057\u305F" };
      var RATE = {
        perOrderMs: 1e3,
        // 同じ注文は1秒に1回まで
        perDevicePerWindow: 60,
        // 1つの端末から1分に60回まで
        windowMs: 60 * 1e3,
        blockMs: 10 * 60 * 1e3
        // 超えたら10分止める
      };
      var toMs = (v) => {
        if (v == null) return null;
        if (v instanceof Date) return v.getTime();
        if (typeof v.toDate === "function") return v.toDate().getTime();
        if (typeof v === "object" && Number.isFinite(v.seconds)) return v.seconds * 1e3;
        const n = new Date(v).getTime();
        return Number.isNaN(n) ? null : n;
      };
      function rateStep(rec, now2, limits = RATE) {
        const nowMs = now2 instanceof Date ? now2.getTime() : Number(now2);
        const r = rec && typeof rec === "object" ? rec : {};
        const blockedUntil = toMs(r.blockedUntil);
        if (blockedUntil != null && nowMs < blockedUntil) {
          return { allowed: false, blocked: true, justBlocked: false, next: { ...r, lastAt: new Date(nowMs) }, blockedUntil: new Date(blockedUntil) };
        }
        const ws = toMs(r.windowStart);
        const inWindow = ws != null && nowMs - ws < limits.windowMs;
        const count = (inWindow && Number.isInteger(r.count) ? r.count : 0) + 1;
        const next = { windowStart: inWindow ? new Date(ws) : new Date(nowMs), count, lastAt: new Date(nowMs), blockedUntil: null, blockedCount: Number.isInteger(r.blockedCount) ? r.blockedCount : 0 };
        if (count > limits.perDevicePerWindow) {
          const until = new Date(nowMs + limits.blockMs);
          return { allowed: false, blocked: true, justBlocked: true, next: { ...next, blockedUntil: until, blockedCount: next.blockedCount + 1 }, blockedUntil: until };
        }
        return { allowed: true, blocked: false, justBlocked: false, next, blockedUntil: null };
      }
      function perOrderAllowed(order, now2, limits = RATE) {
        const last = toMs(order && order.statusAt);
        if (last == null) return true;
        const nowMs = now2 instanceof Date ? now2.getTime() : Number(now2);
        return nowMs - last >= limits.perOrderMs;
      }
      var KITCHEN_DEFAULTS = { warnSec: 120, lateSec: 240 };
      function kitchenThresholds(storeConfig) {
        const s = storeConfig || {};
        const y = Number(s.thYellow), r = Number(s.thRed);
        if (Number.isInteger(y) && Number.isInteger(r) && y > 0 && r > y && r <= 24 * 60) return { warnSec: y * 60, lateSec: r * 60 };
        return { ...KITCHEN_DEFAULTS };
      }
      function ageLevel(sec, th = KITCHEN_DEFAULTS) {
        if (sec >= th.lateSec) return "t-late";
        if (sec >= th.warnSec) return "t-warn";
        return "";
      }
      function mmss(sec) {
        const s = Math.max(0, Math.floor(sec));
        return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
      }
      module.exports = { STATUS_LIST, TRANSITIONS, transitionKind, isStatus, STATUS_LABEL, RATE, rateStep, perOrderAllowed, KITCHEN_DEFAULTS, kitchenThresholds, ageLevel, mmss };
    }
  });

  // app/functions/shared/schedule.js
  var require_schedule = __commonJS({
    "app/functions/shared/schedule.js"(exports, module) {
      "use strict";
      init_proc();
      var { jstParts } = require_businessDay();
      var WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
      var TIME_RE = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;
      function toMin(s) {
        if (typeof s !== "string" || !TIME_RE.test(s)) return null;
        const [h, m] = s.split(":").map(Number);
        return h * 60 + m;
      }
      function toDate(v) {
        if (v == null) return null;
        if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
        if (typeof v.toDate === "function") return v.toDate();
        if (typeof v === "object") {
          const sec = Number.isFinite(v.seconds) ? v.seconds : Number.isFinite(v._seconds) ? v._seconds : null;
          if (sec == null) return null;
          const ns = Number.isFinite(v.nanoseconds) ? v.nanoseconds : Number.isFinite(v._nanoseconds) ? v._nanoseconds : 0;
          return new Date(sec * 1e3 + Math.floor(ns / 1e6));
        }
        const d = new Date(v);
        return Number.isNaN(d.getTime()) ? null : d;
      }
      function cleanWindows(windows) {
        return (Array.isArray(windows) ? windows : []).map((w) => {
          if (!w || typeof w !== "object") return null;
          const from = toMin(w.from), to = toMin(w.to);
          if (from == null || to == null || to <= from) return null;
          const days = Array.isArray(w.days) ? w.days.filter((d) => WEEKDAYS.includes(d)) : WEEKDAYS;
          return { from, to, days };
        }).filter(Boolean);
      }
      function inWindows(schedule, date) {
        const s = schedule || {};
        if (s.auto === false) return false;
        const p = jstParts(date);
        const n = p.hour * 60 + p.minute;
        return cleanWindows(s.windows).some((w) => w.days.includes(p.weekday) && n >= w.from && n < w.to);
      }
      function activeOverride(schedule, date) {
        const o = schedule && schedule.override;
        if (!o || typeof o !== "object" || typeof o.freshOnly !== "boolean") return null;
        const until = toDate(o.until);
        const now2 = toDate(date) || /* @__PURE__ */ new Date();
        if (!until || now2.getTime() >= until.getTime()) return null;
        return { freshOnly: o.freshOnly, until };
      }
      function freshOnlyAt(schedule, date = /* @__PURE__ */ new Date()) {
        const o = activeOverride(schedule, date);
        if (o) return { freshOnly: o.freshOnly, source: "override" };
        const s = schedule || {};
        if (s.auto === false) return { freshOnly: false, source: "off" };
        return { freshOnly: inWindows(s, date), source: "schedule" };
      }
      module.exports = { WEEKDAYS, toMin, cleanWindows, inWindows, activeOverride, freshOnlyAt };
    }
  });

  // app/functions/shared/printLayout.js
  var require_printLayout = __commonJS({
    "app/functions/shared/printLayout.js"(exports, module) {
      "use strict";
      init_proc();
      var { jstParts } = require_businessDay();
      var { JOB_KINDS } = require_printer();
      var WEEK = ["\u65E5", "\u6708", "\u706B", "\u6C34", "\u6728", "\u91D1", "\u571F"];
      var pad2 = (n) => String(n).padStart(2, "0");
      var toDate = (v) => v == null ? null : v instanceof Date ? v : typeof v.toDate === "function" ? v.toDate() : new Date(v);
      function yen(n) {
        const v = Math.trunc(Number(n) || 0);
        const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        return (v < 0 ? "-\xA5" : "\xA5") + s;
      }
      function jstDateTime(d) {
        const x = toDate(d);
        if (!x || Number.isNaN(x.getTime())) return "";
        const p = jstParts(x);
        return `${p.year}\u5E74${p.month}\u6708${p.day}\u65E5\uFF08${WEEK[p.weekday]}\uFF09 ${pad2(p.hour)}:${pad2(p.minute)}`;
      }
      function jstTime(d) {
        const x = toDate(d);
        if (!x || Number.isNaN(x.getTime())) return "";
        const p = jstParts(x);
        return `${pad2(p.hour)}:${pad2(p.minute)}`;
      }
      function jstTimeSec(d) {
        const x = toDate(d);
        if (!x || Number.isNaN(x.getTime())) return "";
        const p = jstParts(x);
        return `${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`;
      }
      var METHOD_WORDS = { cash: "\u73FE\u91D1", card: "\u30AB\u30FC\u30C9", ic: "\u4EA4\u901A\u7CFBIC\u30FB\u96FB\u5B50\u30DE\u30CD\u30FC", qr: "QR\u30B3\u30FC\u30C9\u6C7A\u6E08", app: "\u30A2\u30D7\u30EA\u3067\u652F\u6255\u3044\u6E08\u307F" };
      function modeWord(mode, words) {
        const w = words && typeof words === "object" ? words : {};
        if (mode === "eatin") return typeof w.eatin === "string" && w.eatin || "\u5E97\u5185";
        return typeof w.takeout === "string" && w.takeout || "\u6301\u3061\u5E30\u308A";
      }
      var str = (v) => typeof v === "string" ? v : v == null ? "" : String(v);
      var T = (text, size = "m", o = {}) => ({ t: "text", text: str(text), size, bold: !!o.bold, align: o.align || "left" });
      var P = (left, right, size = "m", o = {}) => ({ t: "pair", left: str(left), right: str(right), size, bold: !!o.bold });
      var RULE = (style = "solid") => ({ t: "rule", style });
      var GAP = (h = 16) => ({ t: "gap", h });
      var MARK = (text, size = "l") => ({ t: "mark", text: str(text), size });
      function headMarks(job, now2) {
        const rows = [];
        if (job.reprint) {
          rows.push(MARK(`\u518D\u5370\u5237${job.reprintNo > 1 ? "\uFF08" + job.reprintNo + "\u56DE\u76EE\uFF09" : ""}`, "l"));
          rows.push(T(`${jstDateTime(job.createdAt || now2)} \u306B\u518D\u5370\u5237`, "s", { align: "center" }));
          rows.push(GAP(8));
        } else if (job.resend) {
          rows.push(MARK("\u518D", "xl"));
          rows.push(T("\u3082\u3046\u4E00\u5EA6\u51FA\u3057\u307E\u3057\u305F", "s", { align: "center" }));
          rows.push(T("\u540C\u3058\u4F1D\u7968\u304C\u51FA\u3066\u3044\u305F\u3089\u6368\u3066\u3066\u304F\u3060\u3055\u3044", "s", { align: "center" }));
          rows.push(GAP(8));
        }
        if (job.movedFrom === "kitchen") {
          rows.push(MARK("\u30AD\u30C3\u30C1\u30F3\u4F1D\u7968", "l"));
          rows.push(T("\u30AD\u30C3\u30C1\u30F3\u306E\u30D7\u30EA\u30F3\u30BF\u30FC\u304C\u6B62\u307E\u3063\u3066\u3044\u308B\u306E\u3067", "s", { align: "center" }));
          rows.push(T("\u30EC\u30B8\u306E\u30D7\u30EA\u30F3\u30BF\u30FC\u3067\u51FA\u3057\u307E\u3057\u305F", "s", { align: "center" }));
          rows.push(GAP(8));
        }
        return rows;
      }
      function kitchenRows(job, now2) {
        const b = job.body || {};
        const h = job.header || {};
        const lines = Array.isArray(b.lines) ? b.lines : [];
        const count = lines.reduce((s, l) => s + (Number(l.q) || 0), 0);
        const rows = [...headMarks(job, now2)];
        rows.push(P("\u30AD\u30C3\u30C1\u30F3", jstTime(b.at), "m", { bold: true }));
        rows.push(T(str(b.no), "huge", { bold: true, align: "center" }));
        rows.push(MARK(modeWord(b.mode, h.words), "xl"));
        if (b.app) {
          rows.push(MARK(`\u30A2\u30D7\u30EA\u3000\u53D7\u3051\u53D6\u308A ${str(b.app.pickup)}`, "l"));
          if (b.app.name) rows.push(T(`${str(b.app.name)} \u69D8`, "xl", { bold: true, align: "center" }));
        }
        rows.push(GAP(12));
        rows.push(RULE());
        for (const l of lines) {
          rows.push(P(str(l.name), `\xD7${Number(l.q) || 0}`, "xl", { bold: true }));
          for (const o of Array.isArray(l.opts) ? l.opts : []) rows.push(T(`\u3000\uFF0B${str(o)}`, "l", { bold: true }));
        }
        rows.push(RULE());
        rows.push(P(`\u5408\u8A08 ${count}\u70B9`, b.staffName ? `\u62C5\u5F53 ${str(b.staffName)}` : "", "m"));
        rows.push(T(jstDateTime(b.at), "s"));
        return rows;
      }
      function receiptRows(job, now2) {
        const b = job.body || {};
        const h = job.header || {};
        const lines = Array.isArray(b.lines) ? b.lines : [];
        const taxes = Array.isArray(b.taxes) ? b.taxes : [];
        const standard = Number.isInteger(h.standardRate) ? h.standardRate : 10;
        const reduced = (rate) => Number.isInteger(rate) && rate < standard;
        const rows = [...headMarks(job, now2)];
        rows.push(T(h.storeName || "", "l", { bold: true, align: "center" }));
        if (h.head) rows.push(T(h.head, "s", { align: "center" }));
        if (h.company) rows.push(T(h.company, "s", { align: "center" }));
        if (h.address) rows.push(T(h.address, "s", { align: "center" }));
        if (h.tel) rows.push(T(`TEL ${h.tel}`, "s", { align: "center" }));
        rows.push(T(`\u767B\u9332\u756A\u53F7 ${h.invoiceNo || "\uFF08\u672A\u8A2D\u5B9A\uFF09"}`, "s", { align: "center" }));
        rows.push(RULE());
        rows.push(T(jstDateTime(b.at), "m"));
        rows.push(P(`\u6CE8\u6587\u756A\u53F7 ${str(b.no)}`, modeWord(b.mode, h.words), "m", { bold: true }));
        if (b.staffName) rows.push(T(`\u62C5\u5F53 ${str(b.staffName)}`, "s"));
        rows.push(RULE("dash"));
        let count = 0;
        for (const l of lines) {
          const q = Number(l.q) || 0;
          count += q;
          rows.push(P(`${str(l.name)}${reduced(l.rate) ? " \u203B" : ""}`, yen(l.amount), "m"));
          const opts = Array.isArray(l.opts) ? l.opts.filter((o) => str(o)) : [];
          if (opts.length) rows.push(T(`\u3000${opts.map(str).join("\u30FB")}`, "s"));
          if (q !== 1) rows.push(T(`\u3000${yen(l.unit)} \xD7 ${q}`, "s"));
        }
        rows.push(RULE("dash"));
        rows.push(P(`\u5408\u8A08\uFF08${count}\u70B9\uFF09`, yen(b.total), "l", { bold: true }));
        for (const t of [...taxes].sort((x, y) => y.rate - x.rate)) {
          rows.push(P(`${t.rate}%\u5BFE\u8C61${reduced(t.rate) ? "\uFF08\u203B\u8EFD\u6E1B\u7A0E\u7387\uFF09" : ""}`, yen(t.sales), "s"));
          rows.push(P(`\u3000\u5185\u6D88\u8CBB\u7A0E\uFF08${t.rate}%\uFF09`, yen(t.tax), "s"));
        }
        rows.push(RULE("dash"));
        const method = METHOD_WORDS[b.method] || str(b.method);
        if (b.method === "cash") {
          rows.push(P("\u304A\u9810\u304B\u308A\uFF08\u73FE\u91D1\uFF09", yen(b.tendered), "m"));
          rows.push(P("\u304A\u3064\u308A", yen(b.change), "l", { bold: true }));
        } else {
          rows.push(P(`\u304A\u652F\u6255\u3044\uFF08${method}\uFF09`, yen(b.total), "m"));
          const nums = Array.isArray(b.squareReceiptNumbers) ? b.squareReceiptNumbers.filter(Boolean) : [];
          if (nums.length) rows.push(T(`\u6C7A\u6E08\u306E\u756A\u53F7 ${nums.map(str).join("\u30FB")}`, "s"));
        }
        rows.push(RULE());
        if (lines.some((l) => reduced(l.rate))) rows.push(T("\u203B\u306F\u8EFD\u6E1B\u7A0E\u7387\uFF088%\uFF09\u306E\u5BFE\u8C61\u3067\u3059", "s"));
        if (h.foot) {
          rows.push(GAP(8));
          rows.push(T(h.foot, "s", { align: "center" }));
        }
        if (h.qrLabel || h.qrUrl) {
          rows.push(GAP(8));
          if (h.qrLabel) rows.push(T(h.qrLabel, "s", { align: "center" }));
          if (h.qrUrl) rows.push(T(h.qrUrl, "s", { align: "center" }));
        }
        return rows;
      }
      function tagRows(job, now2) {
        const b = job.body || {};
        return [
          ...headMarks(job, now2),
          T("\u756A\u53F7\u672D", "m", { align: "center" }),
          T(str(b.no), "huge", { bold: true, align: "center" }),
          T(jstDateTime(b.at), "s", { align: "center" })
        ];
      }
      function resumeNoticeLines(no, at) {
        return ["\u3010\u63A5\u7D9A\u518D\u958B\u306E\u304A\u77E5\u3089\u305B\u3011", `\u6CE8\u6587\u756A\u53F7 ${str(no)}\uFF08${jstTimeSec(at)}\uFF09\u4EE5\u964D\u3092\u5370\u5237`];
      }
      function noticeRows(job) {
        const b = job.body || {};
        const [title, line] = resumeNoticeLines(b.no, b.at);
        return [T(title, "l", { bold: true, align: "center" }), T(line, "m", { bold: true, align: "center" })];
      }
      function layoutJob(job, now2 = /* @__PURE__ */ new Date()) {
        if (!job || typeof job !== "object") throw new TypeError("\u4F1D\u7968\u304C\u3042\u308A\u307E\u305B\u3093");
        if (job.kind === JOB_KINDS.KITCHEN) return kitchenRows(job, now2);
        if (job.kind === JOB_KINDS.RECEIPT) return receiptRows(job, now2);
        if (job.kind === JOB_KINDS.TAG) return tagRows(job, now2);
        if (job.kind === JOB_KINDS.NOTICE) return noticeRows(job);
        throw new TypeError("\u77E5\u3089\u306A\u3044\u4F1D\u7968\u306E\u7A2E\u985E\u3067\u3059: " + job.kind);
      }
      var COLS = 40;
      function cellWidth(ch) {
        const c = ch.codePointAt(0);
        if (c <= 126 || c >= 65377 && c <= 65439) return 1;
        if (c === 165) return 1;
        return 2;
      }
      function widthOf(s) {
        let w = 0;
        for (const ch of str(s)) w += cellWidth(ch);
        return w;
      }
      function wrap(s, cols) {
        const out = [];
        let cur = "", w = 0;
        for (const ch of str(s)) {
          const cw = cellWidth(ch);
          if (w + cw > cols) {
            out.push(cur);
            cur = "";
            w = 0;
          }
          cur += ch;
          w += cw;
        }
        out.push(cur);
        return out;
      }
      var SIZE_TAG = { l: "\uFF3B\u5927\uFF3D", xl: "\uFF3B\u7279\u5927\uFF3D", huge: "\uFF3B\u756A\u53F7\uFF3D" };
      function align(s, cols, how) {
        const pad = Math.max(0, cols - widthOf(s));
        if (how === "center") return " ".repeat(Math.floor(pad / 2)) + s;
        if (how === "right") return " ".repeat(pad) + s;
        return s;
      }
      function textPreview(rows, cols = COLS) {
        const out = [];
        for (const r of rows) {
          const tag = SIZE_TAG[r.size] || "";
          if (r.t === "rule") out.push(r.style === "dash" ? "- ".repeat(cols / 2) : "\u2500".repeat(cols / 2));
          else if (r.t === "gap") {
            if (out.length && out[out.length - 1] !== "") out.push("");
          } else if (r.t === "mark") out.push(align(`\u3010${r.text}\u3011`, cols, "center"));
          else if (r.t === "text") {
            const text = r.size === "huge" ? `\u300A ${r.text} \u300B` : r.text;
            for (const line of wrap(text, cols - widthOf(tag))) out.push(align((r.size === "huge" ? "" : tag) + line, cols, r.align));
          } else if (r.t === "pair") {
            const right = r.right;
            const leftW = cols - widthOf(right) - 1;
            const parts = wrap(tag + r.left, Math.max(8, leftW));
            parts.forEach((p, i) => {
              if (i < parts.length - 1) out.push(p);
              else out.push(p + " ".repeat(Math.max(1, cols - widthOf(p) - widthOf(right))) + right);
            });
          }
        }
        return out.join("\n") + "\n";
      }
      module.exports = { yen, jstDateTime, jstTime, jstTimeSec, modeWord, METHOD_WORDS, layoutJob, resumeNoticeLines, textPreview, widthOf, PREVIEW_COLS: COLS };
    }
  });

  // app/functions/shared/devices.js
  var require_devices = __commonJS({
    "app/functions/shared/devices.js"(exports, module) {
      "use strict";
      init_proc();
      var DEVICE_KINDS = { REGISTER: "register", KITCHEN: "kitchen", PICKUP: "pickup" };
      var KIND_LABEL = { register: "\u30EC\u30B8", kitchen: "\u30AD\u30C3\u30C1\u30F3", pickup: "\u53D7\u3051\u6E21\u3057\u8868\u793A" };
      function ipadsOf(devices) {
        return (devices && Array.isArray(devices.ipads) ? devices.ipads : []).filter((p) => p && typeof p.id === "string");
      }
      function deviceKind(ipad) {
        if (!ipad) return null;
        if (Object.values(DEVICE_KINDS).includes(ipad.kind)) return ipad.kind;
        const r = typeof ipad.role === "string" ? ipad.role : "";
        if (Object.values(DEVICE_KINDS).includes(r)) return r;
        if (r === "spare") return null;
        if (/^レジ/.test(r)) return DEVICE_KINDS.REGISTER;
        if (/キッチン/.test(r)) return DEVICE_KINDS.KITCHEN;
        if (/受け渡し/.test(r)) return DEVICE_KINDS.PICKUP;
        return null;
      }
      function ipadOf(devices, id) {
        return ipadsOf(devices).find((p) => p.id === id) || null;
      }
      var ROLE_WORDS = ["register", "kitchen", "pickup", "spare"];
      function ipadLabel(ipad) {
        if (!ipad) return "";
        const r = typeof ipad.role === "string" && !ROLE_WORDS.includes(ipad.role) ? ipad.role : "";
        return r || ipad.name || ipad.id || "";
      }
      function terminalForIpad(devices, ipadId) {
        const list = devices && Array.isArray(devices.terminals) ? devices.terminals : [];
        return list.find((t) => t && t.ipad && t.ipad === ipadId && typeof t.squareDeviceId === "string" && t.squareDeviceId) || null;
      }
      function registerPrinterFor(devices, ipadId) {
        const list = devices && Array.isArray(devices.printers) ? devices.printers : [];
        return list.find((p) => p && p.active !== false && p.cloudprntId && p.role === "register" && Array.isArray(p.ipads) && p.ipads.includes(ipadId)) || null;
      }
      function registerIpads(devices) {
        return ipadsOf(devices).filter((p) => deviceKind(p) === DEVICE_KINDS.REGISTER);
      }
      function legacyRegisterKey(devices, ipadId) {
        const regs = registerIpads(devices);
        const p = regs.find((x) => x.id === ipadId);
        if (!p) return null;
        const m = /([0-9０-９]+)/.exec(ROLE_WORDS.includes(p.role) ? "" : String(p.role || ""));
        const n = m ? Number(String(m[1]).replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248))) : regs.indexOf(p) + 1;
        return Number.isInteger(n) && n >= 1 ? "r" + n : null;
      }
      function registerLabel(devices, ipadId) {
        const p = ipadOf(devices, ipadId);
        return p ? ipadLabel(p) : String(ipadId || "");
      }
      module.exports = { DEVICE_KINDS, KIND_LABEL, ipadsOf, deviceKind, ipadOf, ipadLabel, terminalForIpad, registerPrinterFor, registerIpads, legacyRegisterKey, registerLabel };
    }
  });

  // app/functions/shared/close.js
  var require_close = __commonJS({
    "app/functions/shared/close.js"(exports, module) {
      "use strict";
      init_proc();
      var { legacyRegisterKey } = require_devices();
      var DENOMS = [1e4, 5e3, 1e3, 500, 100, 50, 10, 5, 1];
      var DENOM_KEYS = DENOMS.map(String);
      var COUNT_MAX = 9999;
      var NOTE_MAX = 200;
      var REGISTER_RE = /^[A-Za-z0-9_-]{1,32}$/;
      var ALERT_YEN_DEFAULT = 1e3;
      function countsProblem(counts) {
        if (!counts || typeof counts !== "object" || Array.isArray(counts)) return "\u91D1\u7A2E\u3054\u3068\u306E\u679A\u6570\u3092\u5165\u308C\u3066\u304F\u3060\u3055\u3044";
        const keys = Object.keys(counts);
        if (keys.length !== DENOM_KEYS.length || !DENOM_KEYS.every((k) => Object.prototype.hasOwnProperty.call(counts, k))) {
          return "\u91D1\u7A2E\u306F 10000\u30FB5000\u30FB1000\u30FB500\u30FB100\u30FB50\u30FB10\u30FB5\u30FB1 \u306E9\u3064\u3092\u5168\u90E8\u5165\u308C\u3066\u304F\u3060\u3055\u3044";
        }
        for (const k of DENOM_KEYS) {
          const v = counts[k];
          if (!Number.isInteger(v) || v < 0 || v > COUNT_MAX) return `${Number(k).toLocaleString("ja-JP")}\u5186\u306E\u679A\u6570\u306F 0\u301C${COUNT_MAX.toLocaleString("ja-JP")} \u306E\u6574\u6570\u306B\u3057\u3066\u304F\u3060\u3055\u3044`;
        }
        return null;
      }
      function countedTotal(counts) {
        return DENOMS.reduce((s, d) => s + d * counts[String(d)], 0);
      }
      function floatFor(store, register, devices) {
        const s = store || {};
        const f = s.floats && typeof s.floats === "object" ? s.floats[register] : void 0;
        if (Number.isInteger(f) && f >= 0) return f;
        const key = devices ? legacyRegisterKey(devices, register) : register === "r1" || register === "r2" ? register : null;
        const legacy = key === "r1" ? s.floatR1 : key === "r2" ? s.floatR2 : void 0;
        return Number.isInteger(legacy) && legacy >= 0 ? legacy : 0;
      }
      function alertYenOf(lockedClose) {
        const a = lockedClose && lockedClose.alertYen;
        return Number.isInteger(a) && a >= 0 ? a : ALERT_YEN_DEFAULT;
      }
      function closeCalc({ counts, float = 0, cashSales = 0, cashRefunds = 0, carried = 0, alertYen = ALERT_YEN_DEFAULT }) {
        const counted = countedTotal(counts);
        const expected = float + cashSales - cashRefunds + carried;
        const diff = counted - expected;
        return { counted, expected, diff, deposit: Math.max(0, counted - float), alert: Math.abs(diff) > alertYen };
      }
      var closeId = (day, register) => `${day}-${register}`;
      module.exports = { DENOMS, DENOM_KEYS, COUNT_MAX, NOTE_MAX, REGISTER_RE, ALERT_YEN_DEFAULT, countsProblem, countedTotal, floatFor, alertYenOf, closeCalc, closeId };
    }
  });

  // app/functions/shared/daily.js
  var require_daily = __commonJS({
    "app/functions/shared/daily.js"(exports, module) {
      "use strict";
      init_proc();
      var { jstParts } = require_businessDay();
      var EXPORT_COLUMNS = [
        { key: "day", label: "\u65E5\u4ED8" },
        { key: "storeId", label: "\u5E97ID" },
        { key: "business", label: "\u4E8B\u696D" },
        { key: "kind", label: "\u884C\u306E\u7A2E\u985E" },
        { key: "sales", label: "\u58F2\u4E0A\u5408\u8A08\uFF08\u7A0E\u8FBC\uFF09", num: true },
        { key: "sales8", label: "8%\u5BFE\u8C61\uFF08\u7A0E\u8FBC\uFF09", num: true },
        { key: "tax8", label: "8%\u306E\u6D88\u8CBB\u7A0E", num: true },
        { key: "sales10", label: "10%\u5BFE\u8C61\uFF08\u7A0E\u8FBC\uFF09", num: true },
        { key: "tax10", label: "10%\u306E\u6D88\u8CBB\u7A0E", num: true },
        { key: "orders", label: "\u4F1A\u8A08\u306E\u6570", num: true },
        { key: "chStore", label: "\u5E97\u982D", num: true },
        { key: "chReserve", label: "\u4E88\u7D04", num: true },
        { key: "chUber", label: "Uber Eats", num: true },
        { key: "chDemaekan", label: "\u51FA\u524D\u9928", num: true },
        { key: "chRocket", label: "\u30ED\u30B1\u30C3\u30C8\u30CA\u30A6", num: true },
        { key: "cash", label: "\u73FE\u91D1", num: true },
        { key: "card", label: "\u30AF\u30EC\u30B8\u30C3\u30C8\u30AB\u30FC\u30C9", num: true },
        { key: "ic", label: "\u4EA4\u901A\u7CFBIC\u30FB\u96FB\u5B50\u30DE\u30CD\u30FC", num: true },
        { key: "qr", label: "QR\u30B3\u30FC\u30C9", num: true },
        { key: "delivery", label: "\u30C7\u30EA\u30D0\u30EA\u30FC\u7CBE\u7B97", num: true },
        { key: "refund", label: "\u8FD4\u91D1", num: true },
        { key: "closeDiff", label: "\u30EC\u30B8\u306E\u904E\u4E0D\u8DB3", num: true },
        { key: "createdAt", label: "\u4F5C\u3063\u305F\u6642\u523B" },
        // 0017：お客さんのアプリで先に払った分（Square のオンライン決済）。今までの列の位置を変えないように一番うしろに足した（AI経理側も同じ列を足す）
        { key: "app", label: "\u30A2\u30D7\u30EA\u6C7A\u6E08", num: true }
      ];
      var EXPORT_HEADER = EXPORT_COLUMNS.map((c) => c.label);
      var ROW_KIND = { NORMAL: "\u901A\u5E38", CORRECTION: "\u8A02\u6B63" };
      var int = (v) => Number.isInteger(v) ? v : 0;
      var pad2 = (n) => String(n).padStart(2, "0");
      function jstStamp(date) {
        const p = jstParts(date);
        return `${p.year}-${pad2(p.month)}-${pad2(p.day)} ${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`;
      }
      function closeDiffTotal(closes) {
        return (closes || []).reduce((s, c) => s + int(c && c.diff), 0);
      }
      var taxOf = (sales, rate) => Math.floor(sales * rate / (100 + rate));
      function refundSplit(taxes, before, amount) {
        const list = (Array.isArray(taxes) ? taxes : []).filter((t) => t && Number.isInteger(t.rate) && Number.isInteger(t.sales)).slice().sort((a, b2) => b2.rate - a.rate);
        const b = before || {};
        let left = amount;
        const out = {};
        for (const t of list) {
          if (left <= 0) break;
          const done = int(b[String(t.rate)] && b[String(t.rate)].sales);
          const rem = t.sales - done;
          if (rem <= 0) continue;
          const take = Math.min(rem, left);
          out[String(t.rate)] = { sales: take, tax: taxOf(rem, t.rate) - taxOf(rem - take, t.rate) };
          left -= take;
        }
        return left === 0 ? out : null;
      }
      function exportValues(daily, { storeId, business, day, closes, now: now2 = /* @__PURE__ */ new Date() }) {
        const d = daily || {};
        const byRate = d.byRate || {}, byMethod = d.byMethod || {}, byChannel = d.byChannel || {};
        const rRate = d.refundByRate || {}, rMethod = d.refundByPayMethod || {}, rChannel = d.refundByChannel || {};
        const rate = (r) => byRate[String(r)] || {};
        const rr = (r) => rRate[String(r)] || {};
        const refund = int(d.refundTotal);
        const m = (k) => int(byMethod[k]) - int(rMethod[k]);
        const ch = (k) => int(byChannel[k]) - int(rChannel[k]);
        return {
          day: day || d.businessDay || "",
          storeId: storeId || "",
          business: business || "",
          kind: ROW_KIND.NORMAL,
          sales: int(d.sales) - refund,
          sales8: int(rate(8).sales) - int(rr(8).sales),
          tax8: int(rate(8).tax) - int(rr(8).tax),
          sales10: int(rate(10).sales) - int(rr(10).sales),
          tax10: int(rate(10).tax) - int(rr(10).tax),
          orders: int(d.orders),
          chStore: ch("store"),
          chReserve: ch("reserve"),
          chUber: ch("uber"),
          chDemaekan: ch("demaekan"),
          chRocket: ch("rocket"),
          cash: m("cash"),
          card: m("card"),
          ic: m("ic"),
          qr: m("qr"),
          delivery: m("delivery"),
          app: m("app"),
          refund,
          closeDiff: closeDiffTotal(closes),
          createdAt: jstStamp(now2)
        };
      }
      function correctionValues(prev, cur, now2 = /* @__PURE__ */ new Date()) {
        const out = { ...cur, kind: ROW_KIND.CORRECTION, createdAt: jstStamp(now2) };
        let changed = false;
        for (const c of EXPORT_COLUMNS) {
          if (!c.num) continue;
          out[c.key] = int(cur[c.key]) - int(prev && prev[c.key]);
          if (out[c.key] !== 0) changed = true;
        }
        return changed ? out : null;
      }
      var rowArray = (values) => EXPORT_COLUMNS.map((c) => values[c.key] == null ? "" : values[c.key]);
      var rowValues = (arr) => Object.fromEntries(EXPORT_COLUMNS.map((c, i) => [c.key, arr ? arr[i] : void 0]));
      var toDate = (v) => v instanceof Date ? v : v && typeof v.toDate === "function" ? v.toDate() : v ? new Date(v) : null;
      var pct = (a, b) => b > 0 ? Math.round((a / b - 1) * 100) : null;
      function lastWeekDay(day) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day));
        if (!m) throw new TypeError("\u55B6\u696D\u65E5\u306F YYYY-MM-DD \u306E\u5F62\u306B\u3057\u3066\u304F\u3060\u3055\u3044: " + day);
        const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - 7 * 24 * 36e5);
        return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`;
      }
      function buildReport({ day, daily, prevDaily, orders = [], stockCounts = {}, soldOuts = [], closes = [], itemNames = {}, partial = false, now: now2 = /* @__PURE__ */ new Date() }) {
        const d = daily || {};
        const sales = int(d.sales), count = int(d.orders), refundTotal = int(d.refundTotal);
        const byHour = {}, byItem = {};
        for (const o of orders) {
          const at = toDate(o.at);
          if (at) {
            const h = jstParts(at).hour;
            byHour[h] = int(byHour[h]) + int(o.total);
          }
          for (const l of o.lines || []) {
            const id = l.id || "open:" + (l.name || "");
            const x = byItem[id] || (byItem[id] = { id: l.id || null, name: l.name || itemNames[l.id] || "", q: 0, amount: 0 });
            x.q += int(l.q);
            x.amount += int(l.amount);
          }
        }
        const ranked = Object.values(byItem).sort((a, b) => b.q - a.q || b.amount - a.amount);
        const hours = Object.keys(byHour).map(Number).sort((a, b) => byHour[b] - byHour[a]);
        const peak = hours.length ? { hour: hours[0], sales: byHour[hours[0]] } : null;
        const prev = prevDaily || null;
        const prevSales = prev ? int(prev.sales) - int(prev.refundTotal) : null;
        const net = sales - refundTotal;
        return {
          businessDay: day,
          builtAt: now2,
          partial,
          nums: {
            sales,
            refundCount: int(d.refundCount),
            refundTotal,
            netSales: net,
            orders: count,
            avg: count > 0 ? Math.round(sales / count) : 0,
            openPriceCount: int(d.openPriceCount),
            openPriceTotal: int(d.openPriceTotal),
            reprintCount: int(d.reprintCount),
            cancelCount: int(d.cancelCount),
            stockAdjustCount: int(d.stockAdjustCount),
            afterClose: { count: int(d.afterClose && d.afterClose.count), sales: int(d.afterClose && d.afterClose.sales) }
          },
          byMethod: { ...d.byMethod || {} },
          byChannel: { ...d.byChannel || {} },
          byMode: { ...d.byMode || {} },
          byRate: { ...d.byRate || {} },
          byHour: Object.fromEntries(Object.keys(byHour).sort((a, b) => a - b).map((h) => [h, byHour[h]])),
          peak,
          topItems: ranked.slice(0, 5),
          lowItems: ranked.length > 5 ? ranked.slice(-3).reverse() : [],
          soldOut: soldOuts.map((s) => ({ itemId: s.itemId, name: itemNames[s.itemId] || s.itemId, at: toDate(s.at) })).filter((s) => s.at).sort((a, b) => a.at - b.at),
          leftovers: Object.keys(stockCounts).filter((id) => int(stockCounts[id]) > 0).map((id) => ({ itemId: id, name: itemNames[id] || id, left: stockCounts[id] })),
          lastWeek: { day: lastWeekDay(day), sales: prevSales, orders: prev ? int(prev.orders) : null, diff: prevSales == null ? null : net - prevSales, pct: prevSales == null ? null : pct(net, prevSales) },
          closes: closes.map((c) => ({ register: c.register, counted: int(c.counted), expected: int(c.expected), diff: int(c.diff), alert: c.alert === true, staffName: c.staffName || null })),
          closeDiff: closeDiffTotal(closes),
          aiText: null
          // AI の文（0014 で作る。数字はこの日報の物だけを使わせる）
        };
      }
      module.exports = { EXPORT_COLUMNS, EXPORT_HEADER, ROW_KIND, jstStamp, closeDiffTotal, refundSplit, taxOf, exportValues, correctionValues, rowArray, rowValues, lastWeekDay, buildReport };
    }
  });

  // app/functions/shared/fontSize.js
  var require_fontSize = __commonJS({
    "app/functions/shared/fontSize.js"(exports, module) {
      "use strict";
      init_proc();
      var FS_LEVELS = [
        { v: "0", name: "\u30B9\u30DE\u30DB\u306B\u5408\u308F\u305B\u308B", k: 1 },
        { v: "1", name: "\u6A19\u6E96", k: 1 },
        { v: "2", name: "\u5927\u304D\u3081", k: 1.3 },
        { v: "3", name: "\u7279\u5927", k: 1.6 },
        { v: "4", name: "\u6700\u5927", k: 2 }
      ];
      var PREFS_KEY = "tsuya-prefs";
      var FS_VALUES = ["0", "1", "2", "3", "4"];
      var FS_MAX_PX = 32;
      var cleanFs = (v) => typeof v === "string" && FS_VALUES.includes(v) ? v : "";
      var bigOf = (ratio) => ratio >= 1.85 ? "3" : ratio >= 1.45 ? "2" : ratio >= 1.15 ? "1" : "0";
      module.exports = { PREFS_KEY, FS_LEVELS, FS_VALUES, FS_MAX_PX, cleanFs, bigOf };
    }
  });

  // app/functions/shared/reserve.js
  var require_reserve = __commonJS({
    "app/functions/shared/reserve.js"(exports, module) {
      "use strict";
      init_proc();
      var { jstParts, businessDay } = require_businessDay();
      var { inWindows } = require_schedule();
      var { cleanFs, PREFS_KEY } = require_fontSize();
      var RESERVE_STATUS = {
        HOLD: "hold",
        // 枠を押さえた（支払い待ち。10分で戻る）
        PAYING: "paying",
        // 支払いを Square に頼んでいる最中
        REVIEW: "review",
        // 支払いの結果が分からない（要確認。枠は押さえたまま）
        FAILED: "failed",
        // 支払いが通らなかった（枠を戻した）
        EXPIRED: "expired",
        // 時間切れ（枠を戻した）
        CONFIRMED: "confirmed",
        // 支払い済み・予約が決まった
        HANDED: "handed",
        // 渡した
        REFUND_PENDING: "refundPending",
        // 取り消した。店長が返金するのを待っている
        REFUNDED: "refunded",
        // 返金した
        NOSHOW: "noshow"
        // 来なかった（返金しない。店の決まり）
      };
      var RESERVE_ORDER_STATUS = { SCHEDULED: "scheduled", CANCELED: "canceled", NOSHOW: "noshow" };
      var STATUS_WORDS = {
        hold: "\u304A\u652F\u6255\u3044\u5F85\u3061",
        paying: "\u304A\u652F\u6255\u3044\u4E2D",
        review: "\u304A\u5E97\u3067\u78BA\u8A8D\u4E2D",
        failed: "\u304A\u652F\u6255\u3044\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F",
        expired: "\u304A\u652F\u6255\u3044\u671F\u9650\u5207\u308C",
        confirmed: "\u53D7\u4ED8\u6E08\u307F",
        handed: "\u304A\u6E21\u3057\u6E08\u307F",
        refundPending: "\u53D6\u308A\u6D88\u3057\uFF08\u8FD4\u91D1\u306E\u624B\u7D9A\u304D\u4E2D\uFF09",
        refunded: "\u53D6\u308A\u6D88\u3057\uFF08\u8FD4\u91D1\u6E08\u307F\uFF09",
        noshow: "\u304A\u53D7\u3051\u53D6\u308A\u304C\u3042\u308A\u307E\u305B\u3093\u3067\u3057\u305F"
      };
      var KITCHEN_WORDS = { scheduled: "\u53D7\u4ED8\u6E08\u307F", accepted: "\u6E96\u5099\u4E2D", kitchen: "\u63E1\u3063\u3066\u3044\u307E\u3059", ready: "\u3067\u304D\u3042\u304C\u308A", handed: "\u304A\u6E21\u3057\u6E08\u307F", canceled: "\u53D6\u308A\u6D88\u3057", noshow: "\u304A\u53D7\u3051\u53D6\u308A\u306A\u3057" };
      var PICKUP_TYPES = ["asap", "slot"];
      var SLOT_LENGTHS = [5, 10, 15, 30];
      var CUTOFF_CHOICES = [15, 30, 45, 60, 90, 120];
      var LEAD_CHOICES = [5, 10, 15, 20, 30];
      var DAYS_CHOICES = [1, 3, 7, 14];
      var HOLD_MS = 10 * 60 * 1e3;
      var NAME_MAX = 20;
      var ITEMS_MAX = 30;
      var LINES_MAX = 20;
      var KEEP_DAYS = 90;
      var PAUSE_MAX_MIN = 180;
      var RESERVE_RATE = { perDevicePerWindow: 5, windowMs: 10 * 60 * 1e3, blockMs: 30 * 60 * 1e3 };
      var OPEN_HOLDS_MAX = 2;
      var TIME_TABS_DEFAULT = [{ name: "\u671D", from: "7:00" }, { name: "\u663C", from: "10:00" }, { name: "\u5348\u5F8C", from: "14:00" }, { name: "\u5915\u65B9", from: "17:00" }];
      var TAB_NAME_MAX = 8;
      var TABS_MAX = 8;
      var BAND_SLOTS = [5, 10, 15, 20, 30];
      var KEEP_MIN = { def: 60, min: 30, max: 180, step: 10 };
      var BANDS_MAX = 6;
      var CAP_MAX = 999;
      function reserveConfig(raw) {
        const r = raw && typeof raw === "object" ? raw : {};
        const int = (v, lo, hi, def) => Number.isInteger(v) && v >= lo && v <= hi ? v : def;
        let cutoff = r.cutoff;
        if (cutoff === "1h") cutoff = 60;
        else if (cutoff === "2h" || cutoff === "prev") cutoff = 120;
        const bands = (Array.isArray(r.bands) ? r.bands : []).map((b) => {
          if (!b || typeof b !== "object") return null;
          const from = toMin(b.from), to = toMin(b.to);
          if (from == null || to == null || to <= from || !Number.isInteger(b.cap) || b.cap < 0 || b.cap > 999) return null;
          return { from: b.from, to: b.to, cap: b.cap };
        }).filter(Boolean).slice(0, 10);
        return {
          on: r.on === true,
          slot: SLOT_LENGTHS.includes(r.slot) ? r.slot : 5,
          cap: int(r.cap, 0, 999, 20),
          peakCap: int(r.peakCap, 0, 999, 10),
          bands,
          per5: int(r.per5, 0, 999, 0),
          cutoff: int(cutoff, 0, 24 * 60, 30),
          days: int(r.days, 1, 14, 7),
          lead: int(r.lead, 0, 120, 15),
          asap: r.asap !== false,
          prepBaseMin: int(r.prepBaseMin, 0, 60, 3),
          prepSecPerItem: int(r.prepSecPerItem, 5, 600, 45),
          noShowRefund: r.noShowRefund === true,
          // お預かりの長さ（0026。分。30〜180・10分きざみ。おかしな値は初期値 60）
          keepMin: Number.isInteger(r.keepMin) && r.keepMin >= KEEP_MIN.min && r.keepMin <= KEEP_MIN.max && r.keepMin % KEEP_MIN.step === 0 ? r.keepMin : KEEP_MIN.def,
          ...withBands(r.tabs)
        };
      }
      function withBands(raw) {
        const timeBands = cleanBands(raw);
        if (timeBands) return { timeBands, tabs: timeBands.map(({ name, from, to }) => ({ name, from, to })) };
        return { timeBands: null, tabs: cleanTabs(raw) };
      }
      function hasBandFields(raw) {
        return Array.isArray(raw) && raw.length > 0 && raw.every((t) => t && typeof t === "object" && "to" in t && "slot" in t && "cap" in t);
      }
      function cleanBands(raw) {
        if (!hasBandFields(raw) || bandsProblem(raw)) return null;
        return raw.map((t) => ({ name: t.name.normalize("NFKC").trim(), from: hm(toMin(t.from)), to: hm(toMin(t.to)), slot: t.slot, cap: t.cap })).sort((a, b) => toMin(a.from) - toMin(b.from));
      }
      function bandsProblem(list, store) {
        if (!Array.isArray(list) || !list.length) return "\u6642\u9593\u5E2F\u30921\u3064\u4EE5\u4E0A\u5165\u308C\u3066\u304F\u3060\u3055\u3044";
        if (list.length > BANDS_MAX) return `\u6642\u9593\u5E2F\u306F${BANDS_MAX}\u3064\u307E\u3067\u3067\u3059`;
        const rows = [];
        for (const t of list) {
          if (!t || typeof t !== "object") return "\u6642\u9593\u5E2F\u306E\u5F62\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093";
          const name = typeof t.name === "string" ? t.name.normalize("NFKC").trim() : "";
          const label = name ? `\u300C${name}\u300D` : "\u540D\u524D\u306E\u7121\u3044\u6642\u9593\u5E2F";
          if (!name || [...name].length > TAB_NAME_MAX || BAD_CHARS.test(name)) return `\u6642\u9593\u5E2F\u306E\u540D\u524D\u306F1\u301C${TAB_NAME_MAX}\u6587\u5B57\u306B\u3057\u3066\u304F\u3060\u3055\u3044\uFF08< > \u306F\u4F7F\u3048\u307E\u305B\u3093\uFF09`;
          const from = toMin(t.from), to = toMin(t.to);
          if (from == null || to == null) return `${label}\u306E\u306F\u3058\u307E\u308A\u3068\u304A\u308F\u308A\u306E\u6642\u523B\u3092\u5165\u308C\u3066\u304F\u3060\u3055\u3044`;
          if (to <= from) return `${label}\u306F\u3001\u304A\u308F\u308A\u3092\u306F\u3058\u307E\u308A\u3088\u308A\u5F8C\u306B\u3057\u3066\u304F\u3060\u3055\u3044`;
          if (!BAND_SLOTS.includes(t.slot)) return `${label}\u306E\u30DE\u30B9\u306E\u6642\u9593\u5E45\u306F ${BAND_SLOTS.join("\u30FB")} \u5206\u304B\u3089\u9078\u3093\u3067\u304F\u3060\u3055\u3044`;
          if (!Number.isInteger(t.cap) || t.cap < 0 || t.cap > CAP_MAX) return `${label}\u306E1\u30DE\u30B9\u306E\u6570\u306F0\u301C${CAP_MAX}\u306B\u3057\u3066\u304F\u3060\u3055\u3044`;
          if ((to - from) % t.slot) return `${label}\u306E\u9577\u3055\uFF08${len(to - from)}\uFF09\u304C ${t.slot}\u5206\u306E\u30DE\u30B9\u3067\u5272\u308A\u5207\u308C\u307E\u305B\u3093\u3002\u6642\u523B\u304B\u6642\u9593\u5E45\u3092\u76F4\u3057\u3066\u304F\u3060\u3055\u3044`;
          rows.push({ name, label, from, to });
        }
        rows.sort((a, b) => a.from - b.from);
        if (new Set(rows.map((r) => r.name)).size !== rows.length) return "\u6642\u9593\u5E2F\u306E\u540D\u524D\u304C\u540C\u3058\u3082\u306E\u304C\u3042\u308A\u307E\u3059\u3002\u5225\u306E\u540D\u524D\u306B\u3057\u3066\u304F\u3060\u3055\u3044";
        for (let i = 1; i < rows.length; i++) {
          const a = rows[i - 1], b = rows[i];
          if (b.from < a.to) return `${b.label}\u304C${a.label}\u3068\u91CD\u306A\u3063\u3066\u3044\u307E\u3059\uFF08${hm(b.from)}\u301C${hm(Math.min(a.to, b.to))}\uFF09`;
          if (b.from > a.to) return `${a.label}\u3068${b.label}\u306E\u9593\uFF08${hm(a.to)}\u301C${hm(b.from)}\uFF09\u304C\u7A7A\u3044\u3066\u3044\u307E\u3059\u3002\u7D9A\u3051\u3066\u4E26\u3079\u3066\u304F\u3060\u3055\u3044`;
        }
        if (store) {
          const open = toMin(store.open) ?? 600, close = toMin(store.close) ?? 1140;
          const first = rows[0], lastRow = rows[rows.length - 1];
          if (first.from < open) return `${first.label}\u306E\u306F\u3058\u307E\u308A\uFF08${hm(first.from)}\uFF09\u304C\u958B\u5E97\uFF08${hm(open)}\uFF09\u306E\u524D\u3067\u3059`;
          if (lastRow.to > close) return `${lastRow.label}\u306E\u304A\u308F\u308A\uFF08${hm(lastRow.to)}\uFF09\u304C\u9589\u5E97\uFF08${hm(close)}\uFF09\u306E\u5F8C\u3067\u3059`;
        }
        return null;
      }
      function len(min) {
        const h = Math.floor(min / 60), m = min % 60;
        return (h ? h + "\u6642\u9593" : "") + (m ? m + "\u5206" : "");
      }
      function bandsFromLegacy(cfg, store) {
        const open = toMin(store && store.open) ?? 600, close = toMin(store && store.close) ?? 1140;
        const tabs = cleanTabs(cfg.tabs);
        const out = [];
        tabs.forEach((t, i) => {
          const from = Math.max(open, toMin(t.from)), to = Math.min(close, i + 1 < tabs.length ? toMin(tabs[i + 1].from) : close);
          if (to <= from) return;
          const slot = BAND_SLOTS.find((w) => w === cfg.slot && (to - from) % w === 0) || 5;
          out.push({ name: t.name, from: hm(from), to: hm(to), slot, cap: cfg.cap });
        });
        if (out.length && toMin(out[0].from) > open) out[0].from = hm(open);
        return out;
      }
      function cleanTabs(raw) {
        const seen = /* @__PURE__ */ new Set();
        const out = (Array.isArray(raw) ? raw : []).map((t) => {
          if (!t || typeof t !== "object" || typeof t.name !== "string") return null;
          const name = t.name.normalize("NFKC").trim();
          const from = toMin(t.from);
          if (!name || [...name].length > TAB_NAME_MAX || BAD_CHARS.test(name) || from == null) return null;
          const to = toMin(t.to);
          return { name, from: hm(from), min: from, ...to != null && to > from ? { to: hm(to) } : {} };
        }).filter(Boolean).sort((a, b) => a.min - b.min).filter((t) => seen.has(t.min) ? false : (seen.add(t.min), true)).slice(0, TABS_MAX);
        const list = out.length ? out : TIME_TABS_DEFAULT.map((t) => ({ ...t, min: toMin(t.from) }));
        return list.map(({ name, from, to }) => to ? { name, from, to } : { name, from });
      }
      function slotTabs(tabs, slots) {
        const t = cleanTabs(tabs).map((x) => ({ ...x, min: toMin(x.from), slots: [] }));
        for (const s of slots || []) {
          let k = 0;
          for (let i = 0; i < t.length; i++) if (s.min >= t[i].min) k = i;
          t[k].slots.push(s);
        }
        return t.map((x, i) => ({ name: x.name, from: x.from, to: x.to || (i + 1 < t.length ? t[i + 1].from : null), slots: x.slots })).filter((x) => x.slots.length);
      }
      function toMin(s) {
        if (typeof s !== "string" || !/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(s)) return null;
        const [h, m] = s.split(":").map(Number);
        return h * 60 + m;
      }
      var pad2 = (n) => String(n).padStart(2, "0");
      var dayMin = (m) => (m % 1440 + 1440) % 1440;
      function hm(min) {
        return `${Math.floor(min / 60)}:${pad2(min % 60)}`;
      }
      function hhmm(min) {
        return `${pad2(Math.floor(min / 60))}${pad2(min % 60)}`;
      }
      function jstDate(day, min) {
        return /* @__PURE__ */ new Date(`${day}T${pad2(Math.floor(min / 60))}:${pad2(min % 60)}:00+09:00`);
      }
      function jstDay(date) {
        const p = jstParts(date);
        return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
      }
      function jstMin(date) {
        const p = jstParts(date);
        return p.hour * 60 + p.minute;
      }
      function addDays(day, n) {
        const t = (/* @__PURE__ */ new Date(`${day}T00:00:00Z`)).getTime() + n * 864e5;
        const d = new Date(t);
        return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
      }
      var DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
      function slotStarts(store, cfg) {
        const open = toMin(store && store.open) ?? 600, close = toMin(store && store.close) ?? 1140;
        const out = [];
        if (cfg.timeBands) {
          for (const b of cfg.timeBands) {
            if (!b.cap) continue;
            const end = Math.min(toMin(b.to), close);
            for (let m = toMin(b.from); m + b.slot <= end; m += b.slot) if (m >= open) out.push(m);
          }
          return out;
        }
        for (let m = Math.ceil(open / cfg.slot) * cfg.slot; m + cfg.slot <= close; m += cfg.slot) out.push(m);
        return out;
      }
      function bandAt(cfg, min) {
        return (cfg.timeBands || []).find((b) => min >= toMin(b.from) && min < toMin(b.to)) || null;
      }
      function slotOf(cfg, min) {
        const b = bandAt(cfg, min);
        if (b) {
          const f = toMin(b.from);
          return { start: f + Math.floor((min - f) / b.slot) * b.slot, width: b.slot, band: b };
        }
        return { start: Math.floor(min / cfg.slot) * cfg.slot, width: cfg.slot, band: null };
      }
      function sumRange(map, start, width) {
        let n = 0;
        if (!map || typeof map !== "object") return 0;
        for (const [k, v] of Object.entries(map)) {
          if (!/^\d{4}$/.test(k) || !Number.isInteger(v)) continue;
          const m = Number(k.slice(0, 2)) * 60 + Number(k.slice(2));
          if (m >= start && m < start + width) n += v;
        }
        return n;
      }
      function slotUsed(cfg, slotsDoc, min) {
        const s = slotOf(cfg, min);
        return sumRange(slotsDoc && slotsDoc.items, s.start, s.width);
      }
      function slotCap(cfg, schedule, day, min) {
        const tb = bandAt(cfg, min);
        if (tb) return tb.cap;
        const b = cfg.bands.find((x) => min >= toMin(x.from) && min < toMin(x.to));
        if (b) return b.cap;
        if (schedule && inWindows(schedule, jstDate(day, min))) return cfg.peakCap;
        return cfg.cap;
      }
      function bucket5(min) {
        return hhmm(Math.floor(min / 5) * 5);
      }
      function kitchenCount(pricedLines) {
        return (pricedLines || []).reduce((s, l) => s + (l && l.kind !== "shelf" && l.kind !== "open" ? Number(l.q) || 0 : 0), 0);
      }
      function waitMinutes(cfg, queueItems, myItems) {
        const q = Math.max(0, Number(queueItems) || 0), mine2 = Math.max(0, Number(myItems) || 0);
        const raw = cfg.prepBaseMin + (q + mine2) * cfg.prepSecPerItem / 60;
        return Math.max(5, Math.ceil(raw / 5) * 5);
      }
      function pausedAt(live, now2) {
        const u = live && live.pausedUntil;
        const t = u instanceof Date ? u.getTime() : u && typeof u.toDate === "function" ? u.toDate().getTime() : u ? new Date(u).getTime() : 0;
        return !!t && t > now2.getTime();
      }
      function checkPickup(pickup, { cfg, store, now: now2, cutoff = "04:00", waitMin = 5 }) {
        const p = pickup && typeof pickup === "object" ? pickup : {};
        if (!PICKUP_TYPES.includes(p.type)) return { ok: false, code: "bad-pickup" };
        const today = businessDay(now2, cutoff);
        const open = toMin(store && store.open) ?? 600, close = toMin(store && store.close) ?? 1140;
        if (p.type === "asap") {
          if (!cfg.asap) return { ok: false, code: "asap-off" };
          const at2 = new Date(now2.getTime() + waitMin * 6e4);
          const day = jstDay(now2), min2 = jstMin(now2);
          if (day !== today || min2 < open || jstMin(at2) >= close || jstDay(at2) !== day) return { ok: false, code: "closed-now" };
          return { ok: true, type: "asap", day, min: jstMin(at2), at: at2, waitMin };
        }
        if (typeof p.day !== "string" || !DAY_RE.test(p.day) || toMin(p.time) == null) return { ok: false, code: "bad-pickup" };
        const min = toMin(p.time);
        if (!slotStarts(store, cfg).includes(min)) return { ok: false, code: "bad-pickup" };
        const last = addDays(today, cfg.days - 1);
        if (p.day < today || p.day > last) return { ok: false, code: "out-of-days" };
        const at = jstDate(p.day, min);
        if (at.getTime() - now2.getTime() < cfg.cutoff * 6e4) return { ok: false, code: "past-cutoff" };
        return { ok: true, type: "slot", day: p.day, min, at };
      }
      function slotRoom({ cfg, schedule, day, min, slotsDoc, need }) {
        const s = slotOf(cfg, min);
        const key = hhmm(s.start);
        const used = sumRange(slotsDoc && slotsDoc.items, s.start, s.width);
        const cap = slotCap(cfg, schedule, day, s.start);
        const left = Math.max(0, cap - used);
        if (need > left) return { ok: false, code: "slot-full", left, cap, key };
        if (cfg.per5 > 0) {
          const b5 = Math.floor(min / 5) * 5;
          const [from, width, max] = s.band ? [s.start, s.width, cfg.per5 * (s.width / 5)] : [b5, 5, cfg.per5];
          const n5 = sumRange(slotsDoc && slotsDoc.orders5, from, width);
          if (n5 + 1 > max) return { ok: false, code: "busy-5min", left, cap, key };
        }
        return { ok: true, left, cap, key };
      }
      var LIVE_RESERVATION = ["hold", "paying", "review", "confirmed"];
      function offGrid(reservations, cfg, store) {
        const starts = new Set(slotStarts(store, cfg));
        return (reservations || []).filter((r) => r && r.type === "slot" && LIVE_RESERVATION.includes(r.status) && Number.isInteger(r.pickupMin) && !starts.has(r.pickupMin));
      }
      function slotList({ cfg, store, schedule, day, slotsDoc, now: now2, need = 0 }) {
        return slotStarts(store, cfg).map((min) => {
          const at = jstDate(day, min);
          const open = at.getTime() - now2.getTime() >= cfg.cutoff * 6e4;
          const room = slotRoom({ cfg, schedule, day, min, slotsDoc, need: Math.max(need, 1) });
          return {
            time: hm(min),
            min,
            open,
            left: room.left,
            cap: room.cap,
            ok: open && room.ok,
            why: !open ? "closed" : room.ok ? "ok" : room.code,
            big: need > room.cap,
            cancelBy: hm(dayMin(min - cfg.cutoff)),
            keepBy: hm(dayMin(min + cfg.keepMin))
          };
        });
      }
      var BAD_CHARS = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿<>]/;
      var NAME_CHARS = /^[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}A-Za-z0-9 ー・]+$/u;
      function nameProblem(s) {
        if (typeof s !== "string") return "bad-name";
        const t = s.normalize("NFKC").trim();
        if (!t || [...t].length > NAME_MAX) return "bad-name";
        if (BAD_CHARS.test(t) || !NAME_CHARS.test(t)) return "bad-name-chars";
        return null;
      }
      function cleanName(s) {
        return nameProblem(s) ? null : s.normalize("NFKC").trim();
      }
      function linesProblem(lines) {
        if (!Array.isArray(lines) || lines.length < 1) return "\u30AB\u30FC\u30C8\u304C\u7A7A\u3067\u3059";
        if (lines.length > LINES_MAX) return `1\u56DE\u306E\u3054\u6CE8\u6587\u306F${LINES_MAX}\u884C\u307E\u3067\u3067\u3059`;
        for (const l of lines) {
          if (!l || typeof l !== "object" || typeof l.id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(l.id) || l.open) return "\u5546\u54C1\u306E\u6307\u5B9A\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093";
          if (!Number.isInteger(l.q) || l.q < 1 || l.q > ITEMS_MAX) return `\u6570\u306F1\u301C${ITEMS_MAX}\u306B\u3057\u3066\u304F\u3060\u3055\u3044`;
          if (l.opts != null && (!Array.isArray(l.opts) || l.opts.length > 10 || l.opts.some((o) => typeof o !== "string" || o.length > 64))) return "\u30AA\u30D7\u30B7\u30E7\u30F3\u306E\u6307\u5B9A\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093";
        }
        return null;
      }
      function cleanLines(lines) {
        return lines.map((l) => ({ id: l.id, q: l.q, opts: Array.isArray(l.opts) ? l.opts.slice() : [] }));
      }
      var CART_KEEP_MS = 30 * 60 * 1e3;
      var CART_KEY = "tsuya-cart";
      var ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
      var cartLine = (l) => ({ id: l.id, q: l.q, opts: Array.isArray(l.opts) ? l.opts.slice() : [] });
      function cartToKeep(cart, items, at) {
        const byId = new Map((items || []).map((i) => [i.id, i]));
        const lines = (cart || []).slice(0, LINES_MAX).map((l) => ({ ...cartLine(l), name: String((byId.get(l.id) || {}).name || "").slice(0, 40) }));
        return lines.length ? { v: 1, at, lines } : null;
      }
      function cartFromKept(raw, now2) {
        let k = raw;
        if (typeof raw === "string") {
          try {
            k = JSON.parse(raw);
          } catch (e) {
            return null;
          }
        }
        if (!k || typeof k !== "object" || k.v !== 1 || !Number.isFinite(k.at) || !Array.isArray(k.lines)) return null;
        const t = now2 instanceof Date ? now2.getTime() : now2;
        if (t - k.at > CART_KEEP_MS || k.at - t > 6e4) return null;
        if (!k.lines.length || k.lines.length > LINES_MAX) return null;
        const lines = [];
        for (const l of k.lines) {
          if (!l || typeof l !== "object" || typeof l.id !== "string" || !ID_RE.test(l.id) || !Number.isInteger(l.q) || l.q < 1 || l.q > ITEMS_MAX) return null;
          if (l.opts != null && (!Array.isArray(l.opts) || l.opts.length > 10 || l.opts.some((o) => typeof o !== "string" || !ID_RE.test(o)))) return null;
          lines.push({ id: l.id, q: l.q, opts: (l.opts || []).slice(), name: typeof l.name === "string" ? l.name.slice(0, 40) : "" });
        }
        return { at: k.at, lines };
      }
      function cartAgainstMenu(lines, menu) {
        const items = new Map((menu && menu.items || []).map((i) => [i.id, i]));
        const opts = new Set((menu && menu.opts || []).map((o) => o.id));
        const cart = [], gone = [];
        let optsGone = false;
        for (const l of lines || []) {
          const it = items.get(l.id);
          if (!it) {
            gone.push(l);
            continue;
          }
          const ok2 = (l.opts || []).filter((o) => opts.has(o) && Array.isArray(it.opts) && it.opts.includes(o));
          if (ok2.length !== (l.opts || []).length) optsGone = true;
          const key = ok2.slice().sort().join();
          const same = cart.find((x) => x.id === l.id && x.opts.slice().sort().join() === key);
          if (same) same.q = Math.min(ITEMS_MAX, same.q + l.q);
          else cart.push({ id: l.id, q: l.q, opts: ok2 });
        }
        return { cart, gone, optsGone };
      }
      var POPULAR_MAX = 8;
      var POPULAR_TITLE_MAX = 20;
      function cleanPopular(raw) {
        if (!raw || typeof raw !== "object" || Array.isArray(raw) || !Array.isArray(raw.items)) return null;
        const t = typeof raw.title === "string" ? raw.title.normalize("NFKC").trim() : "";
        const title = t && [...t].length <= POPULAR_TITLE_MAX && !BAD_CHARS.test(t) ? t : "\u4EBA\u6C17";
        const items = [];
        for (const id of raw.items) {
          if (typeof id === "string" && ID_RE.test(id) && !items.includes(id)) items.push(id);
          if (items.length >= POPULAR_MAX) break;
        }
        return items.length ? { title, items } : null;
      }
      function popularOf(raw, menuItems) {
        const p = cleanPopular(raw);
        if (!p) return null;
        const have = new Set((menuItems || []).map((i) => i.id));
        const items = p.items.filter((id) => have.has(id));
        return items.length ? { title: p.title, items } : null;
      }
      var SET_PARTS = ["onigiri", "miso", "tonjiru", "karaage"];
      var ITEM_ARTS = ["onigiri", "miso", "tonjiru", "tamagoyaki", "karaage", "tea-green", "tea-hoji"];
      var cleanArt = (v) => ITEM_ARTS.includes(v) ? v : "";
      var PARTS_MAX = 6;
      function cleanParts(raw) {
        if (!Array.isArray(raw)) return [];
        return raw.filter((x) => SET_PARTS.includes(x)).slice(0, PARTS_MAX);
      }
      function slotWeight(item) {
        const parts = cleanParts(item && item.parts);
        if (!parts.length) return 1;
        return parts.filter((p) => p === "onigiri").length || 1;
      }
      function slotNeed(lines, items) {
        const get = (id) => items instanceof Map ? items.get(id) : items && Object.prototype.hasOwnProperty.call(items, id) ? items[id] : null;
        let n = 0;
        for (const l of lines || []) {
          if (!l || typeof l.id !== "string") continue;
          const it = get(l.id);
          if (!it || typeof it !== "object") continue;
          const kind = it.kind || l.kind;
          if (kind === "shelf" || kind === "open") continue;
          const q = Number.isInteger(l.q) && l.q > 0 ? l.q : 0;
          n += q * slotWeight(it);
        }
        return n;
      }
      function heldCount(r) {
        return r && Number.isInteger(r.items) && r.items >= 0 ? r.items : 0;
      }
      var BADGE_MAX = 4;
      function cleanBadge(raw) {
        if (typeof raw !== "string") return "";
        const t = raw.normalize("NFKC").trim();
        return t && [...t].length <= BADGE_MAX && !BAD_CHARS.test(t) ? t : "";
      }
      function cleanPrefTab(t) {
        if (typeof t !== "string") return "";
        const n = t.normalize("NFKC").trim();
        return n && [...n].length <= TAB_NAME_MAX && !BAD_CHARS.test(n) ? n : "";
      }
      var LAST_PAY_METHODS = ["applePay", "googlePay", "card", "paypay"];
      var cleanLastPay = (v) => LAST_PAY_METHODS.includes(v) ? v : "";
      function prefsToKeep(p) {
        const x = p && typeof p === "object" ? p : {};
        const out = { v: 1, name: cleanName(x.name) || "", pick: PICKUP_TYPES.includes(x.pick) ? x.pick : "", tab: cleanPrefTab(x.tab), lastPay: cleanLastPay(x.lastPay), fs: cleanFs(x.fs), fsAsked: x.fsAsked === true };
        return out.name || out.pick || out.tab || out.lastPay || out.fs || out.fsAsked ? out : null;
      }
      function prefsFromKept(raw) {
        let k = raw;
        if (typeof raw === "string") {
          try {
            k = JSON.parse(raw);
          } catch (e) {
            return null;
          }
        }
        if (!k || typeof k !== "object" || k.v !== 1) return null;
        return { name: cleanName(k.name) || "", pick: PICKUP_TYPES.includes(k.pick) ? k.pick : "", tab: cleanPrefTab(k.tab), lastPay: cleanLastPay(k.lastPay), fs: cleanFs(k.fs), fsAsked: k.fsAsked === true };
      }
      function readyText(noText) {
        return "\u756A\u53F7 " + noText + " \u304C\u3067\u304D\u3042\u304C\u308A\u307E\u3057\u305F\u3002\u30B9\u30BF\u30C3\u30D5\u306B\u753B\u9762\u3092\u898B\u305B\u3066\u304A\u53D7\u3051\u53D6\u308A\u304F\u3060\u3055\u3044";
      }
      function appNoText(n) {
        return "A" + String(n).padStart(2, "0");
      }
      var asDate = (v) => v == null ? null : v instanceof Date ? v : typeof v.toDate === "function" ? v.toDate() : new Date(v);
      function cancelDeadline(r, cfg) {
        if (!r || r.type !== "slot") return null;
        const at = asDate(r.pickupAt);
        return at && !Number.isNaN(at.getTime()) ? new Date(at.getTime() - cfg.cutoff * 6e4) : null;
      }
      function customerCanCancel(r, cfg, now2) {
        if (!r || r.status !== RESERVE_STATUS.CONFIRMED || r.type !== "slot") return false;
        if (r.orderStatus && r.orderStatus !== RESERVE_ORDER_STATUS.SCHEDULED) return false;
        const d = cancelDeadline(r, cfg);
        return !!d && now2.getTime() <= d.getTime();
      }
      function keepUntilOf(r, cfg, readyAt) {
        const ms = cfg.keepMin * 6e4, ready2 = asDate(readyAt), pick = asDate(r && r.pickupAt);
        if (!r) return null;
        if (r.type === "slot") {
          if (!pick) return null;
          const base = ready2 && ready2.getTime() > pick.getTime() ? ready2 : pick;
          return new Date(base.getTime() + ms);
        }
        return ready2 ? new Date(ready2.getTime() + ms) : null;
      }
      function salesDayOf({
        pickupDay
        /* , paidDay */
      }) {
        return pickupDay;
      }
      function refundDayOf(saleDay, today) {
        return saleDay > today ? saleDay : today;
      }
      var COUNTED = ["confirmed", "handed"];
      function forecastCounts(reservations, untilMin = 11 * 60) {
        const by = /* @__PURE__ */ new Map();
        let orders = 0;
        for (const r of reservations || []) {
          if (!r || !COUNTED.includes(r.status) || !(Number(r.pickupMin) < untilMin)) continue;
          orders++;
          for (const l of r.lines || []) {
            const k = l.id || l.name;
            const cur = by.get(k) || { id: l.id || null, name: l.name || "", q: 0 };
            cur.q += Number(l.q) || 0;
            by.set(k, cur);
          }
        }
        return { orders, items: [...by.values()].sort((a, b) => b.q - a.q || String(a.name).localeCompare(String(b.name))) };
      }
      var RESERVE_REJECT = {
        "reserve-off": "\u305F\u3060\u3044\u307E\u30A2\u30D7\u30EA\u306E\u3054\u6CE8\u6587\u306F\u53D7\u3051\u4ED8\u3051\u3066\u3044\u307E\u305B\u3093",
        "paused": "\u305F\u3060\u3044\u307E\u6DF7\u307F\u5408\u3063\u3066\u3044\u308B\u305F\u3081\u3001\u53D7\u4ED8\u3092\u6B62\u3081\u3066\u3044\u307E\u3059\u3002\u5C11\u3057\u5F85\u3063\u3066\u304B\u3089\u304A\u8A66\u3057\u304F\u3060\u3055\u3044",
        "asap-off": "\u300C\u4ECA\u3059\u3050\u300D\u306F\u53D7\u3051\u4ED8\u3051\u3066\u3044\u307E\u305B\u3093\u3002\u6642\u9593\u3092\u6C7A\u3081\u3066\u3054\u4E88\u7D04\u304F\u3060\u3055\u3044",
        "closed-now": "\u55B6\u696D\u6642\u9593\u5916\u3067\u3059\u3002\u53D7\u3051\u53D6\u308A\u6642\u9593\u3092\u9078\u3093\u3067\u3054\u4E88\u7D04\u304F\u3060\u3055\u3044",
        "bad-pickup": "\u53D7\u3051\u53D6\u308A\u306E\u6642\u9593\u3092\u9078\u3073\u76F4\u3057\u3066\u304F\u3060\u3055\u3044",
        "out-of-days": "\u305D\u306E\u65E5\u306F\u307E\u3060\u4E88\u7D04\u3067\u304D\u307E\u305B\u3093",
        "past-cutoff": "\u7DE0\u3081\u5207\u308A\u3092\u904E\u304E\u3066\u3044\u307E\u3059\u3002\u307B\u304B\u306E\u6642\u9593\u3092\u9078\u3093\u3067\u304F\u3060\u3055\u3044",
        "slot-full": "\u305D\u306E\u6642\u9593\u306F\u3044\u3063\u3071\u3044\u3067\u3059\u3002\u307B\u304B\u306E\u6642\u9593\u3092\u9078\u3093\u3067\u304F\u3060\u3055\u3044",
        "busy-5min": "\u305D\u306E\u6642\u9593\u306F\u3054\u6CE8\u6587\u304C\u96C6\u4E2D\u3057\u3066\u3044\u307E\u3059\u3002\u524D\u5F8C\u306E\u6642\u9593\u3092\u9078\u3093\u3067\u304F\u3060\u3055\u3044",
        "too-many": `\u304A\u306B\u304E\u308A${ITEMS_MAX}\u500B\u3092\u3053\u3048\u308B\u3054\u6CE8\u6587\u306F\u3001\u304A\u5E97\u306B\u304A\u96FB\u8A71\u3067\u3054\u76F8\u8AC7\u304F\u3060\u3055\u3044`,
        "bad-name": `\u304A\u540D\u524D\u30921\u301C${NAME_MAX}\u6587\u5B57\u3067\u5165\u308C\u3066\u304F\u3060\u3055\u3044\uFF08\u8A18\u53F7\u306E < > \u306F\u4F7F\u3048\u307E\u305B\u3093\uFF09`,
        "bad-name-chars": "\u304A\u540D\u524D\u306B\u4F7F\u3048\u306A\u3044\u6587\u5B57\u304C\u3042\u308A\u307E\u3059\u3002\u304B\u306A\u30FB\u6F22\u5B57\u30FB\u82F1\u6570\u5B57\u3067\u5165\u308C\u3066\u304F\u3060\u3055\u3044",
        "bad-lines": "\u3054\u6CE8\u6587\u306E\u4E2D\u8EAB\u3092\u78BA\u304B\u3081\u3066\u304F\u3060\u3055\u3044",
        "rate-limited": "\u3054\u6CE8\u6587\u304C\u7D9A\u3044\u305F\u305F\u3081\u3001\u4E00\u6642\u7684\u306B\u53D7\u3051\u4ED8\u3051\u3066\u3044\u307E\u305B\u3093\u3002\u3057\u3070\u3089\u304F\u3057\u3066\u304B\u3089\u304A\u8A66\u3057\u304F\u3060\u3055\u3044",
        "too-many-holds": "\u304A\u652F\u6255\u3044\u304C\u6E08\u3093\u3067\u3044\u306A\u3044\u3054\u6CE8\u6587\u304C\u3042\u308A\u307E\u3059\u3002\u5148\u306B\u304A\u652F\u6255\u3044\u3092\u6E08\u307E\u305B\u308B\u304B\u3001\u5C11\u3057\u5F85\u3063\u3066\u304F\u3060\u3055\u3044",
        "hold-expired": "\u304A\u652F\u6255\u3044\u306E\u671F\u9650\u304C\u5207\u308C\u307E\u3057\u305F\u3002\u53D7\u3051\u53D6\u308A\u6642\u9593\u3092\u9078\u3073\u76F4\u3057\u3066\u304F\u3060\u3055\u3044",
        "pay-declined": "\u304A\u652F\u6255\u3044\u304C\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u307B\u304B\u306E\u304A\u652F\u6255\u3044\u65B9\u6CD5\u3067\u304A\u8A66\u3057\u304F\u3060\u3055\u3044",
        "pay-unknown": "\u304A\u652F\u6255\u3044\u3092\u78BA\u8A8D\u3057\u3066\u3044\u307E\u3059\u3002\u3053\u306E\u307E\u307E\u304A\u5F85\u3061\u304F\u3060\u3055\u3044",
        "pay-error": "\u304A\u652F\u6255\u3044\u306E\u6E96\u5099\u304C\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u5C11\u3057\u5F85\u3063\u3066\u304B\u3089\u304A\u8A66\u3057\u304F\u3060\u3055\u3044",
        "source-used": "\u3082\u3046\u4E00\u5EA6\u300C\u652F\u6255\u3046\u300D\u3092\u62BC\u3057\u3066\u304F\u3060\u3055\u3044",
        "cancel-closed": "\u7DE0\u3081\u5207\u308A\u3092\u904E\u304E\u305F\u305F\u3081\u3001\u30A2\u30D7\u30EA\u3067\u306F\u53D6\u308A\u6D88\u305B\u307E\u305B\u3093\u3002\u304A\u5E97\u306B\u304A\u96FB\u8A71\u304F\u3060\u3055\u3044"
      };
      module.exports = {
        RESERVE_STATUS,
        RESERVE_ORDER_STATUS,
        STATUS_WORDS,
        KITCHEN_WORDS,
        PICKUP_TYPES,
        SLOT_LENGTHS,
        CUTOFF_CHOICES,
        LEAD_CHOICES,
        DAYS_CHOICES,
        HOLD_MS,
        NAME_MAX,
        ITEMS_MAX,
        LINES_MAX,
        KEEP_DAYS,
        PAUSE_MAX_MIN,
        RESERVE_RATE,
        OPEN_HOLDS_MAX,
        RESERVE_REJECT,
        PREFS_KEY,
        prefsToKeep,
        prefsFromKept,
        LAST_PAY_METHODS,
        KEEP_MIN,
        keepUntilOf,
        cancelDeadline,
        ITEM_ARTS,
        cleanArt,
        readyText,
        TIME_TABS_DEFAULT,
        TAB_NAME_MAX,
        TABS_MAX,
        cleanTabs,
        slotTabs,
        BAND_SLOTS,
        BANDS_MAX,
        CAP_MAX,
        cleanBands,
        bandsProblem,
        bandsFromLegacy,
        hasBandFields,
        bandAt,
        slotOf,
        sumRange,
        slotUsed,
        offGrid,
        CART_KEEP_MS,
        CART_KEY,
        cartToKeep,
        cartFromKept,
        cartAgainstMenu,
        POPULAR_MAX,
        POPULAR_TITLE_MAX,
        cleanPopular,
        popularOf,
        SET_PARTS,
        PARTS_MAX,
        cleanParts,
        BADGE_MAX,
        cleanBadge,
        slotWeight,
        slotNeed,
        heldCount,
        reserveConfig,
        toMin,
        hm,
        hhmm,
        jstDate,
        jstDay,
        jstMin,
        addDays,
        slotStarts,
        slotCap,
        bucket5,
        kitchenCount,
        waitMinutes,
        pausedAt,
        checkPickup,
        slotRoom,
        slotList,
        nameProblem,
        cleanName,
        linesProblem,
        cleanLines,
        appNoText,
        customerCanCancel,
        salesDayOf,
        refundDayOf,
        forecastCounts
      };
    }
  });

  // app/functions/shared/index.js
  var require_shared = __commonJS({
    "app/functions/shared/index.js"(exports, module) {
      "use strict";
      init_proc();
      module.exports = {
        ...require_businessDay(),
        ...require_aiFields(),
        ...require_defaults(),
        ...require_paths(),
        ...require_price(),
        ...require_order(),
        ...require_orderStatus(),
        ...require_schedule(),
        ...require_printer(),
        ...require_printLayout(),
        ...require_limits(),
        ...require_close(),
        ...require_daily(),
        ...require_devices(),
        ...require_reserve(),
        ...require_storeInfo()
      };
    }
  });

  // app/functions/lib/square.js
  var require_square = __commonJS({
    "app/functions/lib/square.js"(exports, module) {
      "use strict";
      init_proc();
      var crypto = require_crypto_shim();
      var SQUARE_VERSION = "2026-09-16";
      var LOCAL_HOSTS = ["127.0.0.1", "localhost", "[::1]", "::1"];
      var SquareError = class extends Error {
        // kind：'http'（Square が断った。status あり）／'network'（つながらない・時間切れ。届いたか分からない）／'guard'（本物につなごうとした）
        constructor(kind, message, { status = null, errors = null } = {}) {
          super(message);
          this.kind = kind;
          this.status = status;
          this.errors = errors;
        }
        // 「Square に届かなかった・届いたか分からない」もの（同じ idempotency_key でやり直してよい）
        get retryable() {
          return this.kind === "network" || this.kind === "http" && (this.status >= 500 || this.status === 429);
        }
      };
      function isLocal(url) {
        try {
          return LOCAL_HOSTS.includes(new URL(url).hostname);
        } catch (e) {
          return false;
        }
      }
      function inEmulatorOrTest(env = process.env) {
        return env.FUNCTIONS_EMULATOR === "true" || !!env.FIRESTORE_EMULATOR_HOST || env.NODE_ENV === "test" || !!env.SQUARE_MOCK_ONLY;
      }
      function resolveBaseUrl({ env = process.env, configured = "" } = {}) {
        if (inEmulatorOrTest(env)) {
          const u = env.SQUARE_BASE_URL;
          if (!u || !isLocal(u)) throw new SquareError("guard", "\u30A8\u30DF\u30E5\u30EC\u30FC\u30BF\u30FC\u30FB\u30C6\u30B9\u30C8\u306E\u4E2D\u3067\u306F\u3001\u624B\u5143\u306E\u307E\u306D\u306E Square\uFF08SQUARE_BASE_URL=http://127.0.0.1:\u2026\uFF09\u306B\u3057\u304B\u3064\u306A\u304E\u307E\u305B\u3093");
          return u.replace(/\/+$/, "");
        }
        let url = null;
        try {
          url = new URL(configured);
        } catch (e) {
          url = null;
        }
        if (!url || url.protocol !== "https:" || isLocal(configured)) throw new SquareError("guard", "Square \u306E\u4F4F\u6240\uFF08SQUARE_API_BASE_URL\uFF09\u304C\u672C\u756A\u306E\u8A2D\u5B9A\u306B\u3042\u308A\u307E\u305B\u3093");
        return configured.replace(/\/+$/, "");
      }
      function makeClient({ token, baseUrl, timeoutMs = 1e4, fetchImpl = globalThis.fetch, env = process.env }) {
        if (!token) throw new SquareError("guard", "Square \u306E\u9375\u304C\u3042\u308A\u307E\u305B\u3093\uFF08\u79D8\u5BC6\u306E\u91D1\u5EAB\u306B\u5165\u308C\u3066\u304F\u3060\u3055\u3044\uFF09");
        if (inEmulatorOrTest(env) && !isLocal(baseUrl)) throw new SquareError("guard", "\u30A8\u30DF\u30E5\u30EC\u30FC\u30BF\u30FC\u30FB\u30C6\u30B9\u30C8\u306E\u4E2D\u3067\u306F\u3001\u672C\u7269\u306E Square \u306B\u3064\u306A\u304E\u307E\u305B\u3093");
        async function call(method, path, body) {
          const url = baseUrl + path;
          if (inEmulatorOrTest(env) && !isLocal(url)) throw new SquareError("guard", "\u30A8\u30DF\u30E5\u30EC\u30FC\u30BF\u30FC\u30FB\u30C6\u30B9\u30C8\u306E\u4E2D\u3067\u306F\u3001\u672C\u7269\u306E Square \u306B\u3064\u306A\u304E\u307E\u305B\u3093");
          let res;
          try {
            res = await fetchImpl(url, {
              method,
              headers: { Authorization: `Bearer ${token}`, "Square-Version": SQUARE_VERSION, "Content-Type": "application/json", Accept: "application/json" },
              body: body === void 0 ? void 0 : JSON.stringify(body),
              signal: AbortSignal.timeout(timeoutMs)
            });
          } catch (e) {
            throw new SquareError("network", "Square \u306B\u3064\u306A\u304C\u308A\u307E\u305B\u3093\u3067\u3057\u305F: " + (e && e.message));
          }
          let json = null;
          try {
            json = await res.json();
          } catch (e) {
            json = null;
          }
          if (!res.ok) {
            const errors = json && json.errors || null;
            throw new SquareError("http", `Square \u304C\u65AD\u308A\u307E\u3057\u305F\uFF08${res.status}\uFF09` + (errors && errors[0] ? `: ${errors[0].code} ${errors[0].detail || ""}` : ""), { status: res.status, errors });
          }
          return json || {};
        }
        const enc = encodeURIComponent;
        return {
          baseUrl,
          createOrder: (idempotencyKey, order) => call("POST", "/v2/orders", { idempotency_key: idempotencyKey, order }).then((j) => j.order),
          createTerminalCheckout: (idempotencyKey, checkout) => call("POST", "/v2/terminals/checkouts", { idempotency_key: idempotencyKey, checkout }).then((j) => j.checkout),
          getTerminalCheckout: (id) => call("GET", `/v2/terminals/checkouts/${enc(id)}`).then((j) => j.checkout),
          cancelTerminalCheckout: (id) => call("POST", `/v2/terminals/checkouts/${enc(id)}/cancel`, {}).then((j) => j.checkout),
          getPayment: (id) => call("GET", `/v2/payments/${enc(id)}`).then((j) => j.payment),
          createDeviceCode: (idempotencyKey, deviceCode) => call("POST", "/v2/devices/codes", { idempotency_key: idempotencyKey, device_code: deviceCode }).then((j) => j.device_code),
          getDeviceCode: (id) => call("GET", `/v2/devices/codes/${enc(id)}`).then((j) => j.device_code),
          // お客さんのアプリの支払い（Payments API：CreatePayment。0017）。source_id は Web Payments SDK・In-App Payments SDK が渡す使い捨ての札（カードの番号ではない）
          //   金額はサーバーが計算した物だけ。日本は本人確認（3Dセキュア）の verification_token を付ける。同じ idempotency_key なら Square は2回請求しない
          createPayment: (idempotencyKey, { sourceId, amount, orderId, locationId, referenceId, verificationToken, note }) => call("POST", "/v2/payments", {
            idempotency_key: idempotencyKey,
            source_id: sourceId,
            amount_money: { amount, currency: "JPY" },
            autocomplete: true,
            ...orderId ? { order_id: orderId } : {},
            location_id: locationId,
            ...referenceId ? { reference_id: referenceId } : {},
            ...verificationToken ? { verification_token: verificationToken } : {},
            ...note ? { note: String(note).slice(0, 500) } : {}
          }).then((j) => j.payment),
          // 返金（Refunds API：RefundPayment。0012）。呼ぶのは店の人が「返金」を押した時だけ（lib/refund.js）。同じ idempotency_key なら Square は2回返金しない
          refundPayment: (idempotencyKey, { paymentId, amount, reason }) => call("POST", "/v2/refunds", {
            idempotency_key: idempotencyKey,
            payment_id: paymentId,
            amount_money: { amount, currency: "JPY" },
            ...reason ? { reason: String(reason).slice(0, 192) } : {}
          }).then((j) => j.refund)
        };
      }
      function webhookSignature(signatureKey, notificationUrl, rawBody) {
        const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), "utf8");
        return crypto.createHmac("sha256", signatureKey).update(Buffer.concat([Buffer.from(notificationUrl, "utf8"), body])).digest("base64");
      }
      function verifyWebhook({ signatureKey, notificationUrl, rawBody, signature }) {
        if (!signatureKey || !notificationUrl || !signature || rawBody == null) return false;
        const want = Buffer.from(webhookSignature(signatureKey, notificationUrl, rawBody), "utf8");
        const got = Buffer.from(String(signature), "utf8");
        return want.length === got.length && crypto.timingSafeEqual(want, got);
      }
      function idemKey(reqId, what) {
        return crypto.createHash("sha256").update(`${reqId}:${what}`).digest("base64url");
      }
      module.exports = { SQUARE_VERSION, SquareError, isLocal, inEmulatorOrTest, resolveBaseUrl, makeClient, webhookSignature, verifyWebhook, idemKey };
    }
  });

  // app/functions/lib/order.js
  var require_order2 = __commonJS({
    "app/functions/lib/order.js"(exports, module) {
      "use strict";
      init_proc();
      var shared = require_shared();
      var {
        STORE,
        TOP,
        TENANT_STATUS,
        CHANNELS,
        ORDER_STATUS,
        PAY_METHODS,
        PAY_METHODS_READY,
        TERMINAL_METHODS,
        SQUARE_PAYMENT_TYPE,
        PENDING_STATUS,
        REJECT,
        TENDER_MAX,
        REQ_ID_RE,
        configWithDefaults,
        LOCKED_DEFAULTS,
        priceOrder,
        changeFor,
        allocateStock,
        requestBusinessDay,
        orderNoText,
        normalizeCutoff,
        DEFAULT_CUTOFF,
        freshOnlyAt,
        closeId
      } = shared;
      var STAFF_NAME_MAX = 40;
      var PAY_LOCK_STALE_MS = 40 * 60 * 1e3;
      var TOP_EXPIRE_MS = 90 * 24 * 3600 * 1e3;
      function squareRefKey(storeId, reqId) {
        return `${storeId}_${reqId}`;
      }
      var Rejection = class extends Error {
        constructor(code, message, detail) {
          super(message || REJECT[code] || code);
          this.code = code;
          this.detail = detail || null;
        }
      };
      function toDateOrNull(v) {
        if (v == null) return null;
        if (v instanceof Date) return v;
        if (typeof v.toDate === "function") return v.toDate();
        const d = new Date(v);
        return Number.isNaN(d.getTime()) ? null : d;
      }
      var isTerminalMethod = (m) => TERMINAL_METHODS.includes(m);
      function checkShape(req, reqId) {
        if (!req || typeof req !== "object") throw new Rejection("bad-request");
        if (reqId != null && !(typeof reqId === "string" && REQ_ID_RE.test(reqId))) throw new Rejection("bad-request", "\u4F9D\u983C\u756A\u53F7\u306E\u5F62\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093");
        if (typeof req.staffName !== "string" || !req.staffName.trim() || req.staffName.length > STAFF_NAME_MAX) {
          throw new Rejection("bad-request", "\u62C5\u5F53\u3092\u9078\u3093\u3067\u304F\u3060\u3055\u3044");
        }
        const p = req.payment;
        if (!p || typeof p !== "object" || !PAY_METHODS.includes(p.method)) throw new Rejection("bad-request", "\u652F\u6255\u3044\u65B9\u6CD5\u304C\u5206\u304B\u308A\u307E\u305B\u3093");
        if (!PAY_METHODS_READY.includes(p.method)) throw new Rejection("method-not-ready");
        if (p.method === "cash" && (!Number.isInteger(p.tendered) || p.tendered < 0 || p.tendered > TENDER_MAX)) throw new Rejection("bad-tender");
      }
      function terminalFor(devices, ipadId) {
        const list = devices && Array.isArray(devices.terminals) ? devices.terminals : [];
        return list.find((t) => t && t.ipad && t.ipad === ipadId && typeof t.squareDeviceId === "string" && t.squareDeviceId) || null;
      }
      function lockState(lockSnap, reqId, now2) {
        if (!lockSnap || !lockSnap.exists) return null;
        const l = lockSnap.data();
        if (!l.reqId || l.reqId === reqId) return null;
        const hold = toDateOrNull(l.holdUntil);
        if (hold) return now2.getTime() < hold.getTime() ? "terminal-rechecking" : null;
        const at = toDateOrNull(l.at);
        return at && now2.getTime() - at.getTime() > PAY_LOCK_STALE_MS ? null : "terminal-busy";
      }
      function lockBusy(lockSnap, reqId, now2) {
        return lockState(lockSnap, reqId, now2) != null;
      }
      function writeOrder(tx, { base, FieldValue: FieldValue2, reqId, common, priced, mode, freshOnly, freshSource = null, dayInfo, pay, counterSnap, stockSnap, closeSnap = null, now: now2, extraResult = {} }) {
        const day = common.businessDay;
        const afterClose = !!(closeSnap && closeSnap.exists);
        const counterRef = base.collection(STORE.counters).doc(day);
        const stockRef = base.collection(STORE.stock).doc(day);
        const counts = stockSnap.exists && stockSnap.data().counts || {};
        const alloc = allocateStock(priced.lines, counts, { freshOnly: freshOnly === true });
        const no = (counterSnap.exists && counterSnap.data().last || 0) + 1;
        const noText = orderNoText(no);
        const hasKitchen = alloc.kitchen > 0;
        const status = hasKitchen ? ORDER_STATUS.ACCEPTED : ORDER_STATUS.HANDED;
        const channel = CHANNELS.STORE;
        tx.set(counterRef, { last: no, businessDay: day, updatedAt: now2 });
        if (Object.keys(alloc.used).length) {
          const upd = {};
          Object.keys(alloc.used).forEach((id) => {
            upd[id] = alloc.counts[id];
          });
          tx.set(stockRef, { counts: upd, businessDay: day, updatedAt: now2 }, { merge: true });
        }
        const orderRef = base.collection(STORE.orders).doc(reqId);
        const paymentRef = base.collection(STORE.payments).doc(reqId);
        const lines = alloc.lines.map((l) => ({
          id: l.id,
          open: l.open,
          name: l.name,
          kind: l.kind,
          q: l.q,
          opts: l.opts,
          unit: l.unit,
          amount: l.amount,
          rate: l.rate,
          fromStock: l.fromStock,
          toKitchen: l.toKitchen,
          short: l.short
        }));
        tx.set(orderRef, {
          ...common,
          serverDay: dayInfo && dayInfo.serverDay || day,
          no,
          noText,
          channel,
          mode,
          status,
          lines,
          total: priced.total,
          taxes: priced.taxes,
          kitchen: alloc.kitchen,
          freshOnly: freshOnly === true,
          freshSource,
          paymentId: paymentRef.id,
          daySource: dayInfo.source,
          dayReason: dayInfo.reason,
          statusLog: [{ status, at: now2 }]
        });
        const payDoc = {
          ...common,
          orderId: orderRef.id,
          no,
          noText,
          channel,
          mode,
          method: pay.method,
          status: "paid",
          total: priced.total,
          taxes: priced.taxes,
          afterClose
        };
        if (pay.method === "cash") Object.assign(payDoc, { tendered: pay.tendered, change: pay.change });
        if (pay.square) payDoc.square = pay.square;
        tx.set(paymentRef, payDoc);
        const inc = (n) => FieldValue2.increment(n);
        const byRate = {};
        priced.taxes.forEach((t) => {
          byRate[String(t.rate)] = { sales: inc(t.sales), tax: inc(t.tax) };
        });
        const openLines = lines.filter((l) => l.open);
        const openTotal = openLines.reduce((s, l) => s + l.amount, 0);
        const dailyDoc = {
          businessDay: day,
          orders: inc(1),
          sales: inc(priced.total),
          byRate,
          byMethod: { [pay.method]: inc(priced.total) },
          byChannel: { [channel]: inc(priced.total) },
          byMode: { [mode]: inc(priced.total) },
          updatedAt: now2
        };
        if (openLines.length) Object.assign(dailyDoc, { openPriceCount: inc(openLines.length), openPriceTotal: inc(openTotal) });
        if (afterClose) dailyDoc.afterClose = { count: inc(1), sales: inc(priced.total), byMethod: { [pay.method]: inc(priced.total) } };
        tx.set(base.collection(STORE.daily).doc(day), dailyDoc, { merge: true });
        if (hasKitchen) {
          tx.set(base.collection(STORE.printJobs).doc(reqId + "-kitchen"), {
            kind: "kitchenTicket",
            target: "kitchen",
            register: common.deviceId,
            state: "wait",
            orderId: orderRef.id,
            no,
            noText,
            businessDay: day,
            createdAt: now2,
            body: {
              no: noText,
              mode,
              at: now2,
              staffName: common.staffName,
              lines: lines.filter((l) => l.toKitchen > 0).map((l) => ({ name: l.name, q: l.toKitchen, opts: l.opts.map((o) => o.name) }))
            }
          });
        }
        if (hasKitchen) {
          tx.set(base.collection(STORE.printJobs).doc(reqId + "-tag"), {
            kind: "numberTag",
            target: "register",
            register: common.deviceId,
            state: "wait",
            orderId: orderRef.id,
            no,
            noText,
            businessDay: day,
            createdAt: now2,
            body: { no: noText, at: now2 }
          });
        }
        tx.set(base.collection(STORE.printJobs).doc(reqId + "-receipt"), {
          kind: "receipt",
          target: "register",
          register: common.deviceId,
          state: "wait",
          orderId: orderRef.id,
          no,
          noText,
          businessDay: day,
          createdAt: now2,
          body: {
            no: noText,
            mode,
            at: now2,
            staffName: common.staffName,
            lines: lines.map((l) => ({ name: l.name, q: l.q, opts: l.opts.map((o) => o.name), unit: l.unit, amount: l.amount, rate: l.rate })),
            total: priced.total,
            taxes: priced.taxes,
            method: pay.method,
            ...pay.method === "cash" ? { tendered: pay.tendered, change: pay.change } : {},
            ...pay.square ? { squarePaymentIds: pay.square.paymentIds, squareReceiptNumbers: pay.square.receiptNumbers || [] } : {}
          }
        });
        const auditCol = base.collection(STORE.audit);
        lines.filter((l) => l.open).forEach((l, i) => {
          tx.set(auditCol.doc(`${reqId}-open-${i}`), { action: "openPrice", reqId, orderId: orderRef.id, name: l.name, unit: l.unit, q: l.q, staffName: common.staffName, by: common.uid, at: now2, businessDay: day });
        });
        if (dayInfo.reason && dayInfo.reason !== "clientAt-missing") {
          tx.set(auditCol.doc(`${reqId}-day`), { action: "businessDayFromServer", reqId, reason: dayInfo.reason, clientAt: common.clientAt, at: now2, businessDay: day });
        }
        if (dayInfo.source === "client" && dayInfo.serverDay && dayInfo.serverDay !== day) {
          tx.set(auditCol.doc(`${reqId}-day`), { action: "businessDayFromClient", reqId, reason: "clientAt-past-day", clientAt: common.clientAt, serverDay: dayInfo.serverDay, at: now2, businessDay: day });
        }
        const result = {
          ...common,
          status: "done",
          orderId: orderRef.id,
          no,
          noText,
          total: priced.total,
          taxes: priced.taxes,
          method: pay.method,
          kitchen: hasKitchen,
          orderStatus: status,
          daySource: dayInfo.source,
          dayReason: dayInfo.reason,
          ...pay.method === "cash" ? { tendered: pay.tendered, change: pay.change } : {},
          ...extraResult
        };
        tx.set(base.collection(STORE.orderResults).doc(reqId), result);
        return result;
      }
      async function processOrderRequest({ db: db2, fv: fv2, storeId, reqId, req, now: now2 = /* @__PURE__ */ new Date(), maxAttempts = 60 }) {
        const { FieldValue: FieldValue2 } = fv2;
        const base = db2.doc(`stores/${storeId}`);
        const resultRef = base.collection(STORE.orderResults).doc(reqId);
        const pendingRef = base.collection(STORE.pendingPayments).doc(reqId);
        return db2.runTransaction(async (tx) => {
          const [prev, prevPending] = await tx.getAll(resultRef, pendingRef);
          if (prev.exists) return { ...prev.data(), already: true };
          if (prevPending.exists) return { ...prevPending.data(), status: "pending", pendingStatus: prevPending.data().status, already: true };
          const cfg = (n) => base.collection(STORE.config).doc(n);
          const refKey = squareRefKey(storeId, reqId);
          const [tenantSnap, storeSnap, menuSnap, pricingSnap, taxSnap, devicesSnap, paySnap, scheduleSnap, openSnap, refSnap] = await tx.getAll(
            db2.doc(`tenants/${storeId}`),
            cfg("store"),
            cfg("menu"),
            cfg("pricing"),
            base.collection(STORE.locked).doc("tax"),
            cfg("devices"),
            base.collection(STORE.locked).doc("payment"),
            cfg("schedule"),
            base.collection(STORE.locked).doc("openPrice"),
            db2.collection(TOP.squareRefs).doc(refKey)
          );
          const store = configWithDefaults("store", storeSnap.exists ? storeSnap.data() : {});
          const cut = normalizeCutoff(store.dayCutoff);
          const cutoff = cut.cutoff;
          const clientAt = toDateOrNull(req && req.clientAt);
          const dayInfo = requestBusinessDay(clientAt, now2, cutoff);
          const day = dayInfo.day;
          const uid2 = req && typeof req.uid === "string" ? req.uid : null;
          const common = { reqId, uid: uid2, businessDay: day, at: now2, clientAt, staffName: req && typeof req.staffName === "string" ? req.staffName : null, deviceId: req && typeof req.deviceId === "string" ? req.deviceId : null };
          const noteCutoff = () => {
            if (cut.ok) return;
            tx.set(base.collection(STORE.audit).doc(`badDayCutoff-${day}`), {
              action: "badDayCutoff",
              value: cut.raw,
              usedDefault: DEFAULT_CUTOFF,
              at: now2,
              businessDay: day,
              count: FieldValue2.increment(1)
            }, { merge: true });
          };
          const schedRaw = scheduleSnap.exists ? scheduleSnap.data() : {};
          const fresh = freshOnlyAt({ ...configWithDefaults("schedule", schedRaw), override: schedRaw.override }, now2);
          const reject = (e) => {
            noteCutoff();
            const r = { ...common, status: "rejected", reason: e.code, message: e.message, detail: e.detail || null };
            tx.set(resultRef, r);
            return r;
          };
          if (!tenantSnap.exists || tenantSnap.data().status !== TENANT_STATUS.ACTIVE) return reject(new Rejection("tenant-stopped"));
          try {
            checkShape(req, reqId);
          } catch (e) {
            if (e instanceof Rejection) return reject(e);
            throw e;
          }
          const pay = req.payment;
          const terminalPay = isTerminalMethod(pay.method);
          const ids = [...new Set((Array.isArray(req.lines) ? req.lines : []).filter((l) => l && !l.open && typeof l.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(l.id)).map((l) => l.id))];
          const itemSnaps = ids.length ? await tx.getAll(...ids.map((id) => base.collection(STORE.items).doc(id))) : [];
          const items = {};
          itemSnaps.forEach((s) => {
            if (s.exists) items[s.id] = s.data();
          });
          const terminal = terminalPay ? terminalFor(devicesSnap.exists ? devicesSnap.data() : {}, common.deviceId) : null;
          const lockRef = terminal ? base.collection(STORE.payLocks).doc(terminal.id) : null;
          const counterRef = base.collection(STORE.counters).doc(day);
          const stockRef = base.collection(STORE.stock).doc(day);
          const closeRef = common.deviceId ? base.collection(STORE.closes).doc(closeId(day, common.deviceId)) : null;
          const [counterSnap, stockSnap, closeSnap, lockSnap] = terminalPay ? [null, null, null, lockRef ? (await tx.getAll(lockRef))[0] : null] : await tx.getAll(counterRef, stockRef, ...closeRef ? [closeRef] : []);
          const menu = configWithDefaults("menu", menuSnap.exists ? menuSnap.data() : {});
          const pricing = configWithDefaults("pricing", pricingSnap.exists ? pricingSnap.data() : {});
          const tax = taxSnap.exists ? taxSnap.data() : LOCKED_DEFAULTS.tax;
          const priced = priceOrder({ lines: req.lines, mode: req.mode, items, menu, pricing, rates: tax.rates || {}, openPrice: openSnap.exists ? openSnap.data() : LOCKED_DEFAULTS.openPrice });
          if (!priced.ok) return reject(new Rejection(priced.code, priced.message, priced.detail));
          if (terminalPay) {
            const locationId = paySnap.exists && typeof paySnap.data().squareLocationId === "string" ? paySnap.data().squareLocationId : "";
            if (!locationId) return reject(new Rejection("no-location"));
            if (!terminal) return reject(new Rejection("no-terminal"));
            if (refSnap.exists && refSnap.data().storeId !== storeId) return reject(new Rejection("bad-request", "\u4F9D\u983C\u756A\u53F7\u304C\u307B\u304B\u306E\u5E97\u306E\u4F1A\u8A08\u3068\u91CD\u306A\u3063\u3066\u3044\u307E\u3059\u3002\u3082\u3046\u4E00\u5EA6\u4F1A\u8A08\u3057\u3066\u304F\u3060\u3055\u3044"));
            const busy = lockState(lockSnap, reqId, now2);
            if (busy) return reject(new Rejection(busy, null, { terminalId: terminal.id, busyWith: lockSnap.data().reqId }));
            const refId = reqId;
            noteCutoff();
            const pending = {
              ...common,
              status: PENDING_STATUS.CREATING,
              method: pay.method,
              paymentType: SQUARE_PAYMENT_TYPE[pay.method],
              terminalId: terminal.id,
              terminalName: terminal.name || null,
              squareDeviceId: terminal.squareDeviceId,
              locationId,
              mode: req.mode,
              freshOnly: fresh.freshOnly,
              freshSource: fresh.source,
              dayInfo: { day, source: dayInfo.source, reason: dayInfo.reason, serverDay: dayInfo.serverDay },
              priced: { lines: priced.lines, total: priced.total, taxes: priced.taxes },
              total: priced.total,
              refId,
              squareOrderId: null,
              checkoutId: null,
              checkoutStatus: null,
              seenStatuses: [],
              cancelRequested: false,
              createdAt: now2,
              updatedAt: now2
            };
            tx.set(pendingRef, pending);
            tx.set(lockRef, { reqId, at: now2, deviceId: common.deviceId, terminalId: terminal.id });
            tx.set(db2.collection(TOP.squareRefs).doc(refKey), { storeId, reqId, refId, locationId, createdAt: now2, expireAt: new Date(now2.getTime() + TOP_EXPIRE_MS) });
            return { ...pending, status: "pending", pendingStatus: PENDING_STATUS.CREATING };
          }
          const change = changeFor(priced.total, pay.tendered);
          if (change == null) return reject(new Rejection("tender-short", null, { total: priced.total, tendered: pay.tendered }));
          noteCutoff();
          return writeOrder(tx, {
            base,
            FieldValue: FieldValue2,
            reqId,
            common,
            priced,
            mode: req.mode,
            freshOnly: fresh.freshOnly,
            freshSource: fresh.source,
            dayInfo,
            pay: { method: "cash", tendered: pay.tendered, change },
            counterSnap,
            stockSnap,
            closeSnap: closeRef ? closeSnap : null,
            now: now2
          });
        }, { maxAttempts });
      }
      module.exports = { processOrderRequest, writeOrder, Rejection, checkShape, terminalFor, lockState, lockBusy, toDateOrNull, squareRefKey, PAY_LOCK_STALE_MS, TOP_EXPIRE_MS };
    }
  });

  // app/functions/lib/card.js
  var require_card = __commonJS({
    "app/functions/lib/card.js"(exports, module) {
      "use strict";
      init_proc();
      var shared = require_shared();
      var { idemKey, SquareError } = require_square();
      var { writeOrder, toDateOrNull, squareRefKey, TOP_EXPIRE_MS } = require_order2();
      var { STORE, TOP, PENDING_STATUS: PS, REJECT } = shared;
      var FINAL = [PS.DONE, PS.REVIEW];
      var OPEN_SQ = ["PENDING", "IN_PROGRESS", "CANCEL_REQUESTED"];
      var RECHECK_AFTER_CANCEL_MS = 10 * 60 * 1e3;
      var GIVE_UP_MS = 30 * 60 * 1e3;
      var POLL_MIN_AGE_MS = 15 * 1e3;
      var CANCEL_UNSENT_MS = 60 * 1e3;
      var CREATING_STALE_MS = 2 * 60 * 1e3;
      var expireAt = (now2) => new Date(now2.getTime() + TOP_EXPIRE_MS);
      var REVIEW_MSG = {
        "amount-mismatch": "\u53D7\u3051\u53D6\u3063\u305F\u91D1\u984D\u304C\u3053\u3061\u3089\u306E\u5408\u8A08\u3068\u9055\u3044\u307E\u3059\u3002\u5E97\u9577\u304C Square \u306E\u753B\u9762\u3067\u78BA\u304B\u3081\u3066\u304F\u3060\u3055\u3044\uFF08\u81EA\u52D5\u3067\u8FD4\u91D1\u30FB\u518D\u8ACB\u6C42\u306F\u3057\u307E\u305B\u3093\uFF09",
        "no-final-status": "\u652F\u6255\u3044\u306E\u7D50\u679C\u304C\u5206\u304B\u308A\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u5E97\u9577\u304C Square \u306E\u753B\u9762\u3067\u78BA\u304B\u3081\u3066\u304F\u3060\u3055\u3044",
        "payment-not-matching": "\u6C7A\u6E08\u306E\u8A18\u9332\u304C\u3053\u306E\u4F1A\u8A08\u306E\u7269\u3068\u5408\u3044\u307E\u305B\u3093\u3002\u5E97\u9577\u304C Square \u306E\u753B\u9762\u3067\u78BA\u304B\u3081\u3066\u304F\u3060\u3055\u3044"
      };
      var pRef = (db2, storeId, reqId) => db2.doc(`stores/${storeId}/${STORE.pendingPayments}/${reqId}`);
      var rRef = (db2, storeId, reqId) => db2.doc(`stores/${storeId}/${STORE.orderResults}/${reqId}`);
      function cancelReasonCode(checkout, seen) {
        const r = checkout && checkout.cancel_reason;
        if (r === "BUYER_CANCELED") return "buyer-canceled";
        if (r === "SELLER_CANCELED") return "seller-canceled";
        if (r === "TIMED_OUT") return (seen || []).includes("IN_PROGRESS") ? "timed-out" : "terminal-no-response";
        return "timed-out";
      }
      function squareOrderFrom(pending) {
        const rates = [...new Set(pending.priced.lines.map((l) => l.rate))].sort((a, b) => a - b);
        const taxUid = (r) => `tax-${r}`;
        const multi = rates.length > 1;
        return {
          location_id: pending.locationId,
          reference_id: pending.refId,
          line_items: pending.priced.lines.map((l, i) => {
            const li = {
              uid: `l${i}`,
              name: (l.name + (l.opts && l.opts.length ? `\uFF08${l.opts.map((o) => o.name).join("\u30FB")}\uFF09` : "")).slice(0, 512),
              quantity: String(l.q),
              base_price_money: { amount: l.unit, currency: "JPY" }
            };
            if (multi) li.pricing_blocklists = { blocked_taxes: rates.filter((r) => r !== l.rate).map((r) => ({ uid: `b${i}-${r}`, tax_uid: taxUid(r) })) };
            return li;
          }),
          taxes: rates.map((r) => ({ uid: taxUid(r), name: `\u6D88\u8CBB\u7A0E\uFF08${r}%\uFF09`, percentage: String(r), type: "INCLUSIVE", scope: "ORDER" }))
        };
      }
      async function withRetry(fn) {
        let last;
        for (let i = 0; i < 3; i++) {
          try {
            return await fn();
          } catch (e) {
            last = e;
            if (!(e instanceof SquareError) || !e.retryable) throw e;
            await new Promise((r) => setTimeout(r, 300 * (i + 1)));
          }
        }
        throw last;
      }
      async function finalizeRejected({ db: db2, storeId, reqId, code, now: now2, checkout, extra = {} }) {
        return db2.runTransaction(async (tx) => {
          const [ps, rs] = await tx.getAll(pRef(db2, storeId, reqId), rRef(db2, storeId, reqId));
          if (!ps.exists) return { skipped: "no-pending" };
          const p = ps.data();
          if (FINAL.includes(p.status) || p.status === PS.REJECTED) return { ...rs.exists ? rs.data() : {}, already: true };
          const lockRef = db2.doc(`stores/${storeId}/${STORE.payLocks}/${p.terminalId}`);
          const lock = (await tx.getAll(lockRef))[0];
          const common = { reqId, uid: p.uid, businessDay: p.businessDay, at: now2, clientAt: p.clientAt || null, staffName: p.staffName, deviceId: p.deviceId };
          const r = { ...common, status: "rejected", reason: code, message: REJECT[code] || code, method: p.method, total: p.total, detail: extra.detail || null };
          tx.set(rRef(db2, storeId, reqId), r);
          const recheckUntil = new Date(now2.getTime() + RECHECK_AFTER_CANCEL_MS);
          tx.update(ps.ref, {
            status: PS.REJECTED,
            reason: code,
            updatedAt: now2,
            closedAt: now2,
            recheckUntil,
            ...checkout ? { checkoutStatus: checkout.status, cancelReason: checkout.cancel_reason || null } : {}
          });
          if (lock.exists && lock.data().reqId === reqId) {
            if (code === "square-unreachable" && p.squareOrderId) tx.update(lockRef, { holdUntil: recheckUntil, holdReason: code, updatedAt: now2 });
            else tx.delete(lockRef);
          }
          if (p.checkoutId) tx.set(db2.collection(TOP.squareCheckouts).doc(p.checkoutId), { open: true, recheckUntil, updatedAt: now2 }, { merge: true });
          return r;
        });
      }
      async function finalizeReview({ db: db2, storeId, reqId, code, now: now2, detail }) {
        return db2.runTransaction(async (tx) => {
          const [ps] = await tx.getAll(pRef(db2, storeId, reqId));
          if (!ps.exists) return { skipped: "no-pending" };
          const p = ps.data();
          if (FINAL.includes(p.status)) return { already: true, status: p.status };
          const lockRef = db2.doc(`stores/${storeId}/${STORE.payLocks}/${p.terminalId}`);
          const lock = (await tx.getAll(lockRef))[0];
          const common = { reqId, uid: p.uid, businessDay: p.businessDay, at: now2, clientAt: p.clientAt || null, staffName: p.staffName, deviceId: p.deviceId };
          const r = { ...common, status: "review", reason: code, message: REVIEW_MSG[code] || code, method: p.method, total: p.total, detail: detail || null };
          tx.set(rRef(db2, storeId, reqId), r);
          tx.update(ps.ref, { status: PS.REVIEW, reason: code, review: detail || null, updatedAt: now2, closedAt: now2 });
          if (lock.exists && lock.data().reqId === reqId) tx.delete(lockRef);
          if (p.checkoutId) tx.set(db2.collection(TOP.squareCheckouts).doc(p.checkoutId), { open: false, updatedAt: now2, expireAt: expireAt(now2) }, { merge: true });
          tx.set(db2.collection(`stores/${storeId}/${STORE.audit}`).doc(`${reqId}-review`), {
            action: "cardPaymentReview",
            reqId,
            reason: code,
            detail: detail || null,
            total: p.total,
            method: p.method,
            checkoutId: p.checkoutId || null,
            at: now2,
            businessDay: p.businessDay
          });
          return r;
        });
      }
      async function finalizeDone({ db: db2, fv: fv2, storeId, reqId, now: now2, square, wasRejected }) {
        const base = db2.doc(`stores/${storeId}`);
        return db2.runTransaction(async (tx) => {
          const [ps, rs] = await tx.getAll(pRef(db2, storeId, reqId), rRef(db2, storeId, reqId));
          if (!ps.exists) return { skipped: "no-pending" };
          const p = ps.data();
          if (p.status === PS.DONE) return { ...rs.exists ? rs.data() : {}, already: true };
          if (p.status === PS.REVIEW) return { already: true, status: "review" };
          const day = p.businessDay;
          const lockRef = base.collection(STORE.payLocks).doc(p.terminalId);
          const closeRef = p.deviceId ? base.collection(STORE.closes).doc(shared.closeId(day, p.deviceId)) : null;
          const [counterSnap, stockSnap, lock, closeSnap] = await tx.getAll(base.collection(STORE.counters).doc(day), base.collection(STORE.stock).doc(day), lockRef, ...closeRef ? [closeRef] : []);
          const common = { reqId, uid: p.uid, businessDay: day, at: now2, clientAt: toDateOrNull(p.clientAt), staffName: p.staffName, deviceId: p.deviceId };
          const late = p.status === PS.REJECTED || !!wasRejected;
          const result = writeOrder(tx, {
            base,
            FieldValue: fv2.FieldValue,
            reqId,
            common,
            priced: p.priced,
            mode: p.mode,
            freshOnly: p.freshOnly,
            freshSource: p.freshSource || null,
            dayInfo: p.dayInfo,
            pay: { method: p.method, square: { ...square, terminalId: p.terminalId } },
            counterSnap,
            stockSnap,
            closeSnap: closeRef ? closeSnap : null,
            now: now2,
            extraResult: { squarePaymentIds: square.paymentIds, ...late ? { lateComplete: true } : {} }
          });
          tx.update(ps.ref, { status: PS.DONE, square, updatedAt: now2, closedAt: now2, ...late ? { lateComplete: true } : {} });
          if (lock.exists && lock.data().reqId === reqId) tx.delete(lockRef);
          if (p.checkoutId) tx.set(db2.collection(TOP.squareCheckouts).doc(p.checkoutId), { open: false, updatedAt: now2, expireAt: expireAt(now2) }, { merge: true });
          if (late) {
            tx.set(base.collection(STORE.audit).doc(`${reqId}-late`), {
              action: "cardCompletedAfterCancel",
              reqId,
              total: p.total,
              method: p.method,
              checkoutId: p.checkoutId,
              at: now2,
              businessDay: day
            });
          }
          return result;
        });
      }
      async function sendToTerminal({ db: db2, fv: fv2, sq: sq2, storeId, reqId, now: now2 = () => /* @__PURE__ */ new Date() }) {
        const ref = pRef(db2, storeId, reqId);
        const snap = await ref.get();
        if (!snap.exists) return { skipped: "no-pending" };
        const p = snap.data();
        if (p.status !== PS.CREATING) return { skipped: p.status };
        try {
          const order = await withRetry(() => sq2.createOrder(idemKey(`${storeId}:${reqId}`, "order"), squareOrderFrom(p)));
          const sqTotal = order && order.total_money && order.total_money.amount;
          if (sqTotal !== p.total || order.total_money.currency !== "JPY") {
            return finalizeRejected({ db: db2, storeId, reqId, code: "square-total-mismatch", now: now2(), extra: { detail: { ours: p.total, square: sqTotal ?? null, squareOrderId: order && order.id } } });
          }
          await ref.update({ squareOrderId: order.id, squareTax: (order.total_tax_money && order.total_tax_money.amount) ?? null, updatedAt: now2() });
          const checkout = await withRetry(() => sq2.createTerminalCheckout(idemKey(`${storeId}:${reqId}`, "checkout"), {
            amount_money: { amount: p.total, currency: "JPY" },
            order_id: order.id,
            reference_id: p.refId,
            note: `\u6CE8\u6587\u306E\u4F9D\u983C ${p.refId}`.slice(0, 500),
            payment_type: p.paymentType,
            // 店のレシートは自前のプリンターから出すので、端末のレシート画面は飛ばす（設計案4章）
            device_options: { device_id: p.squareDeviceId, skip_receipt_screen: true, tip_settings: { allow_tipping: false } }
          }));
          const t = now2();
          await db2.runTransaction(async (tx) => {
            const cur = (await tx.getAll(ref))[0].data();
            const upd = { checkoutId: checkout.id, updatedAt: t, sentAt: t };
            if (cur.status === PS.CREATING) upd.status = cur.cancelRequested ? PS.CANCELING : PS.WAITING;
            if (!cur.checkoutStatus) upd.checkoutStatus = checkout.status;
            tx.update(ref, upd);
            tx.set(db2.collection(TOP.squareCheckouts).doc(checkout.id), { storeId, reqId, open: true, createdAt: t, updatedAt: t });
          });
          const after = (await ref.get()).data();
          if (after.cancelRequested) await requestCancel({ db: db2, fv: fv2, sq: sq2, storeId, reqId, now: now2 });
          return { status: "sent", checkoutId: checkout.id };
        } catch (e) {
          if (!(e instanceof SquareError)) throw e;
          const code = e.kind === "http" && !e.retryable ? "square-error" : "square-unreachable";
          return finalizeRejected({ db: db2, storeId, reqId, code, now: now2(), extra: { detail: { error: e.message, status: e.status } } });
        }
      }
      async function failSend({ db: db2, storeId, reqId, error, now: now2 = () => /* @__PURE__ */ new Date() }) {
        return finalizeRejected({ db: db2, storeId, reqId, code: "square-error", now: now2(), extra: { detail: { error: String(error && error.message || error) } } });
      }
      async function settle({ db: db2, fv: fv2, sq: sq2, storeId, reqId, now: now2 = () => /* @__PURE__ */ new Date(), source = "poll", hintStatus = null }) {
        const ref = pRef(db2, storeId, reqId);
        const snap = await ref.get();
        if (!snap.exists) return { skipped: "no-pending" };
        const p = snap.data();
        if (FINAL.includes(p.status)) return { already: true, status: p.status };
        if (!p.checkoutId) {
          const created = toDateOrNull(p.createdAt);
          if (created && now2().getTime() - created.getTime() > GIVE_UP_MS) return finalizeReview({ db: db2, storeId, reqId, code: "no-final-status", now: now2() });
          if (p.status === PS.CREATING && created && now2().getTime() - created.getTime() > CREATING_STALE_MS) {
            return finalizeRejected({ db: db2, storeId, reqId, code: "send-stalled", now: now2(), extra: { detail: { createdAt: created.toISOString(), source } } });
          }
          return { status: "open", pendingStatus: p.status };
        }
        const checkout = await sq2.getTerminalCheckout(p.checkoutId);
        const seen = [.../* @__PURE__ */ new Set([...p.seenStatuses || [], ...typeof hintStatus === "string" ? [hintStatus] : [], checkout.status])];
        const payments = [];
        for (const id of checkout.payment_ids || []) payments.push(await sq2.getPayment(id));
        const completed = payments.filter((x) => x && x.status === "COMPLETED");
        const inFlight = payments.some((x) => x && (x.status === "APPROVED" || x.status === "PENDING"));
        if (completed.length) {
          const sum = (k) => completed.reduce((s, x) => s + (x[k] && x[k].amount || 0), 0);
          const received = sum("total_money");
          const amount = sum("amount_money");
          const okCurrency = completed.every((x) => x.total_money && x.total_money.currency === "JPY");
          const okOwner = completed.every((x) => (!x.order_id || x.order_id === p.squareOrderId) && (!x.terminal_checkout_id || x.terminal_checkout_id === p.checkoutId) && (!x.location_id || x.location_id === p.locationId));
          const square = {
            checkoutId: p.checkoutId,
            orderId: p.squareOrderId,
            paymentIds: completed.map((x) => x.id),
            received,
            checkoutStatus: checkout.status,
            sourceTypes: completed.map((x) => x.source_type || null),
            receiptNumbers: completed.map((x) => x.receipt_number || null).filter(Boolean),
            deviceId: p.squareDeviceId,
            source
          };
          if (!okOwner) return finalizeReview({ db: db2, storeId, reqId, code: "payment-not-matching", now: now2(), detail: square });
          if (!okCurrency || received !== p.total || amount !== p.total) {
            return finalizeReview({ db: db2, storeId, reqId, code: "amount-mismatch", now: now2(), detail: { ...square, ours: p.total, amount } });
          }
          return finalizeDone({ db: db2, fv: fv2, storeId, reqId, now: now2(), square });
        }
        if (OPEN_SQ.includes(checkout.status) || inFlight || checkout.status === "COMPLETED" && !completed.length) {
          const created = toDateOrNull(p.createdAt);
          if (created && now2().getTime() - created.getTime() > GIVE_UP_MS) return finalizeReview({ db: db2, storeId, reqId, code: "no-final-status", now: now2(), detail: { checkoutStatus: checkout.status } });
          await db2.runTransaction(async (tx) => {
            const cur = (await tx.getAll(ref))[0].data();
            if (FINAL.includes(cur.status) || cur.status === PS.REJECTED) return;
            tx.update(ref, { checkoutStatus: checkout.status, seenStatuses: seen, updatedAt: now2() });
          });
          return { status: "open", checkoutStatus: checkout.status };
        }
        if (checkout.status === "CANCELED") {
          if (p.status === PS.REJECTED) {
            const until = toDateOrNull(p.recheckUntil);
            if (!until || now2().getTime() > until.getTime()) await db2.collection(TOP.squareCheckouts).doc(p.checkoutId).set({ open: false, updatedAt: now2(), expireAt: expireAt(now2()) }, { merge: true });
            return { already: true, status: "rejected" };
          }
          await ref.update({ seenStatuses: seen });
          return finalizeRejected({ db: db2, storeId, reqId, code: cancelReasonCode(checkout, seen), now: now2(), checkout });
        }
        return { status: "unknown", checkoutStatus: checkout.status };
      }
      async function requestCancel({ db: db2, fv: fv2, sq: sq2, storeId, reqId, now: now2 = () => /* @__PURE__ */ new Date() }) {
        const ref = pRef(db2, storeId, reqId);
        const snap = await ref.get();
        if (!snap.exists) return { ok: false, code: "not-found" };
        const p = snap.data();
        if (FINAL.includes(p.status) || p.status === PS.REJECTED) return { ok: false, code: "already-final", status: p.status };
        if (!p.checkoutId) {
          const created = toDateOrNull(p.createdAt);
          if (created && now2().getTime() - created.getTime() > CANCEL_UNSENT_MS) {
            const r2 = await finalizeRejected({ db: db2, storeId, reqId, code: "seller-canceled", now: now2(), extra: { detail: { unsent: true } } });
            return { ok: true, status: "canceled-unsent", settled: r2 };
          }
          await ref.update({ cancelRequested: true, updatedAt: now2() });
          return { ok: true, status: "cancel-requested" };
        }
        await ref.update({ cancelRequested: true, status: PS.CANCELING, updatedAt: now2() });
        try {
          await sq2.cancelTerminalCheckout(p.checkoutId);
        } catch (e) {
          if (!(e instanceof SquareError)) throw e;
          await ref.update({ status: PS.WAITING, updatedAt: now2() });
          const r2 = await settle({ db: db2, fv: fv2, sq: sq2, storeId, reqId, now: now2, source: "cancel" }).catch(() => null);
          return { ok: false, code: "cancel-failed", message: "\u53D6\u308A\u6D88\u305B\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u7AEF\u672B\u3067\u304A\u5BA2\u3055\u3093\u306B\u53D6\u308A\u6D88\u3057\u3066\u3082\u3089\u3063\u3066\u304F\u3060\u3055\u3044\uFF08\u96FB\u5B50\u30DE\u30CD\u30FC\u306E\u30A8\u30E9\u30FC\u306E\u3042\u3068\u306A\u3069\uFF09", settled: r2 };
        }
        const r = await settle({ db: db2, fv: fv2, sq: sq2, storeId, reqId, now: now2, source: "cancel" });
        return { ok: true, status: "canceling", settled: r };
      }
      async function handleWebhookEvent({ db: db2, fv: fv2, sq: sq2, event, now: now2 = () => /* @__PURE__ */ new Date(), lookupWaitMs = 400 }) {
        const eventId = event && event.event_id;
        if (typeof eventId !== "string" || !/^[A-Za-z0-9_.:-]{1,128}$/.test(eventId)) return { status: "bad-event" };
        const evRef = db2.collection(TOP.squareEvents).doc(eventId);
        const ev = await evRef.get();
        if (ev.exists && ev.data().done) {
          await evRef.update({ dupes: fv2.FieldValue.increment(1), lastDupeAt: now2() });
          return { status: "duplicate" };
        }
        const type = event.type;
        let out = { status: "ignored" };
        if (type === "terminal.checkout.updated" || type === "terminal.checkout.created") {
          const id = event.data && (event.data.id || event.data.object && event.data.object.checkout && event.data.object.checkout.id) || null;
          const hint = event.data && event.data.object && event.data.object.checkout && event.data.object.checkout.status;
          if (typeof id === "string" && id) out = await settleByCheckoutId({ db: db2, fv: fv2, sq: sq2, checkoutId: id, now: now2, lookupWaitMs, hintStatus: hint || null });
        } else if (type === "device.code.paired") {
          const id = event.data && (event.data.id || event.data.object && event.data.object.device_code && event.data.object.device_code.id);
          if (typeof id === "string" && id) out = await checkPairing({ db: db2, sq: sq2, codeId: id, now: now2 });
        }
        await evRef.set({ type: type || null, done: true, at: now2(), dupes: 0, result: out.status || null, expireAt: expireAt(now2()) }, { merge: false });
        return out;
      }
      async function findSquareRef({ db: db2, checkout }) {
        const refId = checkout && checkout.reference_id;
        if (typeof refId !== "string" || !refId) return null;
        const q = await db2.collection(TOP.squareRefs).where("reqId", "==", refId).limit(20).get();
        const cands = q.docs.filter((d) => d.data() && typeof d.data().storeId === "string" && d.id === squareRefKey(d.data().storeId, refId)).map((d) => d.data());
        if (!cands.length) return null;
        const matches = [];
        for (const r of cands) {
          if (checkout.location_id && r.locationId && checkout.location_id !== r.locationId) continue;
          const ps = await pRef(db2, r.storeId, r.reqId).get();
          if (!ps.exists) continue;
          const p = ps.data();
          if (checkout.order_id && p.squareOrderId && checkout.order_id !== p.squareOrderId) continue;
          if (checkout.location_id && p.locationId && checkout.location_id !== p.locationId) continue;
          matches.push({ storeId: r.storeId, reqId: r.reqId });
        }
        return matches.length === 1 ? matches[0] : null;
      }
      async function settleByCheckoutId({ db: db2, fv: fv2, sq: sq2, checkoutId, now: now2 = () => /* @__PURE__ */ new Date(), lookupWaitMs = 400, hintStatus = null }) {
        let m = await db2.collection(TOP.squareCheckouts).doc(checkoutId).get();
        if (!m.exists) {
          await new Promise((r2) => setTimeout(r2, lookupWaitMs));
          m = await db2.collection(TOP.squareCheckouts).doc(checkoutId).get();
        }
        if (!m.exists) {
          const co = await sq2.getTerminalCheckout(checkoutId).catch(() => null);
          const ref = await findSquareRef({ db: db2, checkout: co });
          if (!ref) return { status: "unknown-checkout" };
          const { storeId: storeId2, reqId: reqId2 } = ref;
          const pr = pRef(db2, storeId2, reqId2);
          await db2.runTransaction(async (tx) => {
            const cur = (await tx.getAll(pr))[0];
            if (!cur.exists || cur.data().checkoutId) return;
            tx.update(pr, { checkoutId, updatedAt: now2() });
            tx.set(db2.collection(TOP.squareCheckouts).doc(checkoutId), { storeId: storeId2, reqId: reqId2, open: true, createdAt: now2(), updatedAt: now2(), foundBy: "reference_id" });
          });
          m = await db2.collection(TOP.squareCheckouts).doc(checkoutId).get();
          if (!m.exists) return { status: "unknown-checkout" };
        }
        const { storeId, reqId } = m.data();
        const r = await settle({ db: db2, fv: fv2, sq: sq2, storeId, reqId, now: now2, source: "webhook", hintStatus });
        return { status: r.status || (r.already ? "already" : "settled"), storeId, reqId, result: r };
      }
      async function pollOpenCheckouts({ db: db2, fv: fv2, sq: sq2, now: now2 = () => /* @__PURE__ */ new Date(), limit = 100 }) {
        const t = now2();
        const out = [];
        const open = await db2.collection(TOP.squareCheckouts).where("open", "==", true).limit(limit).get();
        for (const d of open.docs) {
          const { storeId, reqId, updatedAt, createdAt } = d.data();
          const last = toDateOrNull(updatedAt) || toDateOrNull(createdAt);
          if (last && t.getTime() - last.getTime() < POLL_MIN_AGE_MS) continue;
          try {
            const r = await settle({ db: db2, fv: fv2, sq: sq2, storeId, reqId, now: now2, source: "poll" });
            out.push({ checkoutId: d.id, storeId, reqId, status: r.status || (r.already ? "already" : null) });
          } catch (e) {
            out.push({ checkoutId: d.id, storeId, reqId, error: String(e && e.message) });
          }
        }
        const stale = await db2.collectionGroup(STORE.pendingPayments).where("status", "==", PS.CREATING).where("createdAt", "<", new Date(t.getTime() - CREATING_STALE_MS)).limit(limit).get();
        for (const d of stale.docs) {
          const storeDoc = d.ref.parent && d.ref.parent.parent;
          if (!storeDoc) continue;
          const storeId = storeDoc.id;
          try {
            const r = await settle({ db: db2, fv: fv2, sq: sq2, storeId, reqId: d.id, now: now2, source: "poll" });
            out.push({ checkoutId: null, storeId, reqId: d.id, status: r.status || (r.already ? "already" : null), stale: true });
          } catch (e) {
            out.push({ checkoutId: null, storeId, reqId: d.id, error: String(e && e.message), stale: true });
          }
        }
        return out;
      }
      async function createPairingCode({ db: db2, sq: sq2, storeId, terminalId, name, ipadId, by, now: now2 = () => /* @__PURE__ */ new Date() }) {
        const pay = await db2.doc(`stores/${storeId}/${STORE.locked}/payment`).get();
        const locationId = pay.exists && typeof pay.data().squareLocationId === "string" ? pay.data().squareLocationId : "";
        if (!locationId) return { ok: false, code: "no-location" };
        const key = idemKey(`${storeId}:${terminalId}:${now2().getTime()}:${Math.random()}`, "device-code");
        const dc = await sq2.createDeviceCode(key, { name: String(name || terminalId).slice(0, 128), location_id: locationId, product_type: "TERMINAL_API" });
        const pairBy = dc.pair_by ? new Date(dc.pair_by) : null;
        const exp = pairBy && !Number.isNaN(pairBy.getTime()) ? new Date(pairBy.getTime() + 24 * 3600 * 1e3) : new Date(now2().getTime() + 24 * 3600 * 1e3);
        await db2.collection(TOP.squareDeviceCodes).doc(dc.id).set({
          storeId,
          terminalId,
          name: name || null,
          ipadId: ipadId || null,
          status: dc.status || "UNPAIRED",
          pairBy: dc.pair_by || null,
          createdAt: now2(),
          by,
          expireAt: exp
        });
        return { ok: true, codeId: dc.id, code: dc.code, pairBy: dc.pair_by || null, status: dc.status || "UNPAIRED" };
      }
      async function checkPairing({ db: db2, sq: sq2, codeId, storeId: expectStore = null, now: now2 = () => /* @__PURE__ */ new Date() }) {
        const mref = db2.collection(TOP.squareDeviceCodes).doc(codeId);
        const m = await mref.get();
        if (!m.exists) return { status: "unknown-code" };
        const meta = m.data();
        if (expectStore && meta.storeId !== expectStore) return { status: "unknown-code" };
        const dc = await sq2.getDeviceCode(codeId);
        if (!dc || dc.status !== "PAIRED" || !dc.device_id) {
          await mref.update({ status: dc && dc.status || "UNKNOWN", checkedAt: now2() });
          return { status: dc && dc.status || "UNKNOWN", storeId: meta.storeId };
        }
        const devRef = db2.doc(`stores/${meta.storeId}/${STORE.config}/devices`);
        await db2.runTransaction(async (tx) => {
          const s = (await tx.getAll(devRef))[0];
          const cur = s.exists ? s.data() : {};
          const list = Array.isArray(cur.terminals) ? cur.terminals.slice() : [];
          const i = list.findIndex((x) => x && x.id === meta.terminalId);
          const entry = {
            ...i >= 0 ? list[i] : { id: meta.terminalId },
            name: meta.name || (i >= 0 ? list[i].name : meta.terminalId),
            squareDeviceId: dc.device_id,
            pairedAt: now2(),
            deviceCodeId: codeId
          };
          if (meta.ipadId) entry.ipad = meta.ipadId;
          if (i >= 0) list[i] = entry;
          else list.push(entry);
          tx.set(devRef, { terminals: list }, { merge: true });
          tx.update(mref, { status: "PAIRED", pairedAt: now2() });
          tx.set(db2.collection(`stores/${meta.storeId}/${STORE.audit}`).doc(`pair-${codeId}`), {
            action: "pairTerminal",
            terminalId: meta.terminalId,
            ipad: meta.ipadId || null,
            by: meta.by || null,
            at: now2()
          });
        });
        return { status: "PAIRED", storeId: meta.storeId, terminalId: meta.terminalId };
      }
      module.exports = {
        sendToTerminal,
        failSend,
        settle,
        settleByCheckoutId,
        requestCancel,
        handleWebhookEvent,
        pollOpenCheckouts,
        createPairingCode,
        checkPairing,
        findSquareRef,
        squareOrderFrom,
        cancelReasonCode,
        RECHECK_AFTER_CANCEL_MS,
        GIVE_UP_MS,
        POLL_MIN_AGE_MS,
        CANCEL_UNSENT_MS,
        CREATING_STALE_MS
      };
    }
  });

  // app/functions/lib/push.js
  var require_push = __commonJS({
    "app/functions/lib/push.js"(exports, module) {
      "use strict";
      init_proc();
      var shared = require_shared();
      var { inEmulatorOrTest } = require_square();
      var { STORE, KEEP_DAYS, readyText } = shared;
      var KINDS = {
        accepted: (r) => ({ title: "\u3054\u6CE8\u6587\u3092\u53D7\u3051\u4ED8\u3051\u307E\u3057\u305F", body: `\u756A\u53F7 ${r.noText}\u3002${r.type === "asap" ? "\u3067\u304D\u3042\u304C\u3063\u305F\u3089\u304A\u77E5\u3089\u305B\u3057\u307E\u3059" : `\u53D7\u3051\u53D6\u308A\u306F ${r.pickupText} \u3067\u3059`}` }),
        // 12/21 の決定（受け取り）：スタッフに画面を見せて受け取る（0026）
        ready: (r) => ({ title: "\u3067\u304D\u3042\u304C\u308A\u307E\u3057\u305F", body: readyText(r.noText) })
      };
      var TOKEN_RE = /^[A-Za-z0-9_:.\-]{20,400}$/;
      var TOKENS_MAX = 3;
      var keepUntil = (now2) => new Date(now2.getTime() + KEEP_DAYS * 864e5);
      async function enqueue({ db: db2, storeId, reservation, kind, now: now2 = /* @__PURE__ */ new Date() }) {
        if (!KINDS[kind] || !reservation || !reservation.uid) return { skipped: true };
        const id = `${reservation.id}-${kind}`;
        const msg = KINDS[kind](reservation);
        try {
          await db2.doc(`stores/${storeId}/${STORE.push}/${id}`).create({
            uid: reservation.uid,
            kind,
            reservationId: reservation.id,
            title: msg.title,
            body: msg.body,
            state: "wait",
            createdAt: now2,
            expireAt: keepUntil(now2)
          });
          return { ok: true, id };
        } catch (e) {
          if (e && (e.code === 6 || /already exists/i.test(String(e.message)))) return { already: true, id };
          throw e;
        }
      }
      async function registerToken({ db: db2, storeId, uid: uid2, input, now: now2 = /* @__PURE__ */ new Date() }) {
        const d = input && typeof input === "object" ? input : {};
        if (typeof d.token !== "string" || !TOKEN_RE.test(d.token)) return { ok: false, code: "invalid-argument", message: "\u304A\u77E5\u3089\u305B\u306E\u5B9B\u5148\u306E\u5F62\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093" };
        const platform = ["ios", "android", "web"].includes(d.platform) ? d.platform : "web";
        const ref = db2.doc(`stores/${storeId}/${STORE.customers}/${uid2}`);
        await db2.runTransaction(async (tx) => {
          const s = (await tx.getAll(ref))[0];
          const cur = s.exists && Array.isArray(s.data().tokens) ? s.data().tokens : [];
          const tokens = [d.token, ...cur.filter((t) => t !== d.token)].slice(0, TOKENS_MAX);
          tx.set(ref, { tokens, platform, updatedAt: now2, expireAt: keepUntil(now2) }, { merge: true });
        });
        return { ok: true };
      }
      async function deliver({ db: db2, storeId, pushId, send, env = process.env, now: now2 = /* @__PURE__ */ new Date() }) {
        const ref = db2.doc(`stores/${storeId}/${STORE.push}/${pushId}`);
        const s = await ref.get();
        if (!s.exists || s.data().state !== "wait") return { skipped: true };
        const p = s.data();
        const c = await db2.doc(`stores/${storeId}/${STORE.customers}/${p.uid}`).get();
        const tokens = c.exists && Array.isArray(c.data().tokens) ? c.data().tokens : [];
        if (!tokens.length) {
          await ref.update({ state: "no-token", doneAt: now2 });
          return { state: "no-token" };
        }
        if (inEmulatorOrTest(env) || !send) {
          await ref.update({ state: "mock", tokens: tokens.length, doneAt: now2 });
          return { state: "mock" };
        }
        let sent = 0, bad = [];
        for (const token of tokens) {
          try {
            await send({ token, title: p.title, body: p.body, data: { reservationId: p.reservationId, kind: p.kind } });
            sent++;
          } catch (e) {
            if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(String(e && (e.code || e.message)))) bad.push(token);
          }
        }
        if (bad.length) await c.ref.set({ tokens: tokens.filter((t) => !bad.includes(t)) }, { merge: true });
        await ref.update({ state: sent ? "sent" : "failed", sent, doneAt: now2 });
        return { state: sent ? "sent" : "failed", sent };
      }
      module.exports = { enqueue, registerToken, deliver, KINDS, TOKEN_RE };
    }
  });

  // app/functions/lib/reserve.js
  var require_reserve2 = __commonJS({
    "app/functions/lib/reserve.js"(exports, module) {
      "use strict";
      init_proc();
      var crypto = require_crypto_shim();
      var shared = require_shared();
      var { idemKey, SquareError } = require_square();
      var { squareOrderFrom } = require_card();
      var { TOP_EXPIRE_MS } = require_order2();
      var push = require_push();
      var {
        STORE,
        TENANT_STATUS,
        CHANNELS,
        ORDER_STATUS,
        LOCKED_DEFAULTS,
        RESERVE_STATUS: RS,
        RESERVE_ORDER_STATUS: ROS,
        RESERVE_REJECT,
        RESERVE_RATE,
        OPEN_HOLDS_MAX,
        HOLD_MS,
        KEEP_DAYS,
        ITEMS_MAX,
        PAUSE_MAX_MIN,
        configWithDefaults,
        reserveConfig,
        priceOrder,
        normalizeCutoff,
        businessDay,
        rateStep,
        slotNeed,
        heldCount,
        waitMinutes,
        pausedAt,
        checkPickup,
        slotRoom,
        slotList,
        slotCap,
        nameProblem,
        cleanName,
        linesProblem,
        cleanLines,
        appNoText,
        customerCanCancel,
        salesDayOf,
        hm,
        hhmm,
        bucket5,
        addDays,
        allocateStock,
        jstDay,
        freshOnlyAt,
        popularOf,
        cleanParts,
        cleanBadge,
        cleanArt,
        keepUntilOf,
        cancelDeadline,
        storePublic,
        toMin,
        jstMin
      } = shared;
      var STORE_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
      var RID_RE = /^[A-Za-z0-9_-]{22,40}$/;
      var SOURCE_RE = /^[A-Za-z0-9:_.\-]{1,200}$/;
      var MERCHANT_ID_RE = /^merchant\.[A-Za-z0-9.-]{3,120}$/;
      var SOURCE_USE_MS = 25 * 60 * 60 * 1e3;
      var sourceUseId = (sourceId) => "src-" + crypto.createHash("sha256").update(sourceId).digest("hex").slice(0, 40);
      var UNKNOWN_GIVE_UP_MS = 30 * 60 * 1e3;
      var PAYING_STALE_MS = 2 * 60 * 1e3;
      var fail = (code, message, extra = {}) => ({ ok: false, code, message: message || RESERVE_REJECT[code] || code, reason: code, ...extra });
      var toDate = (v) => v == null ? null : v instanceof Date ? v : typeof v.toDate === "function" ? v.toDate() : new Date(v);
      var keepUntil = (at) => new Date(at.getTime() + KEEP_DAYS * 864e5);
      var newRid = () => crypto.randomBytes(21).toString("base64url");
      async function loadStore(db2, storeId, getAll = (...refs) => db2.getAll(...refs)) {
        const base = db2.doc(`stores/${storeId}`);
        const cfg = (n) => base.collection(STORE.config).doc(n);
        const [tenant, store, reserve2, schedule, menu, pricing, tax, live, pay] = await getAll(
          db2.doc(`tenants/${storeId}`),
          cfg("store"),
          cfg("reserve"),
          cfg("schedule"),
          cfg("menu"),
          cfg("pricing"),
          base.collection(STORE.locked).doc("tax"),
          base.collection(STORE.live).doc("reserve"),
          base.collection(STORE.locked).doc("payment")
        );
        const storeCfg = configWithDefaults("store", store.exists ? store.data() : {});
        const schedRaw = schedule.exists ? schedule.data() : {};
        return {
          base,
          active: tenant.exists && tenant.data().status === TENANT_STATUS.ACTIVE,
          store: storeCfg,
          cutoff: normalizeCutoff(storeCfg.dayCutoff).cutoff,
          cfg: reserveConfig(configWithDefaults("reserve", reserve2.exists ? reserve2.data() : {})),
          // 人気の横すべりに並べる物（0023）。形とメニューにあるかは reserveInfo の popularOf で確かめる
          popular: reserve2.exists ? reserve2.data().popular : null,
          schedule: { ...configWithDefaults("schedule", schedRaw), override: schedRaw.override },
          menu: configWithDefaults("menu", menu.exists ? menu.data() : {}),
          pricing: configWithDefaults("pricing", pricing.exists ? pricing.data() : {}),
          rate: (() => {
            const t = tax.exists ? tax.data() : LOCKED_DEFAULTS.tax;
            const r = t.rates && t.rates.reserve;
            return Number.isInteger(r) ? r : LOCKED_DEFAULTS.tax.rates.reserve;
          })(),
          live: live.exists ? live.data() : {},
          locationId: pay.exists && typeof pay.data().squareLocationId === "string" ? pay.data().squareLocationId : "",
          // お客さんの画面の支払いの部品（Web Payments SDK・In-App Payments SDK）に渡す公開の値。鍵（アクセストークン）ではない
          appId: pay.exists && typeof pay.data().squareAppId === "string" ? pay.data().squareAppId : "",
          payEnv: pay.exists && pay.data().squareEnv === "sandbox" ? "sandbox" : "production",
          // アプリの中の支払い（0018）：Apple Pay のマーチャント ID（公開してよい値。形が違えば使わない）と、Google Pay を使うか（Google の本番の許可が要る）
          applePayMerchantId: pay.exists && typeof pay.data().applePayMerchantId === "string" && MERCHANT_ID_RE.test(pay.data().applePayMerchantId) ? pay.data().applePayMerchantId : "",
          googlePay: pay.exists && pay.data().googlePay === true
        };
      }
      async function kitchenQueue(db2, storeId, today) {
        const col = db2.collection(`stores/${storeId}/${STORE.orders}`);
        const [a, k] = await Promise.all([col.where("status", "==", ORDER_STATUS.ACCEPTED).get(), col.where("status", "==", ORDER_STATUS.KITCHEN).get()]);
        let n = 0;
        for (const d of [...a.docs, ...k.docs]) {
          const o = d.data();
          if ((o.businessDay === today || o.serverDay === today) && !o.refundedAll && Number.isInteger(o.kitchen)) n += o.kitchen;
        }
        return n;
      }
      function publicMenu(menu, items) {
        const cats = (menu.cats || []).map((c) => ({ id: c.id, name: c.name, color: c.color || "" }));
        const opts = (menu.opts || []).map((o) => ({ id: o.id, name: o.name, price: o.price }));
        const list = items.filter((it) => it.active !== false && it.kind !== "open" && it.app !== false && Number.isInteger(it.price)).map((it) => {
          const parts = cleanParts(it.parts), badge = cleanBadge(it.badge), art = cleanArt(it.art);
          return {
            id: it.id,
            name: it.name,
            price: it.price,
            cat: it.cat || "",
            desc: typeof it.desc === "string" ? it.desc : "",
            opts: Array.isArray(it.opts) ? it.opts : [],
            kind: it.kind || "both",
            order: it.order || 0,
            photo: typeof it.photo === "string" ? it.photo : "",
            ...parts.length ? { parts } : {},
            ...badge ? { badge } : {},
            ...art ? { art } : {}
          };
        }).sort((a, b) => cats.findIndex((c) => c.id === a.cat) - cats.findIndex((c) => c.id === b.cat) || a.order - b.order);
        return { cats, opts, items: list };
      }
      function openTextOf(store, now2, today, cutoff) {
        const open = toMin(store && store.open), close = toMin(store && store.close);
        if (open == null || close == null) return "";
        const min = jstMin(now2), sameDay = jstDay(now2) === today;
        if (sameDay && min >= open && min < close) return "\u55B6\u696D\u4E2D \u30FB " + hm(close) + "\u307E\u3067";
        if (sameDay && min < open) return "\u55B6\u696D\u6642\u9593\u5916 \u30FB " + hm(open) + "\u304B\u3089";
        return "\u55B6\u696D\u6642\u9593\u5916 \u30FB \u660E\u65E5" + hm(open) + "\u304B\u3089";
      }
      async function reserveInfo({ db: db2, storeId, now: now2 = /* @__PURE__ */ new Date(), input = {} }) {
        if (typeof storeId !== "string" || !STORE_ID_RE.test(storeId)) return fail("bad-request", "\u5E97\u304C\u5206\u304B\u308A\u307E\u305B\u3093");
        const S2 = await loadStore(db2, storeId);
        if (!S2.active) return fail("reserve-off");
        const today = businessDay(now2, S2.cutoff);
        const itemsSnap = await S2.base.collection(STORE.items).get();
        const items = itemsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const inp = input && typeof input === "object" ? input : {};
        const need = inp.lines != null && !linesProblem(inp.lines) ? slotNeed(cleanLines(inp.lines), new Map(items.filter((it) => it.app !== false).map((it) => [it.id, it]))) : 0;
        const days = [];
        for (let i = 0; i < S2.cfg.days; i++) {
          const day = addDays(today, i);
          const sd = await S2.base.collection(STORE.slots).doc(day).get();
          days.push({ day, slots: slotList({ cfg: S2.cfg, store: S2.store, schedule: S2.schedule, day, slotsDoc: sd.exists ? sd.data() : null, now: now2, need }) });
        }
        const queue = await kitchenQueue(db2, storeId, today);
        const waitMin = waitMinutes(S2.cfg, queue, need);
        const pk = S2.cfg.asap ? checkPickup({ type: "asap" }, { cfg: S2.cfg, store: S2.store, now: now2, cutoff: S2.cutoff, waitMin }) : { ok: false };
        const asapOpen = !!pk.ok && slotCap(S2.cfg, S2.schedule, pk.day, pk.min) > 0;
        const menu = publicMenu(S2.menu, items);
        return {
          // お店のタブ（0026）：一覧の項目だけ・確かめに通った物だけ（会社名・レシートの文・dayCutoff などは返さない）。営業中の印はサーバーが出す
          store: { ...storePublic(S2.store), openText: openTextOf(S2.store, now2, today, S2.cutoff) },
          keepMin: S2.cfg.keepMin,
          ok: true,
          storeName: S2.store.name || "",
          open: S2.store.open,
          close: S2.store.close,
          on: S2.cfg.on,
          paused: pausedAt(S2.live, now2),
          asap: { on: S2.cfg.asap, open: asapOpen, waitMin, readyText: hm(jstMin(new Date(now2.getTime() + waitMin * 6e4))) },
          slot: S2.cfg.slot,
          cutoff: S2.cfg.cutoff,
          itemsMax: ITEMS_MAX,
          tabs: S2.cfg.tabs,
          // 受け取り時間の時間帯のタブ（0020）
          menu,
          days,
          today,
          now: now2.toISOString(),
          // 人気の横すべり（0023）：店の設定のうち、今売っている商品（menu にある物）だけ。無ければ null（画面は最初の分類の4つ）
          popular: popularOf(S2.popular, menu.items),
          pay: { appId: S2.appId, locationId: S2.locationId, env: S2.payEnv, ready: !!(S2.appId && S2.locationId), applePayMerchantId: S2.applePayMerchantId, googlePay: S2.googlePay }
        };
      }
      async function createReservation({ db: db2, fv: fv2, storeId, uid: uid2, input, now: now2 = /* @__PURE__ */ new Date() }) {
        const { FieldValue: FieldValue2 } = fv2;
        const inc = (n) => FieldValue2.increment(n);
        const d = input && typeof input === "object" ? input : {};
        if (typeof storeId !== "string" || !STORE_ID_RE.test(storeId)) return fail("bad-request", "\u5E97\u304C\u5206\u304B\u308A\u307E\u305B\u3093");
        const np = nameProblem(d.name);
        if (np) return fail(np);
        const name = cleanName(d.name);
        const lp = linesProblem(d.lines);
        if (lp) return fail("bad-lines", lp);
        const lines = cleanLines(d.lines);
        const S2 = await loadStore(db2, storeId);
        if (!S2.active || !S2.cfg.on) return fail("reserve-off");
        if (pausedAt(S2.live, now2)) return fail("paused");
        const ids = [...new Set(lines.map((l) => l.id))];
        const snaps = await db2.getAll(...ids.map((id) => S2.base.collection(STORE.items).doc(id)));
        const items = {};
        snaps.forEach((s) => {
          if (s.exists && s.data().app !== false) items[s.id] = s.data();
        });
        const priced = priceOrder({ lines, mode: "takeout", items, menu: S2.menu, pricing: S2.pricing, rates: { takeout: S2.rate }, openPrice: null });
        if (!priced.ok) return fail(priced.code, priced.message);
        const need = slotNeed(priced.lines, items);
        if (need > ITEMS_MAX) return fail("too-many");
        const today = businessDay(now2, S2.cutoff);
        let waitMin = null;
        if (d.pickup && d.pickup.type === "asap") waitMin = waitMinutes(S2.cfg, await kitchenQueue(db2, storeId, today), need);
        const pk = checkPickup(d.pickup, { cfg: S2.cfg, store: S2.store, now: now2, cutoff: S2.cutoff, waitMin: waitMin || 5 });
        if (!pk.ok) return fail(pk.code);
        const rid = newRid();
        const ref = S2.base.collection(STORE.reservations).doc(rid);
        const slotRef = S2.base.collection(STORE.slots).doc(pk.day);
        const rateRef = S2.base.collection(STORE.meta).doc(`rate-reserve-${uid2}`);
        const day = businessDay(pk.at, S2.cutoff);
        const showAt = pk.type === "asap" ? now2 : new Date(pk.at.getTime() - S2.cfg.lead * 6e4);
        return db2.runTransaction(async (tx) => {
          const [rateSnap, slotSnap, liveSnap] = await tx.getAll(rateRef, slotRef, S2.base.collection(STORE.live).doc("reserve"));
          const rate = rateStep(rateSnap.exists ? rateSnap.data() : null, now2, RESERVE_RATE);
          const holds = Object.fromEntries(Object.entries(rateSnap.exists && rateSnap.data().holds || {}).filter(([, ms]) => Number(ms) > now2.getTime()));
          const write = (extra = {}) => tx.set(rateRef, { ...rate.next, holds, what: "createReservation", updatedAt: now2, ...extra }, { merge: false });
          if (rate.justBlocked) tx.set(S2.base.collection(STORE.audit).doc(), { action: "rateLimited", what: "createReservation", by: uid2, byRole: "customer", blockedUntil: rate.blockedUntil, at: now2, businessDay: today });
          if (!rate.allowed) {
            write();
            return fail("rate-limited");
          }
          if (Object.keys(holds).length >= OPEN_HOLDS_MAX) {
            write();
            return fail("too-many-holds");
          }
          if (pausedAt(liveSnap.exists ? liveSnap.data() : null, now2)) {
            write();
            return fail("paused");
          }
          const room = slotRoom({ cfg: S2.cfg, schedule: S2.schedule, day: pk.day, min: pk.min, slotsDoc: slotSnap.exists ? slotSnap.data() : null, need });
          if (!room.ok) {
            write();
            return fail(room.code, null, { left: room.left });
          }
          const holdUntil = new Date(now2.getTime() + HOLD_MS);
          holds[rid] = holdUntil.getTime();
          write();
          const k5 = bucket5(pk.min);
          tx.set(slotRef, { day: pk.day, items: { [room.key]: inc(need) }, orders5: { [k5]: inc(1) }, updatedAt: now2 }, { merge: true });
          const doc = {
            storeId,
            uid: uid2,
            status: RS.HOLD,
            type: pk.type,
            name,
            pickupDay: pk.day,
            pickupMin: pk.min,
            pickupText: hm(pk.min),
            pickupAt: pk.at,
            businessDay: day,
            showAt,
            slotKey: room.key,
            bucket5: k5,
            items: need,
            waitMin: pk.type === "asap" ? waitMin : null,
            lines: priced.lines.map((l) => ({ id: l.id, name: l.name, kind: l.kind, q: l.q, opts: l.opts.map((o) => ({ id: o.id, name: o.name, price: o.price })), unit: l.unit, amount: l.amount, rate: l.rate })),
            total: priced.total,
            taxes: priced.taxes,
            holdUntil,
            createdAt: now2,
            updatedAt: now2,
            expireAt: keepUntil(pk.at),
            // 取り消しの締め（予約だけ）とお預かりの時刻（0026。サーバーの式。予約は受け取り時刻から。できあがった時に数え直す）
            cancelUntil: cancelDeadline({ type: pk.type, pickupAt: pk.at }, S2.cfg),
            keepUntil: keepUntilOf({ type: pk.type, pickupAt: pk.at }, S2.cfg, null)
          };
          tx.create(ref, doc);
          return {
            ok: true,
            reservationId: rid,
            status: RS.HOLD,
            total: priced.total,
            taxes: priced.taxes,
            lines: doc.lines,
            pickupDay: pk.day,
            pickupText: doc.pickupText,
            pickupAt: pk.at.toISOString(),
            type: pk.type,
            waitMin: doc.waitMin,
            holdUntil: holdUntil.toISOString(),
            cancelUntil: doc.cancelUntil ? doc.cancelUntil.toISOString() : null,
            keepUntil: doc.keepUntil ? doc.keepUntil.toISOString() : null
          };
        }, { maxAttempts: 30 });
      }
      function releaseSlot(tx, { base, r, inc, now: now2 }) {
        tx.set(base.collection(STORE.slots).doc(r.pickupDay), { items: { [r.slotKey]: inc(-heldCount(r)) }, orders5: { [r.bucket5]: inc(-1) }, updatedAt: now2 }, { merge: true });
      }
      function dropHold(tx, { base, r, rid, FieldValue: FieldValue2 }) {
        tx.set(base.collection(STORE.meta).doc(`rate-reserve-${r.uid}`), { holds: { [rid]: FieldValue2.delete() } }, { merge: true });
      }
      function checkPayInput(d) {
        if (typeof d.reservationId !== "string" || !RID_RE.test(d.reservationId)) return "\u3054\u6CE8\u6587\u3092\u6307\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044";
        if (typeof d.sourceId !== "string" || !SOURCE_RE.test(d.sourceId)) return "\u304A\u652F\u6255\u3044\u306E\u60C5\u5831\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093";
        if (d.verificationToken != null && (typeof d.verificationToken !== "string" || d.verificationToken.length > 1e3 || !SOURCE_RE.test(d.verificationToken.slice(0, 200)))) return "\u672C\u4EBA\u78BA\u8A8D\u306E\u60C5\u5831\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093";
        return null;
      }
      async function confirmReservation({ db: db2, fv: fv2, sq: sq2, storeId, uid: uid2, input, now: now2 = () => /* @__PURE__ */ new Date() }) {
        const d = input && typeof input === "object" ? input : {};
        if (typeof storeId !== "string" || !STORE_ID_RE.test(storeId)) return fail("bad-request", "\u5E97\u304C\u5206\u304B\u308A\u307E\u305B\u3093");
        const bad = checkPayInput(d);
        if (bad) return fail("bad-request", bad);
        const rid = d.reservationId;
        const base = db2.doc(`stores/${storeId}`);
        const ref = base.collection(STORE.reservations).doc(rid);
        const payRef = base.collection(STORE.reservePay).doc(rid);
        const t0 = now2();
        const r0 = await db2.runTransaction(async (tx) => {
          const useRef = base.collection(STORE.reservePay).doc(sourceUseId(d.sourceId));
          const [s, lp, used] = await tx.getAll(ref, base.collection(STORE.locked).doc("payment"), useRef);
          if (!s.exists || s.data().uid !== uid2) return fail("not-found", "\u305D\u306E\u3054\u6CE8\u6587\u306F\u3042\u308A\u307E\u305B\u3093");
          const r = s.data();
          if (r.status === RS.CONFIRMED || r.status === RS.HANDED) return { ok: true, already: true, status: r.status, noText: r.noText };
          if (r.status === RS.PAYING || r.status === RS.REVIEW) return fail("pay-unknown");
          if (r.status !== RS.HOLD) return fail("hold-expired");
          if (toDate(r.holdUntil).getTime() <= t0.getTime()) return fail("hold-expired");
          if (used.exists) return fail("source-used");
          const locationId = lp.exists && typeof lp.data().squareLocationId === "string" ? lp.data().squareLocationId : "";
          if (!locationId) return fail("pay-error");
          tx.update(ref, { status: RS.PAYING, payingAt: t0, updatedAt: t0 });
          tx.set(payRef, { sourceId: d.sourceId, verificationToken: d.verificationToken || null, locationId, at: t0, expireAt: new Date(t0.getTime() + TOP_EXPIRE_MS) });
          tx.create(useRef, { kind: "source-use", reservationId: rid, at: t0, expireAt: new Date(t0.getTime() + SOURCE_USE_MS) });
          return { ok: true, r: { ...r, id: rid }, locationId };
        });
        if (!r0.ok || r0.already) return r0;
        return chargeAndSettle({ db: db2, fv: fv2, sq: sq2, storeId, rid, r: r0.r, pay: { sourceId: d.sourceId, verificationToken: d.verificationToken || null, locationId: r0.locationId }, now: now2, source: "customer" });
      }
      async function chargeAndSettle({ db: db2, fv: fv2, sq: sq2, storeId, rid, r, pay, now: now2, source }) {
        const client = typeof sq2 === "function" ? sq2() : sq2;
        const key = (what) => idemKey(`${storeId}:${rid}`, what);
        let payment = null, outcome = null, detail = null;
        try {
          const order = await withRetry(() => client.createOrder(key("order"), squareOrderFrom({ locationId: pay.locationId, refId: rid, priced: { lines: r.lines } })));
          const sqTotal = order && order.total_money && order.total_money.amount;
          if (sqTotal !== r.total) {
            outcome = "failed";
            detail = { why: "total-mismatch", ours: r.total, square: sqTotal ?? null };
          } else {
            payment = await withRetry(() => client.createPayment(key("payment"), {
              sourceId: pay.sourceId,
              amount: r.total,
              orderId: order.id,
              locationId: pay.locationId,
              referenceId: rid,
              verificationToken: pay.verificationToken,
              note: `\u30A2\u30D7\u30EA\u306E\u6CE8\u6587 ${rid}`
            }));
            const okAmount = payment && payment.amount_money && payment.amount_money.amount === r.total && payment.amount_money.currency === "JPY";
            if (payment && payment.status === "COMPLETED" && okAmount) outcome = "paid";
            else if (payment && ["FAILED", "CANCELED"].includes(payment.status)) {
              outcome = "failed";
              detail = { why: "square-" + payment.status.toLowerCase() };
            } else if (payment && payment.status === "COMPLETED" && !okAmount) {
              outcome = "review";
              detail = { why: "amount-mismatch", ours: r.total };
            } else {
              outcome = "review";
              detail = { why: "status-" + String(payment && payment.status) };
            }
          }
        } catch (e) {
          if (!(e instanceof SquareError)) throw e;
          if (e.kind === "http" && !e.retryable) {
            outcome = "failed";
            detail = { why: "declined", status: e.status, code: e.errors && e.errors[0] && e.errors[0].code || null };
          } else {
            outcome = "review";
            detail = { why: "unreachable" };
          }
        }
        if (outcome === "paid") return finalizePaid({ db: db2, fv: fv2, storeId, rid, payment, now: now2(), source });
        if (outcome === "failed") return finalizeFailed({ db: db2, fv: fv2, storeId, rid, now: now2(), detail });
        return markReview({ db: db2, storeId, rid, now: now2(), detail });
      }
      async function withRetry(fn) {
        let last;
        for (let i = 0; i < 3; i++) {
          try {
            return await fn();
          } catch (e) {
            last = e;
            if (!(e instanceof SquareError) || !e.retryable) throw e;
            await new Promise((res) => setTimeout(res, 300 * (i + 1)));
          }
        }
        throw last;
      }
      async function finalizeFailed({ db: db2, fv: fv2, storeId, rid, now: now2, detail }) {
        const base = db2.doc(`stores/${storeId}`);
        const ref = base.collection(STORE.reservations).doc(rid);
        const inc = (n) => fv2.FieldValue.increment(n);
        return db2.runTransaction(async (tx) => {
          const s = (await tx.getAll(ref))[0];
          if (!s.exists) return fail("not-found");
          const r = s.data();
          if (![RS.PAYING, RS.REVIEW, RS.HOLD].includes(r.status)) return { ok: r.status === RS.CONFIRMED, already: true, status: r.status };
          tx.update(ref, { status: RS.FAILED, reason: "pay-declined", updatedAt: now2, closedAt: now2 });
          releaseSlot(tx, { base, r, inc, now: now2 });
          dropHold(tx, { base, r, rid, FieldValue: fv2.FieldValue });
          tx.delete(base.collection(STORE.reservePay).doc(rid));
          tx.set(base.collection(STORE.audit).doc(`${rid}-payfail`), { action: "reservePayFailed", reservationId: rid, total: r.total, why: detail && detail.why || null, at: now2, businessDay: r.businessDay });
          const code = detail && detail.why === "total-mismatch" ? "pay-error" : "pay-declined";
          return fail(code, null, { status: RS.FAILED });
        });
      }
      async function markReview({ db: db2, storeId, rid, now: now2, detail }) {
        const base = db2.doc(`stores/${storeId}`);
        const ref = base.collection(STORE.reservations).doc(rid);
        await db2.runTransaction(async (tx) => {
          const s = (await tx.getAll(ref))[0];
          if (!s.exists) return;
          const r = s.data();
          if (![RS.PAYING, RS.REVIEW].includes(r.status)) return;
          tx.update(ref, { status: RS.REVIEW, reviewSince: r.reviewSince || now2, review: detail || null, updatedAt: now2 });
          if (r.status !== RS.REVIEW) tx.set(base.collection(STORE.audit).doc(`${rid}-review`), { action: "reservePayReview", reservationId: rid, total: r.total, why: detail && detail.why || null, at: now2, businessDay: r.businessDay });
        });
        return fail("pay-unknown", null, { status: RS.REVIEW });
      }
      function orderLines(lines) {
        return lines.map((l) => ({ id: l.id, open: false, name: l.name, kind: l.kind, q: l.q, opts: l.opts, unit: l.unit, amount: l.amount, rate: l.rate, fromStock: 0, toKitchen: l.kind === "shelf" ? 0 : l.q, short: 0 }));
      }
      async function finalizePaid({ db: db2, fv: fv2, storeId, rid, payment, now: now2, source, manual = null }) {
        const { FieldValue: FieldValue2 } = fv2;
        const inc = (n) => FieldValue2.increment(n);
        const base = db2.doc(`stores/${storeId}`);
        const ref = base.collection(STORE.reservations).doc(rid);
        const out = await db2.runTransaction(async (tx) => {
          const s = (await tx.getAll(ref))[0];
          if (!s.exists) return fail("not-found");
          const r = s.data();
          if (r.status === RS.CONFIRMED || r.status === RS.HANDED) return { ok: true, already: true, status: r.status, noText: r.noText };
          if (![RS.PAYING, RS.REVIEW, RS.HOLD, RS.EXPIRED, RS.FAILED].includes(r.status)) return { ok: false, code: "failed-precondition", message: "\u3053\u306E\u4E88\u7D04\u306F\u652F\u6255\u3044\u3092\u53D7\u3051\u3089\u308C\u308B\u72B6\u614B\u3067\u306F\u3042\u308A\u307E\u305B\u3093" };
          const day = salesDayOf({ pickupDay: r.businessDay, paidDay: businessDay(now2) });
          const counterRef = base.collection(STORE.counters).doc(day);
          const [counter, storeSnap] = await tx.getAll(counterRef, base.collection(STORE.config).doc("store"));
          const releaseNow = toDate(r.showAt).getTime() <= now2.getTime();
          if (r.status === RS.EXPIRED || r.status === RS.FAILED) tx.set(base.collection(STORE.slots).doc(r.pickupDay), { items: { [r.slotKey]: inc(heldCount(r)) }, orders5: { [r.bucket5]: inc(1) }, updatedAt: now2 }, { merge: true });
          const no = (counter.exists && counter.data().app || 0) + 1;
          const noText = appNoText(no);
          tx.set(counterRef, { app: no, businessDay: day, updatedAt: now2 }, { merge: true });
          const lines = orderLines(r.lines);
          const kitchen2 = lines.reduce((t, l) => t + l.toKitchen, 0);
          const sqInfo = payment ? { paymentIds: [payment.id], orderId: payment.order_id || null, receiptNumbers: payment.receipt_number ? [payment.receipt_number] : [], sourceType: payment.source_type || null, source } : { manual };
          const order = {
            reqId: rid,
            uid: null,
            businessDay: day,
            serverDay: day,
            at: now2,
            clientAt: null,
            staffName: null,
            deviceId: null,
            no,
            noText,
            channel: CHANNELS.RESERVE,
            mode: "takeout",
            status: ROS.SCHEDULED,
            lines,
            total: r.total,
            taxes: r.taxes,
            kitchen: kitchen2,
            freshOnly: true,
            freshSource: "reserve",
            paymentId: rid,
            pickupType: r.type,
            pickupAt: r.pickupAt,
            pickupText: r.pickupText,
            showAt: r.showAt,
            statusLog: [{ status: ROS.SCHEDULED, at: now2 }]
          };
          tx.set(base.collection(STORE.orders).doc(rid), order);
          tx.set(base.collection(STORE.payments).doc(rid), {
            reqId: rid,
            uid: null,
            businessDay: day,
            at: now2,
            staffName: null,
            deviceId: null,
            orderId: rid,
            no,
            noText,
            channel: CHANNELS.RESERVE,
            mode: "takeout",
            method: "app",
            status: "paid",
            total: r.total,
            taxes: r.taxes,
            afterClose: false,
            square: sqInfo
          });
          const byRate = {};
          r.taxes.forEach((t) => {
            byRate[String(t.rate)] = { sales: inc(t.sales), tax: inc(t.tax) };
          });
          tx.set(base.collection(STORE.daily).doc(day), {
            businessDay: day,
            orders: inc(1),
            sales: inc(r.total),
            byRate,
            byMethod: { app: inc(r.total) },
            byChannel: { [CHANNELS.RESERVE]: inc(r.total) },
            byMode: { takeout: inc(r.total) },
            appOrders: inc(1),
            reportStale: true,
            updatedAt: now2
          }, { merge: true });
          tx.update(ref, { status: RS.CONFIRMED, no, noText, orderStatus: ROS.SCHEDULED, paidAt: now2, updatedAt: now2, ...manual ? { paidManually: true } : {} });
          dropHold(tx, { base, r, rid, FieldValue: FieldValue2 });
          tx.delete(base.collection(STORE.reservePay).doc(rid));
          tx.set(base.collection(STORE.audit).doc(`${rid}-paid`), { action: "reserveConfirmed", reservationId: rid, no, noText, total: r.total, type: r.type, pickupDay: r.pickupDay, source, manual: manual ? { by: manual.by } : null, at: now2, businessDay: day });
          return { ok: true, status: RS.CONFIRMED, reservationId: rid, no, noText, total: r.total, releaseNow, r: { ...r, id: rid, no, noText } };
        }, { maxAttempts: 30 });
        if (out.ok && !out.already) {
          await push.enqueue({ db: db2, storeId, reservation: out.r, kind: "accepted", now: now2 }).catch(() => {
          });
          if (out.releaseNow) await releaseOne({ db: db2, fv: fv2, storeId, orderId: rid, now: now2 }).catch(() => {
          });
          delete out.r;
          delete out.releaseNow;
        }
        return out;
      }
      async function releaseOne({ db: db2, fv: fv2, storeId, orderId, now: now2 = /* @__PURE__ */ new Date() }) {
        const { FieldValue: FieldValue2 } = fv2;
        const base = db2.doc(`stores/${storeId}`);
        const oref = base.collection(STORE.orders).doc(orderId);
        return db2.runTransaction(async (tx) => {
          const [os, rs, rcfg] = await tx.getAll(oref, base.collection(STORE.reservations).doc(orderId), base.collection(STORE.config).doc("reserve"));
          if (!os.exists) return { skipped: "no-order" };
          const o = os.data();
          if (o.status !== ROS.SCHEDULED) return { skipped: o.status };
          const stockRef = base.collection(STORE.stock).doc(o.businessDay);
          const stock = (await tx.getAll(stockRef))[0];
          const alloc = allocateStock(o.lines.map((l) => ({ ...l })), stock.exists && stock.data().counts || {}, { freshOnly: true });
          if (Object.keys(alloc.used).length) {
            const upd = {};
            Object.keys(alloc.used).forEach((id) => {
              upd[id] = alloc.counts[id];
            });
            tx.set(stockRef, { counts: upd, businessDay: o.businessDay, updatedAt: now2 }, { merge: true });
          }
          const lines = alloc.lines.map((l) => ({ id: l.id, open: false, name: l.name, kind: l.kind, q: l.q, opts: l.opts, unit: l.unit, amount: l.amount, rate: l.rate, fromStock: l.fromStock, toKitchen: l.toKitchen, short: l.short }));
          const status = alloc.kitchen > 0 ? ORDER_STATUS.ACCEPTED : ORDER_STATUS.READY;
          tx.update(oref, { status, lines, kitchen: alloc.kitchen, releasedAt: now2, statusAt: now2, statusLog: [...o.statusLog || [], { status, at: now2 }], ...status === ORDER_STATUS.READY ? { readyAt: now2 } : {} });
          const r = rs.exists ? rs.data() : {};
          const keep = status === ORDER_STATUS.READY && rs.exists ? keepUntilOf(r, reserveConfig(configWithDefaults("reserve", rcfg.exists ? rcfg.data() : {})), now2) : null;
          if (rs.exists) tx.update(rs.ref, { orderStatus: status, updatedAt: now2, ...keep ? { keepUntil: keep, readyAt: now2 } : {} });
          if (alloc.kitchen > 0 || lines.length) {
            tx.set(base.collection(STORE.printJobs).doc(orderId + "-kitchen"), {
              kind: "kitchenTicket",
              target: "kitchen",
              register: null,
              state: "wait",
              orderId,
              no: o.no,
              noText: o.noText,
              businessDay: o.businessDay,
              createdAt: now2,
              expireAt: keepUntil(now2),
              body: {
                no: o.noText,
                mode: "takeout",
                at: now2,
                staffName: null,
                app: { pickup: o.pickupType === "asap" ? "\u3067\u304D\u3057\u3060\u3044" : o.pickupText, name: r.name || "" },
                lines: lines.filter((l) => l.q > 0).map((l) => ({ name: l.name, q: l.q, opts: (l.opts || []).map((x) => x.name) }))
              }
            });
          }
          return { ok: true, status, orderId, ready: status === ORDER_STATUS.READY, reservation: rs.exists ? { ...r, id: orderId } : null };
        }, { maxAttempts: 30 }).then(async (res) => {
          if (res && res.ready && res.reservation) await push.enqueue({ db: db2, storeId, reservation: res.reservation, kind: "ready", now: now2 }).catch(() => {
          });
          return res;
        });
      }
      async function releaseDue({ db: db2, fv: fv2, now: now2 = /* @__PURE__ */ new Date(), limit = 200 }) {
        const q = await db2.collectionGroup(STORE.orders).where("status", "==", ROS.SCHEDULED).where("showAt", "<=", now2).limit(limit).get();
        const out = [];
        for (const d of q.docs) {
          const storeId = d.ref.parent.parent.id;
          try {
            out.push({ storeId, orderId: d.id, ...await releaseOne({ db: db2, fv: fv2, storeId, orderId: d.id, now: now2 }) });
          } catch (e) {
            out.push({ storeId, orderId: d.id, error: String(e && e.message) });
          }
        }
        return out;
      }
      async function expireHolds({ db: db2, fv: fv2, now: now2 = /* @__PURE__ */ new Date(), limit = 200 }) {
        const q = await db2.collectionGroup(STORE.reservations).where("status", "==", RS.HOLD).where("holdUntil", "<", now2).limit(limit).get();
        const out = [];
        for (const d of q.docs) {
          const base = d.ref.parent.parent;
          const r = await db2.runTransaction(async (tx) => {
            const s = (await tx.getAll(d.ref))[0];
            if (!s.exists || s.data().status !== RS.HOLD) return null;
            const x = s.data();
            tx.update(d.ref, { status: RS.EXPIRED, updatedAt: now2, closedAt: now2 });
            releaseSlot(tx, { base, r: x, inc: (n) => fv2.FieldValue.increment(n), now: now2 });
            dropHold(tx, { base, r: x, rid: d.id, FieldValue: fv2.FieldValue });
            return d.id;
          });
          if (r) out.push({ storeId: base.id, reservationId: r });
        }
        return out;
      }
      async function settleUnknown({ db: db2, fv: fv2, sq: sq2, now: now2 = () => /* @__PURE__ */ new Date(), limit = 50 }) {
        const t = now2();
        const out = [];
        const review = await db2.collectionGroup(STORE.reservations).where("status", "==", RS.REVIEW).limit(limit).get();
        const paying = await db2.collectionGroup(STORE.reservations).where("status", "==", RS.PAYING).where("payingAt", "<", new Date(t.getTime() - PAYING_STALE_MS)).limit(limit).get();
        for (const d of [...review.docs, ...paying.docs]) {
          const storeId = d.ref.parent.parent.id;
          const r = d.data();
          const since = toDate(r.reviewSince) || toDate(r.payingAt) || t;
          if (r.needsStaff || t.getTime() - since.getTime() > UNKNOWN_GIVE_UP_MS) {
            if (!r.needsStaff) await d.ref.update({ needsStaff: true, status: RS.REVIEW, updatedAt: t });
            continue;
          }
          out.push({ storeId, reservationId: d.id, ...await checkPayment({ db: db2, fv: fv2, sq: sq2, storeId, rid: d.id, now: now2, source: "poll" }) });
        }
        return out;
      }
      async function checkPayment({ db: db2, fv: fv2, sq: sq2, storeId, rid, now: now2 = () => /* @__PURE__ */ new Date(), source = "poll" }) {
        const base = db2.doc(`stores/${storeId}`);
        const [rs, ps] = await db2.getAll(base.collection(STORE.reservations).doc(rid), base.collection(STORE.reservePay).doc(rid));
        if (!rs.exists) return fail("not-found");
        const r = rs.data();
        if (![RS.PAYING, RS.REVIEW].includes(r.status)) return { ok: true, already: true, status: r.status };
        if (!ps.exists) return markReview({ db: db2, storeId, rid, now: now2(), detail: { why: "no-source" } });
        return chargeAndSettle({ db: db2, fv: fv2, sq: sq2, storeId, rid, r: { ...r, id: rid }, pay: ps.data(), now: now2, source });
      }
      async function settleByHand({ db: db2, fv: fv2, storeId, rid, outcome, by, note, now: now2 = /* @__PURE__ */ new Date() }) {
        if (outcome === "paid") return finalizePaid({ db: db2, fv: fv2, storeId, rid, payment: null, now: now2, source: "manual", manual: { by, note } });
        return finalizeFailed({ db: db2, fv: fv2, storeId, rid, now: now2, detail: { why: "manual", by } });
      }
      async function cancelReservation({ db: db2, fv: fv2, storeId, uid: uid2, by, input, now: now2 = /* @__PURE__ */ new Date(), staffName = null }) {
        const d = input && typeof input === "object" ? input : {};
        if (typeof d.reservationId !== "string" || !RID_RE.test(d.reservationId)) return fail("bad-request", "\u3054\u6CE8\u6587\u3092\u6307\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044");
        const rid = d.reservationId;
        const base = db2.doc(`stores/${storeId}`);
        const ref = base.collection(STORE.reservations).doc(rid);
        const inc = (n) => fv2.FieldValue.increment(n);
        const cfgSnap = await base.collection(STORE.config).doc("reserve").get();
        const cfg = reserveConfig(configWithDefaults("reserve", cfgSnap.exists ? cfgSnap.data() : {}));
        return db2.runTransaction(async (tx) => {
          const [s, os] = await tx.getAll(ref, base.collection(STORE.orders).doc(rid));
          if (!s.exists || by === "customer" && s.data().uid !== uid2) return fail("not-found", "\u305D\u306E\u3054\u6CE8\u6587\u306F\u3042\u308A\u307E\u305B\u3093");
          const r = s.data();
          if (by === "customer") {
            if (r.status === RS.HOLD) {
              tx.update(ref, { status: RS.EXPIRED, canceledBy: "customer", updatedAt: now2, closedAt: now2 });
              releaseSlot(tx, { base, r, inc, now: now2 });
              dropHold(tx, { base, r, rid, FieldValue: fv2.FieldValue });
              return { ok: true, status: RS.EXPIRED };
            }
            if (!customerCanCancel({ ...r, orderStatus: os.exists ? os.data().status : r.orderStatus }, cfg, now2)) return fail("cancel-closed");
          } else if (![RS.CONFIRMED, RS.NOSHOW].includes(r.status) || os.exists && os.data().status === ORDER_STATUS.HANDED) {
            return { ok: false, code: "failed-precondition", message: "\u3053\u306E\u4E88\u7D04\u306F\u53D6\u308A\u6D88\u305B\u308B\u72B6\u614B\u3067\u306F\u3042\u308A\u307E\u305B\u3093\uFF08\u6E21\u3057\u305F\u30FB\u3082\u3046\u53D6\u308A\u6D88\u3057\u305F\uFF09" };
          }
          tx.update(ref, { status: RS.REFUND_PENDING, canceledBy: by, canceledAt: now2, orderStatus: ROS.CANCELED, updatedAt: now2 });
          if (os.exists) tx.update(os.ref, { status: ROS.CANCELED, canceledAt: now2, statusAt: now2, statusLog: [...os.data().statusLog || [], { status: ROS.CANCELED, at: now2 }] });
          if (r.status !== RS.NOSHOW) releaseSlot(tx, { base, r, inc, now: now2 });
          tx.set(base.collection(STORE.audit).doc(`${rid}-cancel`), { action: "reserveCanceled", reservationId: rid, by: by === "customer" ? "customer" : uid2, byRole: by === "customer" ? "customer" : "manager", staffName, total: r.total, at: now2, businessDay: r.businessDay });
          return { ok: true, status: RS.REFUND_PENDING, refundPending: true };
        });
      }
      async function markNoShow({ db: db2, storeId, uid: uid2, input, now: now2 = /* @__PURE__ */ new Date() }) {
        const d = input && typeof input === "object" ? input : {};
        if (typeof d.reservationId !== "string" || !RID_RE.test(d.reservationId)) return fail("bad-request", "\u4E88\u7D04\u3092\u6307\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044");
        const rid = d.reservationId;
        const base = db2.doc(`stores/${storeId}`);
        const cfgSnap = await base.collection(STORE.config).doc("reserve").get();
        const cfg = reserveConfig(configWithDefaults("reserve", cfgSnap.exists ? cfgSnap.data() : {}));
        return db2.runTransaction(async (tx) => {
          const [s, os] = await tx.getAll(base.collection(STORE.reservations).doc(rid), base.collection(STORE.orders).doc(rid));
          if (!s.exists) return fail("not-found", "\u305D\u306E\u4E88\u7D04\u306F\u3042\u308A\u307E\u305B\u3093");
          const r = s.data();
          if (r.status !== RS.CONFIRMED || os.exists && os.data().status === ORDER_STATUS.HANDED) return { ok: false, code: "failed-precondition", message: "\u3053\u306E\u4E88\u7D04\u306F\u300C\u6765\u306A\u304B\u3063\u305F\u300D\u306B\u3067\u304D\u307E\u305B\u3093\uFF08\u6E21\u3057\u305F\u30FB\u53D6\u308A\u6D88\u3057\u305F\uFF09" };
          if (toDate(r.pickupAt).getTime() > now2.getTime()) return { ok: false, code: "failed-precondition", message: "\u53D7\u3051\u53D6\u308A\u306E\u6642\u9593\u304C\u307E\u3060\u6765\u3066\u3044\u307E\u305B\u3093" };
          const status = cfg.noShowRefund ? RS.REFUND_PENDING : RS.NOSHOW;
          tx.update(s.ref, { status, noShowAt: now2, orderStatus: ROS.NOSHOW, updatedAt: now2 });
          if (os.exists) tx.update(os.ref, { status: ROS.NOSHOW, statusAt: now2, statusLog: [...os.data().statusLog || [], { status: ROS.NOSHOW, at: now2 }] });
          tx.set(base.collection(STORE.audit).doc(`${rid}-noshow`), { action: "reserveNoShow", reservationId: rid, refund: cfg.noShowRefund, by: uid2, byRole: "manager", total: r.total, at: now2, businessDay: r.businessDay });
          return { ok: true, status };
        });
      }
      async function setPause({ db: db2, storeId, uid: uid2, role, input, now: now2 = /* @__PURE__ */ new Date() }) {
        const d = input && typeof input === "object" ? input : {};
        const minutes = d.minutes;
        if (minutes !== null && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= PAUSE_MAX_MIN)) return { ok: false, code: "invalid-argument", message: `\u6B62\u3081\u308B\u6642\u9593\u306F1\u301C${PAUSE_MAX_MIN}\u5206\u306B\u3057\u3066\u304F\u3060\u3055\u3044` };
        const staffName = typeof d.staffName === "string" && d.staffName.length <= 40 ? d.staffName : null;
        const until = minutes === null ? null : new Date(now2.getTime() + minutes * 6e4);
        const base = db2.doc(`stores/${storeId}`);
        await base.collection(STORE.live).doc("reserve").set({ pausedUntil: until, by: uid2, byRole: role, staffName, at: now2 }, { merge: true });
        await base.collection(STORE.audit).doc().set({ action: minutes === null ? "reserveResume" : "reservePause", minutes, until, by: uid2, byRole: role, staffName, at: now2, businessDay: businessDay(now2) });
        return { ok: true, pausedUntil: until ? until.toISOString() : null };
      }
      async function onOrderStatus({ db: db2, storeId, orderId, to, now: now2 = /* @__PURE__ */ new Date() }) {
        const ref = db2.doc(`stores/${storeId}/${STORE.reservations}/${orderId}`);
        const s = await ref.get();
        if (!s.exists) return null;
        const r = s.data();
        const upd = { orderStatus: to, updatedAt: now2 };
        if (to === ORDER_STATUS.READY) {
          const c = await db2.doc(`stores/${storeId}/${STORE.config}/reserve`).get();
          const keep = keepUntilOf(r, reserveConfig(configWithDefaults("reserve", c.exists ? c.data() : {})), now2);
          if (keep) Object.assign(upd, { keepUntil: keep, readyAt: now2 });
        }
        if (to === ORDER_STATUS.HANDED && r.status === RS.CONFIRMED) Object.assign(upd, { status: RS.HANDED, handedAt: now2 });
        if (to !== ORDER_STATUS.HANDED && r.status === RS.HANDED) upd.status = RS.CONFIRMED;
        await ref.update(upd);
        if (to === ORDER_STATUS.READY) await push.enqueue({ db: db2, storeId, reservation: { ...r, id: orderId }, kind: "ready", now: now2 }).catch(() => {
        });
        return upd;
      }
      module.exports = {
        reserveInfo,
        createReservation,
        confirmReservation,
        chargeAndSettle,
        finalizePaid,
        finalizeFailed,
        releaseOne,
        releaseDue,
        expireHolds,
        settleUnknown,
        checkPayment,
        settleByHand,
        cancelReservation,
        markNoShow,
        setPause,
        onOrderStatus,
        kitchenQueue,
        publicMenu,
        loadStore,
        openTextOf,
        STORE_ID_RE,
        RID_RE,
        UNKNOWN_GIVE_UP_MS,
        PAYING_STALE_MS
      };
    }
  });

  // demo-plan:plan.json
  var require_plan = __commonJS({
    "demo-plan:plan.json"(exports, module) {
      module.exports = [{ path: "templates/default", data: { config: { menu: { cats: [], opts: [], draft: false }, pricing: { rule: "same", round: "1", openPrice: { on: false } }, schedule: { auto: true, windows: [] }, store: { name: "", company: "", address: "", tel: "", receiptMsg: "", open: "10:00", close: "19:00", floatR1: 3e4, floatR2: 3e4, thYellow: 2, thRed: 4, dayCutoff: "04:00" }, devices: { ipads: [], printers: [], terminals: [] }, reserve: { on: false, slot: 5, cap: 20, peakCap: 10, cutoff: 30, days: 7, lead: 15, pay: "app", bands: [], per5: 0, asap: true, prepBaseMin: 3, prepSecPerItem: 45, noShowRefund: false, tabs: [{ name: "\u671D", from: "7:00" }, { name: "\u663C", from: "10:00" }, { name: "\u5348\u5F8C", from: "14:00" }, { name: "\u5915\u65B9", from: "17:00" }] }, delivery: { pausedUntil: "", busyAdd: 0, off: [], ch: { uber: { on: false, prep: 15, markup: 0, fee: "" }, demaekan: { on: false, prep: 15, markup: 0, fee: "" }, rocket: { on: false, prep: 15, markup: 0, fee: "" } } }, ui: { reg: { cols: 4, size: "m", showPrice: true, showPhoto: false, showStock: true, quickCash: true, accent: "black", words: { pay: "\u4F1A\u8A08\u3078", takeout: "\u6301\u3061\u5E30\u308A", eatin: "\u5E97\u5185" } }, features: { reserve: true, delivery: true, stock: true, eatIn: true }, receipt: { head: "", qrUrl: "", qrLabel: "" }, resv: { notice: "" } }, staff: { names: [] }, print: { autoReceipt: true, numberTag: true, kitchenFallback: "none", staleMin: 30 } }, locked: { tax: { rates: { takeout: 8, eatin: 10, reserve: 8, delivery: 8 }, calc: "inclusive-per-receipt-by-rate", rounding: "floor" }, invoice: { number: "" }, payment: { provider: "square", methods: ["cash", "card", "ic", "qr"] }, openPrice: { on: false, min: 1, max: 99999 }, close: { alertYen: 1e3 }, export: { sheetId: "", sheetName: "\u65E5\u3054\u3068", business: "" } }, note: "\u8A66\u4F5C\uFF08prototype/src\uFF09\u306E\u521D\u671F\u5024\u304B\u3089\u4F5C\u3063\u305F\u5168\u5E97\u5171\u901A\u306E\u578B", source: "prototype" } }, { path: "tenants/demo", data: { status: "active", name: "\u898B\u672C\u306E\u5E97\uFF08\u67B6\u7A7A\uFF09", features: { reserve: true, delivery: true, stock: true, eatIn: true } } }, { path: "stores/demo/config/devices", data: { ipads: [{ id: "p1", name: "iPad 1", role: "\u30EC\u30B81" }, { id: "p2", name: "iPad 2", role: "\u30EC\u30B82" }, { id: "p3", name: "iPad 3", role: "\u30AD\u30C3\u30C1\u30F3" }, { id: "p4", name: "iPad 4\uFF08\u4E88\u5099\uFF09", role: "\u53D7\u3051\u6E21\u3057\u8868\u793A" }], printers: [{ id: "k", place: "\u30AD\u30C3\u30C1\u30F3", model: "\u30B9\u30BF\u30FC\u7CBE\u5BC6 mC-Print3" }, { id: "r1", place: "\u30EC\u30B81", model: "\u30B9\u30BF\u30FC\u7CBE\u5BC6 mC-Print3" }, { id: "r2", place: "\u30EC\u30B82", model: "\u30B9\u30BF\u30FC\u7CBE\u5BC6 mC-Print3" }], terminals: [{ id: "t1", name: "Square \u30BF\u30FC\u30DF\u30CA\u30EB 1", reg: "r1" }, { id: "t2", name: "Square \u30BF\u30FC\u30DF\u30CA\u30EB 2", reg: "r2" }] } }, { path: "stores/demo/config/menu", data: { cats: [{ id: "onigiri", name: "\u304A\u306B\u304E\u308A", color: "oni" }, { id: "side", name: "\u6C41\u7269\u30FB\u304A\u304B\u305A", color: "side" }, { id: "drink", name: "\u30C9\u30EA\u30F3\u30AF", color: "drink" }], opts: [], draft: true } }, { path: "stores/demo/config/pricing", data: { rule: "same", round: "1" } }, { path: "stores/demo/config/schedule", data: { auto: false, windows: [] } }, { path: "stores/demo/config/store", data: { name: "\u6210\u57CE \u3064\u3084", company: "\u30C8\u30E9\u30B9\u30C8\u30A2\u30FC\u30AF\u5408\u540C\u4F1A\u793E", dayCutoff: "04:00" } }, { path: "stores/demo/items/hoji", data: { cat: "drink", name: "\u307B\u3046\u3058\u8336", ab: "\u307B", price: 150, kind: "shelf", opts: [], active: true, prep: 20, alert: 5, order: 20, art: "tea-hoji" } }, { path: "stores/demo/items/ikura", data: { cat: "onigiri", name: "\u3044\u304F\u3089", ab: "\u3044", price: 480, kind: "fresh", opts: [], active: true, prep: 0, alert: 0, order: 80 } }, { path: "stores/demo/items/kara3", data: { cat: "side", name: "\u5510\u63DA\u3052 3\u500B", ab: "\u63DA", price: 380, kind: "both", opts: [], active: true, prep: 4, alert: 1, order: 40, art: "karaage" } }, { path: "stores/demo/items/karaage", data: { cat: "onigiri", name: "\u5510\u63DA\u3052", ab: "\u5510", price: 320, kind: "both", opts: [], active: true, prep: 6, alert: 2, order: 60 } }, { path: "stores/demo/items/konbu", data: { cat: "onigiri", name: "\u6606\u5E03", ab: "\u6606", price: 250, kind: "both", opts: [], active: true, prep: 8, alert: 3, order: 30 } }, { path: "stores/demo/items/mentai", data: { cat: "onigiri", name: "\u660E\u592A\u5B50", ab: "\u660E", price: 320, kind: "both", opts: [], active: true, prep: 6, alert: 2, order: 50 } }, { path: "stores/demo/items/miso", data: { cat: "side", name: "\u5473\u564C\u6C41", ab: "\u5473", price: 200, kind: "fresh", opts: [], active: true, prep: 0, alert: 0, order: 20, art: "miso" } }, { path: "stores/demo/items/sake", data: { cat: "onigiri", name: "\u9BAD", ab: "\u9BAD", price: 280, kind: "both", opts: [], active: true, prep: 10, alert: 3, order: 10 } }, { path: "stores/demo/items/shio", data: { cat: "onigiri", name: "\u5869\u3080\u3059\u3073", ab: "\u5869", price: 200, kind: "both", opts: [], active: true, prep: 12, alert: 3, order: 70 } }, { path: "stores/demo/items/tamago", data: { cat: "side", name: "\u5375\u713C\u304D", ab: "\u5375", price: 200, kind: "both", opts: [], active: true, prep: 6, alert: 2, order: 30, art: "tamagoyaki" } }, { path: "stores/demo/items/tea", data: { cat: "drink", name: "\u7DD1\u8336", ab: "\u7DD1", price: 150, kind: "shelf", opts: [], active: true, prep: 20, alert: 5, order: 10, art: "tea-green" } }, { path: "stores/demo/items/tonjiru", data: { cat: "side", name: "\u8C5A\u6C41", ab: "\u8C5A", price: 350, kind: "fresh", opts: [], active: true, prep: 0, alert: 0, order: 10, art: "tonjiru" } }, { path: "stores/demo/items/tuna", data: { cat: "onigiri", name: "\u30C4\u30CA\u30DE\u30E8", ab: "\u30C4", price: 280, kind: "both", opts: [], active: true, prep: 8, alert: 3, order: 40 } }, { path: "stores/demo/items/ume", data: { cat: "onigiri", name: "\u6885", ab: "\u6885", price: 250, kind: "both", opts: [], active: true, prep: 10, alert: 3, order: 20 } }, { path: "stores/demo/config/reserve", data: { on: false, slot: 5, cap: 20, peakCap: 10, cutoff: 30, days: 7, lead: 15, pay: "app", bands: [], per5: 0, asap: true, prepBaseMin: 3, prepSecPerItem: 45, noShowRefund: false, tabs: [{ name: "\u671D", from: "7:00" }, { name: "\u663C", from: "10:00" }, { name: "\u5348\u5F8C", from: "14:00" }, { name: "\u5915\u65B9", from: "17:00" }] } }, { path: "stores/demo/config/delivery", data: { pausedUntil: "", busyAdd: 0, off: [], ch: { uber: { on: false, prep: 15, markup: 0, fee: "" }, demaekan: { on: false, prep: 15, markup: 0, fee: "" }, rocket: { on: false, prep: 15, markup: 0, fee: "" } } } }, { path: "stores/demo/config/ui", data: { reg: { cols: 4, size: "m", showPrice: true, showPhoto: false, showStock: true, quickCash: true, accent: "black", words: { pay: "\u4F1A\u8A08\u3078", takeout: "\u6301\u3061\u5E30\u308A", eatin: "\u5E97\u5185" } }, features: { reserve: true, delivery: true, stock: true, eatIn: true }, receipt: { head: "", qrUrl: "", qrLabel: "" }, resv: { notice: "" } } }, { path: "stores/demo/config/staff", data: { names: ["\u898B\u672C \u306F\u306A\u3053", "\u898B\u672C \u305F\u308D\u3046"] } }, { path: "stores/demo/config/print", data: { autoReceipt: true, numberTag: true, kitchenFallback: "none", staleMin: 30 } }, { path: "stores/demo/locked/tax", data: { rates: { takeout: 8, eatin: 10, reserve: 8, delivery: 8 }, calc: "inclusive-per-receipt-by-rate", rounding: "floor" } }, { path: "stores/demo/locked/invoice", data: { number: "" } }, { path: "stores/demo/locked/payment", data: { provider: "square", methods: ["cash", "card", "ic", "qr"] } }, { path: "stores/demo/locked/openPrice", data: { on: false, min: 1, max: 99999 } }, { path: "stores/demo/locked/close", data: { alertYen: 1e3 } }, { path: "stores/demo/locked/export", data: { sheetId: "", sheetName: "\u65E5\u3054\u3068", business: "" } }, { path: "tenants/demo", data: { status: "active" } }, { path: "stores/demo/config/store", data: { name: "\u6210\u57CE \u3064\u3084", open: "07:00", close: "19:00", address: "\u6771\u4EAC\u90FD\u4E16\u7530\u8C37\u533A\u6210\u57CE6-5-25", tel: "03-0000-0000", hours: "7:00\u301C19:00", holiday: "\u672A\u5B9A", pickupPlace: "\u5165\u53E3\u53F3\u306E\u30AB\u30A6\u30F3\u30BF\u30FC", notice: "\u5E74\u672B\u5E74\u59CB\u306E\u304A\u4F11\u307F", siteUrl: "https://tsuya.co.jp/", contactUrl: "https://tsuya.co.jp/contact/" }, merge: true }, { path: "stores/demo/config/reserve", data: { on: true, slot: 5, cap: 20, cutoff: 30, days: 3, lead: 15, popular: { title: "\u304A\u306B\u304E\u308A\u30BB\u30C3\u30C8", items: ["set-a", "set-b", "set-c"] } } }, { path: "stores/demo/items/set-a", data: { cat: "set", name: "\u30BB\u30C3\u30C8A", ab: "A", price: 650, kind: "both", opts: [], active: true, prep: 0, alert: 0, order: 10, desc: "\u304A\u306B\u304E\u308A2\u500B\uFF0B\u5473\u564C\u6C41", parts: ["onigiri", "onigiri", "miso"], badge: "\u4EEE" } }, { path: "stores/demo/items/set-b", data: { cat: "set", name: "\u30BB\u30C3\u30C8B", ab: "B", price: 780, kind: "both", opts: [], active: true, prep: 0, alert: 0, order: 20, desc: "\u304A\u306B\u304E\u308A2\u500B\uFF0B\u8C5A\u6C41", parts: ["onigiri", "onigiri", "tonjiru"], badge: "\u4EEE" } }, { path: "stores/demo/items/set-c", data: { cat: "set", name: "\u30BB\u30C3\u30C8C", ab: "C", price: 980, kind: "both", opts: [], active: true, prep: 0, alert: 0, order: 30, desc: "\u304A\u306B\u304E\u308A3\u500B\uFF0B\u5510\u63DA\u3052", parts: ["onigiri", "onigiri", "onigiri", "karaage"], badge: "\u4EEE" } }, { path: "stores/demo/locked/payment", data: { squareLocationId: "DEMO", squareAppId: "sandbox-sq0idb-demo" } }];
    }
  });

  // tools/demo/entry.js
  init_proc();
  var { makeDb, FieldValue } = require_fakeFirestore();
  var reserve = require_reserve2();
  var PLAN = require_plan();
  var S = "demo";
  var fv = { FieldValue };
  var uid = "demo-" + Math.random().toString(36).slice(2, 10);
  var db = makeDb();
  var ready = (async () => {
    for (const p of PLAN) await db.doc(p.path).set(p.data, p.merge ? { merge: true } : void 0);
  })();
  var seq = 0;
  var sq = {
    createOrder: async (key, o) => {
      const total = o.line_items.reduce((s, l) => s + l.base_price_money.amount * Number(l.quantity), 0);
      return { id: "ORD-" + ++seq, total_money: { amount: total, currency: "JPY" }, state: "OPEN" };
    },
    createPayment: async (key, p) => {
      if (/declined/.test(p.sourceId || "")) {
        const { SquareError } = require_square();
        throw new SquareError("http", "declined", { status: 402, errors: [{ code: "CARD_DECLINED" }] });
      }
      return { id: "PAY-" + ++seq, status: "COMPLETED", amount_money: { amount: p.amount, currency: "JPY" } };
    },
    getPayment: async () => null
  };
  var ok = (r) => {
    if (r.ok === false) {
      const e = new Error(r.message || r.reason || r.code);
      e.code = "functions/failed-precondition";
      e.details = { reason: r.reason || r.code };
      throw e;
    }
    return r;
  };
  var now = () => /* @__PURE__ */ new Date();
  var mine = async () => (await db.collection(`stores/${S}/reservations`).where("uid", "==", uid).get()).docs.map((x) => ({ id: x.id, ...x.data() }));
  async function kitchen() {
    for (const r of await mine()) {
      if (r.status === "confirmed" && r.orderStatus !== "ready" && r.paidAt && Date.now() - new Date(r.paidAt.toDate ? r.paidAt.toDate() : r.paidAt).getTime() > 2e4) {
        await db.doc(`stores/${S}/orders/${r.id}`).set({ status: "ready", readyAt: now() }, { merge: true });
        await reserve.onOrderStatus({ db, storeId: S, orderId: r.id, to: "ready", now: now() });
      }
    }
  }
  window.__reserveBackend = {
    storeId: S,
    uid,
    emulator: true,
    native: false,
    info: async (lines) => {
      await ready;
      return ok(await reserve.reserveInfo({ db, storeId: S, input: { lines }, now: now() }));
    },
    create: async (d) => {
      await ready;
      return ok(await reserve.createReservation({ db, fv, storeId: S, uid, input: d, now: now() }));
    },
    confirm: async (d) => {
      await ready;
      return ok(await reserve.confirmReservation({ db, fv, sq, storeId: S, uid, input: d, now }));
    },
    cancel: async (id) => {
      await ready;
      return ok(await reserve.cancelReservation({ db, fv, storeId: S, uid, by: "customer", input: { reservationId: id }, now: now() }));
    },
    registerPush: () => Promise.resolve({ ok: true }),
    // 本物（Firestore の見張り）と同じく、変わった時だけ知らせる（0019。前は1秒ごとに知らせていて、画面のスクロールが戻っていた）
    watchMine: (cb) => {
      let last = null;
      const t = async () => {
        await ready;
        await kitchen();
        const list = await mine();
        const s = JSON.stringify(list);
        if (s !== last) {
          last = s;
          cb(list);
        }
      };
      t();
      const i = setInterval(t, 1e3);
      return () => clearInterval(i);
    }
  };
})();
