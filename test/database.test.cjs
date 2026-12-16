const assert = require("node:assert/strict");
const test = require("node:test");

const host = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
const project = "demo-basic-chatroom";
const ownerUid = "dZ8Y99tusqeQHyMim1MM8xLww7z2";

function token(uid) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return `${encode({ alg: "none", typ: "JWT" })}.${encode({
    iss: `https://securetoken.google.com/${project}`,
    aud: project,
    sub: uid,
    user_id: uid,
    iat: now,
    exp: now + 3600,
    firebase: { sign_in_provider: "password" }
  })}.`;
}

async function request(path, { uid, method = "GET", data } = {}) {
  const url = new URL(`http://${host}/${path}.json`);
  url.searchParams.set("ns", `${project}-default-rtdb`);
  if (uid) url.searchParams.set("auth", token(uid));
  const response = await fetch(url, {
    method,
    headers: {
      ...(data !== undefined ? { "content-type": "application/json" } : {})
    },
    ...(data !== undefined ? { body: JSON.stringify(data) } : {})
  });
  return { status: response.status, data: await response.json() };
}

test("quota warning is public to read but only the owner can set a boolean", { skip: !host }, async () => {
  assert.equal((await request("quotaWarning", { method: "PUT", data: true })).status, 401);
  assert.equal((await request("quotaWarning", { uid: "other", method: "PUT", data: true })).status, 401);
  assert.equal((await request("quotaWarning", { uid: ownerUid, method: "PUT", data: "true" })).status, 401);
  assert.equal((await request("quotaWarning", { uid: ownerUid, method: "PUT", data: null })).status, 401);
  assert.equal((await request("other", { uid: ownerUid, method: "PUT", data: true })).status, 401);
  assert.equal((await request("", { uid: ownerUid })).status, 401);
  assert.equal((await request("quotaWarning", { uid: ownerUid, method: "PUT", data: true })).status, 200);
  assert.equal((await request("quotaWarning")).data, true);
  assert.equal((await request("quotaWarning", { uid: ownerUid, method: "PUT", data: false })).status, 200);
  assert.equal((await request("quotaWarning")).data, false);
});
