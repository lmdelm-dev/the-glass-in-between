"use strict";
(() => {
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // node_modules/engine.io-parser/build/esm/commons.js
  var PACKET_TYPES = /* @__PURE__ */ Object.create(null);
  PACKET_TYPES["open"] = "0";
  PACKET_TYPES["close"] = "1";
  PACKET_TYPES["ping"] = "2";
  PACKET_TYPES["pong"] = "3";
  PACKET_TYPES["message"] = "4";
  PACKET_TYPES["upgrade"] = "5";
  PACKET_TYPES["noop"] = "6";
  var PACKET_TYPES_REVERSE = /* @__PURE__ */ Object.create(null);
  Object.keys(PACKET_TYPES).forEach((key) => {
    PACKET_TYPES_REVERSE[PACKET_TYPES[key]] = key;
  });
  var ERROR_PACKET = { type: "error", data: "parser error" };

  // node_modules/engine.io-parser/build/esm/encodePacket.browser.js
  var withNativeBlob = typeof Blob === "function" || typeof Blob !== "undefined" && Object.prototype.toString.call(Blob) === "[object BlobConstructor]";
  var withNativeArrayBuffer = typeof ArrayBuffer === "function";
  var isView = (obj) => {
    return typeof ArrayBuffer.isView === "function" ? ArrayBuffer.isView(obj) : obj && obj.buffer instanceof ArrayBuffer;
  };
  var encodePacket = ({ type, data }, supportsBinary, callback) => {
    if (withNativeBlob && data instanceof Blob) {
      if (supportsBinary) {
        return callback(data);
      } else {
        return encodeBlobAsBase64(data, callback);
      }
    } else if (withNativeArrayBuffer && (data instanceof ArrayBuffer || isView(data))) {
      if (supportsBinary) {
        return callback(data);
      } else {
        return encodeBlobAsBase64(new Blob([data]), callback);
      }
    }
    return callback(PACKET_TYPES[type] + (data || ""));
  };
  var encodeBlobAsBase64 = (data, callback) => {
    const fileReader = new FileReader();
    fileReader.onload = function() {
      const content = fileReader.result.split(",")[1];
      callback("b" + (content || ""));
    };
    return fileReader.readAsDataURL(data);
  };
  function toArray(data) {
    if (data instanceof Uint8Array) {
      return data;
    } else if (data instanceof ArrayBuffer) {
      return new Uint8Array(data);
    } else {
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
  }
  var TEXT_ENCODER;
  function encodePacketToBinary(packet, callback) {
    if (withNativeBlob && packet.data instanceof Blob) {
      return packet.data.arrayBuffer().then(toArray).then(callback);
    } else if (withNativeArrayBuffer && (packet.data instanceof ArrayBuffer || isView(packet.data))) {
      return callback(toArray(packet.data));
    }
    encodePacket(packet, false, (encoded) => {
      if (!TEXT_ENCODER) {
        TEXT_ENCODER = new TextEncoder();
      }
      callback(TEXT_ENCODER.encode(encoded));
    });
  }

  // node_modules/engine.io-parser/build/esm/contrib/base64-arraybuffer.js
  var chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  var lookup = typeof Uint8Array === "undefined" ? [] : new Uint8Array(256);
  for (let i = 0; i < chars.length; i++) {
    lookup[chars.charCodeAt(i)] = i;
  }
  var decode = (base64) => {
    let bufferLength = base64.length * 0.75, len = base64.length, i, p = 0, encoded1, encoded2, encoded3, encoded4;
    if (base64[base64.length - 1] === "=") {
      bufferLength--;
      if (base64[base64.length - 2] === "=") {
        bufferLength--;
      }
    }
    const arraybuffer = new ArrayBuffer(bufferLength), bytes = new Uint8Array(arraybuffer);
    for (i = 0; i < len; i += 4) {
      encoded1 = lookup[base64.charCodeAt(i)];
      encoded2 = lookup[base64.charCodeAt(i + 1)];
      encoded3 = lookup[base64.charCodeAt(i + 2)];
      encoded4 = lookup[base64.charCodeAt(i + 3)];
      bytes[p++] = encoded1 << 2 | encoded2 >> 4;
      bytes[p++] = (encoded2 & 15) << 4 | encoded3 >> 2;
      bytes[p++] = (encoded3 & 3) << 6 | encoded4 & 63;
    }
    return arraybuffer;
  };

  // node_modules/engine.io-parser/build/esm/decodePacket.browser.js
  var withNativeArrayBuffer2 = typeof ArrayBuffer === "function";
  var decodePacket = (encodedPacket, binaryType) => {
    if (typeof encodedPacket !== "string") {
      return {
        type: "message",
        data: mapBinary(encodedPacket, binaryType)
      };
    }
    const type = encodedPacket.charAt(0);
    if (type === "b") {
      return {
        type: "message",
        data: decodeBase64Packet(encodedPacket.substring(1), binaryType)
      };
    }
    const packetType = PACKET_TYPES_REVERSE[type];
    if (!packetType) {
      return ERROR_PACKET;
    }
    return encodedPacket.length > 1 ? {
      type: PACKET_TYPES_REVERSE[type],
      data: encodedPacket.substring(1)
    } : {
      type: PACKET_TYPES_REVERSE[type]
    };
  };
  var decodeBase64Packet = (data, binaryType) => {
    if (withNativeArrayBuffer2) {
      const decoded = decode(data);
      return mapBinary(decoded, binaryType);
    } else {
      return { base64: true, data };
    }
  };
  var mapBinary = (data, binaryType) => {
    switch (binaryType) {
      case "blob":
        if (data instanceof Blob) {
          return data;
        } else {
          return new Blob([data]);
        }
      case "arraybuffer":
      default:
        if (data instanceof ArrayBuffer) {
          return data;
        } else {
          return data.buffer;
        }
    }
  };

  // node_modules/engine.io-parser/build/esm/index.js
  var SEPARATOR = String.fromCharCode(30);
  var encodePayload = (packets, callback) => {
    const length = packets.length;
    const encodedPackets = new Array(length);
    let count = 0;
    packets.forEach((packet, i) => {
      encodePacket(packet, false, (encodedPacket) => {
        encodedPackets[i] = encodedPacket;
        if (++count === length) {
          callback(encodedPackets.join(SEPARATOR));
        }
      });
    });
  };
  var decodePayload = (encodedPayload, binaryType) => {
    const encodedPackets = encodedPayload.split(SEPARATOR);
    const packets = [];
    for (let i = 0; i < encodedPackets.length; i++) {
      const decodedPacket = decodePacket(encodedPackets[i], binaryType);
      packets.push(decodedPacket);
      if (decodedPacket.type === "error") {
        break;
      }
    }
    return packets;
  };
  function createPacketEncoderStream() {
    return new TransformStream({
      transform(packet, controller) {
        encodePacketToBinary(packet, (encodedPacket) => {
          const payloadLength = encodedPacket.length;
          let header;
          if (payloadLength < 126) {
            header = new Uint8Array(1);
            new DataView(header.buffer).setUint8(0, payloadLength);
          } else if (payloadLength < 65536) {
            header = new Uint8Array(3);
            const view = new DataView(header.buffer);
            view.setUint8(0, 126);
            view.setUint16(1, payloadLength);
          } else {
            header = new Uint8Array(9);
            const view = new DataView(header.buffer);
            view.setUint8(0, 127);
            view.setBigUint64(1, BigInt(payloadLength));
          }
          if (packet.data && typeof packet.data !== "string") {
            header[0] |= 128;
          }
          controller.enqueue(header);
          controller.enqueue(encodedPacket);
        });
      }
    });
  }
  var TEXT_DECODER;
  function totalLength(chunks) {
    return chunks.reduce((acc, chunk) => acc + chunk.length, 0);
  }
  function concatChunks(chunks, size) {
    if (chunks[0].length === size) {
      return chunks.shift();
    }
    const buffer = new Uint8Array(size);
    let j = 0;
    for (let i = 0; i < size; i++) {
      buffer[i] = chunks[0][j++];
      if (j === chunks[0].length) {
        chunks.shift();
        j = 0;
      }
    }
    if (chunks.length && j < chunks[0].length) {
      chunks[0] = chunks[0].slice(j);
    }
    return buffer;
  }
  function createPacketDecoderStream(maxPayload, binaryType) {
    if (!TEXT_DECODER) {
      TEXT_DECODER = new TextDecoder();
    }
    const chunks = [];
    let state2 = 0;
    let expectedLength = -1;
    let isBinary2 = false;
    return new TransformStream({
      transform(chunk, controller) {
        chunks.push(chunk);
        while (true) {
          if (state2 === 0) {
            if (totalLength(chunks) < 1) {
              break;
            }
            const header = concatChunks(chunks, 1);
            isBinary2 = (header[0] & 128) === 128;
            expectedLength = header[0] & 127;
            if (expectedLength < 126) {
              state2 = 3;
            } else if (expectedLength === 126) {
              state2 = 1;
            } else {
              state2 = 2;
            }
          } else if (state2 === 1) {
            if (totalLength(chunks) < 2) {
              break;
            }
            const headerArray = concatChunks(chunks, 2);
            expectedLength = new DataView(headerArray.buffer, headerArray.byteOffset, headerArray.length).getUint16(0);
            state2 = 3;
          } else if (state2 === 2) {
            if (totalLength(chunks) < 8) {
              break;
            }
            const headerArray = concatChunks(chunks, 8);
            const view = new DataView(headerArray.buffer, headerArray.byteOffset, headerArray.length);
            const n = view.getUint32(0);
            if (n > Math.pow(2, 53 - 32) - 1) {
              controller.enqueue(ERROR_PACKET);
              break;
            }
            expectedLength = n * Math.pow(2, 32) + view.getUint32(4);
            state2 = 3;
          } else {
            if (totalLength(chunks) < expectedLength) {
              break;
            }
            const data = concatChunks(chunks, expectedLength);
            controller.enqueue(decodePacket(isBinary2 ? data : TEXT_DECODER.decode(data), binaryType));
            state2 = 0;
          }
          if (expectedLength === 0 || expectedLength > maxPayload) {
            controller.enqueue(ERROR_PACKET);
            break;
          }
        }
      }
    });
  }
  var protocol = 4;

  // node_modules/@socket.io/component-emitter/lib/esm/index.js
  function Emitter(obj) {
    if (obj) return mixin(obj);
  }
  function mixin(obj) {
    for (var key in Emitter.prototype) {
      obj[key] = Emitter.prototype[key];
    }
    return obj;
  }
  Emitter.prototype.on = Emitter.prototype.addEventListener = function(event, fn) {
    this._callbacks = this._callbacks || {};
    (this._callbacks["$" + event] = this._callbacks["$" + event] || []).push(fn);
    return this;
  };
  Emitter.prototype.once = function(event, fn) {
    function on2() {
      this.off(event, on2);
      fn.apply(this, arguments);
    }
    on2.fn = fn;
    this.on(event, on2);
    return this;
  };
  Emitter.prototype.off = Emitter.prototype.removeListener = Emitter.prototype.removeAllListeners = Emitter.prototype.removeEventListener = function(event, fn) {
    this._callbacks = this._callbacks || {};
    if (0 == arguments.length) {
      this._callbacks = {};
      return this;
    }
    var callbacks = this._callbacks["$" + event];
    if (!callbacks) return this;
    if (1 == arguments.length) {
      delete this._callbacks["$" + event];
      return this;
    }
    var cb;
    for (var i = 0; i < callbacks.length; i++) {
      cb = callbacks[i];
      if (cb === fn || cb.fn === fn) {
        callbacks.splice(i, 1);
        break;
      }
    }
    if (callbacks.length === 0) {
      delete this._callbacks["$" + event];
    }
    return this;
  };
  Emitter.prototype.emit = function(event) {
    this._callbacks = this._callbacks || {};
    var args = new Array(arguments.length - 1), callbacks = this._callbacks["$" + event];
    for (var i = 1; i < arguments.length; i++) {
      args[i - 1] = arguments[i];
    }
    if (callbacks) {
      callbacks = callbacks.slice(0);
      for (var i = 0, len = callbacks.length; i < len; ++i) {
        callbacks[i].apply(this, args);
      }
    }
    return this;
  };
  Emitter.prototype.emitReserved = Emitter.prototype.emit;
  Emitter.prototype.listeners = function(event) {
    this._callbacks = this._callbacks || {};
    return this._callbacks["$" + event] || [];
  };
  Emitter.prototype.hasListeners = function(event) {
    return !!this.listeners(event).length;
  };

  // node_modules/engine.io-client/build/esm/globals.js
  var nextTick = (() => {
    const isPromiseAvailable = typeof Promise === "function" && typeof Promise.resolve === "function";
    if (isPromiseAvailable) {
      return (cb) => Promise.resolve().then(cb);
    } else {
      return (cb, setTimeoutFn) => setTimeoutFn(cb, 0);
    }
  })();
  var globalThisShim = (() => {
    if (typeof self !== "undefined") {
      return self;
    } else if (typeof window !== "undefined") {
      return window;
    } else {
      return Function("return this")();
    }
  })();
  var defaultBinaryType = "arraybuffer";
  function createCookieJar() {
  }

  // node_modules/engine.io-client/build/esm/util.js
  function pick(obj, ...attr) {
    return attr.reduce((acc, k) => {
      if (obj.hasOwnProperty(k)) {
        acc[k] = obj[k];
      }
      return acc;
    }, {});
  }
  var NATIVE_SET_TIMEOUT = globalThisShim.setTimeout;
  var NATIVE_CLEAR_TIMEOUT = globalThisShim.clearTimeout;
  function installTimerFunctions(obj, opts) {
    if (opts.useNativeTimers) {
      obj.setTimeoutFn = NATIVE_SET_TIMEOUT.bind(globalThisShim);
      obj.clearTimeoutFn = NATIVE_CLEAR_TIMEOUT.bind(globalThisShim);
    } else {
      obj.setTimeoutFn = globalThisShim.setTimeout.bind(globalThisShim);
      obj.clearTimeoutFn = globalThisShim.clearTimeout.bind(globalThisShim);
    }
  }
  function byteLength(obj) {
    var _a;
    if (typeof obj === "string") {
      return utf8Length(obj);
    }
    return Math.ceil(((_a = obj.byteLength) !== null && _a !== void 0 ? _a : obj.size) / 3) * 4;
  }
  function utf8Length(str) {
    let c = 0, length = 0;
    for (let i = 0, l = str.length; i < l; i++) {
      c = str.charCodeAt(i);
      if (c < 128) {
        length += 1;
      } else if (c < 2048) {
        length += 2;
      } else if (c < 55296 || c >= 57344) {
        length += 3;
      } else {
        i++;
        length += 4;
      }
    }
    return length;
  }
  function randomString() {
    return Date.now().toString(36).substring(3) + Math.random().toString(36).substring(2, 5);
  }

  // node_modules/engine.io-client/build/esm/contrib/parseqs.js
  function encode(obj) {
    let str = "";
    for (let i in obj) {
      if (obj.hasOwnProperty(i)) {
        if (str.length)
          str += "&";
        str += encodeURIComponent(i) + "=" + encodeURIComponent(obj[i]);
      }
    }
    return str;
  }
  function decode2(qs) {
    let qry = {};
    let pairs = qs.split("&");
    for (let i = 0, l = pairs.length; i < l; i++) {
      let pair = pairs[i].split("=");
      qry[decodeURIComponent(pair[0])] = decodeURIComponent(pair.slice(1).join("="));
    }
    return qry;
  }

  // node_modules/engine.io-client/build/esm/transport.js
  var TransportError = class extends Error {
    constructor(reason, description, context) {
      super(reason);
      this.description = description;
      this.context = context;
      this.type = "TransportError";
    }
  };
  var Transport = class extends Emitter {
    /**
     * Transport abstract constructor.
     *
     * @param {Object} opts - options
     * @protected
     */
    constructor(opts) {
      super();
      this.writable = false;
      installTimerFunctions(this, opts);
      this.opts = opts;
      this.query = opts.query;
      this.socket = opts.socket;
      this.supportsBinary = !opts.forceBase64;
    }
    /**
     * Emits an error.
     *
     * @param {String} reason
     * @param description
     * @param context - the error context
     * @return {Transport} for chaining
     * @protected
     */
    onError(reason, description, context) {
      super.emitReserved("error", new TransportError(reason, description, context));
      return this;
    }
    /**
     * Opens the transport.
     */
    open() {
      this.readyState = "opening";
      this.doOpen();
      return this;
    }
    /**
     * Closes the transport.
     */
    close() {
      if (this.readyState === "opening" || this.readyState === "open") {
        this.doClose();
        this.onClose();
      }
      return this;
    }
    /**
     * Sends multiple packets.
     *
     * @param {Array} packets
     */
    send(packets) {
      if (this.readyState === "open") {
        this.write(packets);
      } else {
      }
    }
    /**
     * Called upon open
     *
     * @protected
     */
    onOpen() {
      this.readyState = "open";
      this.writable = true;
      super.emitReserved("open");
    }
    /**
     * Called with data.
     *
     * @param {String} data
     * @protected
     */
    onData(data) {
      const packet = decodePacket(data, this.socket.binaryType);
      this.onPacket(packet);
    }
    /**
     * Called with a decoded packet.
     *
     * @protected
     */
    onPacket(packet) {
      super.emitReserved("packet", packet);
    }
    /**
     * Called upon close.
     *
     * @protected
     */
    onClose(details) {
      this.readyState = "closed";
      super.emitReserved("close", details);
    }
    /**
     * Pauses the transport, in order not to lose packets during an upgrade.
     *
     * @param onPause
     */
    pause(onPause) {
    }
    createUri(schema, query = {}) {
      return schema + "://" + this._hostname() + this._port() + this.opts.path + this._query(query);
    }
    _hostname() {
      const hostname = this.opts.hostname;
      return hostname.indexOf(":") === -1 ? hostname : "[" + hostname + "]";
    }
    _port() {
      if (this.opts.port && (this.opts.secure && Number(this.opts.port) !== 443 || !this.opts.secure && Number(this.opts.port) !== 80)) {
        return ":" + this.opts.port;
      } else {
        return "";
      }
    }
    _query(query) {
      const encodedQuery = encode(query);
      return encodedQuery.length ? "?" + encodedQuery : "";
    }
  };

  // node_modules/engine.io-client/build/esm/transports/polling.js
  var Polling = class extends Transport {
    constructor() {
      super(...arguments);
      this._polling = false;
    }
    get name() {
      return "polling";
    }
    /**
     * Opens the socket (triggers polling). We write a PING message to determine
     * when the transport is open.
     *
     * @protected
     */
    doOpen() {
      this._poll();
    }
    /**
     * Pauses polling.
     *
     * @param {Function} onPause - callback upon buffers are flushed and transport is paused
     * @package
     */
    pause(onPause) {
      this.readyState = "pausing";
      const pause = () => {
        this.readyState = "paused";
        onPause();
      };
      if (this._polling || !this.writable) {
        let total = 0;
        if (this._polling) {
          total++;
          this.once("pollComplete", function() {
            --total || pause();
          });
        }
        if (!this.writable) {
          total++;
          this.once("drain", function() {
            --total || pause();
          });
        }
      } else {
        pause();
      }
    }
    /**
     * Starts polling cycle.
     *
     * @private
     */
    _poll() {
      this._polling = true;
      this.doPoll();
      this.emitReserved("poll");
    }
    /**
     * Overloads onData to detect payloads.
     *
     * @protected
     */
    onData(data) {
      const callback = (packet) => {
        if ("opening" === this.readyState && packet.type === "open") {
          this.onOpen();
        }
        if ("close" === packet.type) {
          this.onClose({ description: "transport closed by the server" });
          return false;
        }
        this.onPacket(packet);
      };
      decodePayload(data, this.socket.binaryType).forEach(callback);
      if ("closed" !== this.readyState) {
        this._polling = false;
        this.emitReserved("pollComplete");
        if ("open" === this.readyState) {
          this._poll();
        } else {
        }
      }
    }
    /**
     * For polling, send a close packet.
     *
     * @protected
     */
    doClose() {
      if (this.readyState === "open") {
        this.write([{ type: "close" }]);
      }
    }
    /**
     * Writes a packets payload.
     *
     * @param {Array} packets - data packets
     * @protected
     */
    write(packets) {
      this.writable = false;
      encodePayload(packets, (data) => {
        this.doWrite(data, () => {
          this.writable = true;
          this.emitReserved("drain");
        });
      });
    }
    /**
     * Generates uri for connection.
     *
     * @private
     */
    uri() {
      const schema = this.opts.secure ? "https" : "http";
      const query = this.query || {};
      if (false !== this.opts.timestampRequests) {
        query[this.opts.timestampParam] = randomString();
      }
      if (!this.supportsBinary && !query.sid) {
        query.b64 = 1;
      }
      return this.createUri(schema, query);
    }
  };

  // node_modules/engine.io-client/build/esm/contrib/has-cors.js
  var value = false;
  try {
    value = typeof XMLHttpRequest !== "undefined" && "withCredentials" in new XMLHttpRequest();
  } catch (err) {
  }
  var hasCORS = value;

  // node_modules/engine.io-client/build/esm/transports/polling-xhr.js
  function empty() {
  }
  var BaseXHR = class extends Polling {
    /**
     * XHR Polling constructor.
     *
     * @param {Object} opts
     * @package
     */
    constructor(opts) {
      super(opts);
      if (typeof location !== "undefined") {
        const isSSL = "https:" === location.protocol;
        let port = location.port;
        if (!port) {
          port = isSSL ? "443" : "80";
        }
        this.xd = typeof location !== "undefined" && opts.hostname !== location.hostname || port !== opts.port;
      }
    }
    /**
     * Sends data.
     *
     * @param {String} data - data to send.
     * @param {Function} fn - called upon flush.
     * @private
     */
    doWrite(data, fn) {
      const req = this.request({
        method: "POST",
        data
      });
      req.on("success", fn);
      req.on("error", (xhrStatus, context) => {
        this.onError("xhr post error", xhrStatus, context);
      });
    }
    /**
     * Starts a poll cycle.
     *
     * @private
     */
    doPoll() {
      const req = this.request();
      req.on("data", this.onData.bind(this));
      req.on("error", (xhrStatus, context) => {
        this.onError("xhr poll error", xhrStatus, context);
      });
      this.pollXhr = req;
    }
  };
  var Request = class _Request extends Emitter {
    /**
     * Request constructor
     *
     * @param {Object} options
     * @package
     */
    constructor(createRequest, uri, opts) {
      super();
      this.createRequest = createRequest;
      installTimerFunctions(this, opts);
      this._opts = opts;
      this._method = opts.method || "GET";
      this._uri = uri;
      this._data = void 0 !== opts.data ? opts.data : null;
      this._create();
    }
    /**
     * Creates the XHR object and sends the request.
     *
     * @private
     */
    _create() {
      var _a;
      const opts = pick(this._opts, "agent", "pfx", "key", "passphrase", "cert", "ca", "ciphers", "rejectUnauthorized", "autoUnref");
      opts.xdomain = !!this._opts.xd;
      const xhr = this._xhr = this.createRequest(opts);
      try {
        xhr.open(this._method, this._uri, true);
        try {
          if (this._opts.extraHeaders) {
            xhr.setDisableHeaderCheck && xhr.setDisableHeaderCheck(true);
            for (let i in this._opts.extraHeaders) {
              if (this._opts.extraHeaders.hasOwnProperty(i)) {
                xhr.setRequestHeader(i, this._opts.extraHeaders[i]);
              }
            }
          }
        } catch (e) {
        }
        if ("POST" === this._method) {
          try {
            xhr.setRequestHeader("Content-type", "text/plain;charset=UTF-8");
          } catch (e) {
          }
        }
        try {
          xhr.setRequestHeader("Accept", "*/*");
        } catch (e) {
        }
        (_a = this._opts.cookieJar) === null || _a === void 0 ? void 0 : _a.addCookies(xhr);
        if ("withCredentials" in xhr) {
          xhr.withCredentials = this._opts.withCredentials;
        }
        if (this._opts.requestTimeout) {
          xhr.timeout = this._opts.requestTimeout;
        }
        xhr.onreadystatechange = () => {
          var _a2;
          if (xhr.readyState === 3) {
            (_a2 = this._opts.cookieJar) === null || _a2 === void 0 ? void 0 : _a2.parseCookies(
              // @ts-ignore
              xhr.getResponseHeader("set-cookie")
            );
          }
          if (4 !== xhr.readyState)
            return;
          if (200 === xhr.status || 1223 === xhr.status) {
            this._onLoad();
          } else {
            this.setTimeoutFn(() => {
              this._onError(typeof xhr.status === "number" ? xhr.status : 0);
            }, 0);
          }
        };
        xhr.send(this._data);
      } catch (e) {
        this.setTimeoutFn(() => {
          this._onError(e);
        }, 0);
        return;
      }
      if (typeof document !== "undefined") {
        this._index = _Request.requestsCount++;
        _Request.requests[this._index] = this;
      }
    }
    /**
     * Called upon error.
     *
     * @private
     */
    _onError(err) {
      this.emitReserved("error", err, this._xhr);
      this._cleanup(true);
    }
    /**
     * Cleans up house.
     *
     * @private
     */
    _cleanup(fromError) {
      if ("undefined" === typeof this._xhr || null === this._xhr) {
        return;
      }
      this._xhr.onreadystatechange = empty;
      if (fromError) {
        try {
          this._xhr.abort();
        } catch (e) {
        }
      }
      if (typeof document !== "undefined") {
        delete _Request.requests[this._index];
      }
      this._xhr = null;
    }
    /**
     * Called upon load.
     *
     * @private
     */
    _onLoad() {
      const data = this._xhr.responseText;
      if (data !== null) {
        this.emitReserved("data", data);
        this.emitReserved("success");
        this._cleanup();
      }
    }
    /**
     * Aborts the request.
     *
     * @package
     */
    abort() {
      this._cleanup();
    }
  };
  Request.requestsCount = 0;
  Request.requests = {};
  if (typeof document !== "undefined") {
    if (typeof attachEvent === "function") {
      attachEvent("onunload", unloadHandler);
    } else if (typeof addEventListener === "function") {
      const terminationEvent = "onpagehide" in globalThisShim ? "pagehide" : "unload";
      addEventListener(terminationEvent, unloadHandler, false);
    }
  }
  function unloadHandler() {
    for (let i in Request.requests) {
      if (Request.requests.hasOwnProperty(i)) {
        Request.requests[i].abort();
      }
    }
  }
  var hasXHR2 = (function() {
    const xhr = newRequest({
      xdomain: false
    });
    return xhr && xhr.responseType !== null;
  })();
  var XHR = class extends BaseXHR {
    constructor(opts) {
      super(opts);
      const forceBase64 = opts && opts.forceBase64;
      this.supportsBinary = hasXHR2 && !forceBase64;
    }
    request(opts = {}) {
      Object.assign(opts, { xd: this.xd }, this.opts);
      return new Request(newRequest, this.uri(), opts);
    }
  };
  function newRequest(opts) {
    const xdomain = opts.xdomain;
    try {
      if ("undefined" !== typeof XMLHttpRequest && (!xdomain || hasCORS)) {
        return new XMLHttpRequest();
      }
    } catch (e) {
    }
    if (!xdomain) {
      try {
        return new globalThisShim[["Active"].concat("Object").join("X")]("Microsoft.XMLHTTP");
      } catch (e) {
      }
    }
  }

  // node_modules/engine.io-client/build/esm/transports/websocket.js
  var isReactNative = typeof navigator !== "undefined" && typeof navigator.product === "string" && navigator.product.toLowerCase() === "reactnative";
  var BaseWS = class extends Transport {
    get name() {
      return "websocket";
    }
    doOpen() {
      const uri = this.uri();
      const protocols = this.opts.protocols;
      const opts = isReactNative ? {} : pick(this.opts, "agent", "perMessageDeflate", "pfx", "key", "passphrase", "cert", "ca", "ciphers", "rejectUnauthorized", "localAddress", "protocolVersion", "origin", "maxPayload", "family", "checkServerIdentity");
      if (this.opts.extraHeaders) {
        opts.headers = Object.assign({}, this.opts.extraHeaders);
      }
      try {
        this.ws = this.createSocket(uri, protocols, opts);
      } catch (err) {
        return this.emitReserved("error", err);
      }
      this.ws.binaryType = this.socket.binaryType;
      this.addEventListeners();
    }
    /**
     * Adds event listeners to the socket
     *
     * @private
     */
    addEventListeners() {
      this.ws.onopen = () => {
        if (this.opts.autoUnref) {
          this.ws._socket.unref();
        }
        this.onOpen();
      };
      this.ws.onclose = (closeEvent) => this.onClose({
        description: "websocket connection closed",
        context: closeEvent
      });
      this.ws.onmessage = (ev) => this.onData(ev.data);
      this.ws.onerror = (e) => this.onError("websocket error", e);
    }
    write(packets) {
      this.writable = false;
      for (let i = 0; i < packets.length; i++) {
        const packet = packets[i];
        const lastPacket = i === packets.length - 1;
        encodePacket(packet, this.supportsBinary, (data) => {
          try {
            this.doWrite(packet, data);
          } catch (e) {
          }
          if (lastPacket) {
            nextTick(() => {
              this.writable = true;
              this.emitReserved("drain");
            }, this.setTimeoutFn);
          }
        });
      }
    }
    doClose() {
      if (typeof this.ws !== "undefined") {
        this.ws.onerror = () => {
        };
        this.ws.close();
        this.ws = null;
      }
    }
    /**
     * Generates uri for connection.
     *
     * @private
     */
    uri() {
      const schema = this.opts.secure ? "wss" : "ws";
      const query = this.query || {};
      if (this.opts.timestampRequests) {
        query[this.opts.timestampParam] = randomString();
      }
      if (!this.supportsBinary) {
        query.b64 = 1;
      }
      return this.createUri(schema, query);
    }
  };
  var WebSocketCtor = globalThisShim.WebSocket || globalThisShim.MozWebSocket;
  var WS = class extends BaseWS {
    createSocket(uri, protocols, opts) {
      return !isReactNative ? protocols ? new WebSocketCtor(uri, protocols) : new WebSocketCtor(uri) : new WebSocketCtor(uri, protocols, opts);
    }
    doWrite(_packet, data) {
      this.ws.send(data);
    }
  };

  // node_modules/engine.io-client/build/esm/transports/webtransport.js
  var WT = class extends Transport {
    get name() {
      return "webtransport";
    }
    doOpen() {
      try {
        this._transport = new WebTransport(this.createUri("https"), this.opts.transportOptions[this.name]);
      } catch (err) {
        return this.emitReserved("error", err);
      }
      this._transport.closed.then(() => {
        this.onClose();
      }).catch((err) => {
        this.onError("webtransport error", err);
      });
      this._transport.ready.then(() => {
        this._transport.createBidirectionalStream().then((stream) => {
          const decoderStream = createPacketDecoderStream(Number.MAX_SAFE_INTEGER, this.socket.binaryType);
          const reader = stream.readable.pipeThrough(decoderStream).getReader();
          const encoderStream = createPacketEncoderStream();
          encoderStream.readable.pipeTo(stream.writable);
          this._writer = encoderStream.writable.getWriter();
          const read = () => {
            reader.read().then(({ done, value: value2 }) => {
              if (done) {
                return;
              }
              this.onPacket(value2);
              read();
            }).catch((err) => {
            });
          };
          read();
          const packet = { type: "open" };
          if (this.query.sid) {
            packet.data = `{"sid":"${this.query.sid}"}`;
          }
          this._writer.write(packet).then(() => this.onOpen());
        });
      });
    }
    write(packets) {
      this.writable = false;
      for (let i = 0; i < packets.length; i++) {
        const packet = packets[i];
        const lastPacket = i === packets.length - 1;
        this._writer.write(packet).then(() => {
          if (lastPacket) {
            nextTick(() => {
              this.writable = true;
              this.emitReserved("drain");
            }, this.setTimeoutFn);
          }
        });
      }
    }
    doClose() {
      var _a;
      (_a = this._transport) === null || _a === void 0 ? void 0 : _a.close();
    }
  };

  // node_modules/engine.io-client/build/esm/transports/index.js
  var transports = {
    websocket: WS,
    webtransport: WT,
    polling: XHR
  };

  // node_modules/engine.io-client/build/esm/contrib/parseuri.js
  var re = /^(?:(?![^:@\/?#]+:[^:@\/]*@)(http|https|ws|wss):\/\/)?((?:(([^:@\/?#]*)(?::([^:@\/?#]*))?)?@)?((?:[a-f0-9]{0,4}:){2,7}[a-f0-9]{0,4}|[^:\/?#]*)(?::(\d*))?)(((\/(?:[^?#](?![^?#\/]*\.[^?#\/.]+(?:[?#]|$)))*\/?)?([^?#\/]*))(?:\?([^#]*))?(?:#(.*))?)/;
  var parts = [
    "source",
    "protocol",
    "authority",
    "userInfo",
    "user",
    "password",
    "host",
    "port",
    "relative",
    "path",
    "directory",
    "file",
    "query",
    "anchor"
  ];
  function parse(str) {
    if (str.length > 8e3) {
      throw "URI too long";
    }
    const src = str, b = str.indexOf("["), e = str.indexOf("]");
    if (b != -1 && e != -1) {
      str = str.substring(0, b) + str.substring(b, e).replace(/:/g, ";") + str.substring(e, str.length);
    }
    let m = re.exec(str || ""), uri = {}, i = 14;
    while (i--) {
      uri[parts[i]] = m[i] || "";
    }
    if (b != -1 && e != -1) {
      uri.source = src;
      uri.host = uri.host.substring(1, uri.host.length - 1).replace(/;/g, ":");
      uri.authority = uri.authority.replace("[", "").replace("]", "").replace(/;/g, ":");
      uri.ipv6uri = true;
    }
    uri.pathNames = pathNames(uri, uri["path"]);
    uri.queryKey = queryKey(uri, uri["query"]);
    return uri;
  }
  function pathNames(obj, path) {
    const regx = /\/{2,9}/g, names = path.replace(regx, "/").split("/");
    if (path.slice(0, 1) == "/" || path.length === 0) {
      names.splice(0, 1);
    }
    if (path.slice(-1) == "/") {
      names.splice(names.length - 1, 1);
    }
    return names;
  }
  function queryKey(uri, query) {
    const data = {};
    query.replace(/(?:^|&)([^&=]*)=?([^&]*)/g, function($0, $1, $2) {
      if ($1) {
        data[$1] = $2;
      }
    });
    return data;
  }

  // node_modules/engine.io-client/build/esm/socket.js
  var withEventListeners = typeof addEventListener === "function" && typeof removeEventListener === "function";
  var OFFLINE_EVENT_LISTENERS = [];
  var MAX_TIMER_DELAY = 2147483647;
  if (withEventListeners) {
    addEventListener("offline", () => {
      OFFLINE_EVENT_LISTENERS.forEach((listener) => listener());
    }, false);
  }
  var Socket = class _Socket extends Emitter {
    constructor(uri, opts = {}) {
      var _a, _b;
      super();
      this.binaryType = defaultBinaryType;
      this.writeBuffer = [];
      this._prevBufferLen = 0;
      this._upgrades = [];
      this._pingInterval = -1;
      this._pingTimeout = -1;
      this._maxPayload = -1;
      this._pingTimeoutTime = Infinity;
      if (uri && "object" === typeof uri) {
        opts = uri;
        uri = null;
      }
      if (uri) {
        const parsedUri = parse(uri);
        opts.hostname = parsedUri.host;
        opts.secure = parsedUri.protocol === "https" || parsedUri.protocol === "wss";
        opts.port = parsedUri.port;
        if (parsedUri.query)
          opts.query = parsedUri.query;
      } else if (opts.host) {
        opts.hostname = parse(opts.host).host;
      }
      installTimerFunctions(this, opts);
      this.secure = null != opts.secure ? opts.secure : typeof location !== "undefined" && "https:" === location.protocol;
      if (opts.hostname && !opts.port) {
        opts.port = this.secure ? "443" : "80";
      }
      this.hostname = opts.hostname || (typeof location !== "undefined" ? location.hostname : "localhost");
      this.port = opts.port || (typeof location !== "undefined" && location.port ? location.port : this.secure ? "443" : "80");
      if (opts.transportImplementations && opts.transports) {
        throw new Error("specifying both 'transportImplementations' and 'transports' options is not supported");
      }
      if (opts.transportImplementations || ((_a = opts.transports) === null || _a === void 0 ? void 0 : _a.length) && typeof opts.transports[0] === "function") {
        this.transports = [];
        this._transportsByName = /* @__PURE__ */ Object.create(null);
        ((_b = opts.transportImplementations) !== null && _b !== void 0 ? _b : opts.transports).forEach((t) => {
          const transportName = t.prototype.name;
          this.transports.push(transportName);
          this._transportsByName[transportName] = t;
        });
      } else {
        this.transports = opts.transports ? [...opts.transports] : ["polling", "websocket", "webtransport"];
        this._transportsByName = transports;
      }
      this.opts = Object.assign({
        path: "/engine.io",
        agent: false,
        withCredentials: false,
        upgrade: true,
        timestampParam: "t",
        rememberUpgrade: false,
        addTrailingSlash: true,
        rejectUnauthorized: true,
        perMessageDeflate: {
          threshold: 1024
        },
        transportOptions: {},
        closeOnBeforeunload: false
      }, opts);
      this.opts.path = this.opts.path.replace(/\/$/, "") + (this.opts.addTrailingSlash ? "/" : "");
      if (typeof this.opts.query === "string") {
        this.opts.query = decode2(this.opts.query);
      }
      if (withEventListeners) {
        if (this.opts.closeOnBeforeunload) {
          this._beforeunloadEventListener = () => {
            if (this.transport) {
              this.transport.removeAllListeners();
              this.transport.close();
            }
          };
          addEventListener("beforeunload", this._beforeunloadEventListener, false);
        }
        if (this.hostname !== "localhost") {
          this._offlineEventListener = () => {
            this._onClose("transport close", {
              description: "network connection lost"
            });
          };
          OFFLINE_EVENT_LISTENERS.push(this._offlineEventListener);
        }
      }
      if (this.opts.withCredentials) {
        this._cookieJar = createCookieJar();
      }
      this._open();
    }
    /**
     * Creates transport of the given type.
     *
     * @param {String} name - transport name
     * @return {Transport}
     * @private
     */
    createTransport(name) {
      const query = Object.assign({}, this.opts.query);
      query.EIO = protocol;
      query.transport = name;
      if (this.id)
        query.sid = this.id;
      const opts = Object.assign({}, this.opts, {
        query,
        socket: this,
        hostname: this.hostname,
        secure: this.secure,
        port: this.port
      }, this.opts.transportOptions[name]);
      return new this._transportsByName[name](opts);
    }
    /**
     * Initializes transport to use and starts probe.
     *
     * @private
     */
    _open() {
      if (this.transports.length === 0) {
        this.setTimeoutFn(() => {
          this.emitReserved("error", "No transports available");
        }, 0);
        return;
      }
      const transportName = this.opts.rememberUpgrade && _Socket.priorWebsocketSuccess && this.transports.indexOf("websocket") !== -1 ? "websocket" : this.transports[0];
      this.readyState = "opening";
      const transport = this.createTransport(transportName);
      transport.open();
      this.setTransport(transport);
    }
    /**
     * Sets the current transport. Disables the existing one (if any).
     *
     * @private
     */
    setTransport(transport) {
      if (this.transport) {
        this.transport.removeAllListeners();
      }
      this.transport = transport;
      transport.on("drain", this._onDrain.bind(this)).on("packet", this._onPacket.bind(this)).on("error", this._onError.bind(this)).on("close", (reason) => this._onClose("transport close", reason));
    }
    /**
     * Probes a transport.
     *
     * @param {String} name - transport name
     * @private
     */
    _probe(name) {
      let transport = this.createTransport(name);
      let failed = false;
      _Socket.priorWebsocketSuccess = false;
      const onTransportOpen = () => {
        if (failed)
          return;
        transport.send([{ type: "ping", data: "probe" }]);
        transport.once("packet", (msg) => {
          if (failed)
            return;
          if ("pong" === msg.type && "probe" === msg.data) {
            this.upgrading = true;
            this.emitReserved("upgrading", transport);
            if (!transport)
              return;
            _Socket.priorWebsocketSuccess = "websocket" === transport.name;
            this.transport.pause(() => {
              if (failed)
                return;
              if ("closed" === this.readyState)
                return;
              cleanup();
              this.setTransport(transport);
              transport.send([{ type: "upgrade" }]);
              this.upgrading = false;
              this.emitReserved("upgrade", transport);
              transport = null;
              this.flush();
            });
          } else {
            const err = new Error("probe error");
            err.transport = transport.name;
            freezeTransport();
            this.emitReserved("upgradeError", err);
          }
        });
      };
      function freezeTransport() {
        if (failed)
          return;
        failed = true;
        cleanup();
        transport.close();
        transport = null;
      }
      const onerror = (err) => {
        const error = new Error("probe error: " + err);
        error.transport = transport.name;
        freezeTransport();
        this.emitReserved("upgradeError", error);
      };
      function onTransportClose() {
        onerror("transport closed");
      }
      function onclose() {
        onerror("socket closed");
      }
      function onupgrade(to) {
        if (transport && to.name !== transport.name) {
          freezeTransport();
        }
      }
      const cleanup = () => {
        transport.removeListener("open", onTransportOpen);
        transport.removeListener("error", onerror);
        transport.removeListener("close", onTransportClose);
        this.off("close", onclose);
        this.off("upgrading", onupgrade);
      };
      transport.once("open", onTransportOpen);
      transport.once("error", onerror);
      transport.once("close", onTransportClose);
      this.once("close", onclose);
      this.once("upgrading", onupgrade);
      if (this._upgrades.indexOf("webtransport") !== -1 && name !== "webtransport") {
        this.setTimeoutFn(() => {
          if (!failed) {
            transport.open();
          }
        }, 200);
      } else {
        transport.open();
      }
    }
    /**
     * Called when connection is deemed open.
     *
     * @private
     */
    onOpen() {
      if (this.readyState === "closing" && this.writeBuffer.length === 0) {
        return this._doClose();
      }
      this.readyState = "open";
      _Socket.priorWebsocketSuccess = "websocket" === this.transport.name;
      this.emitReserved("open");
      this.flush();
      if ("open" === this.readyState && this.opts.upgrade) {
        for (let i = 0; i < this._upgrades.length; i++) {
          this._probe(this._upgrades[i]);
        }
      }
    }
    /**
     * Handles a packet.
     *
     * @private
     */
    _onPacket(packet) {
      if ("opening" === this.readyState || "open" === this.readyState || "closing" === this.readyState) {
        this.emitReserved("packet", packet);
        this.emitReserved("heartbeat");
        switch (packet.type) {
          case "open":
            this.onHandshake(JSON.parse(packet.data));
            break;
          case "ping":
            this._sendPacket("pong");
            this.emitReserved("ping");
            this.emitReserved("pong");
            this._resetPingTimeout();
            break;
          case "error":
            const err = new Error("server error");
            err.code = packet.data;
            this._onError(err);
            break;
          case "message":
            this.emitReserved("data", packet.data);
            this.emitReserved("message", packet.data);
            break;
        }
      } else {
      }
    }
    /**
     * Called upon handshake completion.
     *
     * @param {Object} data - handshake obj
     * @private
     */
    onHandshake(data) {
      this.emitReserved("handshake", data);
      this.id = data.sid;
      this.transport.query.sid = data.sid;
      this._upgrades = this._filterUpgrades(data.upgrades);
      this._pingInterval = data.pingInterval;
      this._pingTimeout = data.pingTimeout;
      this._maxPayload = data.maxPayload;
      this.onOpen();
      if ("closed" === this.readyState)
        return;
      this._resetPingTimeout();
    }
    /**
     * Sets and resets ping timeout timer based on server pings.
     *
     * @private
     */
    _resetPingTimeout() {
      this.clearTimeoutFn(this._pingTimeoutTimer);
      const delay = Math.min(this._pingInterval + this._pingTimeout, MAX_TIMER_DELAY);
      this._pingTimeoutTime = Date.now() + delay;
      this._pingTimeoutTimer = this.setTimeoutFn(() => {
        this._onClose("ping timeout");
      }, delay);
      if (this.opts.autoUnref) {
        this._pingTimeoutTimer.unref();
      }
    }
    /**
     * Called on `drain` event
     *
     * @private
     */
    _onDrain() {
      this.writeBuffer.splice(0, this._prevBufferLen);
      this._prevBufferLen = 0;
      if (0 === this.writeBuffer.length) {
        this.emitReserved("drain");
      } else {
        this.flush();
      }
    }
    /**
     * Flush write buffers.
     *
     * @private
     */
    flush() {
      if ("closed" !== this.readyState && this.transport.writable && !this.upgrading && this.writeBuffer.length) {
        const packets = this._getWritablePackets();
        this.transport.send(packets);
        this._prevBufferLen = packets.length;
        this.emitReserved("flush");
      }
    }
    /**
     * Ensure the encoded size of the writeBuffer is below the maxPayload value sent by the server (only for HTTP
     * long-polling)
     *
     * @private
     */
    _getWritablePackets() {
      const shouldCheckPayloadSize = this._maxPayload && this.transport.name === "polling" && this.writeBuffer.length > 1;
      if (!shouldCheckPayloadSize) {
        return this.writeBuffer;
      }
      let payloadSize = 1;
      for (let i = 0; i < this.writeBuffer.length; i++) {
        const data = this.writeBuffer[i].data;
        if (data) {
          payloadSize += byteLength(data);
        }
        if (i > 0 && payloadSize > this._maxPayload) {
          return this.writeBuffer.slice(0, i);
        }
        payloadSize += 2;
      }
      return this.writeBuffer;
    }
    /**
     * Checks whether the heartbeat timer has expired but the socket has not yet been notified.
     *
     * Note: this method is private for now because it does not really fit the WebSocket API, but if we put it in the
     * `write()` method then the message would not be buffered by the Socket.IO client.
     *
     * @return {boolean}
     * @private
     */
    /* private */
    _hasPingExpired() {
      if (!this._pingTimeoutTime)
        return true;
      const hasExpired = Date.now() > this._pingTimeoutTime;
      if (hasExpired) {
        this._pingTimeoutTime = 0;
        nextTick(() => {
          this._onClose("ping timeout");
        }, this.setTimeoutFn);
      }
      return hasExpired;
    }
    write(msg, options, fn) {
      this._sendPacket("message", msg, options, fn);
      return this;
    }
    send(msg, options, fn) {
      this._sendPacket("message", msg, options, fn);
      return this;
    }
    /**
     * Sends a packet.
     *
     * @param {String} type - packet type.
     * @param {String} data.
     * @param {Object} options.
     * @param {Function} fn - callback function.
     * @private
     */
    _sendPacket(type, data, options, fn) {
      if ("function" === typeof data) {
        fn = data;
        data = void 0;
      }
      if ("function" === typeof options) {
        fn = options;
        options = {};
      }
      if ("closing" === this.readyState || "closed" === this.readyState) {
        return;
      }
      options = options || {};
      options.compress = false !== options.compress;
      const packet = {
        type,
        data,
        options
      };
      this.emitReserved("packetCreate", packet);
      this.writeBuffer.push(packet);
      if (fn)
        this.once("flush", fn);
      this.flush();
    }
    /**
     * Closes the connection.
     */
    close() {
      const cleanupAndClose = () => {
        this.off("upgrade", cleanupAndClose);
        this.off("upgradeError", cleanupAndClose);
        this._doClose();
      };
      const waitForUpgrade = () => {
        this.once("upgrade", cleanupAndClose);
        this.once("upgradeError", cleanupAndClose);
      };
      if ("opening" === this.readyState || "open" === this.readyState) {
        const wasOpening = this.readyState === "opening";
        this.readyState = "closing";
        if (this.writeBuffer.length) {
          this.once("drain", () => {
            if (this.upgrading) {
              waitForUpgrade();
            } else {
              this._doClose();
            }
          });
        } else if (this.upgrading) {
          waitForUpgrade();
        } else if (wasOpening) {
        } else {
          this._doClose();
        }
      }
      return this;
    }
    /**
     * Internal close logic - closes the transport and notifies listeners.
     *
     * @private
     */
    _doClose() {
      this._onClose("forced close");
    }
    /**
     * Called upon transport error
     *
     * @private
     */
    _onError(err) {
      _Socket.priorWebsocketSuccess = false;
      if (this.readyState === "closing") {
        return this._doClose();
      }
      if (this.opts.tryAllTransports && this.transports.length > 1 && this.readyState === "opening") {
        this.transports.shift();
        return this._open();
      }
      this.emitReserved("error", err);
      this._onClose("transport error", err);
    }
    /**
     * Called upon transport close.
     *
     * @private
     */
    _onClose(reason, description) {
      if ("opening" === this.readyState || "open" === this.readyState || "closing" === this.readyState) {
        this.clearTimeoutFn(this._pingTimeoutTimer);
        this.transport.removeAllListeners("close");
        this.transport.close();
        this.transport.removeAllListeners();
        if (withEventListeners) {
          if (this._beforeunloadEventListener) {
            removeEventListener("beforeunload", this._beforeunloadEventListener, false);
          }
          if (this._offlineEventListener) {
            const i = OFFLINE_EVENT_LISTENERS.indexOf(this._offlineEventListener);
            if (i !== -1) {
              OFFLINE_EVENT_LISTENERS.splice(i, 1);
            }
          }
        }
        this.readyState = "closed";
        this.id = null;
        this.emitReserved("close", reason, description);
        this.writeBuffer = [];
        this._prevBufferLen = 0;
      }
    }
    /**
     * Filters upgrades, returning only those matching client transports.
     *
     * @param {Array} upgrades - server upgrades
     * @private
     */
    _filterUpgrades(upgrades) {
      const filteredUpgrades = [];
      for (let i = 0; i < upgrades.length; i++) {
        if (~this.transports.indexOf(upgrades[i]))
          filteredUpgrades.push(upgrades[i]);
      }
      return filteredUpgrades;
    }
  };
  Socket.protocol = protocol;

  // node_modules/engine.io-client/build/esm/index.js
  var protocol2 = Socket.protocol;

  // node_modules/socket.io-client/build/esm/url.js
  function url(uri, path = "", loc) {
    let obj = uri;
    loc = loc || typeof location !== "undefined" && location;
    if (null == uri)
      uri = loc.protocol + "//" + loc.host;
    if (typeof uri === "string") {
      if ("/" === uri.charAt(0)) {
        if ("/" === uri.charAt(1)) {
          uri = loc.protocol + uri;
        } else {
          uri = loc.host + uri;
        }
      }
      if (!/^(https?|wss?):\/\//.test(uri)) {
        if ("undefined" !== typeof loc) {
          uri = loc.protocol + "//" + uri;
        } else {
          uri = "https://" + uri;
        }
      }
      obj = parse(uri);
    }
    if (!obj.port) {
      if (/^(http|ws)$/.test(obj.protocol)) {
        obj.port = "80";
      } else if (/^(http|ws)s$/.test(obj.protocol)) {
        obj.port = "443";
      }
    }
    obj.path = obj.path || "/";
    const ipv6 = obj.host.indexOf(":") !== -1;
    const host = ipv6 ? "[" + obj.host + "]" : obj.host;
    obj.id = obj.protocol + "://" + host + ":" + obj.port + path;
    obj.href = obj.protocol + "://" + host + (loc && loc.port === obj.port ? "" : ":" + obj.port);
    return obj;
  }

  // node_modules/socket.io-parser/build/esm/index.js
  var esm_exports = {};
  __export(esm_exports, {
    Decoder: () => Decoder,
    Encoder: () => Encoder,
    PacketType: () => PacketType,
    isPacketValid: () => isPacketValid,
    protocol: () => protocol3
  });

  // node_modules/socket.io-parser/build/esm/types.js
  var PacketType;
  (function(PacketType2) {
    PacketType2[PacketType2["CONNECT"] = 0] = "CONNECT";
    PacketType2[PacketType2["DISCONNECT"] = 1] = "DISCONNECT";
    PacketType2[PacketType2["EVENT"] = 2] = "EVENT";
    PacketType2[PacketType2["ACK"] = 3] = "ACK";
    PacketType2[PacketType2["CONNECT_ERROR"] = 4] = "CONNECT_ERROR";
    PacketType2[PacketType2["BINARY_EVENT"] = 5] = "BINARY_EVENT";
    PacketType2[PacketType2["BINARY_ACK"] = 6] = "BINARY_ACK";
  })(PacketType || (PacketType = {}));

  // node_modules/socket.io-parser/build/esm/is-binary.js
  var withNativeArrayBuffer3 = typeof ArrayBuffer === "function";
  var isView2 = (obj) => {
    return typeof ArrayBuffer.isView === "function" ? ArrayBuffer.isView(obj) : obj.buffer instanceof ArrayBuffer;
  };
  var toString = Object.prototype.toString;
  var withNativeBlob2 = typeof Blob === "function" || typeof Blob !== "undefined" && toString.call(Blob) === "[object BlobConstructor]";
  var withNativeFile = typeof File === "function" || typeof File !== "undefined" && toString.call(File) === "[object FileConstructor]";
  function isBinary(obj) {
    return withNativeArrayBuffer3 && (obj instanceof ArrayBuffer || isView2(obj)) || withNativeBlob2 && obj instanceof Blob || withNativeFile && obj instanceof File;
  }
  function hasBinary(obj, toJSON) {
    if (!obj || typeof obj !== "object") {
      return false;
    }
    if (Array.isArray(obj)) {
      for (let i = 0, l = obj.length; i < l; i++) {
        if (hasBinary(obj[i])) {
          return true;
        }
      }
      return false;
    }
    if (isBinary(obj)) {
      return true;
    }
    if (obj.toJSON && typeof obj.toJSON === "function" && !toJSON) {
      return hasBinary(obj.toJSON(), true);
    }
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key) && hasBinary(obj[key])) {
        return true;
      }
    }
    return false;
  }

  // node_modules/socket.io-parser/build/esm/binary.js
  function deconstructPacket(packet) {
    const buffers = [];
    const packetData = packet.data;
    const pack = packet;
    pack.data = _deconstructPacket(packetData, buffers);
    pack.attachments = buffers.length;
    return { packet: pack, buffers };
  }
  function _deconstructPacket(data, buffers, toJSON) {
    if (!data)
      return data;
    if (isBinary(data)) {
      const placeholder = { _placeholder: true, num: buffers.length };
      buffers.push(data);
      return placeholder;
    } else if (Array.isArray(data)) {
      const newData = new Array(data.length);
      for (let i = 0; i < data.length; i++) {
        newData[i] = _deconstructPacket(data[i], buffers);
      }
      return newData;
    } else if (typeof data === "object" && !(data instanceof Date)) {
      if (data.toJSON && typeof data.toJSON === "function" && !toJSON) {
        return _deconstructPacket(data.toJSON(), buffers, true);
      }
      const newData = {};
      for (const key in data) {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
          newData[key] = _deconstructPacket(data[key], buffers);
        }
      }
      return newData;
    }
    return data;
  }
  function reconstructPacket(packet, buffers, maxDepth) {
    packet.data = _reconstructPacket(packet.data, buffers, 0, maxDepth);
    delete packet.attachments;
    return packet;
  }
  function _reconstructPacket(data, buffers, depth, maxDepth) {
    if (!data)
      return data;
    if (depth > maxDepth) {
      throw new Error("Maximum nesting depth exceeded");
    }
    if (data && data._placeholder === true) {
      const isIndexValid = Number.isInteger(data.num) && data.num >= 0 && data.num < buffers.length;
      if (isIndexValid) {
        return buffers[data.num];
      } else {
        throw new Error("illegal attachments");
      }
    } else if (Array.isArray(data)) {
      for (let i = 0; i < data.length; i++) {
        data[i] = _reconstructPacket(data[i], buffers, depth + 1, maxDepth);
      }
    } else if (typeof data === "object") {
      for (const key in data) {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
          data[key] = _reconstructPacket(data[key], buffers, depth + 1, maxDepth);
        }
      }
    }
    return data;
  }

  // node_modules/socket.io-parser/build/esm/index.js
  var MAX_PAYLOAD_ELEMENTS = 100;
  var MAX_BINARY_DEPTH = 100;
  var RESERVED_EVENTS = [
    "connect",
    // used on the client side
    "connect_error",
    // used on the client side
    "disconnect",
    // used on both sides
    "disconnecting",
    // used on the server side
    "newListener",
    // used by the Node.js EventEmitter
    "removeListener"
    // used by the Node.js EventEmitter
  ];
  var protocol3 = 5;
  var Encoder = class {
    /**
     * Encoder constructor
     *
     * @param {function} replacer - custom replacer to pass down to JSON.stringify()
     */
    constructor(replacer) {
      this.replacer = replacer;
    }
    /**
     * Encode a packet as a single string if non-binary, or as a
     * buffer sequence, depending on packet type.
     *
     * @param {Object} obj - packet object
     */
    encode(obj) {
      if (obj.type === PacketType.EVENT || obj.type === PacketType.ACK) {
        if (hasBinary(obj)) {
          return this.encodeAsBinary({
            type: obj.type === PacketType.EVENT ? PacketType.BINARY_EVENT : PacketType.BINARY_ACK,
            nsp: obj.nsp,
            data: obj.data,
            id: obj.id
          });
        }
      }
      return [this.encodeAsString(obj)];
    }
    /**
     * Encode packet as string.
     */
    encodeAsString(obj) {
      let str = "" + obj.type;
      if (obj.type === PacketType.BINARY_EVENT || obj.type === PacketType.BINARY_ACK) {
        str += obj.attachments + "-";
      }
      if (obj.nsp && "/" !== obj.nsp) {
        str += obj.nsp + ",";
      }
      if (null != obj.id) {
        str += obj.id;
      }
      if (null != obj.data) {
        str += JSON.stringify(obj.data, this.replacer);
      }
      return str;
    }
    /**
     * Encode packet as 'buffer sequence' by removing blobs, and
     * deconstructing packet into object with placeholders and
     * a list of buffers.
     */
    encodeAsBinary(obj) {
      const deconstruction = deconstructPacket(obj);
      const pack = this.encodeAsString(deconstruction.packet);
      const buffers = deconstruction.buffers;
      buffers.unshift(pack);
      return buffers;
    }
  };
  var Decoder = class _Decoder extends Emitter {
    /**
     * Decoder constructor
     */
    constructor(opts) {
      super();
      this.reconstructor = null;
      this.opts = Object.assign({
        reviver: void 0,
        maxAttachments: 10,
        maxPayloadElements: MAX_PAYLOAD_ELEMENTS,
        maxBinaryDepth: MAX_BINARY_DEPTH
      }, typeof opts === "function" ? { reviver: opts } : opts);
    }
    /**
     * Decodes an encoded packet string into packet JSON.
     *
     * @param {String} obj - encoded packet
     */
    add(obj) {
      let packet;
      if (typeof obj === "string") {
        if (this.reconstructor) {
          throw new Error("got plaintext data when reconstructing a packet");
        }
        packet = this.decodeString(obj);
        const isBinaryEvent = packet.type === PacketType.BINARY_EVENT;
        if (isBinaryEvent || packet.type === PacketType.BINARY_ACK) {
          packet.type = isBinaryEvent ? PacketType.EVENT : PacketType.ACK;
          this.reconstructor = new BinaryReconstructor(packet, this.opts);
        } else {
          super.emitReserved("decoded", packet);
        }
      } else if (isBinary(obj) || obj.base64) {
        if (!this.reconstructor) {
          throw new Error("got binary data when not reconstructing a packet");
        } else {
          packet = this.reconstructor.takeBinaryData(obj);
          if (packet) {
            this.reconstructor = null;
            super.emitReserved("decoded", packet);
          }
        }
      } else {
        throw new Error("Unknown type: " + obj);
      }
    }
    /**
     * Decode a packet String (JSON data)
     *
     * @param {String} str
     * @return {Object} packet
     */
    decodeString(str) {
      let i = 0;
      const p = {
        type: Number(str.charAt(0))
      };
      if (PacketType[p.type] === void 0) {
        throw new Error("unknown packet type " + p.type);
      }
      if (p.type === PacketType.BINARY_EVENT || p.type === PacketType.BINARY_ACK) {
        const start = i + 1;
        while (str.charAt(++i) !== "-" && i != str.length) {
        }
        const buf = str.substring(start, i);
        if (buf != Number(buf) || str.charAt(i) !== "-") {
          throw new Error("Illegal attachments");
        }
        const n = Number(buf);
        if (!isInteger(n) || n < 1) {
          throw new Error("Illegal attachments");
        } else if (n > this.opts.maxAttachments) {
          throw new Error("too many attachments");
        }
        p.attachments = n;
      }
      if ("/" === str.charAt(i + 1)) {
        const start = i + 1;
        while (++i) {
          const c = str.charAt(i);
          if ("," === c)
            break;
          if (i === str.length)
            break;
        }
        p.nsp = str.substring(start, i);
      } else {
        p.nsp = "/";
      }
      const next = str.charAt(i + 1);
      if ("" !== next && Number(next) == next) {
        const start = i + 1;
        while (++i) {
          const c = str.charAt(i);
          if (null == c || Number(c) != c) {
            --i;
            break;
          }
          if (i === str.length)
            break;
        }
        p.id = Number(str.substring(start, i + 1));
      }
      if (++i < str.length) {
        p.data = this.tryParse(str.substring(i));
      }
      if (!_Decoder.isPayloadValid(p.type, p.data, this.opts.maxPayloadElements)) {
        throw new Error("invalid payload");
      }
      return p;
    }
    tryParse(str) {
      try {
        return JSON.parse(str, this.opts.reviver);
      } catch (e) {
        return void 0;
      }
    }
    static isPayloadValid(type, payload, maxPayloadElements = MAX_PAYLOAD_ELEMENTS) {
      switch (type) {
        case PacketType.CONNECT:
          return payload === void 0 || isObject(payload);
        case PacketType.DISCONNECT:
          return payload === void 0;
        case PacketType.CONNECT_ERROR:
          return typeof payload === "string" || isObject(payload);
        case PacketType.EVENT:
        case PacketType.BINARY_EVENT:
          return Array.isArray(payload) && (typeof payload[0] === "number" || typeof payload[0] === "string" && RESERVED_EVENTS.indexOf(payload[0]) === -1) && payload.length <= maxPayloadElements;
        case PacketType.ACK:
        case PacketType.BINARY_ACK:
          return Array.isArray(payload) && payload.length <= maxPayloadElements;
      }
    }
    /**
     * Deallocates a parser's resources
     */
    destroy() {
      if (this.reconstructor) {
        this.reconstructor.finishedReconstruction();
        this.reconstructor = null;
      }
    }
  };
  var BinaryReconstructor = class {
    constructor(packet, opts) {
      this.buffers = [];
      this.reconPack = packet;
      this.opts = opts;
    }
    /**
     * Method to be called when binary data received from connection
     * after a BINARY_EVENT packet.
     *
     * @param {Buffer | ArrayBuffer} binData - the raw binary data received
     * @return {null | Object} returns null if more binary data is expected or
     *   a reconstructed packet object if all buffers have been received.
     */
    takeBinaryData(binData) {
      this.buffers.push(binData);
      if (this.buffers.length === this.reconPack.attachments) {
        const packet = reconstructPacket(this.reconPack, this.buffers, this.opts.maxBinaryDepth);
        this.finishedReconstruction();
        return packet;
      }
      return null;
    }
    /**
     * Cleans up binary packet reconstruction variables.
     */
    finishedReconstruction() {
      this.reconPack = null;
      this.buffers = [];
    }
  };
  function isNamespaceValid(nsp) {
    return typeof nsp === "string";
  }
  var isInteger = Number.isInteger || function(value2) {
    return typeof value2 === "number" && isFinite(value2) && Math.floor(value2) === value2;
  };
  function isAckIdValid(id) {
    return id === void 0 || isInteger(id);
  }
  function isObject(value2) {
    return Object.prototype.toString.call(value2) === "[object Object]";
  }
  function isDataValid(type, payload) {
    switch (type) {
      case PacketType.CONNECT:
        return payload === void 0 || isObject(payload);
      case PacketType.DISCONNECT:
        return payload === void 0;
      case PacketType.EVENT:
        return Array.isArray(payload) && (typeof payload[0] === "number" || typeof payload[0] === "string" && RESERVED_EVENTS.indexOf(payload[0]) === -1) && payload.length <= MAX_PAYLOAD_ELEMENTS;
      case PacketType.ACK:
        return Array.isArray(payload) && payload.length <= MAX_PAYLOAD_ELEMENTS;
      case PacketType.CONNECT_ERROR:
        return typeof payload === "string" || isObject(payload);
      default:
        return false;
    }
  }
  function isPacketValid(packet) {
    return isNamespaceValid(packet.nsp) && isAckIdValid(packet.id) && isDataValid(packet.type, packet.data);
  }

  // node_modules/socket.io-client/build/esm/on.js
  function on(obj, ev, fn) {
    obj.on(ev, fn);
    return function subDestroy() {
      obj.off(ev, fn);
    };
  }

  // node_modules/socket.io-client/build/esm/socket.js
  var RESERVED_EVENTS2 = Object.freeze({
    connect: 1,
    connect_error: 1,
    disconnect: 1,
    disconnecting: 1,
    // EventEmitter reserved events: https://nodejs.org/api/events.html#events_event_newlistener
    newListener: 1,
    removeListener: 1
  });
  var Socket2 = class extends Emitter {
    /**
     * `Socket` constructor.
     */
    constructor(io, nsp, opts) {
      super();
      this.connected = false;
      this.recovered = false;
      this.receiveBuffer = [];
      this.sendBuffer = [];
      this._queue = [];
      this._queueSeq = 0;
      this.ids = 0;
      this.acks = {};
      this.flags = {};
      this.io = io;
      this.nsp = nsp;
      if (opts && opts.auth) {
        this.auth = opts.auth;
      }
      this._opts = Object.assign({}, opts);
      if (this.io._autoConnect)
        this.open();
    }
    /**
     * Whether the socket is currently disconnected
     *
     * @example
     * const socket = io();
     *
     * socket.on("connect", () => {
     *   console.log(socket.disconnected); // false
     * });
     *
     * socket.on("disconnect", () => {
     *   console.log(socket.disconnected); // true
     * });
     */
    get disconnected() {
      return !this.connected;
    }
    /**
     * Subscribe to open, close and packet events
     *
     * @private
     */
    subEvents() {
      if (this.subs)
        return;
      const io = this.io;
      this.subs = [
        on(io, "open", this.onopen.bind(this)),
        on(io, "packet", this.onpacket.bind(this)),
        on(io, "error", this.onerror.bind(this)),
        on(io, "close", this.onclose.bind(this))
      ];
    }
    /**
     * Whether the Socket will try to reconnect when its Manager connects or reconnects.
     *
     * @example
     * const socket = io();
     *
     * console.log(socket.active); // true
     *
     * socket.on("disconnect", (reason) => {
     *   if (reason === "io server disconnect") {
     *     // the disconnection was initiated by the server, you need to manually reconnect
     *     console.log(socket.active); // false
     *   }
     *   // else the socket will automatically try to reconnect
     *   console.log(socket.active); // true
     * });
     */
    get active() {
      return !!this.subs;
    }
    /**
     * "Opens" the socket.
     *
     * @example
     * const socket = io({
     *   autoConnect: false
     * });
     *
     * socket.connect();
     */
    connect() {
      if (this.connected)
        return this;
      this.subEvents();
      if (!this.io["_reconnecting"])
        this.io.open();
      if ("open" === this.io._readyState)
        this.onopen();
      return this;
    }
    /**
     * Alias for {@link connect()}.
     */
    open() {
      return this.connect();
    }
    /**
     * Sends a `message` event.
     *
     * This method mimics the WebSocket.send() method.
     *
     * @see https://developer.mozilla.org/en-US/docs/Web/API/WebSocket/send
     *
     * @example
     * socket.send("hello");
     *
     * // this is equivalent to
     * socket.emit("message", "hello");
     *
     * @return self
     */
    send(...args) {
      args.unshift("message");
      this.emit.apply(this, args);
      return this;
    }
    /**
     * Override `emit`.
     * If the event is in `events`, it's emitted normally.
     *
     * @example
     * socket.emit("hello", "world");
     *
     * // all serializable datastructures are supported (no need to call JSON.stringify)
     * socket.emit("hello", 1, "2", { 3: ["4"], 5: Uint8Array.from([6]) });
     *
     * // with an acknowledgement from the server
     * socket.emit("hello", "world", (val) => {
     *   // ...
     * });
     *
     * @return self
     */
    emit(ev, ...args) {
      var _a, _b, _c;
      if (RESERVED_EVENTS2.hasOwnProperty(ev)) {
        throw new Error('"' + ev.toString() + '" is a reserved event name');
      }
      args.unshift(ev);
      if (this._opts.retries && !this.flags.fromQueue && !this.flags.volatile) {
        this._addToQueue(args);
        return this;
      }
      const packet = {
        type: PacketType.EVENT,
        data: args
      };
      packet.options = {};
      packet.options.compress = this.flags.compress !== false;
      if ("function" === typeof args[args.length - 1]) {
        const id = this.ids++;
        const ack = args.pop();
        this._registerAckCallback(id, ack);
        packet.id = id;
      }
      const isTransportWritable = (_b = (_a = this.io.engine) === null || _a === void 0 ? void 0 : _a.transport) === null || _b === void 0 ? void 0 : _b.writable;
      const isConnected = this.connected && !((_c = this.io.engine) === null || _c === void 0 ? void 0 : _c._hasPingExpired());
      const discardPacket = this.flags.volatile && !isTransportWritable;
      if (discardPacket) {
      } else if (isConnected) {
        this.notifyOutgoingListeners(packet);
        this.packet(packet);
      } else {
        this.sendBuffer.push(packet);
      }
      this.flags = {};
      return this;
    }
    /**
     * @private
     */
    _registerAckCallback(id, ack) {
      var _a;
      const timeout = (_a = this.flags.timeout) !== null && _a !== void 0 ? _a : this._opts.ackTimeout;
      if (timeout === void 0) {
        this.acks[id] = ack;
        return;
      }
      const timer = this.io.setTimeoutFn(() => {
        delete this.acks[id];
        for (let i = 0; i < this.sendBuffer.length; i++) {
          if (this.sendBuffer[i].id === id) {
            this.sendBuffer.splice(i, 1);
          }
        }
        ack.call(this, new Error("operation has timed out"));
      }, timeout);
      const fn = (...args) => {
        this.io.clearTimeoutFn(timer);
        ack.apply(this, args);
      };
      fn.withError = true;
      this.acks[id] = fn;
    }
    /**
     * Emits an event and waits for an acknowledgement
     *
     * @example
     * // without timeout
     * const response = await socket.emitWithAck("hello", "world");
     *
     * // with a specific timeout
     * try {
     *   const response = await socket.timeout(1000).emitWithAck("hello", "world");
     * } catch (err) {
     *   // the server did not acknowledge the event in the given delay
     * }
     *
     * @return a Promise that will be fulfilled when the server acknowledges the event
     */
    emitWithAck(ev, ...args) {
      return new Promise((resolve, reject) => {
        const fn = (arg1, arg2) => {
          return arg1 ? reject(arg1) : resolve(arg2);
        };
        fn.withError = true;
        args.push(fn);
        this.emit(ev, ...args);
      });
    }
    /**
     * Add the packet to the queue.
     * @param args
     * @private
     */
    _addToQueue(args) {
      let ack;
      if (typeof args[args.length - 1] === "function") {
        ack = args.pop();
      }
      const packet = {
        id: this._queueSeq++,
        tryCount: 0,
        pending: false,
        args,
        flags: Object.assign({ fromQueue: true }, this.flags)
      };
      args.push((err, ...responseArgs) => {
        if (packet !== this._queue[0]) {
        }
        const hasError = err !== null;
        if (hasError) {
          if (packet.tryCount > this._opts.retries) {
            this._queue.shift();
            if (ack) {
              ack(err);
            }
          }
        } else {
          this._queue.shift();
          if (ack) {
            ack(null, ...responseArgs);
          }
        }
        packet.pending = false;
        return this._drainQueue();
      });
      this._queue.push(packet);
      this._drainQueue();
    }
    /**
     * Send the first packet of the queue, and wait for an acknowledgement from the server.
     * @param force - whether to resend a packet that has not been acknowledged yet
     *
     * @private
     */
    _drainQueue(force = false) {
      if (!this.connected || this._queue.length === 0) {
        return;
      }
      const packet = this._queue[0];
      if (packet.pending && !force) {
        return;
      }
      packet.pending = true;
      packet.tryCount++;
      this.flags = packet.flags;
      this.emit.apply(this, packet.args);
    }
    /**
     * Sends a packet.
     *
     * @param packet
     * @private
     */
    packet(packet) {
      packet.nsp = this.nsp;
      this.io._packet(packet);
    }
    /**
     * Called upon engine `open`.
     *
     * @private
     */
    onopen() {
      if (typeof this.auth == "function") {
        this.auth((data) => {
          this._sendConnectPacket(data);
        });
      } else {
        this._sendConnectPacket(this.auth);
      }
    }
    /**
     * Sends a CONNECT packet to initiate the Socket.IO session.
     *
     * @param data
     * @private
     */
    _sendConnectPacket(data) {
      this.packet({
        type: PacketType.CONNECT,
        data: this._pid ? Object.assign({ pid: this._pid, offset: this._lastOffset }, data) : data
      });
    }
    /**
     * Called upon engine or manager `error`.
     *
     * @param err
     * @private
     */
    onerror(err) {
      if (!this.connected) {
        this.emitReserved("connect_error", err);
      }
    }
    /**
     * Called upon engine `close`.
     *
     * @param reason
     * @param description
     * @private
     */
    onclose(reason, description) {
      this.connected = false;
      delete this.id;
      this.emitReserved("disconnect", reason, description);
      this._clearAcks();
    }
    /**
     * Clears the acknowledgement handlers upon disconnection, since the client will never receive an acknowledgement from
     * the server.
     *
     * @private
     */
    _clearAcks() {
      Object.keys(this.acks).forEach((id) => {
        const isBuffered = this.sendBuffer.some((packet) => String(packet.id) === id);
        if (!isBuffered) {
          const ack = this.acks[id];
          delete this.acks[id];
          if (ack.withError) {
            ack.call(this, new Error("socket has been disconnected"));
          }
        }
      });
    }
    /**
     * Called with socket packet.
     *
     * @param packet
     * @private
     */
    onpacket(packet) {
      const sameNamespace = packet.nsp === this.nsp;
      if (!sameNamespace)
        return;
      switch (packet.type) {
        case PacketType.CONNECT:
          if (packet.data && packet.data.sid) {
            this.onconnect(packet.data.sid, packet.data.pid);
          } else {
            this.emitReserved("connect_error", new Error("It seems you are trying to reach a Socket.IO server in v2.x with a v3.x client, but they are not compatible (more information here: https://socket.io/docs/v3/migrating-from-2-x-to-3-0/)"));
          }
          break;
        case PacketType.EVENT:
        case PacketType.BINARY_EVENT:
          this.onevent(packet);
          break;
        case PacketType.ACK:
        case PacketType.BINARY_ACK:
          this.onack(packet);
          break;
        case PacketType.DISCONNECT:
          this.ondisconnect();
          break;
        case PacketType.CONNECT_ERROR:
          this.destroy();
          const err = new Error(packet.data.message);
          err.data = packet.data.data;
          this.emitReserved("connect_error", err);
          break;
      }
    }
    /**
     * Called upon a server event.
     *
     * @param packet
     * @private
     */
    onevent(packet) {
      const args = packet.data || [];
      if (null != packet.id) {
        args.push(this.ack(packet.id));
      }
      if (this.connected) {
        this.emitEvent(args);
      } else {
        this.receiveBuffer.push(Object.freeze(args));
      }
    }
    emitEvent(args) {
      if (this._anyListeners && this._anyListeners.length) {
        const listeners = this._anyListeners.slice();
        for (const listener of listeners) {
          listener.apply(this, args);
        }
      }
      super.emit.apply(this, args);
      if (this._pid && args.length && typeof args[args.length - 1] === "string") {
        this._lastOffset = args[args.length - 1];
      }
    }
    /**
     * Produces an ack callback to emit with an event.
     *
     * @private
     */
    ack(id) {
      const self2 = this;
      let sent = false;
      return function(...args) {
        if (sent)
          return;
        sent = true;
        self2.packet({
          type: PacketType.ACK,
          id,
          data: args
        });
      };
    }
    /**
     * Called upon a server acknowledgement.
     *
     * @param packet
     * @private
     */
    onack(packet) {
      const ack = this.acks[packet.id];
      if (typeof ack !== "function") {
        return;
      }
      delete this.acks[packet.id];
      if (ack.withError) {
        packet.data.unshift(null);
      }
      ack.apply(this, packet.data);
    }
    /**
     * Called upon server connect.
     *
     * @private
     */
    onconnect(id, pid) {
      this.id = id;
      this.recovered = pid && this._pid === pid;
      this._pid = pid;
      this.connected = true;
      this.emitBuffered();
      this._drainQueue(true);
      this.emitReserved("connect");
    }
    /**
     * Emit buffered events (received and emitted).
     *
     * @private
     */
    emitBuffered() {
      this.receiveBuffer.forEach((args) => this.emitEvent(args));
      this.receiveBuffer = [];
      this.sendBuffer.forEach((packet) => {
        this.notifyOutgoingListeners(packet);
        this.packet(packet);
      });
      this.sendBuffer = [];
    }
    /**
     * Called upon server disconnect.
     *
     * @private
     */
    ondisconnect() {
      this.destroy();
      this.onclose("io server disconnect");
    }
    /**
     * Called upon forced client/server side disconnections,
     * this method ensures the manager stops tracking us and
     * that reconnections don't get triggered for this.
     *
     * @private
     */
    destroy() {
      if (this.subs) {
        this.subs.forEach((subDestroy) => subDestroy());
        this.subs = void 0;
      }
      this.io["_destroy"](this);
    }
    /**
     * Disconnects the socket manually. In that case, the socket will not try to reconnect.
     *
     * If this is the last active Socket instance of the {@link Manager}, the low-level connection will be closed.
     *
     * @example
     * const socket = io();
     *
     * socket.on("disconnect", (reason) => {
     *   // console.log(reason); prints "io client disconnect"
     * });
     *
     * socket.disconnect();
     *
     * @return self
     */
    disconnect() {
      if (this.connected) {
        this.packet({ type: PacketType.DISCONNECT });
      }
      this.destroy();
      if (this.connected) {
        this.onclose("io client disconnect");
      }
      return this;
    }
    /**
     * Alias for {@link disconnect()}.
     *
     * @return self
     */
    close() {
      return this.disconnect();
    }
    /**
     * Sets the compress flag.
     *
     * @example
     * socket.compress(false).emit("hello");
     *
     * @param compress - if `true`, compresses the sending data
     * @return self
     */
    compress(compress) {
      this.flags.compress = compress;
      return this;
    }
    /**
     * Sets a modifier for a subsequent event emission that the event message will be dropped when this socket is not
     * ready to send messages.
     *
     * @example
     * socket.volatile.emit("hello"); // the server may or may not receive it
     *
     * @returns self
     */
    get volatile() {
      this.flags.volatile = true;
      return this;
    }
    /**
     * Sets a modifier for a subsequent event emission that the callback will be called with an error when the
     * given number of milliseconds have elapsed without an acknowledgement from the server:
     *
     * @example
     * socket.timeout(5000).emit("my-event", (err) => {
     *   if (err) {
     *     // the server did not acknowledge the event in the given delay
     *   }
     * });
     *
     * @returns self
     */
    timeout(timeout) {
      this.flags.timeout = timeout;
      return this;
    }
    /**
     * Adds a listener that will be fired when any event is emitted. The event name is passed as the first argument to the
     * callback.
     *
     * @example
     * socket.onAny((event, ...args) => {
     *   console.log(`got ${event}`);
     * });
     *
     * @param listener
     */
    onAny(listener) {
      this._anyListeners = this._anyListeners || [];
      this._anyListeners.push(listener);
      return this;
    }
    /**
     * Adds a listener that will be fired when any event is emitted. The event name is passed as the first argument to the
     * callback. The listener is added to the beginning of the listeners array.
     *
     * @example
     * socket.prependAny((event, ...args) => {
     *   console.log(`got event ${event}`);
     * });
     *
     * @param listener
     */
    prependAny(listener) {
      this._anyListeners = this._anyListeners || [];
      this._anyListeners.unshift(listener);
      return this;
    }
    /**
     * Removes the listener that will be fired when any event is emitted.
     *
     * @example
     * const catchAllListener = (event, ...args) => {
     *   console.log(`got event ${event}`);
     * }
     *
     * socket.onAny(catchAllListener);
     *
     * // remove a specific listener
     * socket.offAny(catchAllListener);
     *
     * // or remove all listeners
     * socket.offAny();
     *
     * @param listener
     */
    offAny(listener) {
      if (!this._anyListeners) {
        return this;
      }
      if (listener) {
        const listeners = this._anyListeners;
        for (let i = 0; i < listeners.length; i++) {
          if (listener === listeners[i]) {
            listeners.splice(i, 1);
            return this;
          }
        }
      } else {
        this._anyListeners = [];
      }
      return this;
    }
    /**
     * Returns an array of listeners that are listening for any event that is specified. This array can be manipulated,
     * e.g. to remove listeners.
     */
    listenersAny() {
      return this._anyListeners || [];
    }
    /**
     * Adds a listener that will be fired when any event is emitted. The event name is passed as the first argument to the
     * callback.
     *
     * Note: acknowledgements sent to the server are not included.
     *
     * @example
     * socket.onAnyOutgoing((event, ...args) => {
     *   console.log(`sent event ${event}`);
     * });
     *
     * @param listener
     */
    onAnyOutgoing(listener) {
      this._anyOutgoingListeners = this._anyOutgoingListeners || [];
      this._anyOutgoingListeners.push(listener);
      return this;
    }
    /**
     * Adds a listener that will be fired when any event is emitted. The event name is passed as the first argument to the
     * callback. The listener is added to the beginning of the listeners array.
     *
     * Note: acknowledgements sent to the server are not included.
     *
     * @example
     * socket.prependAnyOutgoing((event, ...args) => {
     *   console.log(`sent event ${event}`);
     * });
     *
     * @param listener
     */
    prependAnyOutgoing(listener) {
      this._anyOutgoingListeners = this._anyOutgoingListeners || [];
      this._anyOutgoingListeners.unshift(listener);
      return this;
    }
    /**
     * Removes the listener that will be fired when any event is emitted.
     *
     * @example
     * const catchAllListener = (event, ...args) => {
     *   console.log(`sent event ${event}`);
     * }
     *
     * socket.onAnyOutgoing(catchAllListener);
     *
     * // remove a specific listener
     * socket.offAnyOutgoing(catchAllListener);
     *
     * // or remove all listeners
     * socket.offAnyOutgoing();
     *
     * @param [listener] - the catch-all listener (optional)
     */
    offAnyOutgoing(listener) {
      if (!this._anyOutgoingListeners) {
        return this;
      }
      if (listener) {
        const listeners = this._anyOutgoingListeners;
        for (let i = 0; i < listeners.length; i++) {
          if (listener === listeners[i]) {
            listeners.splice(i, 1);
            return this;
          }
        }
      } else {
        this._anyOutgoingListeners = [];
      }
      return this;
    }
    /**
     * Returns an array of listeners that are listening for any event that is specified. This array can be manipulated,
     * e.g. to remove listeners.
     */
    listenersAnyOutgoing() {
      return this._anyOutgoingListeners || [];
    }
    /**
     * Notify the listeners for each packet sent
     *
     * @param packet
     *
     * @private
     */
    notifyOutgoingListeners(packet) {
      if (this._anyOutgoingListeners && this._anyOutgoingListeners.length) {
        const listeners = this._anyOutgoingListeners.slice();
        for (const listener of listeners) {
          listener.apply(this, packet.data);
        }
      }
    }
  };

  // node_modules/socket.io-client/build/esm/contrib/backo2.js
  function Backoff(opts) {
    opts = opts || {};
    this.ms = opts.min || 100;
    this.max = opts.max || 1e4;
    this.factor = opts.factor || 2;
    this.jitter = opts.jitter > 0 && opts.jitter <= 1 ? opts.jitter : 0;
    this.attempts = 0;
  }
  Backoff.prototype.duration = function() {
    var ms = this.ms * Math.pow(this.factor, this.attempts++);
    if (this.jitter) {
      var rand = Math.random();
      var deviation = Math.floor(rand * this.jitter * ms);
      ms = (Math.floor(rand * 10) & 1) == 0 ? ms - deviation : ms + deviation;
    }
    return Math.min(ms, this.max) | 0;
  };
  Backoff.prototype.reset = function() {
    this.attempts = 0;
  };
  Backoff.prototype.setMin = function(min) {
    this.ms = min;
  };
  Backoff.prototype.setMax = function(max) {
    this.max = max;
  };
  Backoff.prototype.setJitter = function(jitter) {
    this.jitter = jitter;
  };

  // node_modules/socket.io-client/build/esm/manager.js
  var Manager = class extends Emitter {
    constructor(uri, opts) {
      var _a;
      super();
      this.nsps = {};
      this.subs = [];
      if (uri && "object" === typeof uri) {
        opts = uri;
        uri = void 0;
      }
      opts = opts || {};
      opts.path = opts.path || "/socket.io";
      this.opts = opts;
      installTimerFunctions(this, opts);
      this.reconnection(opts.reconnection !== false);
      this.reconnectionAttempts(opts.reconnectionAttempts || Infinity);
      this.reconnectionDelay(opts.reconnectionDelay || 1e3);
      this.reconnectionDelayMax(opts.reconnectionDelayMax || 5e3);
      this.randomizationFactor((_a = opts.randomizationFactor) !== null && _a !== void 0 ? _a : 0.5);
      this.backoff = new Backoff({
        min: this.reconnectionDelay(),
        max: this.reconnectionDelayMax(),
        jitter: this.randomizationFactor()
      });
      this.timeout(null == opts.timeout ? 2e4 : opts.timeout);
      this._readyState = "closed";
      this.uri = uri;
      const _parser = opts.parser || esm_exports;
      this.encoder = new _parser.Encoder();
      this.decoder = new _parser.Decoder();
      this._autoConnect = opts.autoConnect !== false;
      if (this._autoConnect)
        this.open();
    }
    reconnection(v) {
      if (!arguments.length)
        return this._reconnection;
      this._reconnection = !!v;
      if (!v) {
        this.skipReconnect = true;
      }
      return this;
    }
    reconnectionAttempts(v) {
      if (v === void 0)
        return this._reconnectionAttempts;
      this._reconnectionAttempts = v;
      return this;
    }
    reconnectionDelay(v) {
      var _a;
      if (v === void 0)
        return this._reconnectionDelay;
      this._reconnectionDelay = v;
      (_a = this.backoff) === null || _a === void 0 ? void 0 : _a.setMin(v);
      return this;
    }
    randomizationFactor(v) {
      var _a;
      if (v === void 0)
        return this._randomizationFactor;
      this._randomizationFactor = v;
      (_a = this.backoff) === null || _a === void 0 ? void 0 : _a.setJitter(v);
      return this;
    }
    reconnectionDelayMax(v) {
      var _a;
      if (v === void 0)
        return this._reconnectionDelayMax;
      this._reconnectionDelayMax = v;
      (_a = this.backoff) === null || _a === void 0 ? void 0 : _a.setMax(v);
      return this;
    }
    timeout(v) {
      if (!arguments.length)
        return this._timeout;
      this._timeout = v;
      return this;
    }
    /**
     * Starts trying to reconnect if reconnection is enabled and we have not
     * started reconnecting yet
     *
     * @private
     */
    maybeReconnectOnOpen() {
      if (!this._reconnecting && this._reconnection && this.backoff.attempts === 0) {
        this.reconnect();
      }
    }
    /**
     * Sets the current transport `socket`.
     *
     * @param {Function} fn - optional, callback
     * @return self
     * @public
     */
    open(fn) {
      if (~this._readyState.indexOf("open"))
        return this;
      this.engine = new Socket(this.uri, this.opts);
      const socket2 = this.engine;
      const self2 = this;
      this._readyState = "opening";
      this.skipReconnect = false;
      const openSubDestroy = on(socket2, "open", function() {
        self2.onopen();
        fn && fn();
      });
      const onError = (err) => {
        this.cleanup();
        this._readyState = "closed";
        this.emitReserved("error", err);
        if (fn) {
          fn(err);
        } else {
          this.maybeReconnectOnOpen();
        }
      };
      const errorSub = on(socket2, "error", onError);
      if (false !== this._timeout) {
        const timeout = this._timeout;
        const timer = this.setTimeoutFn(() => {
          openSubDestroy();
          onError(new Error("timeout"));
          socket2.close();
        }, timeout);
        if (this.opts.autoUnref) {
          timer.unref();
        }
        this.subs.push(() => {
          this.clearTimeoutFn(timer);
        });
      }
      this.subs.push(openSubDestroy);
      this.subs.push(errorSub);
      return this;
    }
    /**
     * Alias for open()
     *
     * @return self
     * @public
     */
    connect(fn) {
      return this.open(fn);
    }
    /**
     * Called upon transport open.
     *
     * @private
     */
    onopen() {
      this.cleanup();
      this._readyState = "open";
      this.emitReserved("open");
      const socket2 = this.engine;
      this.subs.push(
        on(socket2, "ping", this.onping.bind(this)),
        on(socket2, "data", this.ondata.bind(this)),
        on(socket2, "error", this.onerror.bind(this)),
        on(socket2, "close", this.onclose.bind(this)),
        // @ts-ignore
        on(this.decoder, "decoded", this.ondecoded.bind(this))
      );
    }
    /**
     * Called upon a ping.
     *
     * @private
     */
    onping() {
      this.emitReserved("ping");
    }
    /**
     * Called with data.
     *
     * @private
     */
    ondata(data) {
      try {
        this.decoder.add(data);
      } catch (e) {
        this.onclose("parse error", e);
      }
    }
    /**
     * Called when parser fully decodes a packet.
     *
     * @private
     */
    ondecoded(packet) {
      nextTick(() => {
        this.emitReserved("packet", packet);
      }, this.setTimeoutFn);
    }
    /**
     * Called upon socket error.
     *
     * @private
     */
    onerror(err) {
      this.emitReserved("error", err);
    }
    /**
     * Creates a new socket for the given `nsp`.
     *
     * @return {Socket}
     * @public
     */
    socket(nsp, opts) {
      let socket2 = this.nsps[nsp];
      if (!socket2) {
        socket2 = new Socket2(this, nsp, opts);
        this.nsps[nsp] = socket2;
      } else if (this._autoConnect && !socket2.active) {
        socket2.connect();
      }
      return socket2;
    }
    /**
     * Called upon a socket close.
     *
     * @param socket
     * @private
     */
    _destroy(socket2) {
      const nsps = Object.keys(this.nsps);
      for (const nsp of nsps) {
        const socket3 = this.nsps[nsp];
        if (socket3.active) {
          return;
        }
      }
      this._close();
    }
    /**
     * Writes a packet.
     *
     * @param packet
     * @private
     */
    _packet(packet) {
      const encodedPackets = this.encoder.encode(packet);
      for (let i = 0; i < encodedPackets.length; i++) {
        this.engine.write(encodedPackets[i], packet.options);
      }
    }
    /**
     * Clean up transport subscriptions and packet buffer.
     *
     * @private
     */
    cleanup() {
      this.subs.forEach((subDestroy) => subDestroy());
      this.subs.length = 0;
      this.decoder.destroy();
    }
    /**
     * Close the current socket.
     *
     * @private
     */
    _close() {
      this.skipReconnect = true;
      this._reconnecting = false;
      this.onclose("forced close");
    }
    /**
     * Alias for close()
     *
     * @private
     */
    disconnect() {
      return this._close();
    }
    /**
     * Called when:
     *
     * - the low-level engine is closed
     * - the parser encountered a badly formatted packet
     * - all sockets are disconnected
     *
     * @private
     */
    onclose(reason, description) {
      var _a;
      this.cleanup();
      (_a = this.engine) === null || _a === void 0 ? void 0 : _a.close();
      this.backoff.reset();
      this._readyState = "closed";
      this.emitReserved("close", reason, description);
      if (this._reconnection && !this.skipReconnect) {
        this.reconnect();
      }
    }
    /**
     * Attempt a reconnection.
     *
     * @private
     */
    reconnect() {
      if (this._reconnecting || this.skipReconnect)
        return this;
      const self2 = this;
      if (this.backoff.attempts >= this._reconnectionAttempts) {
        this.backoff.reset();
        this.emitReserved("reconnect_failed");
        this._reconnecting = false;
      } else {
        const delay = this.backoff.duration();
        this._reconnecting = true;
        const timer = this.setTimeoutFn(() => {
          if (self2.skipReconnect)
            return;
          this.emitReserved("reconnect_attempt", self2.backoff.attempts);
          if (self2.skipReconnect)
            return;
          self2.open((err) => {
            if (err) {
              self2._reconnecting = false;
              self2.reconnect();
              this.emitReserved("reconnect_error", err);
            } else {
              self2.onreconnect();
            }
          });
        }, delay);
        if (this.opts.autoUnref) {
          timer.unref();
        }
        this.subs.push(() => {
          this.clearTimeoutFn(timer);
        });
      }
    }
    /**
     * Called upon successful reconnect.
     *
     * @private
     */
    onreconnect() {
      const attempt = this.backoff.attempts;
      this._reconnecting = false;
      this.backoff.reset();
      this.emitReserved("reconnect", attempt);
    }
  };

  // node_modules/socket.io-client/build/esm/index.js
  var cache = {};
  function lookup2(uri, opts) {
    if (typeof uri === "object") {
      opts = uri;
      uri = void 0;
    }
    opts = opts || {};
    const parsed = url(uri, opts.path || "/socket.io");
    const source = parsed.source;
    const id = parsed.id;
    const path = parsed.path;
    const sameNamespace = cache[id] && path in cache[id]["nsps"];
    const newConnection = opts.forceNew || opts["force new connection"] || false === opts.multiplex || sameNamespace;
    let io;
    if (newConnection) {
      io = new Manager(source, opts);
    } else {
      if (!cache[id]) {
        cache[id] = new Manager(source, opts);
      }
      io = cache[id];
    }
    if (parsed.query && !opts.query) {
      opts.query = parsed.queryKey;
    }
    return io.socket(parsed.path, opts);
  }
  Object.assign(lookup2, {
    Manager,
    Socket: Socket2,
    io: lookup2,
    connect: lookup2
  });

  // ../shared/characters.ts
  var CHAR_PALETTE = [
    null,
    // 0 empty / transparent
    "#050508",
    // 1 near-black navy — outlines and hair
    "#1a1a2e",
    // 2 deep violet shadow
    "#4a6fa5",
    // 3 cold teal
    "#8a8aa8",
    // 4 dim slate
    "#e8eaf2",
    // 5 bone white — skin and highlights
    "#f5a623",
    // 6 amber warm accent
    "#5a1a1a"
    // 7 dark burgundy
  ];
  var EMPTY = ".";
  function grid(rows) {
    return rows.map(
      (row) => [...row].map((ch) => {
        if (ch === EMPTY) return 0;
        const n = Number(ch);
        return Number.isFinite(n) && n >= 0 && n < 8 ? n : 0;
      })
    );
  }
  function sprite(id, name, claim, rows) {
    if (rows.some((row) => row.length !== 16)) {
      throw new Error(`character sprite ${id}: every row must be exactly 16 cells`);
    }
    return { id, gridSize: 16, pixels: grid(rows), name, claim };
  }
  var DEFAULT_PLAYER = sprite(
    "player_default",
    "You",
    "I am here.",
    [
      "................",
      // 0
      "................",
      // 1
      "..1111111111....",
      // 2  hair
      ".115555555511...",
      // 3  face
      ".115115511511...",
      // 4  eyes
      ".115115511511...",
      // 5
      ".115551155511...",
      // 6  mouth
      ".115555555511...",
      // 7
      "..1111111111....",
      // 8  jaw
      "...44444444.....",
      // 9  neck (dim slate)
      "..444444444444..",
      // 10 shoulders
      ".44444444444444.",
      // 11
      "................",
      // 12
      "................",
      // 13
      "................",
      // 14
      "................"
      // 15
    ]
  );
  var NPC_SPRITES = {
    child: sprite(
      "child",
      "The Child",
      "Can we all go home together, please?",
      [
        "................",
        // 0
        "..1111111111....",
        // 1  big hair top
        "1111555555551111",
        // 2  hair sides + face (pigtail shape)
        "1111511551151111",
        // 3  wide eyes
        "1111511551151111",
        // 4
        "1111555115551111",
        // 5  small mouth
        "1111555555551111",
        // 6
        "..1111111111....",
        // 7  jaw
        "...44444444.....",
        // 8  neck
        "..444444444444..",
        // 9  shoulders
        ".64444444444446.",
        // 10 amber ribbon at the edges
        "................",
        // 11
        "................",
        // 12
        "................",
        // 13
        "................",
        // 14
        "................"
        // 15
      ]
    ),
    number: sprite(
      "number",
      "Number",
      "I can predict exactly how this ends.",
      [
        "................",
        // 0
        "................",
        // 1
        "..1111111111....",
        // 2  hair
        ".115555555511...",
        // 3  face
        ".115441144511...",
        // 4  glasses (dim slate)
        ".115441144511...",
        // 5
        ".115551155511...",
        // 6  mouth
        ".115555555511...",
        // 7
        "..333333333333..",
        // 8  cold teal shadow / collar
        "....44444444....",
        // 9  thin shoulders
        "....44444444....",
        // 10
        "................",
        // 11
        "................",
        // 12
        "................",
        // 13
        "................",
        // 14
        "................"
        // 15
      ]
    ),
    former_winner: sprite(
      "former_winner",
      "The Former Winner",
      "I walked out that door once. I came back.",
      [
        "................",
        // 0
        "................",
        // 1
        "..1111111111....",
        // 2  hair
        ".115555555511...",
        // 3  face
        ".115115511511...",
        // 4  eyes
        ".115115511511...",
        // 5
        ".115555566511...",
        // 6  slight amber smile
        ".115555555511...",
        // 7
        "..1111111111....",
        // 8  jaw
        "...44444444.....",
        // 9  neck
        "..664444444466..",
        // 10 amber collar
        "..664444444466..",
        // 11 amber collar bottom
        "................",
        // 12
        "................",
        // 13
        "................",
        // 14
        "................"
        // 15
      ]
    ),
    missing_one: sprite(
      "missing_one",
      "The Missing One",
      "My name was on the first winner's list.",
      [
        "................",
        // 0
        "................",
        // 1
        "..1111111111....",
        // 2  hair
        ".114444444411...",
        // 3  faded dim-slate face
        ".114114411411...",
        // 4  eyes
        ".114114411411...",
        // 5
        ".114441144411...",
        // 6  small mouth
        ".114444444411...",
        // 7
        "..1111111111....",
        // 8  jaw
        "...44444444.....",
        // 9  neck
        "..44111111444444",
        // 10 tattered shoulders
        ".44444411111144.",
        // 11
        "................",
        // 12
        "................",
        // 13
        "................",
        // 14
        "................"
        // 15
      ]
    ),
    echo: sprite(
      "echo",
      "Echo",
      "You have heard me before, somewhere.",
      [
        "................",
        // 0
        "................",
        // 1
        "..1111111111....",
        // 2  hair
        ".113333333311...",
        // 3  cold teal face
        ".113114411311...",
        // 4  eyes (dim slate)
        ".113114411311...",
        // 5
        ".113333333311...",
        // 6  mouth
        "..1111111111....",
        // 7  jaw
        "..444444444444..",
        // 8  slate echo shadow below
        "...44444444.....",
        // 9
        "....44444444....",
        // 10
        "....44444444....",
        // 11
        "................",
        // 12
        "................",
        // 13
        "................",
        // 14
        "................"
        // 15
      ]
    )
  };

  // src/audio.ts
  var STORAGE_VOLUME_KEY = "glass-between:volume";
  var STORAGE_MUTED_KEY = "glass-between:muted";
  var DEFAULT_VOLUME = 0.5;
  var DRONE_BASE_GAIN = 0.03;
  var LULLABY_NOTES = [
    { freq: 659.25, dur: 0.5 },
    // E5
    { freq: 587.33, dur: 0.5 },
    // D5
    { freq: 523.25, dur: 0.5 },
    // C5
    { freq: 587.33, dur: 0.3 },
    // D5
    { freq: 523.25, dur: 0.2 },
    // C5
    { freq: 466.16, dur: 0.5 },
    // A#4 — chromatic step, slightly unsettled
    { freq: 523.25, dur: 0.5 },
    // C5
    { freq: 392, dur: 1 }
    // G4 — low, unresolved
  ];
  var LULLABY_DETUNE = 8;
  var LULLABY_NOTE_GAIN = 0.04;
  function lullabyPhraseLength() {
    return LULLABY_NOTES.reduce((acc, note) => acc + note.dur, 0);
  }
  var AudioSystem = class {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.started = false;
      this.volume = DEFAULT_VOLUME;
      this.muted = false;
      // Base drone (started by ensureAudio)
      this.droneOsc = null;
      this.droneGain = null;
      this.droneLfo = null;
      this.droneLfoGain = null;
      // Ambience layers (playAmbience / stopAmbience)
      this.ambienceLayers = [];
      this.ambienceRunning = false;
      // Lullaby state
      this.lullabyRunning = false;
      this.lullabyTimer = null;
      this.lullabyNodes = [];
      this.loadSettings();
    }
    // ------------------------------------------------------------------
    // Settings — persisted to localStorage so a persistence layer can
    // read via getVolume()/isMuted() and write via setVolume()/setMuted().
    // ------------------------------------------------------------------
    loadSettings() {
      try {
        const raw = localStorage.getItem(STORAGE_VOLUME_KEY);
        if (raw !== null) {
          const parsed = parseFloat(raw);
          if (!isNaN(parsed)) {
            this.volume = Math.max(0, Math.min(1, parsed));
          }
        }
        const rawMuted = localStorage.getItem(STORAGE_MUTED_KEY);
        if (rawMuted !== null) {
          this.muted = rawMuted === "true";
        }
      } catch {
      }
    }
    persist() {
      try {
        localStorage.setItem(STORAGE_VOLUME_KEY, String(this.volume));
        localStorage.setItem(STORAGE_MUTED_KEY, String(this.muted));
      } catch {
      }
    }
    applyMasterGain() {
      if (!this.masterGain || !this.ctx) return;
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.1
      );
    }
    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      this.persist();
      this.applyMasterGain();
    }
    setMuted(m) {
      this.muted = m;
      this.persist();
      this.applyMasterGain();
      const now = this.ctx ? this.ctx.currentTime : 0;
      if (this.droneGain) {
        this.droneGain.gain.setTargetAtTime(m ? 0 : DRONE_BASE_GAIN, now, 0.2);
      }
      for (const layer of this.ambienceLayers) {
        layer.gain.gain.setTargetAtTime(m ? 0 : layer.baseGain, now, 0.2);
      }
    }
    getVolume() {
      return this.volume;
    }
    isMuted() {
      return this.muted;
    }
    // ------------------------------------------------------------------
    // Initialisation
    // ------------------------------------------------------------------
    ensureAudio() {
      if (this.started && this.ctx) return;
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime
      );
      this.masterGain.connect(this.ctx.destination);
      this.startDrone();
      this.started = true;
    }
    startDrone() {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      this.droneOsc = this.ctx.createOscillator();
      this.droneOsc.type = "sine";
      this.droneOsc.frequency.setValueAtTime(110, now);
      this.droneLfo = this.ctx.createOscillator();
      this.droneLfo.frequency.setValueAtTime(0.06, now);
      this.droneLfoGain = this.ctx.createGain();
      this.droneLfoGain.gain.setValueAtTime(8, now);
      this.droneLfo.connect(this.droneLfoGain);
      this.droneLfoGain.connect(this.droneOsc.frequency);
      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.setValueAtTime(
        this.muted ? 0 : DRONE_BASE_GAIN,
        now
      );
      this.droneOsc.connect(this.droneGain);
      this.droneGain.connect(this.masterGain);
      this.droneOsc.start(now);
      this.droneLfo.start(now);
    }
    // ------------------------------------------------------------------
    // Voice processing — bandpass filter + slight detune ("through glass")
    // ------------------------------------------------------------------
    applyVoiceFilter(oscillator) {
      if (!this.ctx) throw new Error("AudioSystem: call ensureAudio() first");
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1200, this.ctx.currentTime);
      filter.Q.setValueAtTime(2, this.ctx.currentTime);
      oscillator.detune.setValueAtTime(15, this.ctx.currentTime);
      oscillator.connect(filter);
      return filter;
    }
    // ------------------------------------------------------------------
    // One-shot voices / effects (backward-compatible names)
    // ------------------------------------------------------------------
    playVoiceTone() {
      if (!this.ctx || this.muted) return;
      this.ensureAudio();
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(330, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.15);
      const filter = this.applyVoiceFilter(osc);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.4);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.4);
    }
    playGlassCrack() {
      if (!this.ctx || this.muted) return;
      this.ensureAudio();
      const now = this.ctx.currentTime;
      const bufferSize = this.ctx.sampleRate * 0.3;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-(i / bufferSize) * 6);
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.3);
      noise.connect(gain);
      gain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.3);
    }
    playButtonClick() {
      if (!this.ctx || this.muted) return;
      this.ensureAudio();
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(600, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.08);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.08);
    }
    // ------------------------------------------------------------------
    // Ambience layers — extra low-frequency layers that swell and recede
    // ------------------------------------------------------------------
    playAmbience() {
      if (this.ambienceRunning) return;
      this.ensureAudio();
      const mutedScale = this.muted ? 0 : 1;
      this.ambienceLayers = [
        this.addAmbienceLayer(55, 0.015 * mutedScale, 0.05),
        // A1 sub
        this.addAmbienceLayer(110.01, 0.01 * mutedScale, 0.07),
        // near-unison drone
        this.addAmbienceLayer(82.41, 8e-3 * mutedScale, 0.04)
        // E2
      ];
      this.ambienceRunning = true;
    }
    stopAmbience() {
      if (!this.ambienceRunning) return;
      const now = this.ctx ? this.ctx.currentTime : 0;
      for (const layer of this.ambienceLayers) {
        try {
          layer.lfoGain.gain.cancelScheduledValues(now);
          layer.lfo.stop(now);
          layer.osc.stop(now);
        } catch {
        }
      }
      this.ambienceLayers = [];
      this.ambienceRunning = false;
    }
    addAmbienceLayer(freq, baseGain, rate) {
      if (!this.ctx || !this.masterGain) {
        throw new Error("AudioSystem: call ensureAudio() first");
      }
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(baseGain, now);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      const lfo = this.ctx.createOscillator();
      lfo.frequency.setValueAtTime(rate, now);
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.setValueAtTime(baseGain * 0.5, now);
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      lfo.start(now);
      return { osc, gain, lfo, lfoGain, baseGain };
    }
    // ------------------------------------------------------------------
    // Lullaby — looping melody with gain envelopes
    // ------------------------------------------------------------------
    playLullaby() {
      if (this.lullabyRunning || !this.ctx) return;
      this.ensureAudio();
      this.lullabyRunning = true;
      const phraseLength = lullabyPhraseLength();
      const start = this.ctx.currentTime;
      const schedulePhrase = (phraseStart) => {
        if (!this.lullabyRunning) return;
        let t = phraseStart;
        for (const note of LULLABY_NOTES) {
          this.playLullabyNote(t, note.freq, note.dur);
          t += note.dur;
        }
        const next = phraseStart + phraseLength;
        this.pruneLullabyNodes(next);
        this.lullabyTimer = window.setTimeout(
          () => schedulePhrase(next),
          (next - this.ctx.currentTime) * 1e3
        );
      };
      schedulePhrase(start);
    }
    stopLullaby() {
      this.lullabyRunning = false;
      if (this.lullabyTimer !== null) {
        clearTimeout(this.lullabyTimer);
        this.lullabyTimer = null;
      }
      const now = this.ctx ? this.ctx.currentTime : 0;
      for (const node of this.lullabyNodes) {
        try {
          if (node.stopAt > now) node.osc.stop(now);
        } catch {
        }
      }
      this.lullabyNodes = [];
    }
    playLullabyNote(when, freq, dur) {
      if (!this.ctx || !this.masterGain) return;
      const release = 0.05;
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc1.type = "sine";
      osc2.type = "sine";
      osc1.frequency.setValueAtTime(freq, when);
      osc2.frequency.setValueAtTime(freq, when);
      osc1.detune.setValueAtTime(-LULLABY_DETUNE, when);
      osc2.detune.setValueAtTime(LULLABY_DETUNE, when);
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(LULLABY_NOTE_GAIN, when + 0.03);
      gain.gain.exponentialRampToValueAtTime(1e-3, when + dur);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(this.masterGain);
      const stop = when + dur + release;
      osc1.start(when);
      osc2.start(when);
      osc1.stop(stop);
      osc2.stop(stop);
      this.lullabyNodes.push({ osc: osc1, stopAt: stop }, { osc: osc2, stopAt: stop });
    }
    pruneLullabyNodes(beforeTime) {
      this.lullabyNodes = this.lullabyNodes.filter(
        (node) => node.stopAt > beforeTime
      );
    }
    // ------------------------------------------------------------------
    // SFX library — all procedural
    // ------------------------------------------------------------------
    playSFX(name) {
      if (!this.ctx || this.muted) return;
      this.ensureAudio();
      switch (name) {
        case "buttonClick":
          this.playButtonClick();
          return;
        case "glassCrack":
          this.playGlassCrack();
          return;
        case "toneLow":
          this.playTone(150, 0.25, 0.05);
          return;
        case "toneHigh":
          this.playTone(900, 0.2, 0.05);
          return;
        case "notification":
          this.playTone(880, 0.12, 0.06);
          window.setTimeout(() => this.playTone(1320, 0.3, 0.05), 150);
          return;
        case "doorCreak":
          this.playDoorCreak();
          return;
        case "paperShuffle":
          this.playPaperShuffle();
          return;
        default:
          return;
      }
    }
    playTone(freq, dur, gainValue) {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(gainValue, now);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dur);
    }
    playDoorCreak() {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.7);
      osc.detune.setValueAtTime(25, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.8);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.8);
      const noise = this.createNoiseBuffer(0.8);
      const source = this.ctx.createBufferSource();
      source.buffer = noise;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(350, now);
      filter.Q.setValueAtTime(1.5, now);
      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.015, now);
      noiseGain.gain.exponentialRampToValueAtTime(1e-3, now + 0.8);
      source.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      source.start(now);
      source.stop(now + 0.8);
    }
    playPaperShuffle() {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const grainCount = 6;
      for (let i = 0; i < grainCount; i++) {
        const grainStart = now + i * 0.05;
        const grainDur = 0.1 + Math.random() * 0.15;
        const buffer = this.createNoiseBuffer(grainDur);
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        const lp = this.ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(800 + Math.random() * 1600, grainStart);
        const gain = this.ctx.createGain();
        const grainGain = 0.018 * (0.5 + Math.random());
        gain.gain.setValueAtTime(0, grainStart);
        gain.gain.linearRampToValueAtTime(grainGain, grainStart + 0.02);
        gain.gain.exponentialRampToValueAtTime(1e-3, grainStart + grainDur);
        source.connect(lp);
        lp.connect(gain);
        gain.connect(this.masterGain);
        source.start(grainStart);
        source.stop(grainStart + grainDur);
      }
    }
    createNoiseBuffer(duration) {
      if (!this.ctx) throw new Error("AudioSystem: call ensureAudio() first");
      const size = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
      const buffer = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < size; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }
  };
  var audioSystem = new AudioSystem();
  function ensureAudio() {
    audioSystem.ensureAudio();
  }
  function playVoiceTone() {
    audioSystem.playVoiceTone();
  }
  function playGlassCrack() {
    audioSystem.playGlassCrack();
  }
  function playButtonClick() {
    audioSystem.playButtonClick();
  }
  function setVolume(v) {
    audioSystem.setVolume(v);
  }
  function setMuted(m) {
    audioSystem.setMuted(m);
  }
  function getVolume() {
    return audioSystem.getVolume();
  }
  function isMuted() {
    return audioSystem.isMuted();
  }

  // src/persistence.ts
  var STORAGE_KEY = "tgib_profile_v1";
  var DEFAULT_VOLUME2 = 0.5;
  var DEFAULT_PROFILE = {
    endingsSeen: [],
    archiveSeen: [],
    settings: { volume: DEFAULT_VOLUME2, muted: false },
    easterEggsSeen: []
  };
  function isStringArray(value2) {
    return Array.isArray(value2) && value2.every((item) => typeof item === "string");
  }
  function isSettings(value2) {
    return typeof value2 === "object" && value2 !== null && typeof value2.volume === "number" && typeof value2.muted === "boolean";
  }
  function isPixelCharacter(value2) {
    const c = value2;
    return typeof c === "object" && c !== null && c.gridSize !== void 0 && Array.isArray(c.pixels) && typeof c.name === "string" && typeof c.claim === "string";
  }
  function cloneProfile(profile) {
    return {
      playerName: profile.playerName,
      character: profile.character ? {
        ...profile.character,
        pixels: profile.character.pixels.map((row) => [...row])
      } : null,
      endingsSeen: [...profile.endingsSeen],
      archiveSeen: [...profile.archiveSeen],
      settings: { ...profile.settings },
      easterEggsSeen: [...profile.easterEggsSeen]
    };
  }
  var Persistence = class {
    constructor(key = STORAGE_KEY) {
      this.mem = {};
      this.key = key;
      this.profile = this.load();
    }
    // ------------------------------------------------------------------
    // Public API
    // ------------------------------------------------------------------
    load() {
      let parsed = null;
      const raw = this.readRaw();
      if (raw !== null && raw !== "") {
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = null;
        }
      }
      const rawSettings = parsed && parsed.settings ? parsed.settings : void 0;
      const settings = isSettings(rawSettings) ? { volume: this.clampVolume(rawSettings.volume), muted: rawSettings.muted } : { ...DEFAULT_PROFILE.settings };
      this.profile = {
        playerName: typeof parsed?.playerName === "string" ? parsed.playerName : void 0,
        character: isPixelCharacter(parsed?.character) ? parsed.character : null,
        endingsSeen: isStringArray(parsed?.endingsSeen) ? [...parsed.endingsSeen] : [...DEFAULT_PROFILE.endingsSeen],
        archiveSeen: isStringArray(parsed?.archiveSeen) ? [...parsed.archiveSeen] : [...DEFAULT_PROFILE.archiveSeen],
        settings,
        easterEggsSeen: isStringArray(parsed?.easterEggsSeen) ? [...parsed.easterEggsSeen] : [...DEFAULT_PROFILE.easterEggsSeen]
      };
      return cloneProfile(this.profile);
    }
    save(partial) {
      if (partial.playerName !== void 0) this.profile.playerName = partial.playerName;
      if (partial.character !== void 0) this.profile.character = partial.character;
      if (partial.endingsSeen !== void 0) this.profile.endingsSeen = [...partial.endingsSeen];
      if (partial.archiveSeen !== void 0) this.profile.archiveSeen = [...partial.archiveSeen];
      if (partial.settings !== void 0) {
        this.profile.settings = {
          volume: this.clampVolume(partial.settings.volume),
          muted: partial.settings.muted
        };
      }
      if (partial.easterEggsSeen !== void 0) {
        this.profile.easterEggsSeen = [...partial.easterEggsSeen];
      }
      this.persist();
    }
    getCharacter() {
      return this.profile.character ?? null;
    }
    setCharacter(character) {
      this.profile.character = character;
      this.persist();
    }
    recordEnding(endingType) {
      if (endingType && !this.profile.endingsSeen.includes(endingType)) {
        this.profile.endingsSeen = [...this.profile.endingsSeen, endingType];
        this.persist();
      }
    }
    getEndingsSeen() {
      return [...this.profile.endingsSeen];
    }
    recordArchiveDoc(docId) {
      if (docId && !this.profile.archiveSeen.includes(docId)) {
        this.profile.archiveSeen = [...this.profile.archiveSeen, docId];
        this.persist();
      }
    }
    getArchiveSeen() {
      return [...this.profile.archiveSeen];
    }
    recordEasterEgg(id) {
      if (id && !this.profile.easterEggsSeen.includes(id)) {
        this.profile.easterEggsSeen = [...this.profile.easterEggsSeen, id];
        this.persist();
      }
    }
    getSettings() {
      return { ...this.profile.settings };
    }
    setSettings(settings) {
      this.profile.settings = {
        volume: this.clampVolume(settings.volume),
        muted: settings.muted
      };
      this.persist();
    }
    clear() {
      this.profile = {
        playerName: void 0,
        character: null,
        endingsSeen: [],
        archiveSeen: [],
        settings: { ...DEFAULT_PROFILE.settings },
        easterEggsSeen: []
      };
      this.removeRaw();
    }
    // ------------------------------------------------------------------
    // Storage
    // ------------------------------------------------------------------
    persist() {
      this.writeRaw(JSON.stringify(this.profile));
    }
    clampVolume(value2) {
      return Number.isFinite(value2) ? Math.max(0, Math.min(1, value2)) : DEFAULT_VOLUME2;
    }
    readRaw() {
      try {
        return localStorage.getItem(this.key);
      } catch {
        return this.mem[this.key] ?? null;
      }
    }
    writeRaw(value2) {
      try {
        localStorage.setItem(this.key, value2);
      } catch {
        this.mem[this.key] = value2;
      }
    }
    removeRaw() {
      try {
        localStorage.removeItem(this.key);
      } catch {
        delete this.mem[this.key];
      }
    }
  };
  var persistence = new Persistence();

  // src/character-maker.ts
  var DEFAULT_GRID_SIZE = 16;
  var MAX_CELL_SIZE = 20;
  var MIN_CELL_SIZE = 6;
  var MAX_CANVAS_SIZE = 360;
  var UNDO_LIMIT = 50;
  var NAME_MAXLEN = 24;
  var CLAIM_MAXLEN = 80;
  var EMPTY2 = 0;
  var DRAWABLE_INDEXES = [1, 2, 3, 4, 5, 6, 7];
  var TEMPLATE_LABELS = {
    blank: "Blank",
    body: "Body",
    bob_hair: "Bob hair",
    long_hair: "Long hair",
    hood: "Hood"
  };
  var COLOR_NAMES = [
    "navy",
    "deep violet",
    "cold teal",
    "dim slate",
    "bone white",
    "amber",
    "dark burgundy"
  ];
  function grid16(rows) {
    return rows.map(
      (row) => [...row].map((ch) => ch === "1" ? 1 : 0)
    );
  }
  var STARTER_TEMPLATES = {
    blank: Array.from({ length: 16 }, () => Array(16).fill(EMPTY2)),
    body: grid16([
      "................",
      "................",
      "................",
      ".11........11...",
      ".11........11...",
      ".11........11...",
      ".11........11...",
      ".11111111111....",
      "...11111111.....",
      "....111111......",
      "...11111111.....",
      "..1111111111....",
      "................",
      "................",
      "................",
      "................"
    ]),
    bob_hair: grid16([
      "................",
      "..1111111111....",
      ".11........11...",
      ".11........11...",
      ".11........11...",
      ".11........11...",
      ".11........11...",
      "..1111111111....",
      "...11111111.....",
      "....111111......",
      "...11111111.....",
      "..1111111111....",
      "................",
      "................",
      "................",
      "................"
    ]),
    long_hair: grid16([
      "................",
      "..1111111111....",
      "111........1111.",
      "11............11",
      "11............11",
      "11............11",
      "11............11",
      "11111111111111..",
      "...11111111.....",
      "....111111......",
      "...11111111.....",
      "..1111111111....",
      "................",
      "................",
      "................",
      "................"
    ]),
    hood: grid16([
      "................",
      "..1111111111....",
      "11111111111111..",
      "11............11",
      "11............11",
      "11............11",
      "11............11",
      "11............11",
      "...11111111.....",
      "....111111......",
      "...11111111.....",
      "..1111111111....",
      "................",
      "................",
      "................",
      "................"
    ])
  };
  function copyGrid(pixels) {
    return pixels.map((row) => [...row]);
  }
  function emptyGrid(size) {
    return Array.from({ length: size }, () => Array(size).fill(EMPTY2));
  }
  function scaleGrid(pixels, from, to) {
    const out = emptyGrid(to);
    for (let r = 0; r < to; r++) {
      const sr = Math.min(from - 1, Math.floor(r * from / to));
      for (let c = 0; c < to; c++) {
        const sc = Math.min(from - 1, Math.floor(c * from / to));
        out[r][c] = pixels[sr][sc];
      }
    }
    return out;
  }
  function lineCells(r0, c0, r1, c1) {
    const cells = [];
    const dr = r1 - r0;
    const dc = c1 - c0;
    const steps = Math.max(Math.abs(dr), Math.abs(dc));
    for (let i = 0; i <= steps; i++) {
      const t = steps === 0 ? 0 : i / steps;
      cells.push({ r: Math.round(r0 + dr * t), c: Math.round(c0 + dc * t) });
    }
    return cells;
  }
  function floodFill(pixels, size, startR, startC, from, to) {
    if (from === to || pixels[startR][startC] !== from) return;
    const stack = [{ r: startR, c: startC }];
    pixels[startR][startC] = to;
    while (stack.length > 0) {
      const { r, c } = stack.pop();
      if (r > 0 && pixels[r - 1][c] === from) {
        pixels[r - 1][c] = to;
        stack.push({ r: r - 1, c });
      }
      if (r < size - 1 && pixels[r + 1][c] === from) {
        pixels[r + 1][c] = to;
        stack.push({ r: r + 1, c });
      }
      if (c > 0 && pixels[r][c - 1] === from) {
        pixels[r][c - 1] = to;
        stack.push({ r, c: c - 1 });
      }
      if (c < size - 1 && pixels[r][c + 1] === from) {
        pixels[r][c + 1] = to;
        stack.push({ r, c: c + 1 });
      }
    }
  }
  function colorName(idx) {
    return COLOR_NAMES[idx - 1] || "empty";
  }
  var CharacterMaker = class {
    constructor(containerEl, onComplete) {
      this.onEscape = (e) => {
        if (e.key === "Escape") this.close();
      };
      this.onResize = () => this.layoutCanvas();
      this.panelEl = null;
      this.canvasEl = null;
      this.ctx = null;
      this.previewEl = null;
      this.previewCtx = null;
      this.containerPosition = "";
      this.gridSize = DEFAULT_GRID_SIZE;
      this.pixels = emptyGrid(DEFAULT_GRID_SIZE);
      this.undoStack = [];
      this.selectedIndex = 1;
      // navy outline
      this.tool = "pencil";
      this.mirror = false;
      this.isDrawing = false;
      this.lastCell = null;
      this.containerEl = containerEl;
      this.onComplete = onComplete;
    }
    // ------------------------------------------------------------------
    // Public API
    // ------------------------------------------------------------------
    open() {
      if (this.panelEl) return;
      this.containerPosition = this.containerEl.style.position;
      this.containerEl.style.position = "relative";
      this.containerEl.style.overflow = "hidden";
      this.containerEl.innerHTML = this.buildUI();
      this.panelEl = this.containerEl.firstElementChild;
      const canvas2 = this.panelEl.querySelector("#cm-canvas");
      this.canvasEl = canvas2;
      this.ctx = canvas2.getContext("2d");
      this.ctx.imageSmoothingEnabled = false;
      const preview = this.panelEl.querySelector("#cm-preview");
      this.previewEl = preview;
      this.previewCtx = preview.getContext("2d");
      this.previewCtx.imageSmoothingEnabled = false;
      this.buildPalette();
      this.buildTemplates();
      this.bindControls();
      this.layoutCanvas();
      this.redraw();
      document.addEventListener("keydown", this.onEscape);
      window.addEventListener("resize", this.onResize);
    }
    close() {
      document.removeEventListener("keydown", this.onEscape);
      window.removeEventListener("resize", this.onResize);
      this.isDrawing = false;
      this.lastCell = null;
      if (this.panelEl && this.panelEl.parentNode) {
        this.panelEl.parentNode.removeChild(this.panelEl);
      }
      this.panelEl = null;
      this.canvasEl = null;
      this.ctx = null;
      this.previewEl = null;
      this.previewCtx = null;
      this.containerEl.style.position = this.containerPosition;
      this.containerEl.innerHTML = "";
    }
    destroy() {
      this.close();
    }
    // ------------------------------------------------------------------
    // UI construction
    // ------------------------------------------------------------------
    buildUI() {
      return `
<style id="cm-style">
#cm-panel{position:absolute;inset:0;z-index:50;display:flex;flex-direction:column;background:#050508;color:#e8eaf2;font-family:'Courier New',Courier,monospace;font-size:12px;overflow:auto;pointer-events:auto}
#cm-header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;border-bottom:1px solid #b8c4d8;background:#1a1a2e;flex-shrink:0}
#cm-title{color:#f5a623;font-size:13px;letter-spacing:2px;text-transform:uppercase}
#cm-close{background:transparent;color:#e8eaf2;border:1px solid #b8c4d8;border-radius:3px;padding:4px 10px;font-family:'Courier New',monospace;font-size:12px;cursor:pointer}
#cm-close:hover{background:#3a3a5a}
#cm-body{flex:1;padding:10px;overflow:auto;display:flex;flex-direction:column;gap:10px}
#cm-sizebar,#cm-toolbar,#cm-palettebar,#cm-templatbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.cm-label{color:#b8c4d8;font-size:10px;letter-spacing:0.5px;text-transform:uppercase;flex-shrink:0;white-space:nowrap}
.cm-btn{background:#1a1a2e;color:#e8eaf2;border:1px solid #b8c4d8;border-radius:3px;padding:6px 10px;font-family:'Courier New',monospace;font-size:12px;cursor:pointer}
.cm-btn:hover{background:#3a3a5a}
.cm-btn:active{background:#f5a623;color:#050508}
.cm-btn.active{background:#f5a623;color:#050508}
.cm-btn:disabled{opacity:0.5;cursor:not-allowed;filter:grayscale(0.6)}
.cm-tool{background:#1a1a2e;color:#e8eaf2;border:1px solid #b8c4d8;border-radius:4px;padding:7px 10px;font-family:'Courier New',monospace;font-size:11px;cursor:pointer;min-width:60px;text-align:center}
.cm-tool:hover{background:#3a3a5a}
.cm-tool.active{background:#f5a623;color:#050508}
.cm-swatch{width:26px;height:26px;border:2px solid #b8c4d8;border-radius:4px;cursor:pointer}
.cm-swatch:hover{border-color:#f5a623}
.cm-swatch.active{border-color:#f5a623;box-shadow:0 0 0 2px #050508}
#cm-canvas{background:#050508;border:2px solid #b8c4d8;cursor:crosshair;touch-action:none;image-rendering:pixelated;max-width:100%;height:auto;display:block}
#cm-preview{background:#050508;border:1px solid #3a3a5a;image-rendering:pixelated;display:block}
#cm-previewbox{display:flex;flex-direction:column;align-items:center;gap:6px;border:1px solid #3a3a5a;background:#050508;padding:8px;max-width:140px}
input,textarea{width:100%;padding:6px 8px;font-family:'Courier New',monospace;font-size:13px;background:#0a0a0c;color:#e8eaf2;border:1px solid #b8c4d8;border-radius:3px;box-sizing:border-box}
textarea{height:44px;resize:vertical}
.cm-hint{color:#8a8aa8;font-size:10px;margin-top:4px}
.cm-chip{width:20px;height:20px;border-radius:3px;border:1px solid #b8c4d8}
#cm-footer{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #b8c4d8;background:#1a1a2e;flex-shrink:0}
#cm-finish{position:absolute;inset:0;z-index:2;background:rgba(5,5,8,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center}
#cm-finish img{border:1px solid #b8c4d8;background:#050508;image-rendering:pixelated;max-width:260px;max-height:260px}
#cm-save{background:#f5a623;color:#050508;border:none;border-radius:3px;padding:8px 18px;font-family:'Courier New',monospace;font-size:13px;font-weight:bold;cursor:pointer}
#cm-save:hover{background:#e0921d}
</style>
<div id="cm-panel">
  <div id="cm-header">
    <div id="cm-title">Character Maker</div>
    <div id="cm-sizebar" style="display:flex;gap:6px;align-items:center">
      <button type="button" data-cm="size" data-size="16" class="cm-btn">16\xD716</button>
      <button type="button" data-cm="size" data-size="32" class="cm-btn">32\xD732</button>
      <button type="button" data-cm="mirror" class="cm-btn">Mirror: off</button>
      <button id="cm-close" type="button">Close</button>
    </div>
  </div>
  <div id="cm-body">
    <div class="cm-label">Tools</div>
    <div id="cm-toolbar">
      <button type="button" data-cm="tool" data-tool="pencil" class="cm-tool active">Pencil</button>
      <button type="button" data-cm="tool" data-tool="eraser" class="cm-tool">Eraser</button>
      <button type="button" data-cm="tool" data-tool="fill" class="cm-tool">Fill</button>
      <button type="button" data-cm="tool" data-tool="picker" class="cm-tool">Picker</button>
      <button type="button" data-cm="undo" class="cm-btn">\u21B6 Undo</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;align-items:center">
      <canvas id="cm-canvas"></canvas>
      <div style="display:flex;align-items:center;gap:6px">
        <span class="cm-label">Color:</span>
        <span id="cm-chip" class="cm-chip"></span>
        <span id="cm-colorname" class="cm-hint">navy</span>
      </div>
    </div>
    <div id="cm-previewbox">
      <div class="cm-label" style="margin:0 0 4px 0">Live preview</div>
      <canvas id="cm-preview"></canvas>
    </div>
    <div class="cm-label">Palette</div>
    <div id="cm-palettebar"></div>
    <div class="cm-label">Name</div>
    <input id="cm-name" type="text" maxlength="${NAME_MAXLEN}" placeholder="Your name"/>
    <div class="cm-label">Claim (one sentence)</div>
    <textarea id="cm-claim" maxlength="${CLAIM_MAXLEN}" placeholder="I am here."></textarea>
    <div class="cm-hint">Your name and claim appear on your chamber plaque and in Task 1 claims.</div>
    <div class="cm-label">Starter template</div>
    <div id="cm-templatbar"></div>
  </div>
  <div id="cm-footer">
    <button id="cm-cancel" type="button" class="cm-btn">Cancel</button>
    <button id="cm-save" type="button" class="cm-btn">Save character</button>
  </div>
</div>
`;
    }
    buildPalette() {
      const bar = this.panelEl.querySelector("#cm-palettebar");
      for (const idx of DRAWABLE_INDEXES) {
        const sw = document.createElement("button");
        sw.type = "button";
        sw.className = `cm-swatch${idx === this.selectedIndex ? " active" : ""}`;
        sw.style.backgroundColor = CHAR_PALETTE[idx];
        sw.dataset.cmSwatch = String(idx);
        sw.title = `${colorName(idx)} (${CHAR_PALETTE[idx]})`;
        sw.addEventListener("click", () => this.selectIndex(idx));
        bar.appendChild(sw);
      }
    }
    buildTemplates() {
      const bar = this.panelEl.querySelector("#cm-templatbar");
      for (const [id, label] of Object.entries(TEMPLATE_LABELS)) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cm-btn";
        btn.textContent = label;
        btn.dataset.cmTemplate = id;
        btn.addEventListener("click", () => this.loadTemplate(id));
        bar.appendChild(btn);
      }
    }
    // ------------------------------------------------------------------
    // Input handling
    // ------------------------------------------------------------------
    bindControls() {
      const panel = this.panelEl;
      panel.querySelectorAll('[data-cm="size"]').forEach((el) => {
        el.addEventListener("click", () => {
          const size = Number(el.dataset.size);
          this.setGridSize(size);
        });
      });
      panel.querySelector("#cm-mirror").addEventListener("click", () => {
        this.mirror = !this.mirror;
        this.refreshControls();
      });
      panel.querySelectorAll('[data-cm="tool"]').forEach((el) => {
        el.addEventListener("click", () => {
          this.tool = el.dataset.tool;
          this.refreshControls();
        });
      });
      panel.querySelector('[data-cm="undo"]').addEventListener("click", () => this.undo());
      panel.querySelector("#cm-close").addEventListener("click", () => this.close());
      panel.querySelector("#cm-cancel").addEventListener("click", () => this.close());
      panel.querySelector("#cm-save").addEventListener("click", () => this.complete());
      const canvas2 = this.canvasEl;
      canvas2.addEventListener("pointerdown", (e) => this.onPointerDown(e));
      canvas2.addEventListener("pointermove", (e) => this.onPointerMove(e));
      canvas2.addEventListener("pointerup", (e) => this.onPointerUp(e));
      canvas2.addEventListener("pointercancel", () => {
        this.isDrawing = false;
        this.lastCell = null;
      });
      canvas2.addEventListener("contextmenu", (e) => e.preventDefault());
      canvas2.addEventListener("dragstart", (e) => e.preventDefault());
    }
    getCell(clientX, clientY) {
      const canvas2 = this.canvasEl;
      const rect = canvas2.getBoundingClientRect();
      const sx = canvas2.width / rect.width;
      const sy = canvas2.height / rect.height;
      const x = (clientX - rect.left) * sx;
      const y = (clientY - rect.top) * sy;
      const cell = canvas2.height / this.gridSize;
      const r = Math.floor(y / cell);
      const c = Math.floor(x / cell);
      if (r < 0 || r >= this.gridSize || c < 0 || c >= this.gridSize) return null;
      return { r, c };
    }
    onPointerDown(e) {
      if (e.button !== 0) return;
      const cell = this.getCell(e.clientX, e.clientY);
      if (!cell) return;
      this.canvasEl.setPointerCapture(e.pointerId);
      if (this.tool === "fill") {
        this.pushUndo();
        floodFill(
          this.pixels,
          this.gridSize,
          cell.r,
          cell.c,
          this.pixels[cell.r][cell.c],
          this.selectedIndex
        );
        this.redraw();
        return;
      }
      if (this.tool === "picker") {
        this.selectedIndex = this.pixels[cell.r][cell.c];
        this.refreshControls();
        return;
      }
      this.isDrawing = true;
      this.lastCell = null;
      this.pushUndo();
      this.applyCell(cell.r, cell.c);
      this.redraw();
    }
    onPointerMove(e) {
      if (!this.isDrawing) return;
      const cell = this.getCell(e.clientX, e.clientY);
      if (!cell) return;
      if (this.lastCell) {
        for (const step of lineCells(this.lastCell.r, this.lastCell.c, cell.r, cell.c)) {
          this.applyCell(step.r, step.c);
        }
      } else {
        this.applyCell(cell.r, cell.c);
      }
      this.lastCell = cell;
      this.redraw();
    }
    onPointerUp(_e) {
      this.isDrawing = false;
      this.lastCell = null;
      this.canvasEl?.releasePointerCapture(_e.pointerId);
    }
    // ------------------------------------------------------------------
    // Drawing
    // ------------------------------------------------------------------
    applyCell(r, c) {
      const size = this.gridSize;
      const v = this.tool === "eraser" ? EMPTY2 : this.selectedIndex;
      const cells = [[r, c]];
      if (this.mirror && c < size / 2) {
        cells.push([r, size - 1 - c]);
      }
      for (const [rr, cc] of cells) {
        this.pixels[rr][cc] = v;
      }
    }
    pushUndo() {
      this.undoStack.push(copyGrid(this.pixels));
      if (this.undoStack.length > UNDO_LIMIT) {
        this.undoStack.shift();
      }
    }
    undo() {
      if (this.undoStack.length === 0) return;
      this.pixels = this.undoStack.pop();
      this.redraw();
    }
    setGridSize(size) {
      if (size === this.gridSize) return;
      this.pushUndo();
      this.pixels = scaleGrid(this.pixels, this.gridSize, size);
      this.gridSize = size;
      this.layoutCanvas();
      this.redraw();
    }
    loadTemplate(id) {
      const template = STARTER_TEMPLATES[id];
      if (!template) return;
      this.pushUndo();
      this.pixels = this.gridSize === 16 ? copyGrid(template) : scaleGrid(template, 16, this.gridSize);
      this.redraw();
    }
    selectIndex(idx) {
      this.selectedIndex = idx;
      this.tool = "pencil";
      this.refreshControls();
    }
    // ------------------------------------------------------------------
    // Rendering
    // ------------------------------------------------------------------
    layoutCanvas() {
      const canvas2 = this.canvasEl;
      const panel = this.panelEl;
      const avail = Math.min(MAX_CANVAS_SIZE, Math.max(160, panel.clientWidth - 24));
      const cellSize = Math.min(MAX_CELL_SIZE, Math.max(MIN_CELL_SIZE, Math.floor(avail / this.gridSize)));
      const dim = this.gridSize * cellSize;
      canvas2.width = dim;
      canvas2.height = dim;
      const pCell = Math.max(2, Math.floor(128 / this.gridSize));
      const pDim = this.gridSize * pCell;
      const preview = this.previewEl;
      preview.width = pDim;
      preview.height = pDim;
    }
    drawPixels(ctx2, size, cell) {
      ctx2.fillStyle = "#050508";
      ctx2.fillRect(0, 0, size * cell, size * cell);
      for (let r = 0; r < size; r++) {
        const row = this.pixels[r];
        for (let c = 0; c < size; c++) {
          const idx = row[c];
          if (idx === EMPTY2) continue;
          ctx2.fillStyle = CHAR_PALETTE[idx];
          ctx2.fillRect(c * cell, r * cell, cell, cell);
        }
      }
      if (cell >= 6) {
        ctx2.strokeStyle = "#1a1a2e";
        ctx2.lineWidth = 1;
        ctx2.beginPath();
        for (let i = 0; i <= size; i++) {
          const v = Math.floor(i * cell) + 0.5;
          ctx2.moveTo(v, 0);
          ctx2.lineTo(v, size * cell);
          ctx2.moveTo(0, v);
          ctx2.lineTo(size * cell, v);
        }
        ctx2.stroke();
      }
    }
    drawGrid() {
      const canvas2 = this.canvasEl;
      const cell = canvas2.width / this.gridSize;
      this.drawPixels(this.ctx, this.gridSize, cell);
    }
    drawPreview() {
      const preview = this.previewEl;
      const cell = preview.width / this.gridSize;
      this.drawPixels(this.previewCtx, this.gridSize, cell);
    }
    refreshControls() {
      const panel = this.panelEl;
      if (!panel) return;
      panel.querySelectorAll('[data-cm="tool"]').forEach((el) => {
        el.classList.toggle(
          "active",
          el.dataset.tool === this.tool
        );
      });
      const mirrorBtn = panel.querySelector("#cm-mirror");
      if (mirrorBtn) {
        mirrorBtn.textContent = `Mirror: ${this.mirror ? "on" : "off"}`;
        mirrorBtn.classList.toggle("active", this.mirror);
      }
      panel.querySelectorAll('[data-cm="size"]').forEach((el) => {
        el.classList.toggle(
          "active",
          Number(el.dataset.size) === this.gridSize
        );
      });
      const undoBtn = panel.querySelector('[data-cm="undo"]');
      if (undoBtn) undoBtn.disabled = this.undoStack.length === 0;
      panel.querySelectorAll("[data-cm-swatch]").forEach((el) => {
        const swatch = el;
        swatch.classList.toggle("active", Number(swatch.dataset.cmSwatch) === this.selectedIndex);
      });
      const chip = panel.querySelector("#cm-chip");
      const chipLabel = panel.querySelector("#cm-colorname");
      if (chip) chip.style.backgroundColor = CHAR_PALETTE[this.selectedIndex] || "#0a0a0c";
      if (chipLabel) chipLabel.textContent = colorName(this.selectedIndex);
    }
    redraw() {
      this.drawGrid();
      this.drawPreview();
      this.refreshControls();
    }
    // ------------------------------------------------------------------
    // Save / export
    // ------------------------------------------------------------------
    exportPng() {
      const off = document.createElement("canvas");
      off.width = this.gridSize;
      off.height = this.gridSize;
      const ctx2 = off.getContext("2d");
      ctx2.imageSmoothingEnabled = false;
      for (let r = 0; r < this.gridSize; r++) {
        for (let c = 0; c < this.gridSize; c++) {
          const idx = this.pixels[r][c];
          if (idx === EMPTY2) continue;
          ctx2.fillStyle = CHAR_PALETTE[idx];
          ctx2.fillRect(c, r, 1, 1);
        }
      }
      return off.toDataURL("image/png");
    }
    complete() {
      const nameInput = this.panelEl.querySelector("#cm-name");
      const claimInput = this.panelEl.querySelector("#cm-claim");
      const name = (nameInput?.value || "").trim() || "Participant";
      const claim = (claimInput?.value || "").trim() || "I am here.";
      const dataUrl = this.exportPng();
      this.showFinish(dataUrl, () => {
        const character = {
          gridSize: this.gridSize,
          pixels: copyGrid(this.pixels),
          name,
          claim
        };
        this.onComplete(character);
        this.close();
      });
    }
    showFinish(dataUrl, onFinish) {
      const overlay = document.createElement("div");
      overlay.id = "cm-finish";
      overlay.innerHTML = `
      <div>
        <div style="color:#f5a623;font-size:12px;letter-spacing:1px;text-transform:uppercase;margin-bottom:10px;">Character exported</div>
        <img id="cm-finish-img" alt="Your pixel character" />
        <div style="color:#b8c4d8;font-size:11px;margin-top:6px;">${this.gridSize}\xD7${this.gridSize} px PNG \u2014 right-click or long-press to save the image</div>
      </div>
      <div style="display:flex;gap:10px;">
        <button type="button" data-cm="finish" class="cm-btn" id="cm-finish-btn">Finish</button>
        <button type="button" data-cm="back" class="cm-btn">Back</button>
      </div>
    `;
      const img = overlay.querySelector("#cm-finish-img");
      img.src = dataUrl;
      overlay.querySelector('[data-cm="finish"]').addEventListener("click", () => onFinish());
      overlay.querySelector('[data-cm="back"]').addEventListener("click", () => overlay.remove());
      this.panelEl.appendChild(overlay);
    }
  };
  function initCharacterMaker(containerEl, onComplete) {
    return new CharacterMaker(containerEl, onComplete);
  }

  // src/easter-eggs.ts
  var EGG_IMPOSSIBLE_TIMESTAMP = "egg_impossible_timestamp";
  var EGG_EMPTY_PARTICIPANT = "egg_empty_participant";
  var EGG_LULLABY = "egg_lullaby";
  var EGG_REVERSED_REFLECTION = "egg_reversed_reflection";
  var EGG_WALL_NOT_BOUNDARY = "egg_wall_not_boundary";
  var EGG_DIRECTORS_CHAIR = "egg_directors_chair";
  var EASTER_EGGS = {
    [EGG_IMPOSSIBLE_TIMESTAMP]: {
      id: EGG_IMPOSSIBLE_TIMESTAMP,
      title: "The Impossible Timestamp",
      hint: "An archive document bears a time that has not happened yet."
    },
    [EGG_EMPTY_PARTICIPANT]: {
      id: EGG_EMPTY_PARTICIPANT,
      title: "The Empty Participant Number",
      hint: "One number is missing from the room directory."
    },
    [EGG_LULLABY]: {
      id: EGG_LULLABY,
      title: "The Lullaby",
      hint: "The opening melody, heard faintly when it should not be playing."
    },
    [EGG_REVERSED_REFLECTION]: {
      id: EGG_REVERSED_REFLECTION,
      title: "The Reversed Reflection",
      hint: "Stand still in the observation window. Watch your reflection."
    },
    [EGG_WALL_NOT_BOUNDARY]: {
      id: EGG_WALL_NOT_BOUNDARY,
      title: "The Wall Is Not The Boundary",
      hint: "A terminal shows a phrase \u2014 but never when you open it yourself."
    },
    [EGG_DIRECTORS_CHAIR]: {
      id: EGG_DIRECTORS_CHAIR,
      title: "The Director's Chair",
      hint: "The chair behind the radio looks different in each ending."
    }
  };
  var EMPTY_PARTICIPANT_NUMBER = 7;
  var OBSERVATION_CHAMBER = 3;
  var STILL_THRESHOLD_MS = 3e3;
  var FUTURE_THRESHOLD_MS = 5 * 60 * 1e3;
  var WALL_PHRASE = "THE WALL IS NOT THE BOUNDARY";
  var EasterEggSystem = class {
    constructor(persistence2, audio) {
      this.persistence = persistence2;
      this.audio = audio;
      this.seen = new Set(
        persistence2.load().easterEggsSeen.filter(
          (id) => Object.values(EASTER_EGGS).some((egg) => egg.id === id)
        )
      );
    }
    // ------------------------------------------------------------------
    // Query
    // ------------------------------------------------------------------
    getSeen() {
      return [...this.seen];
    }
    isSeen(eggId) {
      return this.seen.has(eggId);
    }
    // Detects whether any unseen Easter egg should fire given the current
    // room state, the local player, and an interaction context. Returns the
    // egg id, or null. Each egg is evaluated at most once because seen eggs
    // are short-circuited before their conditions are tested.
    check(roomState, player, ctx2) {
      if (!roomState || !player) return null;
      const now = ctx2.now ?? Date.now();
      const unseen = (eggId) => !this.isSeen(eggId);
      if (ctx2.action === "open_archive" && ctx2.docTimestamp != null && unseen(EGG_IMPOSSIBLE_TIMESTAMP)) {
        const facilityNow = ctx2.facilityNow ?? now;
        if (ctx2.docTimestamp > facilityNow + FUTURE_THRESHOLD_MS) {
          return EGG_IMPOSSIBLE_TIMESTAMP;
        }
      }
      if (ctx2.action === "search_directory" && ctx2.participantNumber === EMPTY_PARTICIPANT_NUMBER && ctx2.profileResult?.status === "acknowledged" && !ctx2.profileResult.name && unseen(EGG_EMPTY_PARTICIPANT)) {
        return EGG_EMPTY_PARTICIPANT;
      }
      if (unseen(EGG_LULLABY)) {
        const phase = ctx2.phase ?? roomState.phase;
        const alone = ctx2.alone ?? this.participantCount(roomState, player.id) === 0;
        if (ctx2.action === "enter_phase" && phase === "glass_hour" || alone && phase !== "lobby") {
          return EGG_LULLABY;
        }
      }
      if (ctx2.action === "stand_still" && ctx2.chamberIndex === OBSERVATION_CHAMBER && (ctx2.stillDurationMs ?? 0) >= STILL_THRESHOLD_MS && unseen(EGG_REVERSED_REFLECTION)) {
        return EGG_REVERSED_REFLECTION;
      }
      if (ctx2.action === "terminal_display" && ctx2.message === WALL_PHRASE && !ctx2.openedDirectly && unseen(EGG_WALL_NOT_BOUNDARY)) {
        return EGG_WALL_NOT_BOUNDARY;
      }
      if (ctx2.action === "view_ending" && ctx2.endingType && unseen(EGG_DIRECTORS_CHAIR)) {
        return EGG_DIRECTORS_CHAIR;
      }
      return null;
    }
    // ------------------------------------------------------------------
    // Trigger — records the egg and plays subtle audio feedback
    // ------------------------------------------------------------------
    trigger(eggId) {
      const egg = EASTER_EGGS[eggId];
      if (!egg || this.isSeen(eggId)) return void 0;
      this.persistence.recordEasterEgg(eggId);
      this.seen.add(eggId);
      if (eggId === EGG_LULLABY) {
        this.audio.playLullaby();
      } else {
        this.audio.playSFX("notification");
      }
      return egg;
    }
    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------
    participantCount(roomState, myId) {
      const players = roomState.players instanceof Map ? [...roomState.players.values()] : [];
      return players.filter(
        (p) => p.id !== myId && p.connected && !p.eliminated
      ).length;
    }
  };

  // src/mobile.ts
  var MOBILE_BREAKPOINT = 640;
  var MIN_TOUCH_TARGET = 44;
  var mobileStyleEl = null;
  var mobileHandlersBound = false;
  function isSmallScreen() {
    return window.innerWidth <= MOBILE_BREAKPOINT || window.innerHeight <= MOBILE_BREAKPOINT;
  }
  function injectViewportMeta() {
    if (document.querySelector('meta[name="viewport"]')) return;
    const meta = document.createElement("meta");
    meta.name = "viewport";
    meta.content = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no";
    document.head.appendChild(meta);
  }
  function ensureMobileStyleEl() {
    if (!mobileStyleEl) {
      mobileStyleEl = document.createElement("style");
      mobileStyleEl.id = "tgib-mobile";
      document.head.appendChild(mobileStyleEl);
    }
    return mobileStyleEl;
  }
  function applyEndingMobileStyles(small) {
    const el = ensureMobileStyleEl();
    if (!small) {
      el.textContent = "";
      return;
    }
    el.textContent = `
    /* Ending screen on phones: softer padding, shorter readable lines,
     and fat tap targets for the buttons. */
    #chat-panel > div[style] {
      padding: 14px !important;
    }
    #chat-panel > div[style] > div[style*="max-width:420px"],
    #chat-panel > div[style] > div[style*="max-width:460px"] {
      max-width: 92vw !important;
    }
    #ending-reveal,
    #ending-close {
      padding: 10px 16px !important;
      font-size: 12px !important;
      min-width: ${MIN_TOUCH_TARGET}px !important;
      min-height: ${MIN_TOUCH_TARGET}px !important;
    }
  `;
  }
  function applyMobileLayout() {
    const small = isSmallScreen();
    const landscape = window.innerWidth > window.innerHeight;
    const canvas2 = document.getElementById("canvas");
    if (canvas2) {
      Object.assign(canvas2.style, {
        width: "100vw",
        height: "100vh",
        imageRendering: "pixelated",
        touchAction: "none"
      });
    }
    const chat = document.getElementById("chat-panel");
    if (chat) {
      if (small) {
        Object.assign(chat.style, {
          width: "min(94vw, 340px)",
          left: "8px",
          bottom: "10px",
          right: "",
          maxHeight: landscape ? "24vh" : "52vh"
        });
      } else {
        chat.style.width = "min(340px, calc(100vw - 32px))";
        chat.style.left = "16px";
        chat.style.bottom = "16px";
        chat.style.maxHeight = "";
        chat.style.right = "";
      }
    }
    const task = document.getElementById("task-panel");
    if (task) {
      if (small) {
        Object.assign(task.style, {
          width: "min(94vw, 330px)",
          right: "8px",
          top: "90px"
        });
      } else {
        task.style.width = "330px";
        task.style.right = "18px";
        task.style.top = "110px";
      }
    }
    applyEndingMobileStyles(small);
    const voice = document.getElementById("voice-line");
    if (voice) {
      if (small && landscape) {
        Object.assign(voice.style, { top: "6px", fontSize: "13px" });
      } else {
        voice.style.top = "14px";
        voice.style.fontSize = "14px";
      }
    }
  }
  function portraitLandscapeAdjust() {
    const small = isSmallScreen();
    const landscape = window.innerWidth > window.innerHeight;
    const chat = document.getElementById("chat-panel");
    if (chat && small && landscape) {
      Object.assign(chat.style, {
        position: "absolute",
        bottom: "8px",
        left: "50%",
        right: "",
        transform: "translateX(-50%)",
        width: "min(92vw, 440px)",
        maxHeight: "22vh"
      });
    } else if (chat && small) {
      applyMobileLayout();
    }
  }
  function touchTargetStyle(el) {
    el.style.touchAction = "manipulation";
    const rect = el.getBoundingClientRect();
    if (rect.width < MIN_TOUCH_TARGET) {
      el.style.minWidth = `${MIN_TOUCH_TARGET}px`;
    }
    if (rect.height < MIN_TOUCH_TARGET) {
      el.style.minHeight = `${MIN_TOUCH_TARGET}px`;
    }
    if (el.dataset.tgibTouchBound === "1") return el;
    el.dataset.tgibTouchBound = "1";
    const setPressed = (pressed) => {
      el.style.opacity = pressed ? "0.7" : "";
      el.style.filter = pressed ? "brightness(1.3)" : "";
    };
    el.addEventListener("touchstart", () => setPressed(true), { passive: true });
    el.addEventListener("touchend", () => setPressed(false), { passive: true });
    el.addEventListener("touchcancel", () => setPressed(false), { passive: true });
    el.addEventListener("mousedown", () => setPressed(true));
    el.addEventListener("mouseup", () => setPressed(false));
    el.addEventListener("mouseleave", () => setPressed(false));
    return el;
  }
  function setupMobileTouch() {
    if (mobileHandlersBound) return;
    mobileHandlersBound = true;
    window.addEventListener("resize", () => {
      applyMobileLayout();
      portraitLandscapeAdjust();
    });
    window.addEventListener("orientationchange", () => {
      requestAnimationFrame(() => {
        portraitLandscapeAdjust();
        applyMobileLayout();
      });
    });
    applyMobileLayout();
    portraitLandscapeAdjust();
  }

  // src/content-warnings.ts
  var FONT = '"Courier New", Courier, monospace';
  var PALETTE = {
    background: "#050508",
    // near-black navy
    border: "#b8c4d8",
    // cold bright glass
    accentWarm: "#f5a623",
    // amber
    accentDanger: "#5a1a1a",
    // dark burgundy
    text: "#e8eaf2",
    // bone white
    textDim: "#8a8aa8"
    // dim slate
  };
  var warningEl = null;
  function showContentWarning(containerEl, onAccept) {
    if (warningEl) return;
    containerEl.innerHTML = `
<style id="cw-warning-style">
#cw-overlay{position:fixed;inset:0;z-index:100;background:rgba(5,5,8,0.94);display:flex;align-items:center;justify-content:center;pointer-events:auto}
#cw-modal{background:${PALETTE.background};color:${PALETTE.text};font-family:${FONT};font-size:13px;line-height:1.7;border:1px solid ${PALETTE.border};border-top:4px solid ${PALETTE.accentDanger};border-radius:6px;padding:26px 30px;max-width:460px;text-align:left;pointer-events:auto}
#cw-eyes{color:${PALETTE.accentWarm};font-size:11px;letter-spacing:2.5px;text-transform:uppercase;margin:0 0 10px 0}
#cw-kicker{color:${PALETTE.textDim};font-size:10px;letter-spacing:1.5px;text-transform:uppercase;margin:0 0 16px 0}
#cw-modal p{color:${PALETTE.text};margin:0 0 10px 0}
#cw-modal ul{color:${PALETTE.text};margin:0 0 16px 0;padding-left:18px}
#cw-modal li{margin:0 0 7px 0}
#cw-modal strong{color:${PALETTE.accentWarm}}
#cw-modal .muted{color:${PALETTE.textDim};font-size:11px;margin-top:16px}
#cw-accept{display:block;margin:4px auto 0 auto;padding:10px 26px;font-family:${FONT};font-size:13px;background:${PALETTE.accentWarm};color:${PALETTE.background};border:none;border-radius:4px;cursor:pointer}
#cw-accept:hover{background:#e0921d}
#cw-accept:active{background:#b88613}
</style>
<div id="cw-overlay">
  <div id="cw-modal">
    <div id="cw-eyes">Content Warning</div>
    <div id="cw-kicker">The Glass In Between \u2014 the Institute</div>
    <p>This game explores psychological horror themes. Play involves:</p>
    <ul>
      <li><strong>Deception</strong> \u2014 not everything you are told is true, and not every voice is who it seems.</li>
      <li><strong>Betrayal</strong> \u2014 the people you rely on may turn against you, and you may be asked to turn on them.</li>
      <li><strong>Isolation</strong> \u2014 you may be cut off from the other participants, with no one to verify what is real.</li>
      <li><strong>Institutional control</strong> \u2014 the Institute decides who takes part, who stays, and who leaves.</li>
    </ul>
    <p class="muted">You can leave the room at any time using "Leave the Institute".</p>
    <button id="cw-accept" type="button">I understand</button>
  </div>
</div>
`;
    warningEl = document.getElementById("cw-overlay");
    const accept = document.getElementById("cw-accept");
    accept?.addEventListener("click", () => {
      playButtonClick();
      closeWarning();
      onAccept();
    });
  }
  function closeWarning() {
    if (warningEl && warningEl.parentNode) {
      warningEl.parentNode.removeChild(warningEl);
    }
    warningEl = null;
    const style = document.getElementById("cw-warning-style");
    if (style && style.parentNode) {
      style.parentNode.removeChild(style);
    }
  }
  var exitButtonEl = null;
  function addExitButton(uiEl, onExit) {
    if (exitButtonEl) return;
    const btn = document.createElement("button");
    btn.id = "cw-exit";
    btn.type = "button";
    btn.textContent = "Leave the Institute";
    Object.assign(btn.style, {
      position: "absolute",
      top: "14px",
      right: "14px",
      zIndex: "90",
      pointerEvents: "auto",
      padding: "8px 14px",
      fontFamily: FONT,
      fontSize: "12px",
      letterSpacing: "1px",
      textTransform: "uppercase",
      color: PALETTE.text,
      background: "transparent",
      border: `1px solid ${PALETTE.border}`,
      borderRadius: "4px",
      cursor: "pointer"
    });
    btn.addEventListener("mouseenter", () => {
      btn.style.borderColor = PALETTE.accentWarm;
      btn.style.color = PALETTE.accentWarm;
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.borderColor = PALETTE.border;
      btn.style.color = PALETTE.text;
    });
    btn.addEventListener("click", () => {
      playButtonClick();
      removeExitButton();
      onExit();
    });
    uiEl.appendChild(btn);
    exitButtonEl = btn;
  }
  function removeExitButton() {
    if (exitButtonEl && exitButtonEl.parentNode) {
      exitButtonEl.parentNode.removeChild(exitButtonEl);
    }
    exitButtonEl = null;
  }

  // src/mini-games.ts
  var FONT2 = '"Courier New", monospace';
  var CODE_LENGTH = 4;
  var DEFAULT_TIME_LIMIT_SEC = 180;
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }
  function formatSeconds(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(total / 60);
    const remaining = total % 60;
    return `${minutes}:${String(remaining).padStart(2, "0")}`;
  }
  function renderCipherLock(containerEl, digits, timeLimitSec, onSubmit) {
    containerEl.innerHTML = "";
    containerEl.className = "tgib-minigame tgib-cipher-lock";
    const inputs = [];
    let settled = false;
    let timerInterval = null;
    const card = document.createElement("div");
    card.style.cssText = "background:rgba(10,10,12,0.92); border:1px solid #b8c4d8; border-radius:6px; padding:14px 12px 12px; display:flex; flex-direction:column; gap:10px; color:#e8eaf2; font-family:" + FONT2 + "; font-size:13px; line-height:1.5; max-width:340px; width:100%; box-sizing:border-box;";
    const title = document.createElement("div");
    title.style.cssText = "color:#f5a623; font-size:15px; font-weight:bold; letter-spacing:1px; text-transform:uppercase;";
    title.textContent = "Cipher Lock";
    const subtitle = document.createElement("div");
    subtitle.style.cssText = "color:#b8c4d8; font-size:11px;";
    subtitle.textContent = "Enter the 4-digit code before the lights run out.";
    const timer = document.createElement("div");
    timer.style.cssText = "color:#e8eaf2; font-size:16px; font-weight:bold; text-align:center;";
    timer.textContent = `Lights out: ${formatSeconds(timeLimitSec)}`;
    const slots = document.createElement("div");
    slots.style.cssText = "display:flex; gap:8px; justify-content:center; align-items:center;";
    for (let i = 0; i < CODE_LENGTH; i++) {
      const input = document.createElement("input");
      input.type = "text";
      input.inputMode = "numeric";
      input.maxLength = 1;
      input.autocomplete = "off";
      input.spellcheck = false;
      input.style.cssText = "width:48px; height:48px; font-family:" + FONT2 + "; font-size:20px; text-align:center; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:4px;";
      input.addEventListener("input", () => {
        if (input.value !== "" && i < CODE_LENGTH - 1) {
          inputs[i + 1].focus();
        }
      });
      inputs.push(input);
      slots.appendChild(input);
    }
    const shareLabel = document.createElement("div");
    shareLabel.style.cssText = "color:#8a8aa8; font-size:10px; margin-top:2px;";
    shareLabel.textContent = "Your digit share(s) \u2014 some may be false:";
    const chips = document.createElement("div");
    chips.style.cssText = "display:flex; gap:6px; flex-wrap:wrap;";
    if (digits.length === 0) {
      const none = document.createElement("span");
      none.style.cssText = "color:#8a8aa8; font-size:11px;";
      none.textContent = "none";
      chips.appendChild(none);
    } else {
      for (const digit of digits) {
        const chip = document.createElement("span");
        chip.style.cssText = "padding:2px 8px; border:1px solid #f5a623; border-radius:3px; color:#f5a623; font-size:11px; background:rgba(245,166,35,0.08);";
        chip.textContent = String(digit);
        chips.appendChild(chip);
      }
    }
    const hint = document.createElement("div");
    hint.style.cssText = "color:#b8c4d8; font-size:10px;";
    hint.textContent = "Compare stories before entering \u2014 the code fails if anyone gave a false digit.";
    const error = document.createElement("div");
    error.style.cssText = "color:#8a4a4a; font-size:10px; min-height:13px;";
    error.textContent = "";
    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.textContent = "Clear";
    Object.assign(clearBtn.style, {
      padding: "7px 14px",
      fontFamily: FONT2,
      fontSize: "12px",
      background: "#1a1a2e",
      color: "#b8c4d8",
      border: "1px solid rgba(184,196,216,0.25)",
      borderRadius: "3px",
      cursor: "pointer",
      flex: "1"
    });
    touchTargetStyle(clearBtn);
    clearBtn.addEventListener("click", () => {
      if (settled) return;
      for (const input of inputs) input.value = "";
      inputs[0]?.focus();
      error.textContent = "";
    });
    const enterBtn = document.createElement("button");
    enterBtn.type = "button";
    enterBtn.textContent = "Enter code";
    Object.assign(enterBtn.style, {
      padding: "7px 14px",
      fontFamily: FONT2,
      fontSize: "12px",
      background: "#f5a623",
      color: "#050508",
      border: "none",
      borderRadius: "3px",
      cursor: "pointer",
      flex: "1"
    });
    touchTargetStyle(enterBtn);
    const actions = document.createElement("div");
    actions.style.cssText = "display:flex; gap:8px; margin-top:4px;";
    actions.appendChild(clearBtn);
    actions.appendChild(enterBtn);
    function settle(code, timedOut) {
      if (settled) return;
      settled = true;
      if (timerInterval !== null) {
        clearInterval(timerInterval);
        timerInterval = null;
      }
      for (const input of inputs) input.disabled = true;
      enterBtn.disabled = true;
      clearBtn.disabled = true;
      timer.textContent = timedOut ? "Lights out." : `Code entered: ${code.join("")}`;
      timer.style.color = timedOut ? "#8a4a4a" : "#f5a623";
      onSubmit({ code, timedOut });
    }
    const limitMs = Math.max(0, timeLimitSec) * 1e3;
    const startedAt = Date.now();
    function tick() {
      if (settled) return;
      const remainingMs = limitMs - (Date.now() - startedAt);
      const remainingSec = Math.ceil(Math.max(0, remainingMs) / 1e3);
      timer.textContent = `Lights out: ${formatSeconds(remainingSec)}`;
      if (remainingSec <= 0) {
        settle(
          inputs.map((input) => {
            const v = input.value.trim();
            return /^\d$/.test(v) ? Number(v) : -1;
          }),
          true
        );
      }
    }
    tick();
    timerInterval = window.setInterval(tick, 1e3);
    enterBtn.addEventListener("click", () => {
      if (settled) return;
      const code = inputs.map((input) => {
        const v = input.value.trim();
        return /^\d$/.test(v) ? Number(v) : -1;
      });
      if (code.includes(-1)) {
        error.textContent = "Fill all four digits.";
        return;
      }
      settle(code, false);
    });
    card.appendChild(title);
    card.appendChild(subtitle);
    card.appendChild(timer);
    card.appendChild(slots);
    card.appendChild(shareLabel);
    card.appendChild(chips);
    card.appendChild(hint);
    card.appendChild(error);
    card.appendChild(actions);
    containerEl.appendChild(card);
  }
  function renderContradiction(containerEl, statements, onSubmit) {
    containerEl.innerHTML = "";
    containerEl.className = "tgib-minigame tgib-contradiction";
    const selected = /* @__PURE__ */ new Set();
    let settled = false;
    const card = document.createElement("div");
    card.style.cssText = "background:rgba(10,10,12,0.92); border:1px solid #b8c4d8; border-radius:6px; padding:14px 12px 12px; display:flex; flex-direction:column; gap:10px; color:#e8eaf2; font-family:" + FONT2 + "; font-size:13px; line-height:1.5; max-width:340px; width:100%; box-sizing:border-box;";
    const title = document.createElement("div");
    title.style.cssText = "color:#f5a623; font-size:15px; font-weight:bold; letter-spacing:1px; text-transform:uppercase;";
    title.textContent = "The Contradiction";
    const subtitle = document.createElement("div");
    subtitle.style.cssText = "color:#b8c4d8; font-size:11px;";
    subtitle.textContent = "Five statements. Exactly two contradict each other. Find them by talking.";
    const versions = document.createElement("div");
    versions.style.cssText = "color:#8a8aa8; font-size:10px; margin-top:2px;";
    versions.textContent = "Your version may differ from other players'. Talk to compare before voting.";
    const hint = document.createElement("div");
    hint.style.cssText = "color:#b8c4d8; font-size:10px; margin:4px 0 0;";
    hint.textContent = "Select exactly two statements.";
    const list = document.createElement("div");
    list.style.cssText = "display:flex; flex-direction:column; gap:0;";
    for (const stmt of statements) {
      const row = document.createElement("label");
      row.style.cssText = "display:flex; align-items:flex-start; gap:8px; padding:8px; margin-bottom:6px; border:1px solid rgba(184,196,216,0.15); border-radius:4px; background:rgba(10,10,12,0.4); cursor:pointer;";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.style.cssText = "margin-top:2px; flex-shrink:0; width:18px; height:18px; accent-color:#f5a623;";
      input.addEventListener("change", () => {
        if (settled) return;
        if (input.checked) selected.add(stmt.id);
        else selected.delete(stmt.id);
        updateSubmit();
      });
      const body = document.createElement("div");
      body.style.cssText = "display:flex; flex-direction:column; gap:2px; flex:1; min-width:0;";
      const versionLine = document.createElement("div");
      versionLine.style.cssText = "color:#8a8aa8; font-size:10px;";
      versionLine.textContent = `Version: ${escapeHtml(stmt.version)}`;
      const textLine = document.createElement("div");
      textLine.style.cssText = "color:#e8eaf2; font-size:13px; white-space:pre-wrap;";
      textLine.textContent = stmt.text;
      body.appendChild(versionLine);
      body.appendChild(textLine);
      row.appendChild(input);
      row.appendChild(body);
      list.appendChild(row);
    }
    const error = document.createElement("div");
    error.style.cssText = "color:#8a4a4a; font-size:10px; min-height:13px;";
    error.textContent = "";
    const submitBtn = document.createElement("button");
    submitBtn.type = "button";
    submitBtn.textContent = "Submit contradiction";
    Object.assign(submitBtn.style, {
      padding: "7px 14px",
      fontFamily: FONT2,
      fontSize: "12px",
      background: "#f5a623",
      color: "#050508",
      border: "none",
      borderRadius: "3px",
      cursor: "pointer",
      opacity: "0.5"
    });
    touchTargetStyle(submitBtn);
    submitBtn.addEventListener("click", () => {
      if (settled) return;
      if (selected.size !== 2) {
        error.textContent = "Select exactly two statements.";
        return;
      }
      settled = true;
      submitBtn.disabled = true;
      onSubmit({ statementIds: Array.from(selected) });
    });
    function updateSubmit() {
      submitBtn.disabled = selected.size !== 2;
      submitBtn.style.opacity = selected.size !== 2 ? "0.5" : "";
    }
    card.appendChild(title);
    card.appendChild(subtitle);
    card.appendChild(versions);
    card.appendChild(hint);
    card.appendChild(list);
    card.appendChild(error);
    card.appendChild(submitBtn);
    containerEl.appendChild(card);
  }
  function renderMiniGame(containerEl, gameId, data, onSubmit) {
    switch (gameId) {
      case "cipher-lock": {
        const d = data ?? {};
        const rawDigits = Array.isArray(d.digits) ? d.digits : [];
        const digits = [];
        for (const x of rawDigits) {
          if (typeof x === "number") digits.push(x);
        }
        renderCipherLock(
          containerEl,
          digits,
          typeof d.timeLimitSec === "number" ? d.timeLimitSec : DEFAULT_TIME_LIMIT_SEC,
          onSubmit
        );
        return;
      }
      case "contradiction": {
        const d = data ?? {};
        renderContradiction(containerEl, d.statements, onSubmit);
        return;
      }
      default:
        containerEl.innerHTML = "";
        containerEl.className = "tgib-minigame";
        const notice = document.createElement("div");
        notice.style.cssText = "color:#8a8aa8; font-family:" + FONT2 + "; font-size:12px; padding:12px;";
        notice.textContent = `Mini game not available: ${escapeHtml(gameId)}`;
        containerEl.appendChild(notice);
    }
  }
  function miniGameStyles() {
    return `
/* The Glass In Between \u2014 mini game panels. Scoped under .tgib-minigame. */
.tgib-minigame { color:#e8eaf2; font-family:'Courier New',monospace; font-size:13px; line-height:1.5; }
.tgib-minigame * { box-sizing:border-box; }
.tgib-mg-title { color:#f5a623; font-size:15px; font-weight:bold; letter-spacing:1px; text-transform:uppercase; margin:0 0 6px; }
.tgib-mg-subtitle { color:#b8c4d8; font-size:11px; margin:0 0 10px; }
.tgib-mg-timer { color:#e8eaf2; font-size:16px; font-weight:bold; text-align:center; }
.tgib-mg-slots { display:flex; gap:8px; justify-content:center; align-items:center; margin:8px 0; }
.tgib-mg-slot { width:48px; height:48px; font-family:'Courier New',monospace; font-size:20px; text-align:center; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:4px; }
.tgib-mg-share { color:#8a8aa8; font-size:10px; margin:8px 0 4px; }
.tgib-mg-chip { display:inline-block; padding:2px 8px; margin:0 6px 4px 0; border:1px solid #f5a623; border-radius:3px; color:#f5a623; font-size:11px; background:rgba(245,166,35,0.08); }
.tgib-mg-hint { color:#b8c4d8; font-size:10px; margin:6px 0 0; }
.tgib-mg-error { color:#8a4a4a; font-size:10px; min-height:13px; margin:4px 0 0; }
.tgib-mg-statement { display:flex; align-items:flex-start; gap:8px; padding:8px; margin-bottom:6px; border:1px solid rgba(184,196,216,0.15); border-radius:4px; background:rgba(10,10,12,0.4); cursor:pointer; }
.tgib-mg-statement-version { color:#8a8aa8; font-size:10px; }
.tgib-mg-statement-text { color:#e8eaf2; font-size:13px; white-space:pre-wrap; flex:1; min-width:0; }
.tgib-mg-actions { display:flex; gap:8px; margin-top:8px; }
.tgib-mg-btn { flex:1; }
@media (max-width: 640px) {
  .tgib-mg-slot { width:44px; height:44px; font-size:18px; }
  .tgib-mg-actions { flex-direction:column; }
  .tgib-mg-btn { flex:none; width:100%; }
}
`.trim();
  }

  // src/main.ts
  var matchEnding = null;
  var canvas = document.getElementById("canvas");
  var ctx = canvas.getContext("2d");
  var ui = document.getElementById("ui");
  var connecting = document.getElementById("connecting");
  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    applyMobileLayout();
  }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  var PALETTE2 = {
    background: "#050508",
    // near-black navy
    shadow: "#1a1a2e",
    // deep violet shadow
    glass: "#e8eaf2",
    // bone white for glass glow
    glassGlow: "#b8c4d8",
    // cold bright glow through the glass
    glassDim: "#3a3a5a",
    // dimmed chamber glass (lights out)
    chamberLight: "#2a2a4a",
    // chamber interior light
    chamberLightDim: "#10101a",
    // dimmed chamber interior
    accentWarm: "#f5a623",
    // amber for hope
    accentDanger: "#5a1a1a",
    // dark burgundy
    text: "#e8eaf2",
    textDim: "#8a8aa8",
    reflection: "rgba(232, 234, 242, 0.15)",
    lightShaft: "rgba(140, 180, 210, 0.10)",
    // cold bright beam bleeding through glass
    dust: "rgba(232, 234, 242, 0.5)",
    // drifting dust mote
    fog: "rgba(58, 58, 90, 0.65)"
    // eliminated player glass fog
  };
  var CHAR_PALETTE2 = [
    null,
    // 0 empty / transparent
    "#050508",
    // 1 near-black navy — outlines and hair
    "#1a1a2e",
    // 2 deep violet shadow
    "#4a6fa5",
    // 3 cold teal
    "#8a8aa8",
    // 4 dim slate
    "#e8eaf2",
    // 5 bone white — skin and highlights
    "#f5a623",
    // 6 amber warm accent
    "#5a1a1a"
    // 7 dark burgundy
  ];
  var CHAMBER_COLS = 4;
  var CHAMBER_ROWS = 3;
  var CHAMBER_COUNT = CHAMBER_COLS * CHAMBER_ROWS;
  function chamberLayout(chamberIndex, displayW, displayH) {
    const slotW = displayW / (CHAMBER_COLS + 1);
    const slotH = displayH / (CHAMBER_ROWS + 1);
    const size = Math.min(slotW, slotH) * 0.8;
    const col = chamberIndex % CHAMBER_COLS;
    const row = Math.floor(chamberIndex / CHAMBER_COLS);
    return {
      cx: (col + 1) * slotW,
      cy: (row + 1) * slotH,
      size
    };
  }
  var state = null;
  var myPlayerId = null;
  var socket = null;
  var animationFrameId = null;
  var lastTime = 0;
  var eggs = null;
  var dust = [];
  var chatUIState = { channel: "room", recipients: [], whisperFlickers: [] };
  var chatMessages = [];
  var chatPanel = null;
  var activeVoiceLine = null;
  var voiceAccum = 0;
  var voiceEl = null;
  function connect() {
    socket = lookup2("http://localhost:3000", {
      transports: ["websocket", "polling"]
    });
    socket.on("connect", () => {
      console.log("[client] connected to server");
      connecting.style.display = "none";
    });
    socket.on("disconnect", () => {
      console.log("[client] disconnected from server");
      connecting.style.display = "block";
      connecting.querySelector("p").textContent = "Disconnected from the Institute. Reconnecting...";
    });
    socket.on("connect_error", (err) => {
      console.error("[client] connection error:", err.message);
    });
    socket.on("state:update", (gameState) => {
      if (gameState.players && !(gameState.players instanceof Map)) {
        const rebuilt = /* @__PURE__ */ new Map();
        for (const [k, v] of Object.entries(gameState.players)) {
          rebuilt.set(k, v);
        }
        gameState.players = rebuilt;
      }
      if (gameState.unlockedDocuments && !Array.isArray(gameState.unlockedDocuments)) {
        gameState.unlockedDocuments = new Set(gameState.unlockedDocuments);
      } else if (Array.isArray(gameState.unlockedDocuments)) {
        gameState.unlockedDocuments = new Set(gameState.unlockedDocuments);
      }
      state = gameState;
      if (myPlayerId) {
        const me = state.players.get(myPlayerId);
        const eggId = eggs?.check(state, me, { action: "enter_phase", phase: state.phase });
        if (eggId) {
          eggs.trigger(eggId);
          showToast(`Easter egg: ${EASTER_EGGS[eggId].title} \u2014 ${EASTER_EGGS[eggId].hint}`);
        }
      }
      renderTaskUI();
      const mine = (gameState.chatHistory || []).filter(
        (m) => m.visibleTo.includes(myPlayerId) || m.senderId === myPlayerId
      );
      chatMessages = mine;
      renderChatUI();
    });
    socket.on("chat:message", (message) => {
      if (!chatMessages.some((m) => m.id === message.id)) {
        chatMessages.push(message);
        chatMessages.sort((a, b) => a.timestamp - b.timestamp);
        if (chatMessages.length > 200) chatMessages = chatMessages.slice(-200);
      }
      if (message.channel === "whisper" && message.senderId) {
        whisperFlicker(message.senderId);
        for (const rid of message.recipientIds) whisperFlicker(rid);
      }
      renderChatUI();
    });
    socket.on("voice:line", (line) => {
      if (!state) return;
      if (line.phase && line.phase !== state.phase) return;
      if (line.round !== void 0 && line.round !== state.round) return;
      playVoiceTone();
      activeVoiceLine = {
        id: line.id,
        text: line.text,
        shown: "",
        idx: 0,
        expiresAt: Date.now() + 2500 + line.text.length * 50
      };
      voiceAccum = 0;
      renderVoiceUI();
    });
    socket.on("player:eliminated", (playerId) => {
      console.log("[client] player eliminated:", playerId);
      playGlassCrack();
      renderTaskUI();
      renderChatUI();
    });
    socket.on("task:start", (task) => {
      console.log("[client] task started:", task.title);
      renderTaskUI();
    });
    socket.on("task:result", (taskId, success, data) => {
      console.log(`[client] task ${taskId} result:`, success, data);
      lastEmittedTaskId = null;
      if (success) showToast(`Task ${taskId} resolved`);
      renderTaskUI();
    });
    socket.on("player:eliminated", (playerId) => {
      console.log("[client] player eliminated:", playerId);
      renderTaskUI();
      renderChatUI();
    });
    socket.on("ghost:pool_message", (message) => {
      if (!chatMessages.some((m) => m.id === message.id)) {
        chatMessages.push(message);
        chatMessages.sort((a, b) => a.timestamp - b.timestamp);
        if (chatMessages.length > 200) chatMessages = chatMessages.slice(-200);
      }
      renderChatUI();
    });
    socket.on("archive:unlock", (documentId) => {
      console.log("[client] archive unlocked:", documentId);
      persistence.recordArchiveDoc(documentId);
      if (state && state.unlockedDocuments) {
        state.unlockedDocuments.add(documentId);
      }
      renderArchiveUnlockToast(documentId);
      renderArchiveUI();
    });
    socket.on("match:end", (endingType, winners) => {
      console.log("[client] match ended:", endingType, winners);
      persistence.recordEnding(endingType);
      matchEnding = { endingType, winners, revealed: false };
      if (state && myPlayerId) {
        const me = state.players.get(myPlayerId);
        const eggId = eggs?.check(state, me, { action: "view_ending", endingType });
        if (eggId) {
          eggs.trigger(eggId);
          showToast(`Easter egg: ${EASTER_EGGS[eggId].title} \u2014 ${EASTER_EGGS[eggId].hint}`);
        }
      }
      renderEndingScreen();
    });
    socket.on("error", (code, message) => {
      console.error(`[client] error [${code}]:`, message);
      if (lastEmittedTaskId) {
        lastTaskError = { taskId: lastEmittedTaskId, code, message };
        lastEmittedTaskId = null;
        renderTaskUI();
      } else {
        showToast(`[${code}] ${escapeHtml2(message)}`, true);
      }
    });
  }
  function joinGame(name, character = null) {
    if (!socket) return;
    const char = character ?? { ...DEFAULT_PLAYER, name, claim: "I am here." };
    socket.emit("player:join", name, char, (ok, playerId) => {
      if (ok && playerId) {
        myPlayerId = playerId;
        persistence.save({ playerName: name });
        persistence.setCharacter(char);
        console.log(`[client] joined as player ${playerId}`);
      } else {
        console.error("[client] failed to join");
      }
    });
  }
  function initDust(displayW, displayH) {
    dust = [];
    for (let i = 0; i < 40; i++) {
      dust.push({
        x: Math.random() * displayW,
        y: Math.random() * displayH,
        vy: 8 + Math.random() * 16,
        alpha: 0.15 + Math.random() * 0.35
      });
    }
  }
  function updateAndDrawDust(displayW, displayH, dt) {
    ctx.save();
    for (const p of dust) {
      p.y += p.vy * (dt / 1e3);
      if (p.y > displayH) {
        p.y = 0;
        p.x = Math.random() * displayW;
      }
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = PALETTE2.dust;
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), 1, 1);
    }
    ctx.restore();
  }
  function drawLightShafts(displayW, displayH) {
    const grad = ctx.createRadialGradient(
      displayW * 0.35,
      -displayH * 0.15,
      0,
      displayW * 0.35,
      displayH * 0.5,
      displayH * 1.4
    );
    grad.addColorStop(0, PALETTE2.lightShaft);
    grad.addColorStop(0.35, "rgba(140, 180, 210, 0.02)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, displayW, displayH);
  }
  function drawChamber(cx, cy, size, chamber) {
    const glow = chamber.active ? PALETTE2.glassGlow : chamber.dimmed ? PALETTE2.glassDim : "#3a3a5a";
    ctx.fillStyle = chamber.dimmed ? PALETTE2.chamberLightDim : PALETTE2.chamberLight;
    ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
    const gradient = ctx.createRadialGradient(cx, cy, size * 0.1, cx, cy, size * 0.6);
    gradient.addColorStop(0, chamber.active ? "rgba(232, 234, 242, 0.10)" : "rgba(58, 58, 90, 0.05)");
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
    ctx.fillStyle = PALETTE2.reflection;
    ctx.fillRect(cx - size / 2 + 2, cy - size / 2 + 2, size - 4, size * 0.12);
    ctx.strokeStyle = glow;
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - size / 2, cy - size / 2, size, size);
  }
  function drawPixelSprite(ox, oy, charSize, gridSize, pixels, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    const cellSize = charSize / gridSize;
    for (let r = 0; r < pixels.length; r++) {
      const row = pixels[r];
      for (let c = 0; c < row.length; c++) {
        const idx = row[c];
        const color = idx > 0 && idx < CHAR_PALETTE2.length ? CHAR_PALETTE2[idx] : null;
        if (color) {
          ctx.fillStyle = color;
          ctx.fillRect(ox + c * cellSize, oy + r * cellSize, cellSize, cellSize);
        }
      }
    }
    ctx.restore();
  }
  function drawDefaultFace(ox, oy, charSize, expression) {
    ctx.fillStyle = PALETTE2.glass;
    ctx.fillRect(ox + charSize * 0.3, oy + charSize * 0.35, charSize * 0.08, charSize * 0.08);
    ctx.fillRect(ox + charSize * 0.62, oy + charSize * 0.35, charSize * 0.08, charSize * 0.08);
    if (expression === "afraid") {
      ctx.fillRect(ox + charSize * 0.45, oy + charSize * 0.6, charSize * 0.1, charSize * 0.05);
    } else if (expression === "angry") {
      ctx.fillRect(ox + charSize * 0.42, oy + charSize * 0.58, charSize * 0.16, charSize * 0.04);
    } else if (expression === "smiling") {
      ctx.fillRect(ox + charSize * 0.45, oy + charSize * 0.62, charSize * 0.1, charSize * 0.03);
    } else {
      ctx.fillRect(ox + charSize * 0.46, oy + charSize * 0.58, charSize * 0.08, charSize * 0.02);
    }
  }
  function drawPlayerCharacter(cx, cy, size, player) {
    const charSize = size * 0.55;
    const ox = cx - charSize / 2;
    const oy = cy - charSize / 2;
    ctx.fillStyle = "#0a0a0c";
    ctx.fillRect(ox, oy, charSize, charSize);
    const character = player.character;
    if (character && character.pixels) {
      drawPixelSprite(ox, oy, charSize, character.gridSize, character.pixels, 1);
      drawPixelSprite(ox + charSize * 0.05, oy + charSize * 0.5, charSize, character.gridSize, character.pixels, 0.2);
    } else {
      drawDefaultFace(ox, oy, charSize, player.expression);
    }
    ctx.fillStyle = PALETTE2.text;
    ctx.font = '12px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(player.name, cx, cy + charSize / 2 + 14);
    ctx.fillStyle = PALETTE2.accentWarm;
    for (let i = 0; i < player.lifePoints; i++) {
      ctx.fillRect(cx - 10 + i * 7, cy - charSize / 2 - 12, 5, 5);
    }
  }
  function drawGame(dt) {
    const dpr = window.devicePixelRatio || 1;
    const displayW = canvas.width / dpr;
    const displayH = canvas.height / dpr;
    ctx.fillStyle = PALETTE2.background;
    ctx.fillRect(0, 0, displayW, displayH);
    if (!state) return;
    drawLightShafts(displayW, displayH);
    if (dust.length === 0) initDust(displayW, displayH);
    updateAndDrawDust(displayW, displayH, dt);
    const players = [...state.players.values()].filter((p) => p.connected);
    const playerCount = players.length;
    if (playerCount === 0) {
      ctx.fillStyle = PALETTE2.textDim;
      ctx.font = '16px "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Waiting for participants...", displayW / 2, displayH / 2);
      return;
    }
    const occupied = new Set(players.map((p) => p.chamberIndex));
    for (let i = 0; i < CHAMBER_COUNT; i++) {
      if (occupied.has(i)) continue;
      const slot = chamberLayout(i, displayW, displayH);
      drawChamber(slot.cx, slot.cy, slot.size, { active: false, dimmed: true });
    }
    players.forEach((player) => {
      const slot = chamberLayout(player.chamberIndex, displayW, displayH);
      const active = player.id === myPlayerId;
      const dimmed = player.eliminated;
      drawChamber(slot.cx, slot.cy, slot.size, { active, dimmed });
      drawPlayerCharacter(slot.cx, slot.cy, slot.size, player);
      if (player.eliminated) {
        ctx.fillStyle = PALETTE2.fog;
        ctx.fillRect(slot.cx - slot.size / 2, slot.cy - slot.size / 2, slot.size, slot.size);
        ctx.fillStyle = PALETTE2.textDim;
        ctx.font = '12px "Courier New", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("silent", slot.cx, slot.cy);
      }
    });
    if (state.phase !== "lobby") {
      ctx.fillStyle = PALETTE2.textDim;
      ctx.font = '14px "Courier New", monospace';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`Round ${state.round} \u2014 ${state.phase.replace("_", " ")}`, 20, 20);
    }
    const now_ = Date.now();
    for (const f of chatUIState.whisperFlickers) {
      const p = state.players.get(f.playerId);
      if (!p || p.chamberIndex == null) continue;
      const slot = chamberLayout(p.chamberIndex, displayW, displayH);
      const alpha = 0.35 + 0.35 * Math.sin(now_ / 50);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = "#e8eaf2";
      ctx.lineWidth = 3;
      ctx.strokeRect(slot.cx - slot.size / 2, slot.cy - slot.size / 2, slot.size, slot.size);
      ctx.restore();
      ctx.fillStyle = "#f5a623";
      ctx.font = '10px "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("whisper", slot.cx, slot.cy - slot.size / 2 - 9);
    }
    if (activeVoiceLine) {
      voiceAccum += dt;
      if (now_ > activeVoiceLine.expiresAt) {
        activeVoiceLine = null;
        renderVoiceUI();
      } else {
        while (voiceAccum >= 45 && activeVoiceLine && activeVoiceLine.idx < activeVoiceLine.text.length) {
          activeVoiceLine.shown += activeVoiceLine.text[activeVoiceLine.idx++];
          voiceAccum -= 45;
        }
        renderVoiceUI();
      }
    }
  }
  function loop(timestamp) {
    const dt = lastTime ? timestamp - lastTime : 0;
    lastTime = timestamp;
    drawGame(dt);
    animationFrameId = requestAnimationFrame(loop);
  }
  function startLoop() {
    if (!animationFrameId) {
      lastTime = 0;
      animationFrameId = requestAnimationFrame(loop);
    }
  }
  var taskPanel = null;
  var toastEl = null;
  var toastTimer = null;
  var lastTaskError = null;
  var lastEmittedTaskId = null;
  function ensureTaskPanel() {
    if (!taskPanel) {
      const panel = document.createElement("div");
      panel.id = "task-panel";
      Object.assign(panel.style, {
        position: "absolute",
        top: "110px",
        right: "18px",
        width: "330px",
        zIndex: "40",
        pointerEvents: "auto",
        display: "none",
        fontFamily: '"Courier New", monospace',
        fontSize: "12px",
        color: PALETTE2.text
      });
      document.body.appendChild(panel);
      taskPanel = panel;
    }
    return taskPanel;
  }
  function escapeHtml2(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }
  function showToast(text, isError = false) {
    if (!toastEl) {
      const el = document.createElement("div");
      Object.assign(el.style, {
        position: "fixed",
        bottom: "22px",
        left: "50%",
        transform: "translateX(-50%)",
        padding: "10px 16px",
        borderRadius: "4px",
        zIndex: "50",
        pointerEvents: "none",
        fontFamily: '"Courier New", monospace',
        fontSize: "12px",
        color: "#e8eaf2"
      });
      document.body.appendChild(el);
      toastEl = el;
    }
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    toastEl.textContent = text;
    toastEl.style.background = isError ? "#5a1a1a" : "#1a1a2e";
    toastEl.style.border = `1px solid ${isError ? "#8a4a4a" : "#b8c4d8"}`;
    toastEl.style.display = "block";
    toastTimer = setTimeout(() => {
      toastEl.style.display = "none";
      toastTimer = null;
    }, 3e3);
  }
  function myTasks(state2) {
    if (!myPlayerId) return [];
    return state2.tasks.filter((t) => t.status === "active" && t.assignedTo.includes(myPlayerId));
  }
  function participantsOf(state2, task) {
    return task.assignedTo.map((id) => {
      const p = state2.players.get(id);
      if (!p) return "";
      return `<span style="display:inline-block; margin:0 4px 2px 0; padding:1px 6px; background:rgba(184,196,216,0.12); border:1px solid rgba(184,196,216,0.35); border-radius:3px; color:#b8c4d8; font-size:10px;">${escapeHtml2(p.name)}${id === myPlayerId ? " (you)" : ""}</span>`;
    }).join("");
  }
  function submitLabel(task) {
    switch (task.type) {
      case "pair":
        return "Decide";
      case "vote":
        return "Vote";
      default:
        return "Submit";
    }
  }
  function plannedAction(task) {
    const me = myPlayerId;
    if (!me) return null;
    if (task.data && typeof task.data === "object" && task.data.miniGame) {
      return null;
    }
    switch (task.id) {
      case "task_1_introduction": {
        const submissions = task.data.submissions;
        return submissions && Object.prototype.hasOwnProperty.call(submissions, me) ? "vote_liar" : "submit_claims";
      }
      case "task_2_gift":
        return "choose_gift";
      case "task_3_lights":
        return "allocate_power";
      case "task_4_ration":
        return "distribute_ration";
      case "task_5_cropped":
        return "submit_evidence";
      case "task_6_empty_name":
        return "cast_vote";
      case "task_7_promise":
        return "promise_trust";
      case "task_8_circle":
        return "share_clue";
      case "task_9_ledger":
        return "confirm_ledger";
      case "task_10_chair":
        return "cast_vote";
      case "task_11_last_question":
        return "answer_last_question";
      case "task_12_dual_key":
        return "dual_key_authorize";
      default:
        switch (task.type) {
          case "shared":
            return "submit_claims";
          case "private":
            return "submit_evidence";
          case "pair":
            return "choose_gift";
          case "vote":
            return "cast_vote";
          case "evidence":
            return "submit_evidence";
          default:
            return null;
        }
    }
  }
  function field(id, card) {
    return card.querySelector(`#${id}`);
  }
  function checkedRadio(name, card) {
    const el = card.querySelector(`input[name="${name}"]:checked`);
    return el ? el.value : null;
  }
  function pairTaskBody(task, action, question, labels) {
    return `
    <div style="color:#b8c4d8; font-size:10px; margin-bottom:10px;">${question}</div>
    <button data-action="${action}" data-choice="${labels[0]}" data-task-id="${escapeHtml2(task.id)}" style="padding:8px 14px; font-family:'Courier New', monospace; font-size:12px; background:#f5a623; color:#050508; border:none; border-radius:3px; margin-right:8px; cursor:pointer;">${escapeHtml2(labels[0])}</button>
    <button data-action="${action}" data-choice="${labels[1]}" data-task-id="${escapeHtml2(task.id)}" style="padding:8px 14px; font-family:'Courier New', monospace; font-size:12px; background:#3a3a5a; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px; cursor:pointer;">${escapeHtml2(labels[1])}</button>
    <div style="margin-top:9px;"><div style="color:#b8c4d8; font-size:10px; margin-bottom:3px;">Say something to your partner:</div><input id="whisper-${task.id}" type="text" maxlength="120" style="width:100%; padding:5px 8px; font-family:'Courier New', monospace; font-size:11px; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px; box-sizing:border-box;"/></div>
  `;
  }
  function renderTaskBody(state2, task, action) {
    const me = myPlayerId;
    const partners = participantsOf(state2, task);
    const partnerLine = partners ? `<div style="margin:7px 0 3px; color:#b8c4d8; font-size:10px;">With: ${partners}</div>` : "";
    switch (action) {
      case "submit_claims":
        return `
        ${partnerLine}
        <div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Write three claims about yourself. Exactly one is a lie.</div>
        ${[0, 1, 2].map((i) => `<div style="margin-bottom:6px;"><input id="claim-${i}-${task.id}" type="text" placeholder="Claim ${i + 1}" maxlength="80" style="width:100%; padding:6px 8px; font-family:'Courier New', monospace; font-size:12px; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px; box-sizing:border-box;"/></div>`).join("")}
        <div style="color:#b8c4d8; font-size:10px; margin:10px 0 4px;">Which claim is the lie?</div>
        ${[0, 1, 2].map((i) => `<label style="display:block; margin:3px 0; color:#e8eaf2;"><input type="radio" name="lie-${task.id}" value="${i}" style="margin-right:8px;"> Claim ${i + 1}</label>`).join("")}
      `;
      case "vote_liar": {
        const submissions = task.data.submissions ?? {};
        const rows = Object.entries(submissions).map(([pid, sub]) => {
          const p = state2.players.get(pid);
          const name = p ? escapeHtml2(p.name) : `Participant ${pid.slice(-4)}`;
          const claims = Array.isArray(sub.claims) ? sub.claims.map((c) => escapeHtml2(String(c))).join(" \xB7 ") : "";
          return `<label style="display:block; margin:4px 0; padding:6px 8px; background:rgba(184,196,216,0.06); border:1px solid rgba(184,196,216,0.15); border-radius:3px; cursor:pointer; color:#e8eaf2;">
          <input type="radio" name="liar-${task.id}" value="${pid}" style="margin-right:8px;"> ${name} \u2014 "${claims}"
        </label>`;
        }).join("");
        return `${partnerLine}<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Claims are in. Vote whose claim you believe is the lie.</div>${rows || '<div style="color:#8a8aa8; font-size:11px;">No claims yet.</div>'}`;
      }
      case "allocate_power": {
        const rows = [...state2.players.values()].filter((p) => p.connected && !p.eliminated && p.chamberIndex != null).map((p) => `<label style="display:block; margin:4px 0; color:#e8eaf2;">
          Chamber ${p.chamberIndex} \u2014 ${escapeHtml2(p.name)}
          <input id="alloc-${p.chamberIndex}-${task.id}" type="number" min="0" max="10" value="0" style="margin-left:8px; width:44px; padding:3px 6px; font-family:'Courier New', monospace; font-size:11px; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px;"/>
        </label>`).join("");
        return `<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Allocate power points to chambers.</div>${rows || '<div style="color:#8a8aa8; font-size:11px;">No living participants.</div>'}`;
      }
      case "distribute_ration": {
        const others = [...state2.players.values()].filter((p) => p.connected && !p.eliminated && p.id !== me);
        const rows = others.map((p) => `<label style="display:block; margin:4px 0; color:#e8eaf2;"><input type="checkbox" data-pid="${escapeHtml2(p.id)}" style="margin-right:8px;"> ${escapeHtml2(p.name)}</label>`).join("");
        return `<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Your ration \u2014 give it to the living.</div>${rows || '<div style="color:#8a8aa8; font-size:11px;">No one else living.</div>'}`;
      }
      case "submit_evidence":
        return `<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Submit evidence to the record.</div><textarea id="evid-${task.id}" rows="3" style="width:100%; padding:6px 8px; font-family:'Courier New', monospace; font-size:12px; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px; box-sizing:border-box;"></textarea>`;
      case "cast_vote": {
        const targets = [...state2.players.values()].filter((p) => p.connected && !p.eliminated && p.id !== me);
        const rows = targets.map((p) => `<label style="display:block; margin:4px 0; color:#e8eaf2;"><input type="radio" name="vote-${task.id}" value="${escapeHtml2(p.id)}" style="margin-right:8px;"> ${escapeHtml2(p.name)}</label>`).join("");
        return `<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Vote one living player out of the Institute.</div>${rows || '<div style="color:#8a8aa8; font-size:11px;">No one else to vote for.</div>'}`;
      }
      case "confirm_ledger": {
        const entries = [...state2.ledger].reverse();
        const rows = entries.map((entry, i) => {
          const entryId = `ledger-${entry.round}-${i}`;
          return `<div style="margin:7px 0; padding:7px 9px; background:rgba(184,196,216,0.06); border:1px solid rgba(184,196,216,0.15); border-radius:3px;">
          <div style="color:#b8c4d8; font-size:10px; margin-bottom:3px;">Round ${entry.round}${entry.edited ? " \xB7 edited" : ""}</div>
          <div style="color:#e8eaf2; font-size:12px; margin-bottom:6px;">"${escapeHtml2(entry.description)}"</div>
          <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">
            <label style="display:flex; align-items:center; gap:5px; color:#e8eaf2; cursor:pointer;"><input type="radio" name="ledger-${entryId}" value="confirm" style="margin-right:4px;"> Confirm</label>
            <label style="display:flex; align-items:center; gap:5px; color:#e8eaf2; cursor:pointer;"><input type="radio" name="ledger-${entryId}" value="deny" style="margin-right:4px;"> Deny</label>
            <label style="display:flex; align-items:center; gap:5px; color:#e8eaf2; cursor:pointer;"><input type="radio" name="ledger-${entryId}" value="reinterpret" style="margin-right:4px;"> Reinterpret</label>
          </div>
          <button data-action="confirm_ledger" data-entry-id="${escapeHtml2(entryId)}" data-task-id="${escapeHtml2(task.id)}" style="padding:5px 10px; font-family:'Courier New', monospace; font-size:11px; background:#f5a623; color:#050508; border:none; border-radius:3px; cursor:pointer;">Respond</button>
        </div>`;
        }).join("");
        return `${partnerLine}<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">The ledger. Confirm, deny, or reinterpret each entry.</div>${rows || '<div style="color:#8a8aa8; font-size:11px;">No ledger entries yet.</div>'}`;
      }
      case "choose_gift":
        return pairTaskBody(task, "choose_gift", "A gift is offered. Keep it, or swap for what is behind door two?", ["Keep", "Swap"]);
      case "promise_trust":
        return pairTaskBody(task, "promise_trust", "Trust your partner, or betray them?", ["Trust", "Betray"]);
      case "dual_key_authorize":
        return pairTaskBody(task, "dual_key_authorize", "Dual-key door \u2014 both of you must turn the key.", ["Authorize", "Decline"]);
      case "answer_last_question":
        return `
        <div style="color:#b8c4d8; font-size:10px; margin-bottom:10px;">Take the door alone, or stay with the others?</div>
        <button data-action="answer_last_question" data-choice="take" data-task-id="${escapeHtml2(task.id)}" style="padding:8px 14px; font-family:'Courier New', monospace; font-size:12px; background:#f5a623; color:#050508; border:none; border-radius:3px; margin-right:8px; cursor:pointer;">Take the door</button>
        <button data-action="answer_last_question" data-choice="stay" data-task-id="${escapeHtml2(task.id)}" style="padding:8px 14px; font-family:'Courier New', monospace; font-size:12px; background:#3a3a5a; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px; cursor:pointer;">Stay</button>
      `;
      case "share_clue":
        return `<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Whisper a clue to your circle.</div><textarea id="clue-${task.id}" rows="2" style="width:100%; padding:6px 8px; font-family:'Courier New', monospace; font-size:12px; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px; box-sizing:border-box;"></textarea>`;
      default:
        return `<div style="color:#8a8aa8; font-size:11px;">No client action wired for this task type.</div>`;
    }
  }
  function renderTaskCard(state2, task) {
    const miniGameId = task.data && typeof task.data === "object" ? task.data.miniGame : void 0;
    if (miniGameId) {
      const err2 = lastTaskError && lastTaskError.taskId === task.id ? `<div style="color:#8a4a4a; font-size:10px; margin:7px 0 2px;">${escapeHtml2(lastTaskError.message)}</div>` : "";
      return `
      <div class="task-card" style="margin:8px 0; padding:9px; background:rgba(184,196,216,0.05); border:1px solid rgba(184,196,216,0.2); border-radius:5px;">
        <div style="color:#b8c4d8; font-size:9px; letter-spacing:0.6px; text-transform:uppercase; margin-bottom:4px;">mini-game${task.round != null ? ` \u2014 round ${task.round}` : ""}</div>
        <div style="color:#e8eaf2; font-size:13px; font-weight:bold; margin-bottom:2px;">${escapeHtml2(task.title)}</div>
        <div style="color:#8a8aa8; font-size:10px; margin-bottom:7px;">${escapeHtml2(task.description)}</div>
        <div id="minigame-${task.id}" style="margin:8px 0; padding:8px; background:rgba(184,196,216,0.05); border:1px solid rgba(184,196,216,0.2); border-radius:4px;"></div>
        ${err2}
        <button data-action="submit" data-task-id="${escapeHtml2(task.id)}" style="margin-top:9px; padding:7px 14px; font-family:'Courier New', monospace; font-size:12px; background:#f5a623; color:#050508; border:none; border-radius:3px; cursor:pointer;">Submit</button>
      </div>
    `;
    }
    const action = plannedAction(task);
    if (!action) return null;
    const err = lastTaskError && lastTaskError.taskId === task.id ? `<div style="color:#8a4a4a; font-size:10px; margin:7px 0 2px;">${escapeHtml2(lastTaskError.message)}</div>` : "";
    return `
    <div class="task-card" style="margin:8px 0; padding:9px; background:rgba(184,196,216,0.05); border:1px solid rgba(184,196,216,0.2); border-radius:5px;">
      <div style="color:#b8c4d8; font-size:9px; letter-spacing:0.6px; text-transform:uppercase; margin-bottom:4px;">${escapeHtml2(task.type)}${task.round != null ? ` \u2014 round ${task.round}` : ""}</div>
      <div style="color:#e8eaf2; font-size:13px; font-weight:bold; margin-bottom:2px;">${escapeHtml2(task.title)}</div>
      <div style="color:#8a8aa8; font-size:10px; margin-bottom:7px;">${escapeHtml2(task.description)}</div>
      ${renderTaskBody(state2, task, action)}
      ${err}
      <button data-action="submit" data-task-id="${escapeHtml2(task.id)}" style="margin-top:9px; padding:7px 14px; font-family:'Courier New', monospace; font-size:12px; background:#f5a623; color:#050508; border:none; border-radius:3px; cursor:pointer;">${submitLabel(task)}</button>
    </div>
  `;
  }
  function renderTaskUI() {
    const panel = ensureTaskPanel();
    if (!state || !myPlayerId) {
      panel.style.display = "none";
      return;
    }
    const tasks = myTasks(state);
    const me = state.players.get(myPlayerId);
    if (!tasks.length) {
      panel.style.display = "none";
      return;
    }
    let html = `<div style="background:rgba(10,10,12,0.94); border:1px solid #b8c4d8; padding:10px; border-radius:6px; box-shadow:0 0 18px rgba(0,0,0,0.75);">
    <div style="color:#8a8aa8; font-size:10px; letter-spacing:1px; text-transform:uppercase; margin-bottom:8px; padding-bottom:4px; border-bottom:1px solid #3a3a5a;">Round ${state.round} \u2014 ${state.phase.replace("_", " ")}</div>
    <div style="color:#f5a623; font-size:11px; margin-bottom:10px;">Life: ${"\u25CF".repeat(me.lifePoints)}${"\u25CB".repeat(Math.max(0, 3 - me.lifePoints))}&nbsp;&nbsp;\xB7&nbsp;&nbsp;Betrayal tokens: ${me.betrayalTokens} (secret)</div>`;
    for (const task of tasks) {
      const card = renderTaskCard(state, task);
      if (card) html += card;
    }
    html += `</div>`;
    panel.innerHTML = html;
    panel.style.display = "block";
    attachTaskPanelListeners(panel);
    for (const task of tasks) {
      const miniGameId = task.data && typeof task.data === "object" ? task.data.miniGame : void 0;
      if (!miniGameId) continue;
      const container = document.getElementById(`minigame-${task.id}`);
      if (!container) continue;
      renderMiniGame(container, miniGameId, task.data, (data) => {
        const gameId = miniGameId;
        if (gameId === "cipher-lock") {
          emitTaskAction(task.id, "submit_cipher_lock", { code: data.code });
        } else if (gameId === "contradiction") {
          emitTaskAction(task.id, "submit_contradiction", { statementIds: data.statementIds });
        } else {
          emitTaskAction(task.id, "submit_mini_game", data);
        }
      });
    }
  }
  function attachTaskPanelListeners(panel) {
    panel.querySelectorAll("button[data-task-id]").forEach((el) => {
      const btn = el;
      touchTargetStyle(btn);
      btn.addEventListener("click", () => handleTaskCardClick(btn));
    });
  }
  function emitTaskAction(taskId, action, payload) {
    if (!socket) return;
    lastEmittedTaskId = taskId;
    socket.emit("task:action", taskId, action, payload);
  }
  function handleTaskCardClick(btn) {
    if (!state || !myPlayerId || !socket) return;
    const taskId = btn.dataset.taskId;
    const datasetAction = btn.dataset.action;
    const card = btn.closest(".task-card");
    if (!card) return;
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    let action = datasetAction;
    let payload = null;
    if (datasetAction === "submit") {
      action = plannedAction(task) || "submit_claims";
      if (task.data && typeof task.data === "object" && task.data.miniGame) {
        return;
      }
    }
    const partnerId = task.assignedTo.find((id) => id !== myPlayerId);
    switch (action) {
      case "submit_claims": {
        const claims = [0, 1, 2].map((i) => field(`claim-${i}-${taskId}`, card)?.value.trim());
        if (!claims.every((c) => c != null && c !== "")) {
          showToast("Enter all three claims.");
          return;
        }
        const lie = checkedRadio(`lie-${taskId}`, card);
        if (!lie) {
          showToast("Pick which claim is the lie.");
          return;
        }
        payload = { claims, lieIndex: Number(lie) };
        break;
      }
      case "vote_liar": {
        const target = checkedRadio(`liar-${taskId}`, card);
        if (!target) {
          showToast("Pick a claim author.");
          return;
        }
        payload = { targetId: target };
        break;
      }
      case "allocate_power": {
        const allocations = {};
        card.querySelectorAll('input[id^="alloc-"]').forEach((el) => {
          const input = el;
          const m = input.id.match(/^alloc-(\d+)-/);
          if (m) allocations[m[1]] = Math.max(0, Math.min(10, Number(input.value) || 0));
        });
        payload = { allocations };
        break;
      }
      case "distribute_ration": {
        const recipients = Array.from(card.querySelectorAll("input[data-pid]:checked")).map((el) => el.getAttribute("data-pid"));
        payload = { recipients };
        break;
      }
      case "submit_evidence": {
        const evidence = field(`evid-${taskId}`, card)?.value.trim();
        if (!evidence) {
          showToast("Write your evidence first.");
          return;
        }
        payload = { evidence };
        break;
      }
      case "cast_vote": {
        const target = checkedRadio(`vote-${taskId}`, card);
        if (!target) {
          showToast("Pick a player to vote for.");
          return;
        }
        payload = { targetId: target };
        break;
      }
      case "confirm_ledger": {
        const entryId = btn.getAttribute("data-entry-id");
        const response = checkedRadio(`ledger-${entryId}`, card);
        if (!response) {
          showToast("Pick confirm, deny, or reinterpret.");
          return;
        }
        payload = { entryId, response };
        break;
      }
      case "choose_gift":
      case "promise_trust":
      case "dual_key_authorize": {
        const choice = btn.getAttribute("data-choice");
        payload = { choice };
        const whisper = field(`whisper-${taskId}`, card)?.value.trim();
        if (whisper && partnerId) {
          socket.emit("chat:send", "whisper", [partnerId], whisper);
        }
        break;
      }
      case "answer_last_question": {
        const choice = btn.getAttribute("data-choice");
        payload = { takeDoor: choice === "take" };
        break;
      }
      case "share_clue": {
        const clue = field(`clue-${taskId}`, card)?.value.trim();
        if (!clue) {
          showToast("Write a clue first.");
          return;
        }
        payload = { clue };
        break;
      }
      default:
        showToast(`No client action wired for "${action}".`);
        return;
    }
    emitTaskAction(taskId, action, payload);
  }
  function ensureChatPanel() {
    if (!chatPanel) {
      const el = document.createElement("div");
      el.id = "chat-panel";
      Object.assign(el.style, {
        position: "absolute",
        bottom: "16px",
        left: "16px",
        width: "min(340px, calc(100vw - 32px))",
        zIndex: "45",
        pointerEvents: "auto",
        display: "none",
        fontFamily: '"Courier New", monospace'
      });
      document.body.appendChild(el);
      chatPanel = el;
    }
    return chatPanel;
  }
  function whisperFlicker(playerId) {
    const now = Date.now();
    if (chatUIState.whisperFlickers.some((f) => f.playerId === playerId && f.expiresAt > now)) return;
    chatUIState.whisperFlickers.push({ playerId, expiresAt: now + 700 });
    chatUIState.whisperFlickers = chatUIState.whisperFlickers.filter((f) => f.expiresAt > now);
  }
  function eligibleRecipients(state2) {
    if (!state2 || !myPlayerId) return [];
    return [...state2.players.values()].filter(
      (p) => p.id !== myPlayerId && !p.isNPC && p.connected && (!p.eliminated || p.ghost)
    );
  }
  function recipientChips(state2) {
    const els = eligibleRecipients(state2);
    if (!els.length) return '<div style="color:#8a8aa8; font-size:10px;">No one available.</div>';
    return els.map((p) => {
      const sel = chatUIState.recipients.includes(p.id);
      return `<span class="chat-chip" data-pid="${escapeHtml2(p.id)}" style="display:inline-block; margin:2px 4px 2px 0; padding:2px 7px; background:${sel ? "rgba(245,166,35,0.2)" : "rgba(184,196,216,0.08)"}; border:1px solid ${sel ? "#f5a623" : "rgba(184,196,216,0.25)"}; border-radius:3px; color:#e8eaf2; font-size:11px; cursor:pointer;">${escapeHtml2(p.name)}${p.ghost ? " (ghost)" : ""}</span>`;
    }).join("");
  }
  function renderChatMessages(msgs) {
    return msgs.map((m) => {
      const sender = state.players.get(m.senderId);
      const name = sender ? escapeHtml2(sender.name) : m.senderId ? `Player ${m.senderId.slice(-4)}` : "The Voice";
      const isMe = m.senderId === myPlayerId;
      const isWhisper = m.channel === "whisper";
      const ts = new Date(m.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const channelColor = m.channel === "room" ? "#b8c4d8" : m.channel === "circle" ? "#f5a623" : "#8a8aa8";
      return `<div style="display:flex; flex-direction:column; gap:2px; padding:4px 7px; border-radius:4px; border-left:3px solid ${channelColor}44; background:rgba(184,196,216,${isMe ? 0.08 : 0.03});">
        <div style="display:flex; gap:6px; align-items:baseline;">
          <span style="font-size:9px; color:${channelColor}; letter-spacing:0.5px;">${m.channel.toUpperCase()}${isWhisper ? " \u2726" : ""}</span>
          <span style="font-size:11px; font-weight:bold; color:${isMe ? "#f5a623" : "#e8eaf2"}">${name}${isMe ? " (you)" : ""}</span>
          <span style="font-size:9px; color:#5a5a7a; margin-left:auto;">${ts}</span>
        </div>
        <div style="font-size:12px; color:#e8eaf2; white-space:pre-wrap; line-height:1.35;">${escapeHtml2(m.content)}</div>
      </div>`;
    }).join("");
  }
  function renderChatUI() {
    const panel = ensureChatPanel();
    if (!state || !myPlayerId) {
      panel.style.display = "none";
      return;
    }
    const me = state.players.get(myPlayerId);
    const isGhost = !!(me && me.ghost);
    const canSpeak = !!(me && (!me.eliminated || me.ghost));
    if (isGhost && chatUIState.channel !== "whisper") {
      chatUIState.channel = "whisper";
      chatUIState.recipients = [];
    }
    const msgs = chatMessages.filter((m) => m.channel === chatUIState.channel);
    const tab = (ch) => {
      const active = chatUIState.channel === ch;
      return `<button data-ch="${ch}" class="chat-tab" style="padding:5px 9px; font-family:'Courier New',monospace; font-size:11px; border:none; border-radius:3px; cursor:pointer; background:${active ? "rgba(245,166,35,0.18)" : "rgba(10,10,12,0.6)"}; color:${active ? "#f5a623" : "#b8c4d8"}; border:1px solid ${active ? "#f5a623" : "rgba(184,196,216,0.25)"};">${ch.toUpperCase()}${ch === "whisper" && chatUIState.whisperFlickers.length ? " \u26A1" : ""}</button>`;
    };
    const recipientUI = chatUIState.channel !== "room" ? `<div style="margin:8px 0 4px;"><div style="color:#b8c4d8; font-size:10px; margin-bottom:4px;">Whisper to ${chatUIState.channel === "whisper" ? "1 player" : "1\u20132 players"}</div>${recipientChips(state)}</div>` : "";
    panel.innerHTML = `
    <div style="background:rgba(10,10,12,0.95); border:1px solid #b8c4d8; border-radius:6px; width:100%; max-height:62vh; display:flex; flex-direction:column;">
      <div style="padding:8px 10px; border-bottom:1px solid #3a3a5a; display:flex; gap:7px; align-items:center; justify-content:space-between;">
        <div style="display:flex; gap:7px; align-items:center;">
          ${isGhost ? tab("whisper") : `${tab("room")}${tab("circle")}${tab("whisper")}`}
        </div>
        <button id="chat-mute" style="padding:5px 9px; font-family:'Courier New',monospace; font-size:11px; border:none; border-radius:3px; cursor:pointer; background:rgba(10,10,12,0.6); color:${isMuted() ? "#8a8aa8" : "#b8c4d8"}; border:1px solid rgba(184,196,216,0.25);">${isMuted() ? "Unmute" : "Mute"}</button>
      </div>
      <div id="chat-list" style="flex:1; overflow-y:auto; padding:8px 10px; font-size:12px; display:flex; flex-direction:column; gap:6px;">
        ${msgs.length === 0 ? '<div style="color:#8a8aa8; font-size:11px; align-self:center; padding-top:8px;">No messages yet.</div>' : renderChatMessages(msgs)}
      </div>
      ${recipientUI}
      <div style="padding:8px 10px; border-top:1px solid #3a3a5a; display:flex; gap:6px;">
        <input id="chat-input" type="text" placeholder="${isGhost ? "Whisper pool (costs 1 charge)\u2026" : canSpeak ? "Type a message\u2026" : "Silenced (eliminated)"}" maxlength="500" ${!canSpeak || isGhost ? "disabled" : ""} style="flex:1; padding:6px 8px; font-family:'Courier New',monospace; font-size:12px; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px;"/>
        <button id="chat-send" ${!canSpeak ? "disabled" : ""} style="padding:6px 12px; font-family:'Courier New',monospace; font-size:12px; background:#f5a623; color:#050508; border:none; border-radius:3px; cursor:pointer;">Send</button>
        ${isGhost ? `<button id="chat-pool" style="padding:6px 12px; font-family:'Courier New',monospace; font-size:11px; background:#1a1a2e; color:#b8c4d8; border:1px solid #8a8aa8; border-radius:3px; cursor:pointer;">Pool (${me.ghostCharges})</button>` : ""}
      </div>
      <div style="padding:6px 10px; font-size:9px; color:#8a8aa8; border-top:1px solid #3a3a5a;">
        ${isGhost ? `Ghost \u2014 whispers only, ${me.ghostCharges} charge${me.ghostCharges !== 1 ? "s" : ""} left.` : canSpeak ? "Room: all \xB7 Circle: 2\u20133 (membership visible) \xB7 Whisper: 1 (glass flicker)" : "Eliminated players cannot send."}
      </div>
    </div>
  `;
    attachChatListeners(panel);
  }
  function attachChatListeners(panel) {
    panel.querySelectorAll(".chat-tab").forEach((el) => {
      const btn = el;
      touchTargetStyle(btn);
      btn.addEventListener("click", () => {
        const ch = btn.dataset.ch;
        if (!ch) return;
        chatUIState.channel = ch;
        if (ch === "whisper" && chatUIState.recipients.length !== 1) chatUIState.recipients = [];
        renderChatUI();
      });
    });
    panel.querySelectorAll(".chat-chip").forEach((el) => {
      const chip = el;
      touchTargetStyle(chip);
      chip.addEventListener("click", () => {
        const pid = chip.dataset.pid;
        const idx = chatUIState.recipients.indexOf(pid);
        const max = chatUIState.channel === "whisper" ? 1 : 2;
        if (idx >= 0) {
          chatUIState.recipients.splice(idx, 1);
        } else if (chatUIState.recipients.length < max) {
          chatUIState.recipients.push(pid);
        }
        renderChatUI();
      });
    });
    const send = panel.querySelector("#chat-send");
    const input = panel.querySelector("#chat-input");
    const poolBtn = panel.querySelector("#chat-pool");
    const doSend = () => {
      if (!socket || !state || !myPlayerId) return;
      const isGhost = !!state.players.get(myPlayerId).ghost;
      if (isGhost) {
        if (chatUIState.recipients.length !== 1) {
          showToast("Select exactly 1 player to whisper to.");
          return;
        }
        socket.emit("ghost:pool_message", chatUIState.recipients[0]);
        renderChatUI();
        return;
      }
      const content = input?.value.trim();
      if (!content) {
        showToast("Type a message.");
        return;
      }
      const channel = chatUIState.channel;
      let recipientIds = [];
      if (channel === "whisper") {
        if (chatUIState.recipients.length !== 1) {
          showToast("Select exactly 1 player to whisper to.");
          return;
        }
        recipientIds = [...chatUIState.recipients];
      } else if (channel === "circle") {
        if (chatUIState.recipients.length < 1 || chatUIState.recipients.length > 2) {
          showToast("Select 1\u20132 players for the circle.");
          return;
        }
        recipientIds = [...chatUIState.recipients];
      }
      socket.emit("chat:send", channel, recipientIds, content);
      input.value = "";
      renderChatUI();
    };
    send?.addEventListener("click", doSend);
    input?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        doSend();
      }
    });
    poolBtn?.addEventListener("click", doSend);
    const muteBtn = panel.querySelector("#chat-mute");
    muteBtn?.addEventListener("click", () => {
      playButtonClick();
      setMuted(!isMuted());
      muteBtn.textContent = isMuted() ? "Unmute" : "Mute";
      muteBtn.style.color = isMuted() ? "#8a8aa8" : "#b8c4d8";
      persistence.setSettings({ volume: getVolume(), muted: isMuted() });
    });
  }
  function renderVoiceUI() {
    if (!voiceEl) {
      const el = document.createElement("div");
      el.id = "voice-line";
      Object.assign(el.style, {
        position: "fixed",
        top: "14px",
        left: "50%",
        transform: "translateX(-50%)",
        padding: "10px 16px",
        borderRadius: "4px",
        zIndex: "55",
        pointerEvents: "none",
        display: "none",
        fontFamily: '"Courier New", monospace',
        fontSize: "14px",
        color: "#e8eaf2",
        textAlign: "center"
      });
      document.body.appendChild(el);
      voiceEl = el;
    }
    if (!activeVoiceLine) {
      voiceEl.style.display = "none";
      return;
    }
    voiceEl.style.background = "rgba(10,10,12,0.92)";
    voiceEl.style.border = "1px solid #b8c4d8";
    voiceEl.style.display = "block";
    voiceEl.textContent = activeVoiceLine.shown + (Date.now() % 800 < 400 ? " \u258B" : "");
  }
  var archiveOpen = false;
  var archiveToast = null;
  function archiveDocumentBody(docId) {
    const catalog = {
      doc_welcome_letter: {
        title: "Welcome to the Institute",
        body: "You have been selected. One of you will earn freedom. The others will not. This is not a punishment. It is an opportunity."
      },
      doc_the_glass: {
        title: "On the Glass Between",
        body: "The glass does not separate us from the truth. It separates us from each other. Look closely \u2014 you will see reflections that do not match."
      },
      doc_betrayal_tokens: {
        title: "The Betrayal Tokens",
        body: "Each participant holds three tokens. They are secret. They are finite. They are the only currency the Institute respects."
      },
      doc_previous_winner: {
        title: "The Previous Winner",
        body: "The last winner walked out the front door. They do not remember their name. They do not remember why they left."
      },
      doc_dual_key: {
        title: "The Dual-Key Exit",
        body: "There is no record of two people leaving together. There is also no record of the glass ever being broken from both sides at once."
      },
      doc_echo_whispers: {
        title: "The Echo in the Walls",
        body: "Someone is speaking through the vents. When you listen, the voice stops. When you speak, the voice answers."
      }
    };
    return catalog[docId] ? `<div style="padding:10px;"><div style="color:#f5a623; font-size:13px; font-weight:bold; margin-bottom:4px;">${escapeHtml2(catalog[docId].title)}</div><div style="color:#b8c4d8; font-size:12px; line-height:1.5; white-space:pre-wrap;">${escapeHtml2(catalog[docId].body)}</div></div>` : "";
  }
  function renderArchiveUnlockToast(documentId) {
    archiveToast = { documentId, expiresAt: Date.now() + 5e3 };
    showToast(`Archive unlocked: ${archiveDocumentBody(documentId).match(/font-weight:bold;[^>]*>([^<]+)/)?.[1] || documentId}`, false);
  }
  function renderArchiveUI() {
    const panel = ensureChatPanel();
    if (!state || !myPlayerId) return;
    const unlocked = state.unlockedDocuments || /* @__PURE__ */ new Set();
    const ids = Array.from(unlocked);
    let html = `<div style="position:absolute; top:14px; right:14px; z-index:44; pointer-events:auto;">
    <button id="archive-btn" style="padding:8px 12px; font-family:'Courier New',monospace; font-size:11px; background:#1a1a2e; color:#b8c4d8; border:1px solid #b8c4d8; border-radius:3px; cursor:pointer;">Archive (${ids.length})</button>
  </div>`;
    if (archiveOpen) {
      html += `
      <div style="position:absolute; top:56px; right:14px; width:340px; max-height:52vh; background:rgba(10,10,12,0.95); border:1px solid #b8c4d8; border-radius:6px; padding:12px; display:flex; flex-direction:column; z-index:45; pointer-events:auto;">
        <div style="color:#f5a623; font-size:12px; font-weight:bold; margin-bottom:10px; border-bottom:1px solid #3a3a5a; padding-bottom:6px;">The Archive</div>
        <div id="archive-list" style="flex:1; overflow-y:auto; font-size:12px; color:#e8eaf2; display:flex; flex-direction:column; gap:10px;">
          ${ids.length === 0 ? '<div style="color:#8a8aa8; font-size:11px;">No documents unlocked yet.</div>' : ids.map((id) => `<div style="background:rgba(184,196,216,0.05); border:1px solid rgba(184,196,216,0.15); border-radius:4px; padding:8px;">${archiveDocumentBody(id)}</div>`).join("")}
        </div>
        <button id="archive-close" style="margin-top:10px; padding:6px 12px; font-family:'Courier New',monospace; font-size:11px; background:#1a1a2e; color:#b8c4d8; border:1px solid #b8c4d8; border-radius:3px; cursor:pointer;">Close</button>
      </div>
    `;
    }
    if (archiveToast && Date.now() < archiveToast.expiresAt) {
      html += `<div style="position:absolute; top:70px; left:50%; transform:translateX(-50%); z-index:50; pointer-events:none; padding:8px 12px; background:#f5a623; color:#050508; border-radius:3px; font-family:'Courier New',monospace; font-size:11px; font-weight:bold;">New archive document unlocked</div>`;
    }
    panel.innerHTML = html;
    attachArchiveListeners();
  }
  function attachArchiveListeners() {
    const btn = document.getElementById("archive-btn");
    const close = document.getElementById("archive-close");
    if (btn && !btn.dataset.archBound) {
      btn.dataset.archBound = "1";
      btn.addEventListener("click", () => {
        archiveOpen = !archiveOpen;
        renderArchiveUI();
      });
    }
    if (close && !close.dataset.archBound) {
      close.dataset.archBound = "1";
      close.addEventListener("click", () => {
        archiveOpen = false;
        renderArchiveUI();
      });
    }
  }
  var ENDING_DESCRIPTIONS = {
    last_survivor: {
      title: "Last Survivor",
      body: "You outlasted everyone else. The Institute keeps its word \u2014 sort of. You are free to go. The door opens. You walk through it alone.",
      tone: "The glass is cold. You are the only one left who remembers the others."
    },
    empty_room: {
      title: "Empty Room",
      body: "You were the final one standing, but the room is empty. The freedom you earned came at the cost of everyone else. The Institute is satisfied.",
      tone: "Victory tastes like silence. No one is left to congratulate you."
    },
    good_person: {
      title: "Good Person",
      body: "You helped others, never betrayed, never seized control. The Institute lets you leave \u2014 but not because you deserved to. Because you were useful.",
      tone: "Kindness here is its own punishment. You carry what you did for them."
    },
    architect: {
      title: "Architect",
      body: "You reached the control room and took control. The systems answer to you now. But the glass remains, and you are still inside it.",
      tone: "Control is an illusion the Institute lets you keep, for now."
    },
    silence: {
      title: "Silence",
      body: "You refused to take the door alone. You withdrew from the competition. The Institute has no use for a player who will not play.",
      tone: "You said no. The glass does not care."
    },
    glass_between_two: {
      title: "The Glass Between Two",
      body: "Secret Ending VI. You refused the premise. Neither of you took the door alone. Together, you turned the key. The glass between you did not break \u2014 it became a bridge.",
      tone: "The Institute never anticipated this. Two escape together. The rules break."
    }
  };
  function renderEndingScreen() {
    const panel = ensureChatPanel();
    if (!matchEnding || !state) {
      panel.style.display = "none";
      return;
    }
    panel.style.display = "block";
    panel.innerHTML = "";
    const ending = ENDING_DESCRIPTIONS[matchEnding.endingType] || ENDING_DESCRIPTIONS.last_survivor;
    const winners = matchEnding.winners.map((id) => {
      const p = state.players.get(id);
      return p ? escapeHtml2(p.name) : `Participant ${id.slice(-4)}`;
    }).join(", ") || "\u2014";
    const secret = matchEnding.endingType === "glass_between_two";
    panel.innerHTML = `
    <div style="position:absolute; top:0; left:0; width:100%; height:100%; background:rgba(5,5,8,0.96); z-index:60; pointer-events:auto; display:flex; flex-direction:column; align-items:center; justify-content:center; font-family:'Courier New',monospace; color:#e8eaf2; text-align:center; padding:24px;">
      <div style="color:${secret ? "#f5a623" : "#b8c4d8"}; font-size:11px; letter-spacing:2px; text-transform:uppercase; margin-bottom:16px;">The Institute Announces</div>
      <div style="color:#e8eaf2; font-size:28px; font-weight:bold; margin-bottom:8px; line-height:1.3;">${escapeHtml2(ending.title)}</div>
      <div style="color:#8a8aa8; font-size:12px; max-width:420px; margin:0 auto 24px; line-height:1.6;">${escapeHtml2(ending.body)}</div>
      <div style="color:#f5a623; font-size:12px; margin-bottom:16px;">Winners: ${winners}</div>
      <div style="color:#5a5a7a; font-size:10px; max-width:460px; margin:0 auto 28px; line-height:1.5; font-style:italic;">${escapeHtml2(ending.tone)}</div>
      <div style="margin-top:24px;">
        ${!matchEnding.revealed ? `<button id="ending-reveal" style="padding:10px 20px; font-family:'Courier New',monospace; font-size:13px; background:#f5a623; color:#050508; border:none; border-radius:4px; cursor:pointer;">Reveal the evidence</button>` : `<button id="ending-reveal" style="padding:10px 20px; font-family:'Courier New',monospace; font-size:13px; background:#1a1a2e; color:#b8c4d8; border:1px solid #b8c4d8; border-radius:4px; cursor:pointer;">The evidence stands</button>`}
        <button id="ending-close" style="margin-left:12px; padding:10px 20px; font-family:'Courier New',monospace; font-size:13px; background:transparent; color:#8a8aa8; border:1px solid #3a3a5a; border-radius:4px; cursor:pointer;">Close</button>
      </div>
      ${secret ? `<div style="margin-top:28px; color:#5a1a1a; font-size:10px; letter-spacing:1px;">This ending was never supposed to be possible.</div>` : ""}
    </div>
  `;
    const reveal = document.getElementById("ending-reveal");
    const close = document.getElementById("ending-close");
    reveal && touchTargetStyle(reveal);
    close && touchTargetStyle(close);
    reveal?.addEventListener("click", () => {
      matchEnding.revealed = true;
      renderEndingScreen();
      playButtonClick();
    });
    close?.addEventListener("click", () => {
      matchEnding = null;
      panel.style.display = "none";
      playButtonClick();
    });
  }
  function showJoinForm() {
    ui.innerHTML = `
    <div style="position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); text-align:center; pointer-events:auto; z-index:20;">
      <h1 style="font-size:28px; margin-bottom:8px; letter-spacing:2px;">The Glass In Between</h1>
      <p style="color:#8a8aa8; margin-bottom:24px; max-width:320px;">The Institute awaits. Create your participant before you enter.</p>
      <button id="join-btn" style="margin-top:12px; padding:10px 24px; font-size:16px; font-family:'Courier New', monospace; background:#f5a623; color:#050508; border:none; border-radius:4px; cursor:pointer;">Create character</button>
    </div>
  `;
    const btn = document.getElementById("join-btn");
    touchTargetStyle(btn);
    const attemptJoin = () => {
      playButtonClick();
      ensureAudio();
      ui.innerHTML = "";
      const maker = initCharacterMaker(ui, (character) => {
        persistence.save({ playerName: character.name });
        persistence.setCharacter(character);
        joinGame(character.name, character);
        startLoop();
        renderChatUI();
      });
      maker.open();
    };
    btn.addEventListener("click", attemptJoin);
  }
  connect();
  var audioSettings = persistence.getSettings();
  setVolume(audioSettings.volume);
  setMuted(audioSettings.muted);
  injectViewportMeta();
  setupMobileTouch();
  injectMiniGameStyles();
  eggs = new EasterEggSystem(persistence, audioSystem);
  function exitGame() {
    socket?.disconnect();
    socket = null;
    state = null;
    myPlayerId = null;
    ui.innerHTML = "";
    removeExitButton();
    bootToJoin();
  }
  function bootToJoin() {
    showContentWarning(ui, () => {
      showJoinForm();
      addExitButton(ui, exitGame);
    });
  }
  bootToJoin();
  function injectMiniGameStyles() {
    if (document.getElementById("tgib-minigame-styles")) return;
    const style = document.createElement("style");
    style.id = "tgib-minigame-styles";
    style.textContent = miniGameStyles();
    document.head.appendChild(style);
  }
})();
