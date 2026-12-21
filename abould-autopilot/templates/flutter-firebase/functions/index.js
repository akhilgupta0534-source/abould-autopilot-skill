export function healthHandler(_req, res) {
  res.json({ ok: true, env: "E0", backend: "firebase-functions" });
}
