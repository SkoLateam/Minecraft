// Gems Arcade server. Jalankan: node server.js  lalu buka http://localhost:3000
// Tanpa dependency. Taruh index.html di folder yang sama.
const dgram = require("dgram"), http = require("http"), fs = require("fs"), os = require("os"), path = require("path");
const PORT = 3000;
const MAGIC = Buffer.from("00ffff00fefefefefdfdfdfd12345678", "hex");

function ping() {
  const b = Buffer.alloc(33);
  b[0] = 0x01; b.writeBigInt64BE(BigInt(Date.now()), 1); MAGIC.copy(b, 9); b.writeBigInt64BE(0x47454d53n, 25);
  return b;
}

function targets() {
  const set = new Set(["255.255.255.255"]);
  try {
    for (const list of Object.values(os.networkInterfaces()))
      for (const i of list || []) {
        if (i.family !== "IPv4" || i.internal) continue;
        const a = i.address.split(".").map(Number), m = i.netmask.split(".").map(Number);
        set.add(a.map((x, k) => (x | (~m[k] & 255))).join("."));
      }
  } catch (e) { /* Termux/Android kadang menolak baca interface */ }
  // Cadangan: subnet umum (hotspot Android = 192.168.43.x)
  ["192.168.43.255", "192.168.1.255", "192.168.0.255", "192.168.100.255", "10.0.0.255"].forEach(x => set.add(x));
  return [...set];
}

function parse(msg, rinfo) {
  if (msg.length < 35 || msg[0] !== 0x1c) return null;
  const len = msg.readUInt16BE(33);
  if (35 + len > msg.length) return null;
  const f = msg.toString("utf8", 35, 35 + len).split(";");
  if (f.length < 9 || f[0] !== "MCPE") return null;
  return { host: f[1], version: f[3], players: f[4], max: f[5], world: f[7], mode: f[8],
           ip: rinfo.address, port: f[10] || String(rinfo.port) };
}

function scan(ms = 3500) {
  return new Promise(resolve => {
    const found = new Map(), s = dgram.createSocket("udp4"), p = ping(), tg = targets();
    const send = () => tg.forEach(t => s.send(p, 19132, t, () => {}));
    s.on("error", () => {});
    s.on("message", (m, r) => { const o = parse(m, r); if (o) found.set(o.ip + ":" + o.port, o); });
    s.bind(0, () => { s.setBroadcast(true); send(); const iv = setInterval(send, 1000);
      setTimeout(() => { clearInterval(iv); s.close(); resolve([...found.values()]); }, ms); });
  });
}

http.createServer(async (req, res) => {
  if (req.url.startsWith("/api/scan")) {
    const data = await scan();
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify(data));
  }
  fs.readFile(path.join(__dirname, "index.html"), (e, d) => {
    if (e) { res.writeHead(404); return res.end("index.html belum ada di folder ini"); }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(d);
  });
}).listen(PORT, "127.0.0.1", () => console.log("Gems Arcade jalan di http://localhost:" + PORT));
