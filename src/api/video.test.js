import test from "node:test";
import assert from "node:assert/strict";
import handler from "./video.js";

function invoke(req) {
  const res = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
  handler(req, res);
  return res;
}

test("GET exposes the local MP4 video engine", () => {
  const res = invoke({ method: "GET" });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.export.container, "mp4");
  assert.equal(res.body.export.aspect_ratio, "9:16");
  assert.equal(res.body.server_render, false);
});

test("POST builds a vertical storyboard without uploading audio", () => {
  const res = invoke({
    method: "POST",
    body: { action: "storyboard", title: "Solo mira la luna", artist: "Proyecto Zoe", mood: "cinematic", duration: 30, lyrics: "Solo mira la luna\nQuédate conmigo" }
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.plan.title, "Solo mira la luna");
  assert.equal(res.body.plan.scenes.length, 4);
  assert.equal(res.body.render.output, "MP4 H.264/AAC");
  assert.equal(res.body.render.local_only, true);
});

test("POST rejects unsupported durations", () => {
  const res = invoke({ method: "POST", body: { action: "storyboard", title: "Test", duration: 90, mood: "cinematic" } });
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.ok, false);
});
