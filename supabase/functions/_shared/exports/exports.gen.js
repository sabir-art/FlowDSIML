// FICHIER GÉNÉRÉ par scripts/build-exports-server.mjs depuis packages/exports/src/server.ts : ne pas éditer à la main.
// Régénérer : node scripts/build-exports-server.mjs (le lint échoue si la copie diffère de sa source).
// deno-lint-ignore-file
function getEnumValues(entries) {
  const numericValues = Object.values(entries).filter((v) => typeof v === "number");
  const values = Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
  return values;
}
function jsonStringifyReplacer(_, value) {
  if (typeof value === "bigint")
    return value.toString();
  return value;
}
class Cached {
  constructor(getter) {
    this._getter = getter;
    this._value = void 0;
  }
  get value() {
    const getter = this._getter;
    if (getter !== void 0) {
      this._value = getter();
      this._getter = void 0;
    }
    return this._value;
  }
}
function cached(getter) {
  return new Cached(getter);
}
function nullish$1(input) {
  return input === null || input === void 0;
}
function cleanRegex(source) {
  const start = source.startsWith("^") ? 1 : 0;
  const end = source.endsWith("$") ? source.length - 1 : source.length;
  return source.slice(start, end);
}
function assignProp(target, prop, value) {
  Object.defineProperty(target, prop, {
    value,
    writable: true,
    enumerable: true,
    configurable: true
  });
}
function rawShape(def) {
  const desc = Object.getOwnPropertyDescriptor(def, "shape");
  return desc?.get ? desc.get.raw : desc?.value;
}
function sourceShape(schema) {
  return rawShape(schema._zod.def) ?? schema._zod.def.shape;
}
function deferProp(target, key, getter) {
  Object.defineProperty(target, key, {
    get() {
      const value = getter();
      assignProp(this, key, value);
      return value;
    },
    enumerable: true,
    configurable: true
  });
}
function putProp(target, key, value) {
  if (key in target)
    assignProp(target, key, value);
  else
    target[key] = value;
}
function mirrorShape(target, source, keys, wrap) {
  const raw = sourceShape(source);
  for (const key of keys) {
    const desc = Object.getOwnPropertyDescriptor(raw, key);
    if (!desc.enumerable)
      continue;
    if (desc.get) {
      deferProp(target, key, () => {
        const value = source._zod.def.shape[key];
        return value;
      });
    } else
      putProp(target, key, desc.value);
  }
}
function mirrorProps(target, source) {
  for (const key of Reflect.ownKeys(source)) {
    const desc = Object.getOwnPropertyDescriptor(source, key);
    if (!desc.enumerable)
      continue;
    if (desc.get)
      deferProp(target, key, () => source[key]);
    else
      putProp(target, key, desc.value);
  }
}
function mergeDefs(...defs) {
  const mergedDescriptors = {};
  for (const def of defs) {
    const descriptors = Object.getOwnPropertyDescriptors(def);
    Object.assign(mergedDescriptors, descriptors);
  }
  return Object.defineProperties({}, mergedDescriptors);
}
const captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {
};
function isObject(data) {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}
function isPlainObject(o) {
  if (isObject(o) === false)
    return false;
  const ctor = o.constructor;
  if (ctor === void 0)
    return true;
  if (typeof ctor !== "function")
    return true;
  const prot = ctor.prototype;
  if (isObject(prot) === false)
    return false;
  if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) {
    return false;
  }
  return true;
}
function shallowClone(o) {
  if (isPlainObject(o))
    return { ...o };
  if (Array.isArray(o))
    return [...o];
  if (o instanceof Map)
    return new Map(o);
  if (o instanceof Set)
    return new Set(o);
  return o;
}
const propertyKeyTypes = /* @__PURE__ */ new Set(["string", "number", "symbol"]);
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clone(inst, def, params) {
  const cl = new inst._zod.constr(def ?? inst._zod.def);
  if (!def || params?.parent)
    cl._zod.parent = inst;
  return cl;
}
function normalizeParams(_params) {
  const params = _params;
  if (!params)
    return {};
  if (typeof params === "string")
    return { error: () => params };
  if (params?.message !== void 0) {
    if (params?.error !== void 0)
      throw new Error("Cannot specify both `message` and `error` params");
    params.error = params.message;
  }
  delete params.message;
  if (typeof params.error === "string")
    return { ...params, error: () => params.error };
  return params;
}
function optionalKeys(shape) {
  return Object.keys(shape).filter((k) => {
    return shape[k]._zod.optin !== void 0 && shape[k]._zod.optout === "optional";
  });
}
const NUMBER_FORMAT_RANGES = /* @__PURE__ */ (() => ({
  safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  int32: [-2147483648, 2147483647],
  uint32: [0, 4294967295],
  float32: [-34028234663852886e22, 34028234663852886e22],
  float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
}))();
function extend$1(schema, shape) {
  if (!isPlainObject(shape)) {
    throw new Error("Invalid input to extend: expected a plain object");
  }
  const checks = schema._zod.def.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    const existingShape = sourceShape(schema);
    for (const key of Reflect.ownKeys(shape)) {
      if (Object.getOwnPropertyDescriptor(existingShape, key) !== void 0) {
        throw new Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.");
      }
    }
  }
  return clone(schema, mergeDefs(schema._zod.def, { shape: extended(schema, shape) }));
}
function extended(schema, shape) {
  const newShape = {};
  mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)));
  mirrorProps(newShape, shape);
  return newShape;
}
function aborted(x2, startIndex = 0) {
  if (x2.aborted === true)
    return true;
  for (let i2 = startIndex; i2 < x2.issues.length; i2++) {
    if (x2.issues[i2]?.continue !== true) {
      return true;
    }
  }
  return false;
}
function explicitlyAborted(x2, startIndex = 0) {
  if (x2.aborted === true)
    return true;
  for (let i2 = startIndex; i2 < x2.issues.length; i2++) {
    if (x2.issues[i2]?.continue === false) {
      return true;
    }
  }
  return false;
}
function prefixIssues(path, issues) {
  return issues.map((iss) => {
    var _a2;
    (_a2 = iss).path ?? (_a2.path = []);
    iss.path.unshift(path);
    return iss;
  });
}
function unwrapMessage(message) {
  return typeof message === "string" ? message : message?.message;
}
function sizeCaps(defChecks) {
  const caps = [];
  for (const ch of defChecks ?? []) {
    const d = ch._zod.def;
    if (!/_(length|size)$|_equals$/.test(d.check))
      break;
    const max = d.maximum ?? d.length ?? d.size;
    if (max >= 0)
      caps.push([max, ch]);
  }
  return caps;
}
function attachSchema(issues, start, inst) {
  var _a2;
  for (let i2 = start; i2 < issues.length; i2++) {
    (_a2 = issues[i2]).schema ?? (_a2.schema = inst);
  }
}
function finalizeIssue(iss, ctx, config2) {
  var _a2;
  const traits = iss.inst?._zod?.traits;
  if (traits?.has("$ZodType")) {
    if (traits.has("$ZodCheck"))
      (_a2 = iss).schema ?? (_a2.schema = iss.inst);
    else
      iss.schema = iss.inst;
  }
  const schemaError = iss.schema !== iss.inst ? iss.schema?._zod.def?.error : void 0;
  const message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(schemaError?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config2.customError?.(iss)) ?? unwrapMessage(config2.localeError?.(iss)) ?? "Invalid input";
  const full = {};
  for (const k of Object.keys(iss)) {
    if (k === "inst" || k === "schema" || k === "continue" || k === "input" || k === "__proto__")
      continue;
    full[k] = iss[k];
  }
  full.path ?? (full.path = []);
  full.message = message;
  if (ctx?.reportInput) {
    full.input = iss.input;
  }
  return full;
}
const highSurrogate = /[\uD800-\uDBFF]/;
function codePointLength(str) {
  const units = str.length;
  if (!highSurrogate.test(str))
    return units;
  let count = units;
  for (let i2 = 0; i2 < units - 1; i2++) {
    if ((str.charCodeAt(i2) & 64512) === 55296 && (str.charCodeAt(i2 + 1) & 64512) === 56320) {
      count--;
      i2++;
    }
  }
  return count;
}
function getLengthableOrigin(input) {
  if (Array.isArray(input))
    return "array";
  if (typeof input === "string")
    return "string";
  return "unknown";
}
function issue(...args) {
  const [iss, input, inst] = args;
  if (typeof iss === "string") {
    return {
      message: iss,
      code: "custom",
      input,
      inst
    };
  }
  return { ...iss };
}
function members(proto, table) {
  for (const key in table) {
    const desc = Object.getOwnPropertyDescriptor(table, key);
    if (desc.get)
      Object.defineProperty(proto, key, { ...desc, enumerable: false });
    else
      defineBound(proto, key, desc.value);
  }
}
function own(inst, key, value, enumerable = true) {
  Object.defineProperty(inst, key, { configurable: true, writable: true, enumerable, value });
  return value;
}
function hide(inst, key, value) {
  return own(inst, key, value, false);
}
function defineBound(proto, key, fn) {
  Object.defineProperty(proto, key, {
    configurable: true,
    get() {
      return this == null ? fn : own(this, key, fn.bind(this));
    },
    set(value) {
      own(this, key, value);
    }
  });
}
function claim(inst, sentinel) {
  const proto = Object.getPrototypeOf(inst);
  return sentinel in proto ? void 0 : proto;
}
let installing;
let broke = false;
const breaker = {
  configurable: true,
  get() {
    broke = true;
    return void 0;
  }
};
function defineLazyInternal(inst, key, compute) {
  const proto = Object.getPrototypeOf(inst._zod);
  if (key in proto && installing !== inst._zod) {
    installing = void 0;
    return;
  }
  installing = inst._zod;
  Object.defineProperty(proto, key, {
    configurable: true,
    get() {
      Object.defineProperty(this, key, breaker);
      const outer = broke;
      broke = false;
      try {
        const value = compute(this);
        if (broke)
          delete this[key];
        else
          Object.defineProperty(this, key, { configurable: true, writable: true, value });
        broke = broke || outer;
        return value;
      } catch (err2) {
        delete this[key];
        broke = broke || outer;
        throw err2;
      }
    },
    set(value) {
      Object.defineProperty(this, key, { configurable: true, writable: true, value });
    }
  });
}
function installLazyProp(inst, key, make, enumerable) {
  const proto = claim(inst, key);
  if (!proto)
    return;
  Object.defineProperty(proto, key, {
    configurable: true,
    get() {
      const desc = { configurable: true, writable: true, enumerable, value: void 0 };
      Object.defineProperty(this, key, desc);
      desc.value = make(this);
      Object.defineProperty(this, key, desc);
      return desc.value;
    },
    set(value) {
      Object.defineProperty(this, key, { configurable: true, writable: true, enumerable, value });
    }
  });
}
const CONSTANT_CATCH = "~constantCatch";
function constantCatch(value) {
  const fn = () => value;
  fn[CONSTANT_CATCH] = true;
  return fn;
}
var _a$1;
const _zodDesc = { value: void 0, enumerable: false };
let _E = "captureStackTrace" in Error ? Error : null;
function newError(Definition) {
  const E = _E;
  if (E) {
    const saved = E.stackTraceLimit;
    if (typeof saved === "number") {
      try {
        E.stackTraceLimit = 0;
      } catch {
        _E = null;
        return new Definition();
      }
      try {
        return new Definition();
      } finally {
        E.stackTraceLimit = saved;
      }
    }
  }
  return new Definition();
}
function $constructor(name, initializer2, proto, params) {
  const zodProto = {};
  function Internals(def) {
    this.def = def;
    this.constr = _;
    this.traits = /* @__PURE__ */ new Set();
  }
  Internals.prototype = zodProto;
  const protoMembers = proto;
  const initialized = protoMembers && /* @__PURE__ */ new WeakSet();
  function init(inst, def) {
    if (!inst._zod) {
      _zodDesc.value = new Internals(def);
      try {
        Object.defineProperty(inst, "_zod", _zodDesc);
      } finally {
        _zodDesc.value = void 0;
      }
    } else if (inst._zod.traits.has(name)) {
      return;
    }
    inst._zod.traits.add(name);
    initializer2(inst, def);
    if (initialized) {
      const own2 = Object.getPrototypeOf(inst);
      const ctorProto = inst._zod.constr.prototype;
      let up = own2;
      while (up && up !== ctorProto)
        up = Object.getPrototypeOf(up);
      const target = up ?? own2;
      if (!initialized.has(target)) {
        initialized.add(target);
        members(target, protoMembers);
      }
    }
    const proto2 = _.prototype;
    for (const k in proto2) {
      if (!Object.prototype.hasOwnProperty.call(proto2, k))
        continue;
      if (!(k in inst)) {
        inst[k] = proto2[k].bind(inst);
      }
    }
  }
  const Parent = params?.Parent ?? Object;
  class Definition extends Parent {
  }
  Object.defineProperty(Definition, "name", { value: name });
  function _(def) {
    const inst = params?.Parent ? newError(Definition) : this;
    init(inst, def);
    const deferred = inst._zod.deferred;
    if (deferred) {
      for (const fn of deferred) {
        fn();
      }
      inst._zod.deferred = void 0;
    }
    const pp = globalThis.__zod_globalConfig?.postProcessor;
    if (pp)
      pp(inst);
    return inst;
  }
  Object.defineProperty(_, "init", { value: init });
  Object.defineProperty(_, Symbol.hasInstance, {
    value: (inst) => {
      if (params?.Parent && inst instanceof params.Parent)
        return true;
      return inst?._zod?.traits?.has(name);
    }
  });
  Object.defineProperty(_, "name", { value: name });
  return _;
}
class $ZodAsyncError extends Error {
  constructor() {
    super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
  }
}
class $ZodEncodeError extends Error {
  constructor(name) {
    super(`Encountered unidirectional transform during encode: ${name}`);
    this.name = "ZodEncodeError";
  }
}
(_a$1 = globalThis).__zod_globalConfig ?? (_a$1.__zod_globalConfig = {});
const globalConfig = globalThis.__zod_globalConfig;
function config(newConfig) {
  return globalConfig;
}
function _getMessage() {
  const internals = this._zod;
  internals.message ?? (internals.message = JSON.stringify(internals.def, jsonStringifyReplacer, 2));
  return internals.message;
}
function _setMessage(value) {
  this._zod.message = value;
}
const _messageDesc = {
  get: _getMessage,
  set: _setMessage,
  enumerable: true,
  configurable: true
};
const _issuesDesc = { value: void 0, enumerable: false };
const _installedToString = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
const initializer = (inst, def) => {
  inst.name = "$ZodError";
  _issuesDesc.value = def;
  Object.defineProperty(inst, "issues", _issuesDesc);
  _issuesDesc.value = void 0;
  Object.defineProperty(inst, "message", _messageDesc);
  const proto = Object.getPrototypeOf(inst);
  if (!_installedToString.has(proto)) {
    _installedToString.add(proto);
    Object.defineProperty(proto, "toString", {
      configurable: true,
      enumerable: false,
      get() {
        const value = () => this.message;
        Object.defineProperty(this, "toString", { value, configurable: true, writable: true });
        return value;
      },
      set(value) {
        Object.defineProperty(this, "toString", { value, configurable: true, writable: true });
      }
    });
  }
};
const $ZodRealError = $constructor("$ZodError", initializer, void 0, {
  Parent: Error
});
const _parse = (_Err) => {
  const fn = (schema, value, _ctx, _params) => {
    const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
    const result = schema._zod.run({ value, issues: [] }, ctx);
    if (result instanceof Promise) {
      throw new $ZodAsyncError();
    }
    if (result.issues.length) {
      const e = new (_params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
      captureStackTrace(e, _params?.callee ?? fn);
      throw e;
    }
    return result.value;
  };
  return fn;
};
const parse = /* @__PURE__ */ _parse($ZodRealError);
const _parseAsync = (_Err) => {
  const fn = async (schema, value, _ctx, params) => {
    const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
    let result = schema._zod.run({ value, issues: [] }, ctx);
    if (result instanceof Promise)
      result = await result;
    if (result.issues.length) {
      const e = new (params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
      captureStackTrace(e, params?.callee ?? fn);
      throw e;
    }
    return result.value;
  };
  return fn;
};
const parseAsync = /* @__PURE__ */ _parseAsync($ZodRealError);
const _safeParse = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
  const result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise) {
    throw new $ZodAsyncError();
  }
  return result.issues.length ? failure(_Err, result.issues, ctx) : { success: true, data: result.value };
};
const safeParse = /* @__PURE__ */ _safeParse($ZodRealError);
function failure(Err, issues, ctx) {
  let error;
  return {
    success: false,
    get error() {
      if (!error) {
        error = new Err(issues.map((iss) => finalizeIssue(iss, ctx, config())));
        issues = void 0;
        ctx = void 0;
      }
      return error;
    },
    set error(e) {
      error = e;
      issues = void 0;
      ctx = void 0;
    }
  };
}
const _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  return result.issues.length ? failure(_Err, result.issues, ctx) : { success: true, data: result.value };
};
const safeParseAsync = /* @__PURE__ */ _safeParseAsync($ZodRealError);
const uuid$1 = (version2) => {
  if (!version2)
    return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
  return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version2}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
};
const httpProtocol = /^https?$/;
const anyString = /^[\s\S]{0,}$/;
const number$1 = /^-?\d+(?:\.\d+)?$/;
const boolean$1 = /^(?:true|false)$/i;
const $ZodCheck = /* @__PURE__ */ $constructor("$ZodCheck", (inst, def) => {
  var _a2;
  inst._zod ?? (inst._zod = {});
  inst._zod.def = def;
  (_a2 = inst._zod).onattach ?? (_a2.onattach = []);
});
const _whenHasLength = (payload) => {
  const val = payload.value;
  return !nullish$1(val) && val.length !== void 0;
};
const numericOriginMap = {
  number: "number",
  bigint: "bigint",
  object: "date"
};
const $ZodCheckLessThan = /* @__PURE__ */ $constructor("$ZodCheckLessThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value <= def.value : payload.value < def.value) {
      return;
    }
    payload.issues.push({
      origin: numericOriginMap[typeof payload.value] ?? origin,
      code: "too_big",
      maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
const $ZodCheckGreaterThan = /* @__PURE__ */ $constructor("$ZodCheckGreaterThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value >= def.value : payload.value > def.value) {
      return;
    }
    payload.issues.push({
      origin: numericOriginMap[typeof payload.value] ?? origin,
      code: "too_small",
      minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
const $ZodCheckNumberFormat = /* @__PURE__ */ $constructor("$ZodCheckNumberFormat", (inst, def) => {
  $ZodCheck.init(inst, def);
  def.format = def.format || "float64";
  const isInt = def.format?.includes("int");
  const origin = isInt ? "int" : "number";
  const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
  inst._zod.check = (payload) => {
    const input = payload.value;
    if (isInt) {
      if (!Number.isInteger(input)) {
        payload.issues.push({
          expected: origin,
          format: def.format,
          code: "invalid_type",
          continue: false,
          input,
          inst
        });
        return;
      }
      if (!Number.isSafeInteger(input)) {
        if (input > 0) {
          payload.issues.push({
            input,
            code: "too_big",
            maximum: Number.MAX_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        } else {
          payload.issues.push({
            input,
            code: "too_small",
            minimum: Number.MIN_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        }
        return;
      }
    }
    if (input < minimum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_small",
        minimum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
    if (input > maximum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_big",
        maximum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
  };
});
const $ZodCheckMaxLength = /* @__PURE__ */ $constructor("$ZodCheckMaxLength", (inst, def) => {
  var _a2;
  $ZodCheck.init(inst, def);
  (_a2 = inst._zod.def).when ?? (_a2.when = _whenHasLength);
  inst._zod.check = (payload) => {
    const input = payload.value;
    const units = input.length;
    const length = typeof input === "string" && units > def.maximum ? codePointLength(input) : units;
    if (length <= def.maximum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: def.maximum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
const $ZodCheckMinLength = /* @__PURE__ */ $constructor("$ZodCheckMinLength", (inst, def) => {
  var _a2;
  $ZodCheck.init(inst, def);
  (_a2 = inst._zod.def).when ?? (_a2.when = _whenHasLength);
  inst._zod.check = (payload) => {
    const input = payload.value;
    const units = input.length;
    const length = typeof input === "string" && units >= def.minimum && units < def.minimum * 2 ? codePointLength(input) : units;
    if (length >= def.minimum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: def.minimum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
const $ZodCheckStringFormat = /* @__PURE__ */ $constructor("$ZodCheckStringFormat", (inst, def) => {
  var _a2, _b2;
  $ZodCheck.init(inst, def);
  if (def.pattern)
    (_a2 = inst._zod).check ?? (_a2.check = (payload) => {
      def.pattern.lastIndex = 0;
      if (def.pattern.test(payload.value))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: def.format,
        input: payload.value,
        ...def.pattern ? { pattern: def.pattern.toString() } : {},
        inst,
        continue: !def.abort
      });
    });
  else
    (_b2 = inst._zod).check ?? (_b2.check = () => {
    });
});
const $ZodCheckRegex = /* @__PURE__ */ $constructor("$ZodCheckRegex", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    def.pattern.lastIndex = 0;
    if (def.pattern.test(payload.value))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "regex",
      input: payload.value,
      pattern: def.pattern.toString(),
      inst,
      continue: !def.abort
    });
  };
});
const $ZodCheckStartsWith = /* @__PURE__ */ $constructor("$ZodCheckStartsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.check = (payload) => {
    if (payload.value.startsWith(def.prefix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "starts_with",
      prefix: def.prefix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
const version = {
  major: 4,
  minor: 6,
  patch: 7
};
const $ZodType = /* @__PURE__ */ $constructor("$ZodType", (inst, def) => {
  var _a2;
  inst ?? (inst = {});
  inst._zod.def = def;
  inst._zod.bag = inst._zod.bag || {};
  inst._zod.version = version;
  const defChecks = inst._zod.def.checks;
  const checks = inst._zod.traits.has("$ZodCheck") ? [inst, ...defChecks ?? []] : defChecks?.length ? [...defChecks] : [];
  for (const ch of checks) {
    for (const fn of ch._zod.onattach) {
      fn(inst);
    }
  }
  if (checks.length === 0) {
    (_a2 = inst._zod).deferred ?? (_a2.deferred = []);
    inst._zod.deferred?.push(() => {
      inst._zod.run = inst._zod.parse;
    });
  } else {
    const runChecks = (payload, checks2, ctx) => {
      if (payload.memo)
        return payload;
      let isAborted = aborted(payload);
      let asyncResult;
      for (const ch of checks2) {
        if (ch._zod.def.when) {
          if (explicitlyAborted(payload))
            continue;
          const shouldRun = ch._zod.def.when(payload);
          if (!shouldRun)
            continue;
        } else if (isAborted) {
          continue;
        }
        const currLen = payload.issues.length;
        const _ = ch._zod.check(payload);
        if (_ instanceof Promise && ctx?.async === false) {
          throw new $ZodAsyncError();
        }
        if (asyncResult || _ instanceof Promise) {
          asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
            await _;
            const nextLen = payload.issues.length;
            if (nextLen === currLen)
              return;
            attachSchema(payload.issues, currLen, inst);
            if (!isAborted)
              isAborted = aborted(payload, currLen);
          });
        } else {
          const nextLen = payload.issues.length;
          if (nextLen === currLen)
            continue;
          attachSchema(payload.issues, currLen, inst);
          if (!isAborted)
            isAborted = aborted(payload, currLen);
        }
      }
      if (asyncResult) {
        return asyncResult.then(() => {
          return payload;
        });
      }
      return payload;
    };
    const handleCanaryResult = (canary, payload, ctx) => {
      if (aborted(canary)) {
        canary.aborted = true;
        return canary;
      }
      const checkResult = runChecks(payload, checks, ctx);
      if (checkResult instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError();
        return checkResult.then((checkResult2) => inst._zod.parse(checkResult2, ctx));
      }
      return inst._zod.parse(checkResult, ctx);
    };
    inst._zod.run = (payload, ctx) => {
      if (ctx.skipChecks) {
        return inst._zod.parse(payload, ctx);
      }
      if (ctx.direction === "backward") {
        const canary = inst._zod.parse({ value: payload.value, issues: [] }, { ...ctx, skipChecks: true });
        if (canary instanceof Promise) {
          return canary.then((canary2) => {
            return handleCanaryResult(canary2, payload, ctx);
          });
        }
        return handleCanaryResult(canary, payload, ctx);
      }
      const result = inst._zod.parse(payload, ctx);
      if (result instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError();
        return result.then((result2) => runChecks(result2, checks, ctx));
      }
      return runChecks(result, checks, ctx);
    };
  }
}, {
  // Wrappers extend this by installing a richer factory over it; reading it eagerly would defeat the laziness.
  get "~standard"() {
    return hide(this, "~standard", standardProps(this));
  },
  set "~standard"(value) {
    own(this, "~standard", value);
  }
});
const toStandardResult = (r, ctx) => r.issues.length ? { issues: r.issues.map((iss) => finalizeIssue(iss, ctx, config())) } : { value: r.value };
async function validateAsync(inst, value) {
  const ctx = { async: true };
  return toStandardResult(await inst._zod.run({ value, issues: [] }, ctx), ctx);
}
function standardProps(inst) {
  return {
    validate: (value) => {
      const ctx = { async: false };
      try {
        const r = inst._zod.run({ value, issues: [] }, ctx);
        if (!(r instanceof Promise))
          return toStandardResult(r, ctx);
      } catch (_) {
      }
      return validateAsync(inst, value);
    },
    vendor: "zod",
    version: 1
  };
}
const $ZodString = /* @__PURE__ */ $constructor("$ZodString", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = def.pattern ?? anyString;
  inst._zod.parse = (payload, _) => {
    if (def.coerce)
      try {
        payload.value = String(payload.value);
      } catch (_2) {
      }
    if (typeof payload.value === "string")
      return payload;
    payload.issues.push({
      expected: "string",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
const $ZodStringFormat = /* @__PURE__ */ $constructor("$ZodStringFormat", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  $ZodString.init(inst, def);
});
const $ZodUUID = /* @__PURE__ */ $constructor("$ZodUUID", (inst, def) => {
  if (def.version) {
    const versionMap = {
      v1: 1,
      v2: 2,
      v3: 3,
      v4: 4,
      v5: 5,
      v6: 6,
      v7: 7,
      v8: 8
    };
    const v = versionMap[def.version];
    if (v === void 0)
      throw new Error(`Invalid UUID version: "${def.version}"`);
    def.pattern ?? (def.pattern = uuid$1(v));
  } else
    def.pattern ?? (def.pattern = uuid$1());
  $ZodStringFormat.init(inst, def);
});
const URL_BAD_FORMAT = 1;
const URL_UNPARSEABLE = 2;
function canParseURL(input) {
  try {
    if (typeof URL !== "undefined" && typeof URL.canParse === "function")
      return URL.canParse(input);
    new URL(input);
    return true;
  } catch {
    return false;
  }
}
function validateURL(trimmed, def) {
  if (!("normalize" in def) && !("hostname" in def) && !("protocol" in def)) {
    return canParseURL(trimmed) || URL_UNPARSEABLE;
  }
  return parseURLObject(trimmed, def);
}
function parseURLObject(trimmed, def) {
  if (!def.normalize && def.protocol?.source === httpProtocol.source && !/^https?:\/\//i.test(trimmed)) {
    return URL_BAD_FORMAT;
  }
  try {
    if (typeof URL !== "undefined") {
      const URLStatic = URL;
      if (typeof URLStatic.parse === "function")
        return URLStatic.parse(trimmed) ?? URL_UNPARSEABLE;
    }
    return new URL(trimmed);
  } catch {
    return URL_UNPARSEABLE;
  }
}
const asciiTabOrNewline = /[\t\n\r]/g;
function stripTabAndNewline(value) {
  return value.replace(asciiTabOrNewline, "");
}
function urlHostnameOk(url2, hostname) {
  hostname.lastIndex = 0;
  return hostname.test(url2.hostname);
}
function urlProtocolOk(url2, protocol) {
  protocol.lastIndex = 0;
  return protocol.test(url2.protocol.endsWith(":") ? url2.protocol.slice(0, -1) : url2.protocol);
}
const $ZodURL = /* @__PURE__ */ $constructor("$ZodURL", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    try {
      const trimmed = payload.value.trim();
      const url2 = validateURL(trimmed, def);
      if (url2 === URL_BAD_FORMAT) {
        payload.issues.push({
          code: "invalid_format",
          format: "url",
          note: "Invalid URL format",
          input: payload.value,
          inst,
          continue: !def.abort
        });
        return;
      }
      if (url2 === URL_UNPARSEABLE) {
        payload.issues.push({
          code: "invalid_format",
          format: "url",
          input: payload.value,
          inst,
          continue: !def.abort
        });
        return;
      }
      if (url2 === true) {
        payload.value = stripTabAndNewline(trimmed);
        return;
      }
      if (def.hostname && !urlHostnameOk(url2, def.hostname)) {
        payload.issues.push({
          code: "invalid_format",
          format: "url",
          note: "Invalid hostname",
          pattern: def.hostname.source,
          input: payload.value,
          inst,
          continue: !def.abort
        });
      }
      if (def.protocol && !urlProtocolOk(url2, def.protocol)) {
        payload.issues.push({
          code: "invalid_format",
          format: "url",
          note: "Invalid protocol",
          pattern: def.protocol.source,
          input: payload.value,
          inst,
          continue: !def.abort
        });
      }
      payload.value = def.normalize ? url2.href : stripTabAndNewline(trimmed);
      return;
    } catch (_) {
      payload.issues.push({
        code: "invalid_format",
        format: "url",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
const $ZodNumber = /* @__PURE__ */ $constructor("$ZodNumber", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = number$1;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Number(payload.value);
      } catch (_) {
      }
    const input = payload.value;
    if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) {
      return payload;
    }
    const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? String(input) : void 0 : void 0;
    payload.issues.push({
      expected: "number",
      code: "invalid_type",
      input,
      inst,
      ...received ? { received } : {}
    });
    return payload;
  };
});
const $ZodNumberFormat = /* @__PURE__ */ $constructor("$ZodNumberFormat", (inst, def) => {
  $ZodCheckNumberFormat.init(inst, def);
  $ZodNumber.init(inst, def);
});
const $ZodBoolean = /* @__PURE__ */ $constructor("$ZodBoolean", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = boolean$1;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Boolean(payload.value);
      } catch (_) {
      }
    const input = payload.value;
    if (typeof input === "boolean")
      return payload;
    payload.issues.push({
      expected: "boolean",
      code: "invalid_type",
      input,
      inst
    });
    return payload;
  };
});
const $ZodUnknown = /* @__PURE__ */ $constructor("$ZodUnknown", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload) => payload;
});
const $ZodNever = /* @__PURE__ */ $constructor("$ZodNever", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _ctx) => {
    payload.issues.push({
      expected: "never",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
function capSize(inst, size) {
  const caps = sizeCaps(inst._zod.def.checks);
  if (!caps.length)
    return;
  const cap = Math.min(...caps.map((c) => c[0]));
  const parse2 = inst._zod.parse;
  inst._zod.parse = (payload, ctx) => {
    const n = size(payload.value);
    if (n > cap && !ctx?.skipChecks && ctx?.direction !== "backward") {
      for (const [max, ch] of sizeCaps(inst._zod.def.checks)) {
        if (n > max && ch._zod.def.when(payload)) {
          const start = payload.issues.length;
          ch._zod.check(payload);
          payload.issues[start].continue = false;
          attachSchema(payload.issues, start, inst);
          return payload;
        }
      }
    }
    return parse2(payload, ctx);
  };
}
const arraySize = (input) => Array.isArray(input) ? input.length : -1;
function handleArrayResult(result, final, index) {
  if (result.issues.length) {
    final.issues.push(...prefixIssues(index, result.issues));
  }
  final.value[index] = result.value;
}
const $ZodArray = /* @__PURE__ */ $constructor("$ZodArray", (inst, def) => {
  $ZodType.init(inst, def);
  const memo = globalConfig.memoizer;
  memo?.attach(inst);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!Array.isArray(input)) {
      payload.issues.push({
        expected: "array",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = memo ? memo.alloc(inst, payload, Array(input.length), ctx) : Array(input.length);
    const proms = [];
    const abortEarly = ctx?.abortEarly;
    for (let i2 = 0; i2 < input.length; i2++) {
      const item = input[i2];
      const result = def.element._zod.run({
        value: item,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        proms.push(result.then((result2) => handleArrayResult(result2, payload, i2)));
      } else {
        handleArrayResult(result, payload, i2);
        if (abortEarly && result.issues.length !== 0 && aborted(result))
          break;
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
  capSize(inst, arraySize);
});
function handlePropertyResult(result, final, key, input, optin, optout) {
  const isPresent = key in input;
  const isOptionalOut = optout === "optional";
  if (!isPresent && isOptionalOut && optin === "optional") {
    return;
  }
  if (result.issues.length) {
    if (optin !== void 0 && isOptionalOut && !isPresent) {
      return;
    }
    final.issues.push(...prefixIssues(key, result.issues));
  }
  if (!isPresent && optin === void 0) {
    if (!result.issues.length) {
      final.issues.push({
        code: "invalid_type",
        expected: "nonoptional",
        input: void 0,
        path: [key]
      });
    }
    return;
  }
  if (result.value === void 0) {
    if (isPresent || optin === "defaulted" && !isOptionalOut) {
      final.value[key] = void 0;
    }
  } else {
    final.value[key] = result.value;
  }
}
const NO_SYMBOL_KEYS = [];
function normalizeDef(def) {
  const keys = Object.keys(def.shape);
  const ownSymbols = Object.getOwnPropertySymbols(def.shape);
  const symbolKeys = ownSymbols.length ? ownSymbols : NO_SYMBOL_KEYS;
  const allKeys = symbolKeys.length ? [...keys, ...symbolKeys] : keys;
  for (const k of allKeys) {
    if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) {
      throw new Error(`Invalid element at key "${String(k)}": expected a Zod schema`);
    }
  }
  const okeys = optionalKeys(def.shape);
  return {
    ...def,
    allKeys,
    symbolKeys,
    // string-only: handleCatchall matches it against `for...in`, which never yields a symbol
    keySet: new Set(keys),
    numKeys: keys.length,
    optionalKeys: new Set(okeys)
  };
}
function handleCatchall(proms, input, payload, ctx, def, inst, abortEarly) {
  const unrecognized = [];
  const keySet = def.keySet;
  const _catchall = def.catchall._zod;
  const t = _catchall.def.type;
  const optin = _catchall.optin;
  const optout = _catchall.optout;
  let seen = 0;
  for (const key in input) {
    if (abortEarly && payload.issues.length !== seen) {
      if (aborted(payload, seen))
        break;
      seen = payload.issues.length;
    }
    if (keySet.has(key))
      continue;
    if (key === "__proto__") {
      if (t === "never")
        unrecognized.push(key);
      continue;
    }
    if (t === "never") {
      unrecognized.push(key);
      continue;
    }
    const r = _catchall.run({ value: input[key], issues: [] }, ctx);
    if (r instanceof Promise) {
      proms.push(r.then((r2) => handlePropertyResult(r2, payload, key, input, optin, optout)));
    } else {
      handlePropertyResult(r, payload, key, input, optin, optout);
    }
  }
  if (unrecognized.length) {
    payload.issues.push({
      code: "unrecognized_keys",
      keys: unrecognized,
      input,
      inst,
      // Describes the shape of the input, not the validity of the parsed value, so it never aborts. The parse still fails; the schema's own checks just get to run first, and an enclosing intersection can reconcile the key against a sibling operand.
      continue: true
    });
  }
  if (!proms.length)
    return payload;
  return Promise.all(proms).then(() => {
    return payload;
  });
}
const $ZodObject = /* @__PURE__ */ $constructor("$ZodObject", (inst, def) => {
  $ZodType.init(inst, def);
  const desc = Object.getOwnPropertyDescriptor(def, "shape");
  const sh = desc?.get ? desc.get.raw : def.shape ?? {};
  if (sh) {
    const get = () => {
      const newSh = { ...sh };
      Object.defineProperty(def, "shape", { value: newSh });
      get.raw = newSh;
      return newSh;
    };
    get.raw = sh;
    Object.defineProperty(def, "shape", { get });
  }
  const _normalized = cached(() => normalizeDef(def));
  defineLazyInternal(inst, "propValues", (zod) => {
    const shape = zod.def.shape;
    const propValues = {};
    for (const key in shape) {
      const field = shape[key]._zod;
      if (field.values) {
        if (!Object.prototype.hasOwnProperty.call(propValues, key)) {
          assignProp(propValues, key, /* @__PURE__ */ new Set());
        }
        for (const v of field.values)
          propValues[key].add(v);
        if (field.optin !== void 0)
          propValues[key].add(void 0);
      }
    }
    return propValues;
  });
  const isObject$1 = isObject;
  const catchall = def.catchall;
  let value;
  const memo = globalConfig.memoizer;
  memo?.attach(inst);
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject$1(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
    const proms = [];
    const shape = value.shape;
    const abortEarly = ctx?.abortEarly;
    let seen = payload.issues.length;
    for (const key of value.allKeys) {
      if (abortEarly && payload.issues.length !== seen) {
        if (aborted(payload, seen))
          break;
        seen = payload.issues.length;
      }
      if (key === "__proto__")
        continue;
      const el = shape[key];
      const optin = el._zod.optin;
      const optout = el._zod.optout;
      const r = el._zod.run({ value: input[key], issues: [] }, ctx);
      if (r instanceof Promise) {
        proms.push(r.then((r2) => handlePropertyResult(r2, payload, key, input, optin, optout)));
      } else {
        handlePropertyResult(r, payload, key, input, optin, optout);
      }
    }
    if (!catchall) {
      return proms.length ? Promise.all(proms).then(() => payload) : payload;
    }
    return handleCatchall(proms, input, payload, ctx, _normalized.value, inst, abortEarly === true);
  };
});
function handleUnionResults(results, final, inst, ctx) {
  for (const result of results) {
    if (result.issues.length === 0) {
      final.value = result.value;
      return final;
    }
  }
  const nonaborted = results.filter((r) => !aborted(r));
  if (nonaborted.length === 1) {
    final.value = nonaborted[0].value;
    return nonaborted[0];
  }
  final.issues.push({
    code: "invalid_union",
    input: final.value,
    inst,
    errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  });
  return final;
}
const $ZodUnion = /* @__PURE__ */ $constructor("$ZodUnion", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "optin", (zod) => zod.def.options.some((o) => o._zod.optin === "defaulted") ? "defaulted" : zod.def.options.some((o) => o._zod.optin !== void 0) ? "optional" : void 0);
  defineLazyInternal(inst, "optout", (zod) => zod.def.options.some((o) => o._zod.optout === "optional") ? "optional" : void 0);
  defineLazyInternal(inst, "values", (zod) => {
    if (zod.def.options.every((o) => o._zod.values)) {
      return new Set(zod.def.options.flatMap((option) => Array.from(option._zod.values)));
    }
    return void 0;
  });
  defineLazyInternal(inst, "pattern", (zod) => {
    if (zod.def.options.every((o) => o._zod.pattern)) {
      const patterns = zod.def.options.map((o) => o._zod.pattern);
      return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
    }
    return void 0;
  });
  const first = def.options.length === 1 ? def.options[0]._zod.run : null;
  inst._zod.parse = (payload, ctx) => {
    if (first) {
      return first(payload, ctx);
    }
    let async = false;
    const results = [];
    for (const option of def.options) {
      const result = option._zod.run({
        value: payload.value,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        results.push(result);
        async = true;
      } else {
        if (result.issues.length === 0)
          return result;
        results.push(result);
      }
    }
    if (!async)
      return handleUnionResults(results, payload, inst, ctx);
    return Promise.all(results).then((results2) => {
      return handleUnionResults(results2, payload, inst, ctx);
    });
  };
});
function discriminatorMap(def) {
  const map = /* @__PURE__ */ new Map();
  for (const option of def.options) {
    const values = option._zod.propValues?.[def.discriminator];
    if (!values || values.size === 0)
      throw new Error(`Invalid discriminated union option at index "${def.options.indexOf(option)}"`);
    for (const value of values) {
      if (map.has(value)) {
        if (value !== void 0)
          throw new Error(`Duplicate discriminator value "${String(value)}"`);
        map.set(value, null);
      } else {
        map.set(value, option);
      }
    }
  }
  return map;
}
const $ZodDiscriminatedUnion = /* @__PURE__ */ $constructor("$ZodDiscriminatedUnion", (inst, def) => {
  def.inclusive = false;
  $ZodUnion.init(inst, def);
  const _super = inst._zod.parse;
  defineLazyInternal(inst, "propValues", (zod) => {
    const propValues = {};
    let undefinedCount = 0;
    for (const option of zod.def.options) {
      const pv = option._zod.propValues;
      if (!pv || Object.keys(pv).length === 0)
        throw new Error(`Invalid discriminated union option at index "${zod.def.options.indexOf(option)}"`);
      if (pv[zod.def.discriminator]?.has(void 0))
        undefinedCount++;
      for (const [k, v] of Object.entries(pv)) {
        if (!Object.prototype.hasOwnProperty.call(propValues, k)) {
          assignProp(propValues, k, /* @__PURE__ */ new Set());
        }
        for (const val of v) {
          propValues[k].add(val);
        }
      }
    }
    if (!zod.def.unionFallback && undefinedCount > 1)
      propValues[zod.def.discriminator]?.delete(void 0);
    return propValues;
  });
  def.options.forEach((option, i2) => {
    const propShape = rawShape(option._zod.def);
    if (propShape && !Object.prototype.hasOwnProperty.call(propShape, def.discriminator)) {
      throw new Error(`Invalid discriminated union option at index "${i2}"`);
    }
  });
  const disc = cached(() => discriminatorMap(def));
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!isObject(input)) {
      payload.issues.push({
        code: "invalid_type",
        expected: "object",
        input,
        inst
      });
      return payload;
    }
    const value = input?.[def.discriminator];
    const opt = disc.value.get(value);
    if (opt && (value !== void 0 || ctx.direction !== "backward")) {
      return opt._zod.run(payload, ctx);
    }
    if (def.unionFallback || ctx.direction === "backward") {
      return _super(payload, ctx);
    }
    payload.issues.push({
      code: "invalid_union",
      errors: [],
      note: "No matching discriminator",
      discriminator: def.discriminator,
      options: Array.from(disc.value.keys()).filter((value2) => disc.value.get(value2) !== null),
      input,
      path: [def.discriminator],
      inst
    });
    return payload;
  };
});
const $ZodRecord = /* @__PURE__ */ $constructor("$ZodRecord", (inst, def) => {
  $ZodType.init(inst, def);
  const memo = globalConfig.memoizer;
  memo?.attach(inst);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!isPlainObject(input)) {
      payload.issues.push({
        expected: "record",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    const proms = [];
    const values = def.keyType._zod.values;
    if (values && !def.partial) {
      payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
      const recordKeys = /* @__PURE__ */ new Set();
      for (const key of values) {
        if (typeof key === "string" || typeof key === "number" || typeof key === "symbol") {
          recordKeys.add(typeof key === "number" ? key.toString() : key);
          if (key === "__proto__")
            continue;
          const keyResult = def.keyType._zod.run({ value: key, issues: [] }, ctx);
          if (keyResult instanceof Promise) {
            throw new Error("Async schemas not supported in object keys currently");
          }
          if (keyResult.issues.length) {
            payload.issues.push({
              code: "invalid_key",
              origin: "record",
              issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
              input: key,
              path: [key],
              inst
            });
            continue;
          }
          const outKey = keyResult.value;
          if (outKey === "__proto__")
            continue;
          const result = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
          if (result instanceof Promise) {
            proms.push(result.then((result2) => {
              if (result2.issues.length) {
                payload.issues.push(...prefixIssues(key, result2.issues));
              }
              payload.value[outKey] = result2.value;
            }));
          } else {
            if (result.issues.length) {
              payload.issues.push(...prefixIssues(key, result.issues));
            }
            payload.value[outKey] = result.value;
          }
        }
      }
      let unrecognized;
      for (const key in input) {
        if (!recordKeys.has(key)) {
          if (def.mode === "loose") {
            if (key === "__proto__")
              continue;
            payload.value[key] = input[key];
          } else {
            unrecognized = unrecognized ?? [];
            unrecognized.push(key);
          }
        }
      }
      if (unrecognized && unrecognized.length > 0) {
        payload.issues.push({
          code: "unrecognized_keys",
          input,
          inst,
          keys: unrecognized,
          continue: true
        });
      }
    } else {
      payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
      let unrecognized;
      for (const key of Reflect.ownKeys(input)) {
        if (key === "__proto__")
          continue;
        if (!Object.prototype.propertyIsEnumerable.call(input, key))
          continue;
        let keyResult = def.keyType._zod.run({ value: key, issues: [] }, ctx);
        if (keyResult instanceof Promise) {
          throw new Error("Async schemas not supported in object keys currently");
        }
        const checkNumericKey = typeof key === "string" && number$1.test(key) && keyResult.issues.length;
        if (checkNumericKey) {
          const retryResult = def.keyType._zod.run({ value: Number(key), issues: [] }, ctx);
          if (retryResult instanceof Promise) {
            throw new Error("Async schemas not supported in object keys currently");
          }
          if (retryResult.issues.length === 0) {
            keyResult = retryResult;
          }
        }
        if (keyResult.issues.length) {
          if (def.mode === "loose") {
            payload.value[key] = input[key];
          } else if (values) {
            unrecognized = unrecognized ?? [];
            unrecognized.push(key);
          } else {
            payload.issues.push({
              code: "invalid_key",
              origin: "record",
              issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
              input: key,
              path: [key],
              inst
            });
          }
          continue;
        }
        const outKey = keyResult.value;
        if (outKey === "__proto__")
          continue;
        const result = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
        if (result instanceof Promise) {
          proms.push(result.then((result2) => {
            if (result2.issues.length) {
              payload.issues.push(...prefixIssues(key, result2.issues));
            }
            payload.value[outKey] = result2.value;
          }));
        } else {
          if (result.issues.length) {
            payload.issues.push(...prefixIssues(key, result.issues));
          }
          payload.value[outKey] = result.value;
        }
      }
      if (unrecognized && unrecognized.length > 0) {
        payload.issues.push({
          code: "unrecognized_keys",
          input,
          inst,
          keys: unrecognized,
          continue: true
        });
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
});
const $ZodEnum = /* @__PURE__ */ $constructor("$ZodEnum", (inst, def) => {
  $ZodType.init(inst, def);
  const values = getEnumValues(def.entries);
  const valuesSet = new Set(values);
  inst._zod.values = valuesSet;
  defineLazyInternal(inst, "pattern", (zod) => {
    const patternValues = getEnumValues(zod.def.entries).filter((k) => propertyKeyTypes.has(typeof k));
    return new RegExp(patternValues.length ? `^(${patternValues.map((o) => escapeRegex(o.toString())).join("|")})$` : "^[^\\s\\S]$");
  });
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (valuesSet.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values,
      input,
      inst
    });
    return payload;
  };
});
const $ZodLiteral = /* @__PURE__ */ $constructor("$ZodLiteral", (inst, def) => {
  $ZodType.init(inst, def);
  const values = new Set(def.values);
  inst._zod.values = values;
  defineLazyInternal(inst, "pattern", (zod) => {
    const vals = zod.def.values;
    return new RegExp(vals.length ? `^(${vals.map((o) => typeof o === "string" ? escapeRegex(o) : o ? escapeRegex(o.toString()) : String(o)).join("|")})$` : "^[^\\s\\S]$");
  });
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (values.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values: def.values,
      input,
      inst
    });
    return payload;
  };
});
const $ZodTransform = /* @__PURE__ */ $constructor("$ZodTransform", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  globalConfig.memoizer?.guard(inst);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      throw new $ZodEncodeError(inst.constructor.name);
    }
    const _out = def.transform(payload.value, payload);
    if (ctx.async) {
      const output = _out instanceof Promise ? _out : Promise.resolve(_out);
      return output.then((output2) => {
        payload.value = output2;
        return payload;
      });
    }
    if (_out instanceof Promise) {
      throw new $ZodAsyncError();
    }
    payload.value = _out;
    return payload;
  };
});
function handleOptionalResult(payload, result) {
  payload.value = result.issues.length ? void 0 : result.value;
  return payload;
}
const $ZodOptional = /* @__PURE__ */ $constructor("$ZodOptional", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
  inst._zod.optout = "optional";
  defineLazyInternal(inst, "values", (zod) => {
    const values = zod.def.innerType._zod.values;
    return values ? /* @__PURE__ */ new Set([...values, void 0]) : void 0;
  });
  defineLazyInternal(inst, "pattern", (zod) => {
    const pattern = zod.def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === void 0) {
      if (def.innerType._zod.optin !== "defaulted")
        return payload;
      const result = def.innerType._zod.run({ value: payload.value, issues: [] }, ctx);
      if (result instanceof Promise)
        return result.then((result2) => handleOptionalResult(payload, result2));
      return handleOptionalResult(payload, result);
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
const $ZodNullable = /* @__PURE__ */ $constructor("$ZodNullable", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin);
  defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
  defineLazyInternal(inst, "pattern", (zod) => {
    const pattern = zod.def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : void 0;
  });
  defineLazyInternal(inst, "values", (zod) => {
    return zod.def.innerType._zod.values ? /* @__PURE__ */ new Set([...zod.def.innerType._zod.values, null]) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === null)
      return payload;
    return def.innerType._zod.run(payload, ctx);
  };
});
const $ZodDefault = /* @__PURE__ */ $constructor("$ZodDefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "defaulted";
  defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    if (payload.value === void 0) {
      payload.value = def.defaultValue;
      return payload;
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result2) => handleDefaultResult(result2, def));
    }
    return handleDefaultResult(result, def);
  };
});
function handleDefaultResult(payload, def) {
  if (payload.value === void 0) {
    payload.value = def.defaultValue;
  }
  return payload;
}
function handleCatchResult(payload, result, def, ctx) {
  if (!result.issues.length) {
    payload.value = result.value;
    if (result.memo)
      payload.memo = true;
    return payload;
  }
  payload.value = def.catchValue({
    ...result,
    value: payload.value,
    error: {
      issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config()))
    },
    input: payload.value
  });
  return payload;
}
const $ZodCatch = /* @__PURE__ */ $constructor("$ZodCatch", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
  defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
  defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    const result = def.innerType._zod.run({ value: payload.value, issues: [] }, ctx);
    if (result instanceof Promise) {
      return result.then((result2) => handleCatchResult(payload, result2, def, ctx));
    }
    return handleCatchResult(payload, result, def, ctx);
  };
});
const $ZodPipe = /* @__PURE__ */ $constructor("$ZodPipe", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "values", (zod) => zod.def.in._zod.values);
  defineLazyInternal(inst, "optin", (zod) => zod.def.in._zod.optin);
  defineLazyInternal(inst, "optout", (zod) => zod.def.out._zod.optout);
  defineLazyInternal(inst, "propValues", (zod) => zod.def.in._zod.propValues);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      const right = def.out._zod.run(payload, ctx);
      if (right instanceof Promise) {
        return right.then((right2) => handlePipeResult(right2, def.in, ctx));
      }
      return handlePipeResult(right, def.in, ctx);
    }
    const left = def.in._zod.run(payload, ctx);
    if (left instanceof Promise) {
      return left.then((left2) => handlePipeResult(left2, def.out, ctx));
    }
    return handlePipeResult(left, def.out, ctx);
  };
});
function handlePipeResult(left, next, ctx) {
  if (left.issues.some((iss) => iss.code !== "unrecognized_keys")) {
    left.aborted = true;
    return left;
  }
  return next._zod.run({ value: left.value, issues: left.issues }, ctx);
}
const $ZodCustom = /* @__PURE__ */ $constructor("$ZodCustom", (inst, def) => {
  $ZodCheck.init(inst, def);
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _) => {
    return payload;
  };
  inst._zod.check = (payload) => {
    const input = payload.value;
    const r = def.fn(input);
    if (r instanceof Promise) {
      return r.then((r2) => handleRefineResult(r2, payload, input, inst));
    }
    handleRefineResult(r, payload, input, inst);
    return;
  };
});
function handleRefineResult(result, payload, input, inst) {
  if (!result) {
    const _iss = {
      code: "custom",
      input,
      inst,
      // incorporates params.error into issue reporting
      path: [...inst._zod.def.path ?? []],
      // incorporates params.error into issue reporting
      continue: !inst._zod.def.abort
      // params: inst._zod.def.params,
    };
    if (inst._zod.def.params)
      _iss.params = inst._zod.def.params;
    payload.issues.push(issue(_iss));
  }
}
function snapshotChecks(def) {
  if (def.checks)
    def.checks = [...def.checks];
  return def;
}
// @__NO_SIDE_EFFECTS__
function _string(Class, params) {
  return new Class(snapshotChecks({ type: "string", ...normalizeParams(params) }));
}
// @__NO_SIDE_EFFECTS__
function _uuid(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _url(Class, params) {
  return new Class({
    type: "string",
    format: "url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _number(Class, params) {
  return new Class(snapshotChecks({ type: "number", checks: [], ...normalizeParams(params) }));
}
// @__NO_SIDE_EFFECTS__
function _int(Class, params) {
  return new Class({
    type: "number",
    check: "number_format",
    abort: false,
    format: "safeint",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _boolean(Class, params) {
  return new Class({
    type: "boolean",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _unknown(Class) {
  return new Class({
    type: "unknown"
  });
}
// @__NO_SIDE_EFFECTS__
function _never(Class, params) {
  return new Class({
    type: "never",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _lte(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
// @__NO_SIDE_EFFECTS__
function _gt(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
// @__NO_SIDE_EFFECTS__
function _gte(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
// @__NO_SIDE_EFFECTS__
function _positive(params) {
  return /* @__PURE__ */ _gt(0, params);
}
// @__NO_SIDE_EFFECTS__
function _maxLength(maximum, params) {
  const ch = new $ZodCheckMaxLength({
    check: "max_length",
    ...normalizeParams(params),
    maximum
  });
  return ch;
}
// @__NO_SIDE_EFFECTS__
function _minLength(minimum, params) {
  return new $ZodCheckMinLength({
    check: "min_length",
    ...normalizeParams(params),
    minimum
  });
}
// @__NO_SIDE_EFFECTS__
function _regex(pattern, params) {
  return new $ZodCheckRegex({
    check: "string_format",
    format: "regex",
    ...normalizeParams(params),
    pattern
  });
}
// @__NO_SIDE_EFFECTS__
function _startsWith(prefix, params) {
  return new $ZodCheckStartsWith({
    check: "string_format",
    format: "starts_with",
    ...normalizeParams(params),
    prefix
  });
}
// @__NO_SIDE_EFFECTS__
function _refine(Class, fn, _params) {
  const schema = new Class({
    type: "custom",
    check: "custom",
    fn,
    ...normalizeParams(_params)
  });
  return schema;
}
const ZodMiniType = /* @__PURE__ */ $constructor("ZodMiniType", (inst, def) => {
  if (!inst._zod)
    throw new Error("Uninitialized schema in ZodMiniType.");
  $ZodType.init(inst, def);
  inst.def = def;
  inst.type = def.type;
}, {
  // `with` is an alias for `check`: the same function object, not a wrapper.
  get with() {
    return this.check;
  },
  set with(value) {
    own(this, "with", value);
  },
  parse(data, params) {
    return parse(this, data, params, { callee: this.parse });
  },
  parseAsync(data, params) {
    return parseAsync(this, data, params, { callee: this.parseAsync });
  },
  safeParse(data, params) {
    return safeParse(this, data, params);
  },
  safeParseAsync(data, params) {
    return safeParseAsync(this, data, params);
  },
  check(...checks) {
    const def = this.def;
    return this.clone({
      ...def,
      checks: [
        ...def.checks ?? [],
        ...checks.map((ch) => typeof ch === "function" ? { _zod: { check: ch, def: { check: "custom" }, onattach: [] } } : ch)
      ]
    }, { parent: true });
  },
  clone(_def, params) {
    return clone(this, _def, params);
  },
  brand() {
    return this;
  },
  register(reg, meta) {
    reg.add(this, meta);
    return this;
  },
  apply(fn, ...args) {
    return args.length === 0 ? fn(this) : fn(this, ...args);
  }
});
const ZodMiniString = /* @__PURE__ */ $constructor("ZodMiniString", (inst, def) => {
  $ZodString.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function string(params) {
  return /* @__PURE__ */ _string(ZodMiniString, params);
}
const ZodMiniStringFormat = /* @__PURE__ */ $constructor("ZodMiniStringFormat", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  ZodMiniString.init(inst, def);
});
const ZodMiniUUID = /* @__PURE__ */ $constructor("ZodMiniUUID", (inst, def) => {
  $ZodUUID.init(inst, def);
  ZodMiniStringFormat.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function uuid(params) {
  return /* @__PURE__ */ _uuid(ZodMiniUUID, params);
}
const ZodMiniURL = /* @__PURE__ */ $constructor("ZodMiniURL", (inst, def) => {
  $ZodURL.init(inst, def);
  ZodMiniStringFormat.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function url(params) {
  return /* @__PURE__ */ _url(ZodMiniURL, params);
}
const ZodMiniNumber = /* @__PURE__ */ $constructor("ZodMiniNumber", (inst, def) => {
  $ZodNumber.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function number(params) {
  return /* @__PURE__ */ _number(ZodMiniNumber, params);
}
const ZodMiniNumberFormat = /* @__PURE__ */ $constructor("ZodMiniNumberFormat", (inst, def) => {
  $ZodNumberFormat.init(inst, def);
  ZodMiniNumber.init(inst, def);
});
function int(params) {
  return /* @__PURE__ */ _int(ZodMiniNumberFormat, params);
}
const ZodMiniBoolean = /* @__PURE__ */ $constructor("ZodMiniBoolean", (inst, def) => {
  $ZodBoolean.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function boolean(params) {
  return /* @__PURE__ */ _boolean(ZodMiniBoolean, params);
}
const ZodMiniUnknown = /* @__PURE__ */ $constructor("ZodMiniUnknown", (inst, def) => {
  $ZodUnknown.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function unknown() {
  return /* @__PURE__ */ _unknown(ZodMiniUnknown);
}
const ZodMiniNever = /* @__PURE__ */ $constructor("ZodMiniNever", (inst, def) => {
  $ZodNever.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function never(params) {
  return /* @__PURE__ */ _never(ZodMiniNever, params);
}
const ZodMiniArray = /* @__PURE__ */ $constructor("ZodMiniArray", (inst, def) => {
  $ZodArray.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function array(element, params) {
  return new ZodMiniArray({
    type: "array",
    element,
    ...normalizeParams(params)
  });
}
const ZodMiniObject = /* @__PURE__ */ $constructor("ZodMiniObject", (inst, def) => {
  $ZodObject.init(inst, def);
  ZodMiniType.init(inst, def);
  installLazyProp(inst, "shape", (self) => self._zod.def.shape, false);
});
// @__NO_SIDE_EFFECTS__
function object(shape, params) {
  const def = {
    type: "object",
    shape: shape ?? {},
    ...normalizeParams(params)
  };
  return new ZodMiniObject(def);
}
// @__NO_SIDE_EFFECTS__
function strictObject(shape, params) {
  return new ZodMiniObject({
    type: "object",
    shape,
    catchall: /* @__PURE__ */ never(),
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function extend(schema, shape) {
  return extend$1(schema, shape);
}
const ZodMiniUnion = /* @__PURE__ */ $constructor("ZodMiniUnion", (inst, def) => {
  $ZodUnion.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function union(options, params) {
  return new ZodMiniUnion({
    type: "union",
    options,
    ...normalizeParams(params)
  });
}
const ZodMiniDiscriminatedUnion = /* @__PURE__ */ $constructor("ZodMiniDiscriminatedUnion", (inst, def) => {
  $ZodDiscriminatedUnion.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function discriminatedUnion(discriminator, options, params) {
  return new ZodMiniDiscriminatedUnion({
    type: "union",
    options,
    discriminator,
    ...normalizeParams(params)
  });
}
const ZodMiniRecord = /* @__PURE__ */ $constructor("ZodMiniRecord", (inst, def) => {
  $ZodRecord.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function record(keyType, valueType, params) {
  if (!valueType || !valueType._zod) {
    return new ZodMiniRecord({
      type: "record",
      keyType: /* @__PURE__ */ string(),
      valueType: keyType,
      ...normalizeParams(valueType)
    });
  }
  return new ZodMiniRecord({
    type: "record",
    keyType,
    valueType,
    ...normalizeParams(params)
  });
}
const ZodMiniEnum = /* @__PURE__ */ $constructor("ZodMiniEnum", (inst, def) => {
  $ZodEnum.init(inst, def);
  ZodMiniType.init(inst, def);
  inst.options = [...inst._zod.values];
});
// @__NO_SIDE_EFFECTS__
function _enum(values, params) {
  const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
  return new ZodMiniEnum({
    type: "enum",
    entries,
    ...normalizeParams(params)
  });
}
const ZodMiniLiteral = /* @__PURE__ */ $constructor("ZodMiniLiteral", (inst, def) => {
  $ZodLiteral.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function literal(value, params) {
  return new ZodMiniLiteral({
    type: "literal",
    values: Array.isArray(value) ? value : [value],
    ...normalizeParams(params)
  });
}
const ZodMiniTransform = /* @__PURE__ */ $constructor("ZodMiniTransform", (inst, def) => {
  $ZodTransform.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function transform(fn) {
  return new ZodMiniTransform({
    type: "transform",
    transform: fn
  });
}
const ZodMiniOptional = /* @__PURE__ */ $constructor("ZodMiniOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function optional(innerType) {
  return new ZodMiniOptional({
    type: "optional",
    innerType
  });
}
const ZodMiniNullable = /* @__PURE__ */ $constructor("ZodMiniNullable", (inst, def) => {
  $ZodNullable.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function nullable(innerType) {
  return new ZodMiniNullable({
    type: "nullable",
    innerType
  });
}
// @__NO_SIDE_EFFECTS__
function nullish(innerType) {
  return /* @__PURE__ */ optional(/* @__PURE__ */ nullable(innerType));
}
const ZodMiniDefault = /* @__PURE__ */ $constructor("ZodMiniDefault", (inst, def) => {
  $ZodDefault.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function _default(innerType, defaultValue) {
  return new ZodMiniDefault({
    type: "default",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
    }
  });
}
const ZodMiniCatch = /* @__PURE__ */ $constructor("ZodMiniCatch", (inst, def) => {
  $ZodCatch.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function _catch(innerType, catchValue) {
  return new ZodMiniCatch({
    type: "catch",
    innerType,
    catchValue: typeof catchValue === "function" ? catchValue : constantCatch(catchValue)
  });
}
const ZodMiniPipe = /* @__PURE__ */ $constructor("ZodMiniPipe", (inst, def) => {
  $ZodPipe.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function pipe(in_, out) {
  return new ZodMiniPipe({
    type: "pipe",
    in: in_,
    out
  });
}
const ZodMiniCustom = /* @__PURE__ */ $constructor("ZodMiniCustom", (inst, def) => {
  $ZodCustom.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function refine(fn, _params = {}) {
  return /* @__PURE__ */ _refine(ZodMiniCustom, fn, _params);
}
const maxArray$1 = (item, n) => (/* @__PURE__ */ array(item)).check(/* @__PURE__ */ _maxLength(n));
const maxStr$1 = (n) => (/* @__PURE__ */ string()).check(/* @__PURE__ */ _maxLength(n));
const videoSchema = /* @__PURE__ */ object({
  url: /* @__PURE__ */ string(),
  durationMs: int().check(/* @__PURE__ */ _gte(1), /* @__PURE__ */ _lte(6e5)),
  /** Passages retirés au montage. */
  cuts: /* @__PURE__ */ _default(maxArray$1(/* @__PURE__ */ object({ from: /* @__PURE__ */ number(), to: /* @__PURE__ */ number() }), 50), []),
  /** Pauses-étapes : la vidéo s'arrête et affiche une bulle. */
  pauses: /* @__PURE__ */ _default(
    maxArray$1(
      /* @__PURE__ */ object({
        id: maxStr$1(40),
        t: (/* @__PURE__ */ number()).check(/* @__PURE__ */ _gte(0)),
        title: /* @__PURE__ */ _default(maxStr$1(200), ""),
        body: /* @__PURE__ */ _default(maxStr$1(2e3), "")
      }),
      50
    ),
    []
  ),
  captions: /* @__PURE__ */ _default(maxArray$1(/* @__PURE__ */ object({ from: /* @__PURE__ */ number(), to: /* @__PURE__ */ number(), text: maxStr$1(200) }), 500), []),
  captionsDefault: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), false),
  autoplayMuted: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), true),
  hasVoice: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), false),
  /** VIDEO-ZOOM-01 §2 : la vidéo a une piste son (son de l'onglet ou micro). Absent des anciennes vidéos : seul
   * hasVoice le dit alors. */
  hasSound: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), false),
  /** VIDEO-ZOOM-01 §1 : webcam enregistrée à part, posée en bulle par-dessus la vidéo (éditeur, lecteur ; incrustée
   * dans les exports). Absente des anciennes vidéos (webcam incrustée dans l'image). */
  webcam: /* @__PURE__ */ nullish(
    /* @__PURE__ */ object({
      url: /* @__PURE__ */ string(),
      show: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), true),
      pos: /* @__PURE__ */ _default(/* @__PURE__ */ _enum(["tl", "tr", "bl", "br"]), "br"),
      size: /* @__PURE__ */ _default(/* @__PURE__ */ _enum(["s", "m", "l"]), "m")
    })
  ),
  /** Image de chaque pause (PDF, conversion en captures). */
  frames: /* @__PURE__ */ _default(/* @__PURE__ */ record(/* @__PURE__ */ string(), /* @__PURE__ */ string()), {})
});
const MANIFEST_SCHEMA_VERSION = 1;
function fallback(schema, value) {
  return /* @__PURE__ */ _catch(/* @__PURE__ */ _default(schema, value), value);
}
function optionalOrDrop(schema) {
  return /* @__PURE__ */ _catch(/* @__PURE__ */ optional(schema), void 0);
}
function nullOrDrop(schema) {
  return /* @__PURE__ */ _catch(/* @__PURE__ */ _default(/* @__PURE__ */ nullable(schema), null), null);
}
const between = (min, max) => (/* @__PURE__ */ number()).check(/* @__PURE__ */ _gte(min), /* @__PURE__ */ _lte(max));
const intBetween = (min, max) => int().check(/* @__PURE__ */ _gte(min), /* @__PURE__ */ _lte(max));
const positive = () => (/* @__PURE__ */ number()).check(/* @__PURE__ */ _positive());
const maxStr = (n) => (/* @__PURE__ */ string()).check(/* @__PURE__ */ _maxLength(n));
const sizedStr = (min, max) => (/* @__PURE__ */ string()).check(/* @__PURE__ */ _minLength(min), /* @__PURE__ */ _maxLength(max));
const matching = (re) => (/* @__PURE__ */ string()).check(/* @__PURE__ */ _regex(re));
const maxArray = (item, n) => (/* @__PURE__ */ array(item)).check(/* @__PURE__ */ _maxLength(n));
const httpsUrl = () => (/* @__PURE__ */ string()).check(/* @__PURE__ */ url(), /* @__PURE__ */ _startsWith("https://"));
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const KEY = /^[a-z][a-z0-9_]{0,39}$/;
const rectSchema = /* @__PURE__ */ object({
  x: between(0, 1),
  y: between(0, 1),
  w: between(0, 1),
  h: between(0, 1)
});
const MASK_TINTS = {
  none: null,
  gray: "#8f8f8f",
  ink: "#1a1f26",
  plum: "#a3195b",
  blue: "#2f6fed",
  white: "#ffffff"
};
const MASK_SHAPES = ["rect", "rounded", "ellipse"];
const MASK_INTENSITY = { min: 2, max: 24 };
const maskSchema = /* @__PURE__ */ extend(rectSchema, {
  style: fallback(/* @__PURE__ */ _enum(["blur", "pixels", "solid"]), "blur"),
  /** EXT-02 §6.2 : forme de la zone (l'ellipse est inscrite dans le rectangle). */
  shape: fallback(/* @__PURE__ */ _enum(MASK_SHAPES), "rect"),
  /** Douceur du flou ou taille des pavés ; absente : rendu d'origine (zones d'avant ce réglage). */
  intensity: optionalOrDrop(intBetween(MASK_INTENSITY.min, MASK_INTENSITY.max)),
  /** Teinte posée par-dessus le flou ou les pavés (jamais sur un aplat). */
  tint: fallback(/* @__PURE__ */ _enum(Object.keys(MASK_TINTS)), "none"),
  color: fallback(matching(HEX_COLOR), "#2A2F3A"),
  text: fallback(maxStr(60), ""),
  /** Zones copiées sur toutes les étapes (même position) : même identifiant de groupe. */
  group: optionalOrDrop(maxStr(40))
});
const placementSchema = /* @__PURE__ */ _enum(["auto", "top", "bottom", "left", "right"]);
function safeExternalUrl(raw) {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  let u;
  try {
    u = new URL(value);
  } catch {
    return null;
  }
  if (u.protocol === "https:") return value;
  if (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1")) return value;
  return null;
}
const safeUrl = (/* @__PURE__ */ string()).check(
  /* @__PURE__ */ url(),
  /* @__PURE__ */ refine((v) => safeExternalUrl(v) !== null, { message: "https attendu" })
);
const isRecord = (v) => typeof v === "object" && v !== null;
const hotspotActionSchema = /* @__PURE__ */ pipe(
  /* @__PURE__ */ transform(
    (v) => isRecord(v) && v.type === "url" && safeExternalUrl(v.url) === null ? { type: "none" } : v
  ),
  /* @__PURE__ */ discriminatedUnion("type", [
    /* @__PURE__ */ object({ type: /* @__PURE__ */ literal("next") }),
    /* @__PURE__ */ object({ type: /* @__PURE__ */ literal("goto"), stepId: /* @__PURE__ */ string() }),
    /* @__PURE__ */ object({ type: /* @__PURE__ */ literal("url"), url: safeUrl, newTab: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), true) }),
    /** Fin de la démo (le quiz s'il y en a un) : posé à la publication quand la bulle menait à une étape masquée. */
    /* @__PURE__ */ object({ type: /* @__PURE__ */ literal("end") }),
    /* @__PURE__ */ object({ type: /* @__PURE__ */ literal("none") })
  ])
);
const ctaObject = /* @__PURE__ */ object({
  label: maxStr(80),
  url: safeUrl
});
const ctaSchema = /* @__PURE__ */ pipe(
  /* @__PURE__ */ transform((v) => isRecord(v) && safeExternalUrl(v.url) === null ? null : v),
  /* @__PURE__ */ nullable(ctaObject)
);
const hotspotSchema = /* @__PURE__ */ extend(rectSchema, {
  id: /* @__PURE__ */ string(),
  /** Titre et corps en texte riche restreint (voir @flowdsiml/core richText). */
  title: /* @__PURE__ */ _default(maxStr(200), ""),
  body: /* @__PURE__ */ _default(maxStr(4e3), ""),
  placement: /* @__PURE__ */ _default(placementSchema, "auto"),
  action: /* @__PURE__ */ _default(hotspotActionSchema, { type: "next" }),
  cta: /* @__PURE__ */ _default(ctaSchema, null),
  pulse: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), true),
  /** F1 : « beacon » = Walkthrough (pastille + bulle) ; « spotlight » = zone éclairée, reste assombri. */
  style: fallback(/* @__PURE__ */ _enum(["beacon", "spotlight"]), "beacon"),
  /** A8 guide du Sandbox : sélecteur unique de l'élément visé sur une page HTML ; le rect sert de secours. */
  sel: nullOrDrop(maxStr(500))
});
const zoomSchema = /* @__PURE__ */ object({
  x: between(0, 1),
  y: between(0, 1),
  scale: between(1, 4),
  /** L12-02 : « smooth » glisse depuis l'état précédent, « instant » saute directement. */
  transition: fallback(/* @__PURE__ */ _enum(["smooth", "instant"]), "smooth"),
  /** L12-02 : l'étape suivante (sans zoom propre) garde ce zoom. */
  keep: fallback(/* @__PURE__ */ boolean(), false)
});
const imageRefSchema = /* @__PURE__ */ object({
  url: /* @__PURE__ */ string(),
  width: int().check(/* @__PURE__ */ _positive()),
  height: int().check(/* @__PURE__ */ _positive())
});
const choiceActionSchema = /* @__PURE__ */ discriminatedUnion("type", [
  /* @__PURE__ */ object({ type: /* @__PURE__ */ literal("next") }),
  /* @__PURE__ */ object({ type: /* @__PURE__ */ literal("goto"), stepId: /* @__PURE__ */ string() }),
  /* @__PURE__ */ object({ type: /* @__PURE__ */ literal("chapter"), chapterId: /* @__PURE__ */ string() }),
  /* @__PURE__ */ object({ type: /* @__PURE__ */ literal("end") }),
  /* @__PURE__ */ object({ type: /* @__PURE__ */ literal("url"), url: httpsUrl() })
]);
const choiceSchema = /* @__PURE__ */ object({ label: maxStr(80), action: choiceActionSchema });
const RULE_OPS = ["is", "isNot", "contains", "lt", "gt"];
const condSchema = /* @__PURE__ */ strictObject({
  source: /* @__PURE__ */ _enum(["var", "answer", "score", "ab"]),
  key: /* @__PURE__ */ optional(matching(KEY)),
  stepId: /* @__PURE__ */ optional(maxStr(40)),
  op: /* @__PURE__ */ _enum(RULE_OPS),
  value: maxStr(200)
});
const ruleSchema = /* @__PURE__ */ object({
  when: /* @__PURE__ */ union([
    /* @__PURE__ */ object({ choice: /* @__PURE__ */ object({ stepId: /* @__PURE__ */ string(), index: intBetween(0, 5) }) }),
    /* @__PURE__ */ object({ quiz: /* @__PURE__ */ object({ questionId: /* @__PURE__ */ string(), answerId: /* @__PURE__ */ string() }) }),
    /* @__PURE__ */ object({ cond: condSchema })
  ]),
  goto: choiceActionSchema
});
const branchSchema = /* @__PURE__ */ object({
  rules: /* @__PURE__ */ _catch(maxArray(intBetween(0, 5), 6), []),
  else: /* @__PURE__ */ _catch(choiceActionSchema, { type: "next" })
});
function keepValid(item) {
  return (list) => list.flatMap((c) => {
    const r = safeParse(item, c);
    return r.success ? [r.data] : [];
  });
}
const imageLayerSchema = /* @__PURE__ */ extend(rectSchema, {
  id: /* @__PURE__ */ optional(maxStr(40)),
  path: /* @__PURE__ */ optional(/* @__PURE__ */ string()),
  url: /* @__PURE__ */ optional(/* @__PURE__ */ string()),
  name: /* @__PURE__ */ optional(maxStr(120)),
  ratio: /* @__PURE__ */ optional(positive()),
  keep: /* @__PURE__ */ optional(/* @__PURE__ */ boolean()),
  opacity: /* @__PURE__ */ optional(between(10, 100)),
  rounded: /* @__PURE__ */ optional(/* @__PURE__ */ boolean()),
  shadow: /* @__PURE__ */ optional(/* @__PURE__ */ boolean()),
  alt: /* @__PURE__ */ optional(maxStr(300)),
  decorative: /* @__PURE__ */ optional(/* @__PURE__ */ boolean()),
  hidden: /* @__PURE__ */ optional(/* @__PURE__ */ boolean()),
  group: /* @__PURE__ */ optional(maxStr(40))
});
const tabSchema = /* @__PURE__ */ object({ n: intBetween(1, 50), title: maxStr(120) });
const stepOptionsSchema = /* @__PURE__ */ _default(
  /* @__PURE__ */ object({
    /**
     * « popup » : carte centrée par-dessus l'écran précédent ; « screen » : écran plein ; « window » :
     * fenêtre image + texte sur la capture précédente voilée (EXT-02 §6.1).
     */
    display: fallback(/* @__PURE__ */ _enum(["screen", "popup", "window"]), "screen"),
    /** EXT-02 §6.1 : texte alternatif de l'image d'une étape « Fenêtre » (vide : image décorative). */
    imageAlt: fallback(maxStr(200), ""),
    variant: fallback(/* @__PURE__ */ _enum(["info", "instruction"]), "info"),
    /** Fond d'une pop-up : capture précédente floutée, ou couleur unie. */
    background: fallback(/* @__PURE__ */ _enum(["blur", "color"]), "blur"),
    bgColor: fallback(matching(HEX_COLOR), "#080808"),
    showIcon: fallback(/* @__PURE__ */ boolean(), true),
    /** Libellé du bouton principal (vide = « Suivant »). */
    buttonLabel: fallback(maxStr(40), ""),
    /**
     * Lot B (recette UX §3.4) : adresse affichée dans le cadre du navigateur pour cette page (domaine et
     * chemin, lecture seule pour le visiteur). Préremplie à la capture, modifiable dans l'éditeur pour
     * masquer une adresse interne ; absente, l'adresse de la démo (cadre) s'affiche.
     */
    address: optionalOrDrop(maxStr(120)),
    /**
     * L30 / L64 §3 : textes rédigés par l'IA (génération, proposition appliquée ou rédaction automatique de
     * l'extension) : repère « IA » et « Généré par IA, à vérifier » dans l'éditeur jusqu'à la première saisie.
     */
    aiText: optionalOrDrop(/* @__PURE__ */ boolean()),
    /** P2-3 : étape masquée, gardée dans l'éditeur et jamais publiée (absent du manifeste publié). */
    hidden: optionalOrDrop(/* @__PURE__ */ boolean()),
    /**
     * Bulle sans emplacement : montrée au centre avec « Suivant », sans pastille, jamais pointée. « missing » : l'élément
     * cliqué était caché à la capture, l'auteur n'a pas encore placé la bulle ; « center » : il ne veut pas la placer.
     */
    anchor: optionalOrDrop(/* @__PURE__ */ _enum(["missing", "center"])),
    /** L12-05 : libellé de « Précédent » dans la bulle (vide = thème) et affichage du bouton. */
    prevLabel: fallback(maxStr(24), ""),
    showPrev: fallback(/* @__PURE__ */ boolean(), false),
    /** Écran de fin (dernière étape de texte) : bouton secondaire « Recommencer », affiché ou non, et son libellé (vide = « Recommencer »). */
    restartShow: fallback(/* @__PURE__ */ boolean(), true),
    restartLabel: fallback(maxStr(30), ""),
    /** Choix invalides ignorés un par un (un lien mal formé n'invalide pas la démo). */
    choices: /* @__PURE__ */ pipe(fallback(maxArray(/* @__PURE__ */ unknown(), 6), []), /* @__PURE__ */ transform(keepValid(choiceSchema))),
    /** L22-09 : règles de suite du menu de choix (absentes sur les menus créés avant L22). */
    branch: optionalOrDrop(branchSchema),
    /** L25-06 : onglet de la capture (numéro d'ordre et titre), écrit par l'extension. */
    tab: optionalOrDrop(tabSchema),
    /**
     * L25-02 : recadrage non destructif (zone gardée, relative à l'image d'origine). Hotspots,
     * flous, zoom et champ de la saisie sont relatifs au cadre recadré.
     */
    crop: optionalOrDrop(
      /* @__PURE__ */ object({
        x: between(0, 1),
        y: between(0, 1),
        w: between(0.02, 1),
        h: between(0.02, 1)
      })
    ),
    /**
     * Retours client du 24/11 §1 : images ajoutées par-dessus la capture, du dessous vers le dessus.
     * Éditeur : `path` (bucket captures) ; aperçu : `url` signée ; manifeste publié : les images sont
     * incrustées dans la capture, seuls la place et le texte alternatif restent (lecteurs d'écran).
     */
    images: optionalOrDrop(maxArray(imageLayerSchema, 10)),
    /**
     * L25-04/05 : animation jouée à l'arrivée sur l'étape, avant la bulle. Une seule par étape.
     * Saisie : texte (variables possibles) écrit dans le champ repéré ; défilement : la capture pleine
     * page défile jusqu'à la position d'arrivée (distance en pixels de l'image).
     */
    animation: optionalOrDrop(
      /* @__PURE__ */ discriminatedUnion("type", [
        /* @__PURE__ */ object({
          type: /* @__PURE__ */ literal("typing"),
          text: maxStr(200),
          field: /* @__PURE__ */ _default(
            /* @__PURE__ */ nullable(/* @__PURE__ */ object({ x: /* @__PURE__ */ number(), y: /* @__PURE__ */ number(), w: /* @__PURE__ */ number(), h: /* @__PURE__ */ number() })),
            null
          ),
          fieldLabel: /* @__PURE__ */ _default(maxStr(80), ""),
          speed: fallback(/* @__PURE__ */ _enum(["slow", "normal", "fast"]), "normal")
        }),
        /* @__PURE__ */ object({
          type: /* @__PURE__ */ literal("scroll"),
          direction: fallback(/* @__PURE__ */ _enum(["down", "up"]), "down"),
          distance: between(0, 3e4),
          duration: fallback(/* @__PURE__ */ union([/* @__PURE__ */ literal(0.6), /* @__PURE__ */ literal(1.2), /* @__PURE__ */ literal(2)]), 1.2)
        })
      ])
    ),
    /** L25-06 : onglet d'origine de la capture, gardé quand l'éditeur rattache l'étape à un autre onglet. */
    tabCaptured: optionalOrDrop(tabSchema),
    /** L25-06 : onglets affichés dans la barre du navigateur (absent : affichés). */
    showTabs: optionalOrDrop(/* @__PURE__ */ boolean()),
    /**
     * L25-01 : capture de la page entière (animation de défilement). `path` dans l'éditeur (stockage),
     * `url` dans le manifeste publié ; `top` et `viewportHeight` en pixels de l'image.
     */
    fullPage: optionalOrDrop(
      /* @__PURE__ */ object({
        path: /* @__PURE__ */ optional(/* @__PURE__ */ string()),
        url: /* @__PURE__ */ optional(/* @__PURE__ */ string()),
        width: positive(),
        height: positive(),
        top: (/* @__PURE__ */ number()).check(/* @__PURE__ */ _gte(0)),
        viewportHeight: positive(),
        /** Zones masquées sur la page, places relatives à la page (éditeur ; incrustées dans l'image publiée). */
        masks: /* @__PURE__ */ optional(/* @__PURE__ */ array(maskSchema))
      })
    ),
    /** L25-10 : « Sinon, aller à » des règles de suite (absent : étape suivante). */
    rulesElse: optionalOrDrop(choiceActionSchema),
    /** L22 : règles de branchement automatique (une règle invalide est ignorée seule). */
    rules: /* @__PURE__ */ pipe(fallback(maxArray(/* @__PURE__ */ unknown(), 10), []), /* @__PURE__ */ transform(keepValid(ruleSchema)))
  }),
  {
    display: "screen",
    imageAlt: "",
    variant: "info",
    background: "blur",
    bgColor: "#080808",
    showIcon: true,
    buttonLabel: "",
    prevLabel: "",
    showPrev: false,
    restartShow: true,
    restartLabel: "",
    choices: [],
    rules: []
  }
);
const beforeAfterTexts = (max) => fallback(/* @__PURE__ */ object({ before: fallback(maxStr(max), ""), after: fallback(maxStr(max), "") }), {
  before: "",
  after: ""
});
const beforeAfterSchema = /* @__PURE__ */ object({
  layout: fallback(/* @__PURE__ */ _enum(["side", "slider", "toggle"]), "side"),
  labels: beforeAfterTexts(20),
  notes: beforeAfterTexts(140),
  before: imageRefSchema,
  beforeBlurs: fallback(/* @__PURE__ */ array(maskSchema), [])
});
const glossaryTermSchema = /* @__PURE__ */ object({
  term: sizedStr(1, 60),
  oldTerm: nullOrDrop(maxStr(60)),
  definition: sizedStr(1, 140),
  forms: fallback(maxArray(sizedStr(1, 60), 10), [])
});
const htmlStyleSchema = /* @__PURE__ */ strictObject({
  color: /* @__PURE__ */ optional(matching(/^#[0-9A-Fa-f]{6}$/)),
  background: /* @__PURE__ */ optional(matching(/^#[0-9A-Fa-f]{6}$/)),
  fontSize: /* @__PURE__ */ optional(between(8, 96)),
  fontWeight: /* @__PURE__ */ optional(/* @__PURE__ */ _enum(["400", "600", "700"]))
});
const htmlChartSchema = /* @__PURE__ */ strictObject({
  type: /* @__PURE__ */ _enum(["bar", "line", "donut"]),
  rows: (/* @__PURE__ */ array(/* @__PURE__ */ strictObject({ label: maxStr(40), value: /* @__PURE__ */ number() }))).check(/* @__PURE__ */ _minLength(1), /* @__PURE__ */ _maxLength(12)),
  title: /* @__PURE__ */ optional(maxStr(120))
});
const htmlOpSchema = /* @__PURE__ */ object({
  id: maxStr(40),
  sel: sizedStr(1, 500),
  op: /* @__PURE__ */ _enum(["text", "hide", "blur", "link", "image", "remove", "style", "chart", "mask", "extlink"]),
  fit: /* @__PURE__ */ optional(/* @__PURE__ */ _enum(["contain", "cover"])),
  sels: /* @__PURE__ */ optional((/* @__PURE__ */ array(sizedStr(1, 500))).check(/* @__PURE__ */ _minLength(1), /* @__PURE__ */ _maxLength(200))),
  value: /* @__PURE__ */ optional(/* @__PURE__ */ union([maxStr(5e3), htmlStyleSchema, htmlChartSchema])),
  before: /* @__PURE__ */ optional(maxStr(5e3)),
  scope: /* @__PURE__ */ _default(/* @__PURE__ */ _enum(["step", "all"]), "step"),
  group: /* @__PURE__ */ optional(maxStr(40))
});
const htmlStepSchema = /* @__PURE__ */ object({
  url: /* @__PURE__ */ string(),
  ops: /* @__PURE__ */ pipe(
    /* @__PURE__ */ _default(maxArray(/* @__PURE__ */ _catch(htmlOpSchema, null), 500), []),
    /* @__PURE__ */ transform((a) => a.filter(Boolean))
  ),
  title: /* @__PURE__ */ _default(maxStr(200), ""),
  viewport: nullOrDrop(/* @__PURE__ */ object({ w: /* @__PURE__ */ number(), h: /* @__PURE__ */ number() })),
  /** Défilement de la page à la capture, en px de la page ; absent : page ouverte en haut. */
  scroll: nullOrDrop(/* @__PURE__ */ object({ x: /* @__PURE__ */ number(), y: /* @__PURE__ */ number() })),
  /** Liens de la page déjà résolus vers une autre page de la démo (liaison automatique). */
  links: fallback(maxArray(/* @__PURE__ */ object({ sel: maxStr(500), step: maxStr(40) }), 300), []),
  /**
   * Enregistrement rejouable (document, scripts, réponses), démos guidées comprises (D16). `keep` : ancien
   * choix de l'auteur, ignoré à la lecture (tous les scripts s'exécutent). Absent : page inerte (défaut).
   */
  live: nullOrDrop(/* @__PURE__ */ object({ url: /* @__PURE__ */ string(), keep: /* @__PURE__ */ _default(maxArray(maxStr(8), 200), []) })),
  /** Page toujours montrée en copie fixe : le lecteur dit que certains éléments ne réagissent pas. */
  fixed: /* @__PURE__ */ optional(/* @__PURE__ */ _catch(/* @__PURE__ */ boolean(), false))
});
const sandboxSchema = /* @__PURE__ */ object({
  start: /* @__PURE__ */ _default(/* @__PURE__ */ nullable(/* @__PURE__ */ string()), null),
  autoLink: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), true),
  unlinked: fallback(/* @__PURE__ */ _enum(["toast", "none", "highlight"]), "toast"),
  guide: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), false),
  keyPages: /* @__PURE__ */ _default(maxArray(/* @__PURE__ */ string(), 200), []),
  /** A8 : ordre du guide optionnel, une bulle (hotspot d'une page HTML) par étape. */
  guideSteps: fallback(
    maxArray(
      /* @__PURE__ */ object({
        page: maxStr(40),
        hotspot: maxStr(40),
        advance: fallback(/* @__PURE__ */ _enum(["click", "next"]), "click")
      }),
      30
    ),
    []
  )
});
const voiceSchema = /* @__PURE__ */ object({
  // Chemin publié, ou adresse signée dans l'Aperçu de l'éditeur (plus longue)
  src: maxStr(2048),
  durationMs: intBetween(1, 12e4),
  transcript: maxStr(4e3),
  autoplay: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), true)
});
const ORB_PLACES = ["auto", "top-left", "top-right", "bottom-left", "bottom-right"];
const voiceSettingsSchema = /* @__PURE__ */ object({
  captions: fallback(/* @__PURE__ */ boolean(), true),
  player: fallback(/* @__PURE__ */ _enum(["bubble", "bar", "orb"]), "bubble"),
  orbLook: fallback(/* @__PURE__ */ _enum(["medallion", "aura", "pearl"]), "aura"),
  orbPlace: fallback(/* @__PURE__ */ _enum(ORB_PLACES), "auto")
});
const freeSpotlightSchema = /* @__PURE__ */ object({
  size: fallback(between(120, 400), 220),
  dim: fallback(between(20, 80), 55),
  fixedOnReducedMotion: fallback(/* @__PURE__ */ boolean(), true)
});
const stepSchema = /* @__PURE__ */ object({
  id: /* @__PURE__ */ string(),
  chapterId: /* @__PURE__ */ _default(/* @__PURE__ */ nullable(/* @__PURE__ */ string()), null),
  kind: /* @__PURE__ */ _enum(["image", "text", "html", "before_after", "video"]),
  /** F7 : pour kind = video (null si le fichier manque). */
  video: nullOrDrop(videoSchema),
  /** L28 035 : voix off (toutes les étapes ; pour une vidéo, elle remplace la piste son). */
  voice: nullOrDrop(voiceSchema),
  /** A8 : pour kind = html (null si la page manque). */
  html: nullOrDrop(htmlStepSchema),
  /** L17 : pour kind = before_after (null si la capture « Avant » manque). */
  beforeAfter: nullOrDrop(beforeAfterSchema),
  /** Pour kind = image (MVP). */
  image: /* @__PURE__ */ _default(/* @__PURE__ */ nullable(imageRefSchema), null),
  /** Pour kind = html (V2) : URL du snapshot assaini. */
  snapshotUrl: /* @__PURE__ */ _default(/* @__PURE__ */ nullable(/* @__PURE__ */ string()), null),
  /** L29 §3.5 : texte alternatif de la capture saisi dans l'éditeur (sinon texte construit). */
  alt: optionalOrDrop(maxStr(250)),
  /** Pour kind = text : écran de titre / transition. */
  title: /* @__PURE__ */ _default(maxStr(200), ""),
  body: /* @__PURE__ */ _default(maxStr(4e3), ""),
  hotspots: /* @__PURE__ */ _default(/* @__PURE__ */ array(hotspotSchema), []),
  blurs: /* @__PURE__ */ _default(/* @__PURE__ */ array(maskSchema), []),
  zoom: /* @__PURE__ */ _default(/* @__PURE__ */ nullable(zoomSchema), null),
  /** Formulaire de lead affiché avant cette étape. */
  gateFormId: /* @__PURE__ */ _default(/* @__PURE__ */ nullable(/* @__PURE__ */ string()), null),
  cta: /* @__PURE__ */ _default(ctaSchema, null),
  options: stepOptionsSchema
});
const quizQuestionSchema = /* @__PURE__ */ object({
  id: /* @__PURE__ */ string(),
  type: /* @__PURE__ */ _enum(["single", "multiple", "truefalse", "nps", "text"]),
  prompt: maxStr(200),
  answers: /* @__PURE__ */ _default(
    maxArray(/* @__PURE__ */ object({ id: /* @__PURE__ */ string(), label: maxStr(200), correct: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), false) }), 6),
    []
  ),
  explanation: /* @__PURE__ */ _default(maxStr(1e3), ""),
  stepId: /* @__PURE__ */ _default(/* @__PURE__ */ nullable(/* @__PURE__ */ string()), null),
  points: /* @__PURE__ */ _default(intBetween(1, 100), 1)
});
const quizSchema = /* @__PURE__ */ object({
  mode: fallback(/* @__PURE__ */ _enum(["quiz", "survey"]), "quiz"),
  threshold: /* @__PURE__ */ _default(intBetween(0, 100), 70),
  /** 0 = illimitées. */
  attempts: /* @__PURE__ */ _default(intBetween(0, 5), 3),
  feedback: fallback(/* @__PURE__ */ _enum(["each", "end"]), "each"),
  shuffle: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), true),
  required: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), true),
  questions: (/* @__PURE__ */ array(quizQuestionSchema)).check(/* @__PURE__ */ _minLength(1))
});
const chapterSchema = /* @__PURE__ */ object({ id: /* @__PURE__ */ string(), title: maxStr(120) });
const frameSchema = /* @__PURE__ */ object({
  style: fallback(/* @__PURE__ */ _enum(["light", "dark", "minimal", "none"]), "light"),
  addressBar: fallback(/* @__PURE__ */ boolean(), true),
  address: fallback(maxStr(120), ""),
  tabs: fallback(/* @__PURE__ */ boolean(), false),
  tabTitle: fallback(maxStr(80), ""),
  windowButtons: fallback(/* @__PURE__ */ boolean(), true),
  /** Démo mobile (L21) : cadre du téléphone affiché. */
  phone: fallback(/* @__PURE__ */ boolean(), true)
});
frameSchema.parse({});
const themeSchema = /* @__PURE__ */ object({
  // Valeurs par défaut = tokens --fd-player-* (packages/ui/src/tokens.ts)
  // Charte DSI des Missions Locales (refonte) : prune, framboise, fond ardoise 100
  primary: /* @__PURE__ */ _default(/* @__PURE__ */ string(), "#A3195B"),
  hotspot: /* @__PURE__ */ _default(/* @__PURE__ */ string(), "#D60B52"),
  background: /* @__PURE__ */ _default(/* @__PURE__ */ string(), "#EEF2F6"),
  surface: /* @__PURE__ */ _default(/* @__PURE__ */ string(), "#FFFFFF"),
  text: /* @__PURE__ */ _default(/* @__PURE__ */ string(), "#080808"),
  /** L18 : texte des boutons sur la couleur principale (noir sur le Vert DSI, par exemple). */
  onPrimary: fallback(/* @__PURE__ */ string(), "#FFFFFF"),
  fontFamily: /* @__PURE__ */ _default(/* @__PURE__ */ string(), "'Plus Jakarta Sans', system-ui, sans-serif"),
  radius: /* @__PURE__ */ _default(between(0, 32), 20),
  /** L18 : arrondi des boutons (999 = pilule). */
  buttonRadius: fallback(between(0, 999), 999),
  logoUrl: /* @__PURE__ */ _default(/* @__PURE__ */ nullable(/* @__PURE__ */ string()), null),
  /** L18 : police importée dans la médiathèque (WOFF2, https), utilisée sous le nom CUSTOM_FONT. */
  fontUrl: nullOrDrop((/* @__PURE__ */ string()).check(/* @__PURE__ */ _startsWith("https://"))),
  showBranding: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), true),
  /** Fond dégradé du lecteur (maquette editeur.html, onglet Design › Cadre). */
  backgroundGradient: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), false),
  /**
   * Barre de progression du lecteur (éditeur › Réglages). false : le trait n'est plus affiché ; le
   * compteur « 2 / 8 » et l'annonce de l'avancement restent. Absent des manifestes plus anciens : affichée.
   */
  progress: fallback(/* @__PURE__ */ boolean(), true),
  /**
   * L25-03 : cadre du navigateur autour des captures (toute la démo). Absent dans les manifestes
   * publiés avant L25 : pas de cadre. L'adresse affichée n'est jamais celle de la capture d'office :
   * seule une adresse saisie dans l'éditeur est publiée.
   */
  frame: optionalOrDrop(frameSchema)
});
const variableSchema = /* @__PURE__ */ object({
  key: matching(KEY),
  label: /* @__PURE__ */ _default(maxStr(80), ""),
  default: /* @__PURE__ */ _default(maxStr(200), "")
});
const formFieldSchema = /* @__PURE__ */ object({
  key: matching(KEY),
  label: maxStr(80),
  type: /* @__PURE__ */ _enum(["email", "text", "tel"]),
  required: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), false)
});
const formSchema = /* @__PURE__ */ object({
  id: /* @__PURE__ */ string(),
  title: maxStr(120),
  description: /* @__PURE__ */ _default(maxStr(500), ""),
  submitLabel: /* @__PURE__ */ _default(maxStr(40), "Continuer"),
  fields: (/* @__PURE__ */ array(formFieldSchema)).check(/* @__PURE__ */ _minLength(1)),
  consentText: /* @__PURE__ */ _default(maxStr(500), ""),
  skippable: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), false)
});
const datasetBindingSchema = /* @__PURE__ */ object({
  column: maxStr(60),
  kind: /* @__PURE__ */ _enum(["element", "chart", "variable"]),
  stepId: /* @__PURE__ */ optional(maxStr(40)),
  sel: /* @__PURE__ */ optional(maxStr(500)),
  opId: /* @__PURE__ */ optional(maxStr(40)),
  key: /* @__PURE__ */ optional(maxStr(40)),
  label: /* @__PURE__ */ optional(maxStr(120))
});
const datasetSchema = /* @__PURE__ */ object({
  columns: maxArray(maxStr(60), 20),
  rows: maxArray(maxArray(maxStr(200), 20), 1e3),
  bindings: /* @__PURE__ */ pipe(
    /* @__PURE__ */ _default(maxArray(/* @__PURE__ */ _catch(datasetBindingSchema, null), 40), []),
    /* @__PURE__ */ transform((a) => a.filter(Boolean))
  ),
  rowMode: fallback(/* @__PURE__ */ _enum(["link", "first"]), "first"),
  linkColumn: /* @__PURE__ */ _default(/* @__PURE__ */ nullable(maxStr(60)), null),
  /** Version publiée : lignes réduites à ce que tout visiteur voit ; la ligne d'un visiteur se demande au serveur (dataset_row). */
  remote: /* @__PURE__ */ optional(/* @__PURE__ */ boolean())
});
const manifestSchema = /* @__PURE__ */ object({
  schemaVersion: /* @__PURE__ */ literal(MANIFEST_SCHEMA_VERSION),
  demoId: /* @__PURE__ */ string(),
  versionId: /* @__PURE__ */ string(),
  workspaceId: /* @__PURE__ */ string(),
  /** PLY-01 : nom du workspace (en-tête du lecteur, « Données traitées par … »). Absent avant la migration 131500. */
  workspaceName: fallback(maxStr(120), ""),
  /** F7 : démo capturée au format mobile (cadre téléphone, feuille du bas, « Touchez »). */
  device: fallback(/* @__PURE__ */ _enum(["desktop", "mobile"]), "desktop"),
  viewport: nullOrDrop(/* @__PURE__ */ object({ w: /* @__PURE__ */ number(), h: /* @__PURE__ */ number() })),
  /** A8 : démo guidée ou Sandbox (navigation libre entre pages HTML reliées). */
  kind: fallback(/* @__PURE__ */ _enum(["guided", "sandbox"]), "guided"),
  sandbox: nullOrDrop(sandboxSchema),
  /** r108 : vignette choisie (« assets/cover-… »), pour les catalogues ; absente : image de la 1re étape. */
  cover: nullOrDrop((/* @__PURE__ */ string()).check(/* @__PURE__ */ _regex(/^assets\/cover-[\w.-]+$/))),
  voice: fallback(voiceSettingsSchema, {
    captions: true,
    player: "bubble",
    orbLook: "aura",
    orbPlace: "auto"
  }),
  spotlight: nullOrDrop(freeSpotlightSchema),
  title: /* @__PURE__ */ string(),
  locale: /* @__PURE__ */ _default(/* @__PURE__ */ string(), "fr"),
  publishedAt: /* @__PURE__ */ string(),
  theme: themeSchema,
  variables: /* @__PURE__ */ _default(/* @__PURE__ */ array(variableSchema), []),
  chapters: /* @__PURE__ */ _default(/* @__PURE__ */ array(chapterSchema), []),
  steps: (/* @__PURE__ */ array(stepSchema)).check(/* @__PURE__ */ _minLength(1)),
  forms: /* @__PURE__ */ _default(/* @__PURE__ */ array(formSchema), []),
  /** Sites autorisés à embarquer la démo (vide = tous), en empreintes une fois publiés. Contrôle côté player, contournable. */
  allowedEmbedOrigins: /* @__PURE__ */ _default(/* @__PURE__ */ array(/* @__PURE__ */ string()), []),
  /** F1 : checklist de progression (un élément par chapitre, sinon par étape) dans le player. */
  checklist: nullOrDrop(
    /* @__PURE__ */ object({
      title: /* @__PURE__ */ _default(maxStr(80), ""),
      position: fallback(/* @__PURE__ */ _enum(["left", "right", "collapsed"]), "right")
    })
  ),
  /** F1 : lecture automatique (avance seule après delayMs, avec pause). */
  autoplay: nullOrDrop(
    /* @__PURE__ */ object({
      enabled: /* @__PURE__ */ _default(/* @__PURE__ */ boolean(), false),
      delayMs: /* @__PURE__ */ _default(intBetween(1500, 3e4), 4e3)
    })
  ),
  /** F2 : quiz après la dernière étape (null si le module n'en a pas). */
  quiz: nullOrDrop(quizSchema),
  /** Bouton d'action du client, affiché en permanence dans la barre du player (P6). */
  cta: /* @__PURE__ */ _default(ctaSchema, null),
  /** P13 : politique de confidentialité du workspace (https), affichée sous les formulaires de lead. */
  privacyUrl: nullOrDrop(httpsUrl()),
  /**
   * L17 : termes du glossaire présents dans la démo (préfiltre serveur), null si le soulignement est
   * désactivé pour le workspace ou la démo. Un terme invalide est ignoré seul.
   */
  glossary: /* @__PURE__ */ pipe(
    nullOrDrop(maxArray(/* @__PURE__ */ unknown(), 500)),
    /* @__PURE__ */ transform((list) => list === null ? null : keepValid(glossaryTermSchema)(list))
  ),
  /**
   * L18 : test A/B en cours (une seule bulle par démo). Le lecteur tire la variante une fois par
   * visiteur (A ou B, mémorisée localement) et marque ses événements (props.abt, props.abv).
   */
  ab: nullOrDrop(
    /* @__PURE__ */ object({
      testId: /* @__PURE__ */ string(),
      hotspotId: /* @__PURE__ */ string(),
      splitB: intBetween(10, 90),
      b: /* @__PURE__ */ object({
        title: /* @__PURE__ */ _default(maxStr(200), ""),
        body: /* @__PURE__ */ _default(maxStr(4e3), ""),
        cta: /* @__PURE__ */ _default(ctaSchema, null)
      })
    })
  ),
  /**
   * L25-09 : jeu de données publié, réduit aux colonnes liées (et à la colonne de correspondance).
   * Ligne choisie selon le lien personnalisé (colonne = variable) ou toujours la première.
   */
  dataset: nullOrDrop(datasetSchema),
  /** URL de l'endpoint d'ingestion analytics. */
  trackUrl: /* @__PURE__ */ _default(/* @__PURE__ */ nullable(/* @__PURE__ */ string()), null)
});
function parseManifest(input) {
  return manifestSchema.parse(input);
}
const eventTypeSchema = /* @__PURE__ */ _enum([
  "demo_view",
  "step_view",
  "hotspot_click",
  "cta_click",
  "form_view",
  "form_submit",
  "demo_complete",
  // A8 : guide optionnel du Sandbox
  "guide_step",
  "guide_done",
  "guide_skip"
]);
const trackEventSchema = /* @__PURE__ */ object({
  type: eventTypeSchema,
  stepId: /* @__PURE__ */ optional(/* @__PURE__ */ nullable(/* @__PURE__ */ string())),
  hotspotId: /* @__PURE__ */ optional(/* @__PURE__ */ nullable(/* @__PURE__ */ string())),
  stepIndex: /* @__PURE__ */ optional(int().check(/* @__PURE__ */ _gte(0))),
  props: /* @__PURE__ */ optional(/* @__PURE__ */ record(/* @__PURE__ */ string(), /* @__PURE__ */ union([/* @__PURE__ */ string(), /* @__PURE__ */ number(), /* @__PURE__ */ boolean()]))),
  at: /* @__PURE__ */ optional(/* @__PURE__ */ string())
});
const sessionKey = () => sizedStr(8, 64);
/* @__PURE__ */ object({
  demoId: /* @__PURE__ */ uuid(),
  versionId: /* @__PURE__ */ uuid(),
  linkToken: /* @__PURE__ */ optional(/* @__PURE__ */ nullable(maxStr(64))),
  visitorId: sessionKey(),
  sessionId: sessionKey(),
  referrer: /* @__PURE__ */ optional(/* @__PURE__ */ nullable(maxStr(500))),
  embedOrigin: /* @__PURE__ */ optional(/* @__PURE__ */ nullable(maxStr(300))),
  events: (/* @__PURE__ */ array(trackEventSchema)).check(/* @__PURE__ */ _minLength(1), /* @__PURE__ */ _maxLength(50))
});
function intlLocale(lang) {
  return (lang ?? "").toLowerCase().startsWith("en") ? "en-GB" : "fr-FR";
}
function formatDateWith(locale, opts, d) {
  const fmt = new Intl.DateTimeFormat(locale, opts);
  if (locale !== "fr-FR" || opts.month !== "long") return fmt.format(d);
  return fmt.formatToParts(d).map((p) => p.type === "day" && p.value === "1" ? "1er" : p.value).join("");
}
const VAR_RE = /\{\{\s*([a-z][a-z0-9_]{0,39})\s*(?:\|([^}]*))?\}\}/g;
const VAR_WITH_SPACE_RE = new RegExp(`([ \\u00a0\\u202f]?)${VAR_RE.source}`, "g");
function resolve(key, inlineDefault, values, defaults) {
  return values[key]?.trim() || (inlineDefault ?? "").trim() || defaults[key]?.trim() || "";
}
function applyVariables(text, values, defaults = {}, wrap = ["", ""]) {
  return text.replace(VAR_WITH_SPACE_RE, (_m, space, key, inlineDefault) => {
    const v = resolve(key, inlineDefault, values, defaults);
    return v ? space + wrap[0] + v + wrap[1] : "";
  });
}
const PREDEFINED_VARIABLES = [
  { key: "first_name", group: "visitor", alias: "prenom" },
  { key: "last_name", group: "visitor", alias: "nom" },
  { key: "job_title", group: "visitor", alias: "fonction" },
  { key: "email", group: "visitor", emailOnly: true },
  { key: "company", group: "company", alias: "entreprise" },
  { key: "demo_title", group: "demo", computed: true },
  { key: "step_count", group: "demo", computed: true },
  { key: "today", group: "date", computed: true }
];
PREDEFINED_VARIABLES.map((v) => v.key);
function computedVariables(demo, locale, now = /* @__PURE__ */ new Date()) {
  let today;
  try {
    today = formatDateWith(intlLocale(locale), { day: "numeric", month: "long", year: "numeric" }, now);
  } catch {
    today = now.toISOString().slice(0, 10);
  }
  return { demo_title: demo.title, step_count: String(demo.stepCount), today };
}
const NEUTRAL = {
  "[": "",
  "]": "",
  "(": "",
  ")": "",
  "*": ""
};
Object.fromEntries(Object.entries(NEUTRAL).map(([k, v]) => [v, k]));
function richTextToPlain(src) {
  return src.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1");
}
function slugify(input, max = 60) {
  return input.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max) || "demo";
}
const MASKS = ["blur", "mask", "hide", "remove", "text", "image", "chart"];
const hasHtmlMask = (ops) => !!ops?.some((o) => MASKS.includes(o.op));
function publishedDataset(ds) {
  if (ds.remote) return ds;
  const shown = /* @__PURE__ */ new Set();
  for (const b of ds.bindings) {
    if (b.kind !== "chart") continue;
    shown.add(b.column);
    const label = ds.linkColumn && ds.linkColumn !== b.column ? ds.linkColumn : ds.columns.find((c) => c !== b.column);
    if (label) shown.add(label);
  }
  const first = ds.rowMode !== "link";
  const rows = ds.rows.flatMap(
    (r, i2) => first && i2 === 0 ? [r] : shown.size ? [ds.columns.map((c, j) => shown.has(c) ? r[j] ?? "" : "")] : []
  );
  return { ...ds, remote: true, rows };
}
const DEFAULT_BRAND = themeSchema.parse({}).primary;
function brandOf(theme) {
  const c = theme?.primary;
  return typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c) ? c : DEFAULT_BRAND;
}
function demoLang(locale) {
  const l = (locale || "fr").toLowerCase();
  if (/^[a-z]{2}-[a-z]{2}$/.test(l)) return `${l.slice(0, 2)}-${l.slice(3).toUpperCase()}`;
  return l.startsWith("en") ? "en-GB" : "fr-FR";
}
function stepsFromManifest(m) {
  const defaults = {
    ...computedVariables({ title: m.title, stepCount: m.steps.length }, m.locale),
    ...Object.fromEntries(m.variables.map((v) => [v.key, v.default ?? ""]))
  };
  const txt = (s) => applyVariables(richTextToPlain(s), {}, defaults).trim();
  return m.steps.map((s) => {
    const h = s.hotspots[0];
    const c = s.kind === "image" ? s.options?.crop ?? null : null;
    const a = s.kind === "image" ? s.options?.animation : void 0;
    const fp = s.kind === "image" ? s.options?.fullPage : void 0;
    const transcript = s.voice?.transcript || (s.kind === "video" && s.video ? s.video.captions.map((c2) => c2.text).join(" ") : "");
    return {
      kind: s.kind,
      chapterId: s.chapterId ?? null,
      alt: s.alt?.trim() || void 0,
      transcript: applyVariables(transcript, {}, defaults).trim(),
      video: s.kind === "video" && s.video ? {
        url: s.video.url,
        durationMs: s.video.durationMs,
        cuts: s.video.cuts,
        webcam: s.video.webcam?.show ? { url: s.video.webcam.url, pos: s.video.webcam.pos, size: s.video.webcam.size } : null,
        sound: s.video.hasSound || s.video.hasVoice
      } : null,
      zoom: s.zoom ? { x: s.zoom.x, y: s.zoom.y, scale: s.zoom.scale } : null,
      animation: a?.type === "typing" ? { type: "typing", text: applyVariables(a.text, {}, defaults), field: a.field } : a?.type === "scroll" ? { type: "scroll", direction: a.direction, distance: a.distance, duration: a.duration } : null,
      fullPage: fp?.url && !c ? {
        url: fp.url,
        width: fp.width,
        height: fp.height,
        top: fp.top,
        viewportHeight: fp.viewportHeight
      } : null,
      title: txt(h?.title || s.title || ""),
      text: txt(h?.body || s.body || ""),
      imageUrl: s.kind === "image" && s.image ? s.image.url : null,
      width: Math.round((s.image?.width ?? 1280) * (c?.w ?? 1)),
      height: Math.round((s.image?.height ?? 800) * (c?.h ?? 1)),
      crop: c,
      target: h && !s.options?.anchor ? { x: h.x, y: h.y, w: h.w, h: h.h } : null,
      ...h && s.options?.anchor ? { free: true } : {}
    };
  });
}
function fileName(title, ext) {
  const base = title.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  return `${base || "tutoriel"}${ext === "accessible.html" ? "-" : "."}${ext}`;
}
function asCrop(v) {
  const c = v;
  if (!c || [c.x, c.y, c.w, c.h].some((n) => typeof n !== "number" || !Number.isFinite(n))) return null;
  const x2 = Math.min(1, Math.max(0, c.x));
  const y = Math.min(1, Math.max(0, c.y));
  const w = Math.min(1 - x2, c.w);
  const h = Math.min(1 - y, c.h);
  if (w < 0.02 || h < 0.02) return null;
  if (x2 === 0 && y === 0 && w >= 0.9999 && h >= 0.9999) return null;
  return { x: x2, y, w, h };
}
function cropImageStyle(crop) {
  if (!crop) return {};
  return {
    position: "absolute",
    left: `${-crop.x / crop.w * 100}%`,
    top: `${-crop.y / crop.h * 100}%`,
    width: `${100 / crop.w}%`,
    height: `${100 / crop.h}%`,
    maxWidth: "none"
  };
}
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function altText(step, n, s) {
  if (step.alt?.trim()) return step.alt.trim();
  const title = step.title || s.stepHeading(n, "").replace(/\s*·\s*$/, "");
  if (step.kind === "video") return s.altVideo(title);
  return [s.altCapture(title), step.target ? s.altTarget : ""].filter(Boolean).join(" ");
}
const CSS = `
:root{color-scheme:light;--ink:#12161B;--muted:#4A5562;--rule:#D5DCE4;--bg:#FFFFFF;--accent:#8C1048}
*{box-sizing:border-box}
html{font-size:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:1rem/1.6 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.skip{position:absolute;left:-999em;top:0;background:var(--ink);color:#fff;padding:.5em 1em;z-index:1}
.skip:focus{left:1em;top:1em}
main,header,nav,footer{max-width:48rem;margin:0 auto;padding:0 1.25rem}
header{padding-top:2rem}
h1{font-size:2rem;line-height:1.2;margin:0 0 .5rem}
h2{font-size:1.5rem;line-height:1.25;margin:2.5rem 0 1rem;padding-top:1rem;border-top:2px solid var(--rule)}
h3{font-size:1.2rem;line-height:1.3;margin:2rem 0 .75rem}
p{margin:0 0 1rem}
.meta{color:var(--muted)}
nav ol{padding-left:1.5rem}
nav li{margin:.25rem 0}
a{color:var(--accent);text-decoration:underline;text-underline-offset:2px}
a:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
figure{margin:0 0 1rem}
img{display:block;max-width:100%;height:auto;border:1px solid var(--rule);border-radius:6px}
.crop{position:relative;overflow:hidden;max-width:100%;border:1px solid var(--rule);border-radius:6px}
.crop img{border:0;border-radius:0}
.transcript{border:1px solid var(--rule);border-radius:6px;padding:.75rem 1rem;color:var(--ink)}
footer{color:var(--muted);font-size:.875rem;padding-bottom:2rem;margin-top:3rem}
@media print{.skip,nav{display:none}h2{break-before:page}section.step{break-inside:avoid}a{color:inherit}}
`.trim();
const cssName = (k) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
function figure(src, st, alt, cssCrop) {
  const crop = cssCrop ? asCrop(st.crop) : null;
  if (!crop || !(st.width > 0) || !(st.height > 0)) return `<img src="${src}" alt="${alt}">`;
  const style = Object.entries(cropImageStyle(crop)).map(([k, v]) => `${cssName(k)}:${v}`).join(";");
  return `<div class="crop" style="aspect-ratio:${st.width}/${st.height};width:${st.width}px"><img src="${src}" alt="${alt}" style="${style}"></div>`;
}
function renderAccessibleHtml(d, images, o, s) {
  const lang = d.lang || "fr-FR";
  const chapters = d.chapters ?? [];
  const known = new Set(chapters.map((c) => c.id));
  const steps = d.steps.map((st, i2) => ({ st, n: i2 + 1, id: `etape-${i2 + 1}` }));
  const groups = [];
  for (const x2 of steps) {
    const cid = x2.st.chapterId && known.has(x2.st.chapterId) ? x2.st.chapterId : null;
    const title = cid ? chapters.find((c) => c.id === cid).title : chapters.length ? s.noChapter : s.allSteps;
    const last = groups[groups.length - 1];
    if (last && last.title === title) last.items.push(x2);
    else groups.push({ title, items: [x2] });
  }
  const toc = steps.map((x2) => `<li><a href="#${x2.id}">${esc(s.stepHeading(x2.n, x2.st.title))}</a></li>`).join("");
  const stepHtml = (x2) => {
    const img = o.images ? images.get(x2.n - 1) : null;
    const parts = [`<section class="step" aria-labelledby="${x2.id}">`];
    parts.push(`<h3 id="${x2.id}">${esc(s.stepHeading(x2.n, x2.st.title))}</h3>`);
    if (img) parts.push(`<figure>${figure(img, x2.st, esc(altText(x2.st, x2.n, s)), o.cssCrop)}</figure>`);
    if ((o.text || !img) && x2.st.text) parts.push(`<p>${esc(x2.st.text)}</p>`);
    if (x2.st.transcript)
      parts.push(
        `<div class="transcript"><p><strong>${esc(s.transcript)}</strong></p><p>${esc(x2.st.transcript)}</p></div>`
      );
    parts.push("</section>");
    return parts.join("");
  };
  const body = groups.map((g) => `<h2>${esc(g.title)}</h2>` + g.items.map(stepHtml).join("")).join("");
  const quiz = d.questions && d.questions.length ? `<h2>${esc(s.quiz)}</h2><ol>${d.questions.map((q) => `<li>${esc(q)}</li>`).join("")}</ol>` : "";
  return [
    "<!doctype html>",
    `<html lang="${esc(lang)}">`,
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(d.title)}</title>`,
    `<style>${CSS}</style></head>`,
    "<body>",
    `<a class="skip" href="#contenu">${esc(s.skip)}</a>`,
    `<header><h1>${esc(d.title)}</h1>${d.workspace ? `<p class="meta">${esc(d.workspace)}</p>` : ""}</header>`,
    `<nav aria-labelledby="sommaire"><h2 id="sommaire">${esc(s.toc)}</h2><ol>${toc}</ol></nav>`,
    `<main id="contenu" tabindex="-1">${body}${quiz}</main>`,
    `<footer><p>${esc(s.generated)}</p></footer>`,
    "</body></html>"
  ].join("\n");
}
const xml = (s) => s.replace(
  /[<>&"']/g,
  (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]
);
const scormFileName = (title, version2) => `${slugify(title, 60)}-scorm${version2 === "1.2" ? "12" : "2004"}.zip`;
function imsManifest(version2, args) {
  const title = xml(args.title || "Module");
  const files = args.files.map((f) => `      <file href="${xml(f)}"/>`).join("\n");
  if (version2 === "1.2")
    return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="tutoclick-${xml(args.id)}" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="org">
    <organization identifier="org">
      <title>${title}</title>
      <item identifier="item" identifierref="res" isvisible="true">
        <title>${title}</title>${args.mastery !== null ? `
        <adlcp:masteryscore>${args.mastery}</adlcp:masteryscore>` : ""}
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="res" type="webcontent" adlcp:scormtype="sco" href="index.html">
${files}
    </resource>
  </resources>
</manifest>
`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="tutoclick-${xml(args.id)}" version="1"
  xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"
  xmlns:adlseq="http://www.adlnet.org/xsd/adlseq_v1p3"
  xmlns:adlnav="http://www.adlnet.org/xsd/adlnav_v1p3"
  xmlns:imsss="http://www.imsglobal.org/xsd/imsss"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsglobal.org/xsd/imscp_v1p1 imscp_v1p1.xsd http://www.adlnet.org/xsd/adlcp_v1p3 adlcp_v1p3.xsd http://www.adlnet.org/xsd/adlseq_v1p3 adlseq_v1p3.xsd http://www.adlnet.org/xsd/adlnav_v1p3 adlnav_v1p3.xsd http://www.imsglobal.org/xsd/imsss imsss_v1p0.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>2004 4th Edition</schemaversion>
  </metadata>
  <organizations default="org">
    <organization identifier="org">
      <title>${title}</title>
      <item identifier="item" identifierref="res">
        <title>${title}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="res" type="webcontent" adlcp:scormType="sco" href="index.html">
${files}
    </resource>
  </resources>
</manifest>
`;
}
function indexHtml(title, lang) {
  const t = title.replace(/[<>&"]/g, "");
  return `<!doctype html>
<html lang="${lang === "en" ? "en" : "fr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t}</title>
<link rel="stylesheet" href="tutoclick.css">
</head>
<body>
<div id="root"></div>
<script src="package.js"><\/script>
<script src="tutoclick.js"><\/script>
</body>
</html>
`;
}
function packagedManifest(m) {
  return {
    ...m,
    dataset: m.dataset ? publishedDataset(m.dataset) : m.dataset,
    steps: m.steps?.map(
      (s) => s.html ? {
        ...s,
        html: {
          ...s.html,
          title: "",
          live: hasHtmlMask(s.html.ops) ? null : s.html.live,
          ops: s.html.ops.map((o) => {
            const { before: _avant, ...rest } = o;
            return rest;
          })
        }
      } : s
    )
  };
}
function packageJs(manifest, opts, trackUrl) {
  const cfg = {
    manifest: packagedManifest(manifest),
    scorm: opts.version,
    pass: opts.pass,
    stats: opts.stats ? { trackUrl } : null
  };
  return `window.TUTOCLICK_PACKAGE = ${JSON.stringify(cfg)};
`;
}
var u8 = Uint8Array, u16 = Uint16Array, i32 = Int32Array;
var fleb = new u8([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0,
  /* unused */
  0,
  0,
  /* impossible */
  0
]);
var fdeb = new u8([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13,
  /* unused */
  0,
  0
]);
var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
var freb = function(eb, start) {
  var b = new u16(31);
  for (var i2 = 0; i2 < 31; ++i2) {
    b[i2] = start += 1 << eb[i2 - 1];
  }
  var r = new i32(b[30]);
  for (var i2 = 1; i2 < 30; ++i2) {
    for (var j = b[i2]; j < b[i2 + 1]; ++j) {
      r[j] = j - b[i2] << 5 | i2;
    }
  }
  return { b, r };
};
var _a = freb(fleb, 2), fl = _a.b, revfl = _a.r;
fl[28] = 258, revfl[258] = 28;
var _b = freb(fdeb, 0), revfd = _b.r;
var rev = new u16(32768);
for (var i = 0; i < 32768; ++i) {
  var x = (i & 43690) >> 1 | (i & 21845) << 1;
  x = (x & 52428) >> 2 | (x & 13107) << 2;
  x = (x & 61680) >> 4 | (x & 3855) << 4;
  rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
}
var hMap = (function(cd, mb, r) {
  var s = cd.length;
  var i2 = 0;
  var l = new u16(mb);
  for (; i2 < s; ++i2) {
    if (cd[i2])
      ++l[cd[i2] - 1];
  }
  var le = new u16(mb);
  for (i2 = 1; i2 < mb; ++i2) {
    le[i2] = le[i2 - 1] + l[i2 - 1] << 1;
  }
  var co;
  if (r) {
    co = new u16(1 << mb);
    var rvb = 15 - mb;
    for (i2 = 0; i2 < s; ++i2) {
      if (cd[i2]) {
        var sv = i2 << 4 | cd[i2];
        var r_1 = mb - cd[i2];
        var v = le[cd[i2] - 1]++ << r_1;
        for (var m = v | (1 << r_1) - 1; v <= m; ++v) {
          co[rev[v] >> rvb] = sv;
        }
      }
    }
  } else {
    co = new u16(s);
    for (i2 = 0; i2 < s; ++i2) {
      if (cd[i2]) {
        co[i2] = rev[le[cd[i2] - 1]++] >> 15 - cd[i2];
      }
    }
  }
  return co;
});
var flt = new u8(288);
for (var i = 0; i < 144; ++i)
  flt[i] = 8;
for (var i = 144; i < 256; ++i)
  flt[i] = 9;
for (var i = 256; i < 280; ++i)
  flt[i] = 7;
for (var i = 280; i < 288; ++i)
  flt[i] = 8;
var fdt = new u8(32);
for (var i = 0; i < 32; ++i)
  fdt[i] = 5;
var flm = /* @__PURE__ */ hMap(flt, 9, 0);
var fdm = /* @__PURE__ */ hMap(fdt, 5, 0);
var shft = function(p) {
  return (p + 7) / 8 | 0;
};
var slc = function(v, s, e) {
  if (e == null || e > v.length)
    e = v.length;
  return new u8(v.subarray(s, e));
};
var ec = [
  "unexpected EOF",
  "invalid block type",
  "invalid length/literal",
  "invalid distance",
  "stream finished",
  "no stream handler",
  ,
  // determined by compression function
  "no callback",
  "invalid UTF-8 data",
  "extra field too long",
  "date not in range 1980-2099",
  "filename too long",
  "stream finishing",
  "invalid zip data"
  // determined by unknown compression method
];
var err = function(ind, msg, nt) {
  var e = new Error(msg || ec[ind]);
  e.code = ind;
  if (Error.captureStackTrace)
    Error.captureStackTrace(e, err);
  if (!nt)
    throw e;
  return e;
};
var wbits = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
};
var wbits16 = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
  d[o + 2] |= v >> 16;
};
var hTree = function(d, mb) {
  var t = [];
  for (var i2 = 0; i2 < d.length; ++i2) {
    if (d[i2])
      t.push({ s: i2, f: d[i2] });
  }
  var s = t.length;
  var t2 = t.slice();
  if (!s)
    return { t: et, l: 0 };
  if (s == 1) {
    var v = new u8(t[0].s + 1);
    v[t[0].s] = 1;
    return { t: v, l: 1 };
  }
  t.sort(function(a, b) {
    return a.f - b.f;
  });
  t.push({ s: -1, f: 25001 });
  var l = t[0], r = t[1], i0 = 0, i1 = 1, i22 = 2;
  t[0] = { s: -1, f: l.f + r.f, l, r };
  while (i1 != s - 1) {
    l = t[t[i0].f < t[i22].f ? i0++ : i22++];
    r = t[i0 != i1 && t[i0].f < t[i22].f ? i0++ : i22++];
    t[i1++] = { s: -1, f: l.f + r.f, l, r };
  }
  var maxSym = t2[0].s;
  for (var i2 = 1; i2 < s; ++i2) {
    if (t2[i2].s > maxSym)
      maxSym = t2[i2].s;
  }
  var tr = new u16(maxSym + 1);
  var mbt = ln(t[i1 - 1], tr, 0);
  if (mbt > mb) {
    var i2 = 0, dt = 0;
    var lft = mbt - mb, cst = 1 << lft;
    t2.sort(function(a, b) {
      return tr[b.s] - tr[a.s] || a.f - b.f;
    });
    for (; i2 < s; ++i2) {
      var i2_1 = t2[i2].s;
      if (tr[i2_1] > mb) {
        dt += cst - (1 << mbt - tr[i2_1]);
        tr[i2_1] = mb;
      } else
        break;
    }
    dt >>= lft;
    while (dt > 0) {
      var i2_2 = t2[i2].s;
      if (tr[i2_2] < mb)
        dt -= 1 << mb - tr[i2_2]++ - 1;
      else
        ++i2;
    }
    for (; i2 >= 0 && dt; --i2) {
      var i2_3 = t2[i2].s;
      if (tr[i2_3] == mb) {
        --tr[i2_3];
        ++dt;
      }
    }
    mbt = mb;
  }
  return { t: new u8(tr), l: mbt };
};
var ln = function(n, l, d) {
  return n.s == -1 ? Math.max(ln(n.l, l, d + 1), ln(n.r, l, d + 1)) : l[n.s] = d;
};
var lc = function(c) {
  var s = c.length;
  while (s && !c[--s])
    ;
  var cl = new u16(++s);
  var cli = 0, cln = c[0], cls = 1;
  var w = function(v) {
    cl[cli++] = v;
  };
  for (var i2 = 1; i2 <= s; ++i2) {
    if (c[i2] == cln && i2 != s)
      ++cls;
    else {
      if (!cln && cls > 2) {
        for (; cls > 138; cls -= 138)
          w(32754);
        if (cls > 2) {
          w(cls > 10 ? cls - 11 << 5 | 28690 : cls - 3 << 5 | 12305);
          cls = 0;
        }
      } else if (cls > 3) {
        w(cln), --cls;
        for (; cls > 6; cls -= 6)
          w(8304);
        if (cls > 2)
          w(cls - 3 << 5 | 8208), cls = 0;
      }
      while (cls--)
        w(cln);
      cls = 1;
      cln = c[i2];
    }
  }
  return { c: cl.subarray(0, cli), n: s };
};
var clen = function(cf, cl) {
  var l = 0;
  for (var i2 = 0; i2 < cl.length; ++i2)
    l += cf[i2] * cl[i2];
  return l;
};
var wfblk = function(out, pos, dat) {
  var s = dat.length;
  var o = shft(pos + 2);
  out[o] = s & 255;
  out[o + 1] = s >> 8;
  out[o + 2] = out[o] ^ 255;
  out[o + 3] = out[o + 1] ^ 255;
  for (var i2 = 0; i2 < s; ++i2)
    out[o + i2 + 4] = dat[i2];
  return (o + 4 + s) * 8;
};
var wblk = function(dat, out, final, syms, lf, df, eb, li, bs, bl, p) {
  wbits(out, p++, final);
  ++lf[256];
  var _a2 = hTree(lf, 15), dlt = _a2.t, mlb = _a2.l;
  var _b2 = hTree(df, 15), ddt = _b2.t, mdb = _b2.l;
  var _c = lc(dlt), lclt = _c.c, nlc = _c.n;
  var _d = lc(ddt), lcdt = _d.c, ndc = _d.n;
  var lcfreq = new u16(19);
  for (var i2 = 0; i2 < lclt.length; ++i2)
    ++lcfreq[lclt[i2] & 31];
  for (var i2 = 0; i2 < lcdt.length; ++i2)
    ++lcfreq[lcdt[i2] & 31];
  var _e = hTree(lcfreq, 7), lct = _e.t, mlcb = _e.l;
  var nlcc = 19;
  for (; nlcc > 4 && !lct[clim[nlcc - 1]]; --nlcc)
    ;
  var flen = bl + 5 << 3;
  var ftlen = clen(lf, flt) + clen(df, fdt) + eb;
  var dtlen = clen(lf, dlt) + clen(df, ddt) + eb + 14 + 3 * nlcc + clen(lcfreq, lct) + 2 * lcfreq[16] + 3 * lcfreq[17] + 7 * lcfreq[18];
  if (bs >= 0 && flen <= ftlen && flen <= dtlen)
    return wfblk(out, p, dat.subarray(bs, bs + bl));
  var lm, ll, dm, dl;
  wbits(out, p, 1 + (dtlen < ftlen)), p += 2;
  if (dtlen < ftlen) {
    lm = hMap(dlt, mlb, 0), ll = dlt, dm = hMap(ddt, mdb, 0), dl = ddt;
    var llm = hMap(lct, mlcb, 0);
    wbits(out, p, nlc - 257);
    wbits(out, p + 5, ndc - 1);
    wbits(out, p + 10, nlcc - 4);
    p += 14;
    for (var i2 = 0; i2 < nlcc; ++i2)
      wbits(out, p + 3 * i2, lct[clim[i2]]);
    p += 3 * nlcc;
    var lcts = [lclt, lcdt];
    for (var it = 0; it < 2; ++it) {
      var clct = lcts[it];
      for (var i2 = 0; i2 < clct.length; ++i2) {
        var len = clct[i2] & 31;
        wbits(out, p, llm[len]), p += lct[len];
        if (len > 15)
          wbits(out, p, clct[i2] >> 5 & 127), p += clct[i2] >> 12;
      }
    }
  } else {
    lm = flm, ll = flt, dm = fdm, dl = fdt;
  }
  for (var i2 = 0; i2 < li; ++i2) {
    var sym = syms[i2];
    if (sym > 255) {
      var len = sym >> 18 & 31;
      wbits16(out, p, lm[len + 257]), p += ll[len + 257];
      if (len > 7)
        wbits(out, p, sym >> 23 & 31), p += fleb[len];
      var dst = sym & 31;
      wbits16(out, p, dm[dst]), p += dl[dst];
      if (dst > 3)
        wbits16(out, p, sym >> 5 & 8191), p += fdeb[dst];
    } else {
      wbits16(out, p, lm[sym]), p += ll[sym];
    }
  }
  wbits16(out, p, lm[256]);
  return p + ll[256];
};
var deo = /* @__PURE__ */ new i32([65540, 131080, 131088, 131104, 262176, 1048704, 1048832, 2114560, 2117632]);
var et = /* @__PURE__ */ new u8(0);
var dflt = function(dat, lvl, plvl, pre, post, st) {
  var s = st.z || dat.length;
  var o = new u8(pre + s + 5 * (1 + Math.ceil(s / 7e3)) + post);
  var w = o.subarray(pre, o.length - post);
  var lst = st.l;
  var pos = (st.r || 0) & 7;
  if (lvl) {
    if (pos)
      w[0] = st.r >> 3;
    var opt = deo[lvl - 1];
    var n = opt >> 13, c = opt & 8191;
    var msk_1 = (1 << plvl) - 1;
    var prev = st.p || new u16(32768), head = st.h || new u16(msk_1 + 1);
    var bs1_1 = Math.ceil(plvl / 3), bs2_1 = 2 * bs1_1;
    var hsh = function(i3) {
      return (dat[i3] ^ dat[i3 + 1] << bs1_1 ^ dat[i3 + 2] << bs2_1) & msk_1;
    };
    var syms = new i32(25e3);
    var lf = new u16(288), df = new u16(32);
    var lc_1 = 0, eb = 0, i2 = st.i || 0, li = 0, wi = st.w || 0, bs = 0;
    for (; i2 + 2 < s; ++i2) {
      var hv = hsh(i2);
      var imod = i2 & 32767, pimod = head[hv];
      prev[imod] = pimod;
      head[hv] = imod;
      if (wi <= i2) {
        var rem = s - i2;
        if ((lc_1 > 7e3 || li > 24576) && (rem > 423 || !lst)) {
          pos = wblk(dat, w, 0, syms, lf, df, eb, li, bs, i2 - bs, pos);
          li = lc_1 = eb = 0, bs = i2;
          for (var j = 0; j < 286; ++j)
            lf[j] = 0;
          for (var j = 0; j < 30; ++j)
            df[j] = 0;
        }
        var l = 2, d = 0, ch_1 = c, dif = imod - pimod & 32767;
        if (rem > 2 && hv == hsh(i2 - dif)) {
          var maxn = Math.min(n, rem) - 1;
          var maxd = Math.min(32767, i2);
          var ml = Math.min(258, rem);
          while (dif <= maxd && --ch_1 && imod != pimod) {
            if (dat[i2 + l] == dat[i2 + l - dif]) {
              var nl = 0;
              for (; nl < ml && dat[i2 + nl] == dat[i2 + nl - dif]; ++nl)
                ;
              if (nl > l) {
                l = nl, d = dif;
                if (nl > maxn)
                  break;
                var mmd = Math.min(dif, nl - 2);
                var md = 0;
                for (var j = 0; j < mmd; ++j) {
                  var ti = i2 - dif + j & 32767;
                  var pti = prev[ti];
                  var cd = ti - pti & 32767;
                  if (cd > md)
                    md = cd, pimod = ti;
                }
              }
            }
            imod = pimod, pimod = prev[imod];
            dif += imod - pimod & 32767;
          }
        }
        if (d) {
          syms[li++] = 268435456 | revfl[l] << 18 | revfd[d];
          var lin = revfl[l] & 31, din = revfd[d] & 31;
          eb += fleb[lin] + fdeb[din];
          ++lf[257 + lin];
          ++df[din];
          wi = i2 + l;
          ++lc_1;
        } else {
          syms[li++] = dat[i2];
          ++lf[dat[i2]];
        }
      }
    }
    for (i2 = Math.max(i2, wi); i2 < s; ++i2) {
      syms[li++] = dat[i2];
      ++lf[dat[i2]];
    }
    pos = wblk(dat, w, lst, syms, lf, df, eb, li, bs, i2 - bs, pos);
    if (!lst) {
      st.r = pos & 7 | w[pos / 8 | 0] << 3;
      pos -= 7;
      st.h = head, st.p = prev, st.i = i2, st.w = wi;
    }
  } else {
    for (var i2 = st.w || 0; i2 < s + lst; i2 += 65535) {
      var e = i2 + 65535;
      if (e >= s) {
        w[pos / 8 | 0] = lst;
        e = s;
      }
      pos = wfblk(w, pos + 1, dat.subarray(i2, e));
    }
    st.i = s;
  }
  return slc(o, 0, pre + shft(pos) + post);
};
var crct = /* @__PURE__ */ (function() {
  var t = new Int32Array(256);
  for (var i2 = 0; i2 < 256; ++i2) {
    var c = i2, k = 9;
    while (--k)
      c = (c & 1 && -306674912) ^ c >>> 1;
    t[i2] = c;
  }
  return t;
})();
var crc = function() {
  var c = -1;
  return {
    p: function(d) {
      var cr = c;
      for (var i2 = 0; i2 < d.length; ++i2)
        cr = crct[cr & 255 ^ d[i2]] ^ cr >>> 8;
      c = cr;
    },
    d: function() {
      return ~c;
    }
  };
};
var dopt = function(dat, opt, pre, post, st) {
  if (!st) {
    st = { l: 1 };
    if (opt.dictionary) {
      var dict = opt.dictionary.subarray(-32768);
      var newDat = new u8(dict.length + dat.length);
      newDat.set(dict);
      newDat.set(dat, dict.length);
      dat = newDat;
      st.w = dict.length;
    }
  }
  return dflt(dat, opt.level == null ? 6 : opt.level, opt.mem == null ? st.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(dat.length))) * 1.5) : 20 : 12 + opt.mem, pre, post, st);
};
var mrg = function(a, b) {
  var o = {};
  for (var k in a)
    o[k] = a[k];
  for (var k in b)
    o[k] = b[k];
  return o;
};
var wbytes = function(d, b, v) {
  for (; v; ++b)
    d[b] = v, v >>>= 8;
};
var Deflate = /* @__PURE__ */ (function() {
  function Deflate2(opts, cb) {
    if (typeof opts == "function")
      cb = opts, opts = {};
    this.ondata = cb;
    this.o = opts || {};
    this.s = { l: 0, i: 32768, w: 32768, z: 32768 };
    this.b = new u8(98304);
    if (this.o.dictionary) {
      var dict = this.o.dictionary.subarray(-32768);
      this.b.set(dict, 32768 - dict.length);
      this.s.i = 32768 - dict.length;
    }
  }
  Deflate2.prototype.p = function(c, f) {
    this.ondata(dopt(c, this.o, 0, 0, this.s), f);
  };
  Deflate2.prototype.push = function(chunk, final) {
    if (!this.ondata)
      err(5);
    if (this.s.l)
      err(4);
    var endLen = chunk.length + this.s.z;
    if (endLen > this.b.length) {
      if (endLen > 2 * this.b.length - 32768) {
        var newBuf = new u8(endLen & -32768);
        newBuf.set(this.b.subarray(0, this.s.z));
        this.b = newBuf;
      }
      var split = this.b.length - this.s.z;
      this.b.set(chunk.subarray(0, split), this.s.z);
      this.s.z = this.b.length;
      this.p(this.b, false);
      this.b.set(this.b.subarray(-32768));
      this.b.set(chunk.subarray(split), 32768);
      this.s.z = chunk.length - split + 32768;
      this.s.i = 32766, this.s.w = 32768;
    } else {
      this.b.set(chunk, this.s.z);
      this.s.z += chunk.length;
    }
    this.s.l = final & 1;
    if (this.s.z > this.s.w + 8191 || final) {
      this.p(this.b, final || false);
      this.s.w = this.s.i, this.s.i -= 2;
    }
    if (final) {
      this.s = this.o = {};
      this.b = et;
    }
  };
  Deflate2.prototype.flush = function(sync) {
    if (!this.ondata)
      err(5);
    if (this.s.l)
      err(4);
    this.p(this.b, false);
    this.s.w = this.s.i, this.s.i -= 2;
    if (sync) {
      var c = new u8(6);
      c[0] = this.s.r >> 3;
      var ep = wfblk(c, this.s.r, et);
      this.s.r = 0;
      this.ondata(c.subarray(0, ep >> 3), false);
    }
  };
  return Deflate2;
})();
var te = typeof TextEncoder != "undefined" && /* @__PURE__ */ new TextEncoder();
var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
var tds = 0;
try {
  td.decode(et, { stream: true });
  tds = 1;
} catch (e) {
}
function strToU8(str, latin1) {
  if (latin1) {
    var ar_1 = new u8(str.length);
    for (var i2 = 0; i2 < str.length; ++i2)
      ar_1[i2] = str.charCodeAt(i2);
    return ar_1;
  }
  if (te)
    return te.encode(str);
  var l = str.length;
  var ar = new u8(str.length + (str.length >> 1));
  var ai = 0;
  var w = function(v) {
    ar[ai++] = v;
  };
  for (var i2 = 0; i2 < l; ++i2) {
    if (ai + 5 > ar.length) {
      var n = new u8(ai + 8 + (l - i2 << 1));
      n.set(ar);
      ar = n;
    }
    var c = str.charCodeAt(i2);
    if (c < 128 || latin1)
      w(c);
    else if (c < 2048)
      w(192 | c >> 6), w(128 | c & 63);
    else if (c > 55295 && c < 57344)
      c = 65536 + (c & 1023 << 10) | str.charCodeAt(++i2) & 1023, w(240 | c >> 18), w(128 | c >> 12 & 63), w(128 | c >> 6 & 63), w(128 | c & 63);
    else
      w(224 | c >> 12), w(128 | c >> 6 & 63), w(128 | c & 63);
  }
  return slc(ar, 0, ai);
}
var dbf = function(l) {
  return l == 1 ? 3 : l < 6 ? 2 : l == 9 ? 1 : 0;
};
var exfl = function(ex) {
  var le = 0;
  if (ex) {
    for (var k in ex) {
      var l = ex[k].length;
      if (l > 65535)
        err(9);
      le += l + 4;
    }
  }
  return le;
};
var wzh = function(d, b, f, fn, u, c, ce, co) {
  var fl2 = fn.length, ex = f.extra, col = co && co.length;
  var exl = exfl(ex);
  wbytes(d, b, ce != null ? 33639248 : 67324752), b += 4;
  if (ce != null)
    d[b++] = 20, d[b++] = f.os;
  d[b] = 20, b += 2;
  d[b++] = f.flag << 1 | (c < 0 && 8), d[b++] = u && 8;
  d[b++] = f.compression & 255, d[b++] = f.compression >> 8;
  var dt = new Date(f.mtime == null ? Date.now() : f.mtime), y = dt.getFullYear() - 1980;
  if (y < 0 || y > 119)
    err(10);
  wbytes(d, b, y << 25 | dt.getMonth() + 1 << 21 | dt.getDate() << 16 | dt.getHours() << 11 | dt.getMinutes() << 5 | dt.getSeconds() >> 1), b += 4;
  if (c != -1) {
    wbytes(d, b, f.crc);
    wbytes(d, b + 4, c < 0 ? -c - 2 : c);
    wbytes(d, b + 8, f.size);
  }
  wbytes(d, b + 12, fl2);
  wbytes(d, b + 14, exl), b += 16;
  if (ce != null) {
    wbytes(d, b, col);
    wbytes(d, b + 6, f.attrs);
    wbytes(d, b + 10, ce), b += 14;
  }
  d.set(fn, b);
  b += fl2;
  if (exl) {
    for (var k in ex) {
      var exf = ex[k], l = exf.length;
      wbytes(d, b, +k);
      wbytes(d, b + 2, l);
      d.set(exf, b + 4), b += 4 + l;
    }
  }
  if (col)
    d.set(co, b), b += col;
  return b;
};
var wzf = function(o, b, c, d, e) {
  wbytes(o, b, 101010256);
  wbytes(o, b + 8, c);
  wbytes(o, b + 10, c);
  wbytes(o, b + 12, d);
  wbytes(o, b + 16, e);
};
var ZipPassThrough = /* @__PURE__ */ (function() {
  function ZipPassThrough2(filename) {
    this.filename = filename;
    this.c = crc();
    this.size = 0;
    this.compression = 0;
  }
  ZipPassThrough2.prototype.process = function(chunk, final) {
    this.ondata(null, chunk, final);
  };
  ZipPassThrough2.prototype.push = function(chunk, final) {
    if (!this.ondata)
      err(5);
    this.c.p(chunk);
    this.size += chunk.length;
    if (final)
      this.crc = this.c.d();
    this.process(chunk, final || false);
  };
  return ZipPassThrough2;
})();
var ZipDeflate = /* @__PURE__ */ (function() {
  function ZipDeflate2(filename, opts) {
    var _this = this;
    if (!opts)
      opts = {};
    ZipPassThrough.call(this, filename);
    this.d = new Deflate(opts, function(dat, final) {
      _this.ondata(null, dat, final);
    });
    this.compression = 8;
    this.flag = dbf(opts.level);
  }
  ZipDeflate2.prototype.process = function(chunk, final) {
    try {
      this.d.push(chunk, final);
    } catch (e) {
      this.ondata(e, null, final);
    }
  };
  ZipDeflate2.prototype.push = function(chunk, final) {
    ZipPassThrough.prototype.push.call(this, chunk, final);
  };
  return ZipDeflate2;
})();
var Zip = /* @__PURE__ */ (function() {
  function Zip2(cb) {
    this.ondata = cb;
    this.u = [];
    this.d = 1;
  }
  Zip2.prototype.add = function(file) {
    var _this = this;
    if (!this.ondata)
      err(5);
    if (this.d & 2)
      this.ondata(err(4 + (this.d & 1) * 8, 0, 1), null, false);
    else {
      var f = strToU8(file.filename), fl_1 = f.length;
      var com = file.comment, o = com && strToU8(com);
      var u = fl_1 != file.filename.length || o && com.length != o.length;
      var hl_1 = fl_1 + exfl(file.extra) + 30;
      if (fl_1 > 65535)
        this.ondata(err(11, 0, 1), null, false);
      var header = new u8(hl_1);
      wzh(header, 0, file, f, u, -1);
      var chks_1 = [header];
      var pAll_1 = function() {
        for (var _i = 0, chks_2 = chks_1; _i < chks_2.length; _i++) {
          var chk = chks_2[_i];
          _this.ondata(null, chk, false);
        }
        chks_1 = [];
      };
      var tr_1 = this.d;
      this.d = 0;
      var ind_1 = this.u.length;
      var uf_1 = mrg(file, {
        f,
        u,
        o,
        t: function() {
          if (file.terminate)
            file.terminate();
        },
        r: function() {
          pAll_1();
          if (tr_1) {
            var nxt = _this.u[ind_1 + 1];
            if (nxt)
              nxt.r();
            else
              _this.d = 1;
          }
          tr_1 = 1;
        }
      });
      var cl_1 = 0;
      file.ondata = function(err2, dat, final) {
        if (err2) {
          _this.ondata(err2, dat, final);
          _this.terminate();
        } else {
          cl_1 += dat.length;
          chks_1.push(dat);
          if (final) {
            var dd = new u8(16);
            wbytes(dd, 0, 134695760);
            wbytes(dd, 4, file.crc);
            wbytes(dd, 8, cl_1);
            wbytes(dd, 12, file.size);
            chks_1.push(dd);
            uf_1.c = cl_1, uf_1.b = hl_1 + cl_1 + 16, uf_1.crc = file.crc, uf_1.size = file.size;
            if (tr_1)
              uf_1.r();
            tr_1 = 1;
          } else if (tr_1)
            pAll_1();
        }
      };
      this.u.push(uf_1);
    }
  };
  Zip2.prototype.end = function() {
    var _this = this;
    if (this.d & 2) {
      this.ondata(err(4 + (this.d & 1) * 8, 0, 1), null, true);
      return;
    }
    if (this.d)
      this.e();
    else
      this.u.push({
        r: function() {
          if (!(_this.d & 1))
            return;
          _this.u.splice(-1, 1);
          _this.e();
        },
        t: function() {
        }
      });
    this.d = 3;
  };
  Zip2.prototype.e = function() {
    var bt = 0, l = 0, tl = 0;
    for (var _i = 0, _a2 = this.u; _i < _a2.length; _i++) {
      var f = _a2[_i];
      tl += 46 + f.f.length + exfl(f.extra) + (f.o ? f.o.length : 0);
    }
    var out = new u8(tl + 22);
    for (var _b2 = 0, _c = this.u; _b2 < _c.length; _b2++) {
      var f = _c[_b2];
      wzh(out, bt, f, f.f, f.u, -f.c - 2, l, f.o);
      bt += 46 + f.f.length + exfl(f.extra) + (f.o ? f.o.length : 0), l += f.b;
    }
    wzf(out, bt, this.u.length, tl, l);
    this.ondata(null, out, true);
    this.d = 2;
  };
  Zip2.prototype.terminate = function() {
    for (var _i = 0, _a2 = this.u; _i < _a2.length; _i++) {
      var f = _a2[_i];
      f.t();
    }
    this.d = 2;
  };
  return Zip2;
})();
export {
  Zip,
  ZipDeflate,
  ZipPassThrough,
  brandOf,
  demoLang,
  fileName,
  imsManifest,
  indexHtml,
  packageJs,
  parseManifest,
  renderAccessibleHtml,
  scormFileName,
  stepsFromManifest,
  strToU8
};
