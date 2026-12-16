const assert = require("node:assert/strict");
const test = require("node:test");

const host = process.env.FIRESTORE_EMULATOR_HOST;
const project = "demo-basic-chatroom";
const root = `projects/${project}/databases/(default)/documents`;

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

function value(input) {
  if (input === null) return { nullValue: null };
  if (typeof input === "boolean") return { booleanValue: input };
  if (Array.isArray(input)) return { arrayValue: { values: input.map(value) } };
  if (typeof input === "object") {
    return { mapValue: { fields: Object.fromEntries(Object.entries(input).map(([key, item]) => [key, value(item)])) } };
  }
  return { stringValue: input };
}

function update(path, data, { mask = false, create = false, timestamp = false } = {}) {
  const write = {
    update: {
      name: `${root}/${path}`,
      fields: Object.fromEntries(Object.entries(data).map(([key, item]) => [key, value(item)]))
    }
  };
  if (mask) write.updateMask = { fieldPaths: Object.keys(data) };
  if (create) write.currentDocument = { exists: false };
  if (timestamp) write.updateTransforms = [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }];
  return write;
}

async function commit(auth, writes) {
  const response = await fetch(`http://${host}/v1/${root}:commit`, {
    method: "POST",
    headers: { authorization: `Bearer ${auth}`, "content-type": "application/json" },
    body: JSON.stringify({ writes })
  });
  return { status: response.status, body: await response.text() };
}

test.before(async () => {
  if (!host) return;
  const paths = [
    "conversations/managed",
    "conversations/legacy",
    "conversations/room/messages/image-notify",
    "conversations/room/messages/image",
    "conversations/room/messages/text",
    "conversations/room",
    "conversations/private",
    "users/alice/notificationSettings/room",
    "users/bob/notifications/image-notify",
    "userDirectory/directory-user",
    "users/directory-user",
    "usernames/directory_user",
    "usernames/directory_new",
    "users/alice",
    "users/bob",
    "usernames/alice",
    "usernames/new_alice",
    "usernames/bob"
  ];
  const result = await commit("owner", paths.map((path) => ({ delete: `${root}/${path}` })));
  assert.equal(result.status, 200, result.body);
});

test("room roles, membership and rejoin requests are enforced", { skip: !host }, async () => {
  const alice = token("owner1");
  const bob = token("admin1");
  const carol = token("member1");
  const dave = token("guest1");
  const room = "conversations/managed";
  let result = await commit(alice, [
    update(room, {
      type: "room", visibility: "public", name: "Managed", description: "Welcome",
      createdBy: "owner1", members: ["owner1", "admin1", "member1"],
      owners: ["owner1"], admins: [], adminPermissions: {}, removedMembers: [], joinRequests: []
    }, { create: true, timestamp: true })
  ]);
  assert.equal(result.status, 200, result.body);

  const read = async (auth, path) => fetch(`http://${host}/v1/${root}/${path}`, {
    headers: { authorization: `Bearer ${auth}` }
  });
  assert.equal((await read(dave, room)).status, 200);
  assert.equal((await read(dave, `${room}/messages/none`)).status, 403);
  result = await commit(dave, [
    update(room, { members: ["owner1", "admin1", "member1", "guest1"] }, { mask: true })
  ]);
  assert.equal(result.status, 200, result.body);

  result = await commit(alice, [update(room, { admins: ["admin1"] }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(bob, [update(room, { name: "Unauthorized" }, { mask: true })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(bob, [update(room, { owners: ["owner1", "admin1"] }, { mask: true })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(bob, [
    update(room, { adminPermissions: { rename: true } }, { mask: true })
  ]);
  assert.equal(result.status, 403, result.body);

  result = await commit(alice, [update(room, {
    adminPermissions: { rename: true, editDescription: false, addMembers: true, removeMembers: true, manageAdmins: false }
  }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(bob, [update(room, { name: "Renamed" }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(bob, [update(room, { description: "Unauthorized" }, { mask: true })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(bob, [update(room, { admins: ["admin1", "member1"] }, { mask: true })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(bob, [update(room, {
    members: ["admin1", "member1", "guest1"], removedMembers: ["owner1"]
  }, { mask: true })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(bob, [update(room, {
    members: ["owner1", "admin1", "member1"], removedMembers: ["guest1"]
  }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(dave, [
    update(room, { members: ["owner1", "admin1", "member1", "guest1"] }, { mask: true })
  ]);
  assert.equal(result.status, 403, result.body);
  result = await commit(bob, [
    update(room, { members: ["owner1", "admin1", "member1", "guest1"], removedMembers: [] }, { mask: true })
  ]);
  assert.equal(result.status, 403, result.body);
  result = await commit(carol, [update(room, { joinRequests: ["guest1"] }, { mask: true })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(dave, [update(room, { joinRequests: ["guest1"] }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(dave, [update(room, {
    members: ["owner1", "admin1", "member1", "guest1"], removedMembers: [], joinRequests: []
  }, { mask: true })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(bob, [update(room, { joinRequests: [] }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(dave, [update(room, { joinRequests: ["guest1"] }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(bob, [update(room, {
    members: ["owner1", "admin1", "member1", "guest1"], removedMembers: [], joinRequests: []
  }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(alice, [update(room, {
    adminPermissions: { rename: true, editDescription: false, addMembers: true, removeMembers: true, manageAdmins: true }
  }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(bob, [update(room, { admins: ["admin1", "member1"] }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(bob, [update(room, {
    members: ["owner1", "admin1", "guest1"], removedMembers: ["member1"]
  }, { mask: true })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(bob, [update(room, { admins: ["admin1"] }, { mask: true })]);
  assert.equal(result.status, 200, result.body);

  result = await commit(carol, [
    update(room, { members: ["owner1", "admin1", "guest1"] }, { mask: true })
  ]);
  assert.equal(result.status, 200, result.body);
  result = await commit(carol, [
    update(room, { members: ["owner1", "admin1", "guest1", "member1"] }, { mask: true })
  ]);
  assert.equal(result.status, 200, result.body);
  result = await commit(alice, [update(room, {
    members: ["admin1", "guest1", "member1"], owners: []
  }, { mask: true })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(alice, [update(room, {
    owners: ["owner1", "admin1"], admins: []
  }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(alice, [update(room, {
    members: ["admin1", "guest1", "member1"], owners: ["admin1"]
  }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(bob, [update(room, { admins: ["guest1"] }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(dave, [update(room, {
    members: ["admin1", "member1"], admins: []
  }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
});

test("existing rooms treat their creator as owner without migration", { skip: !host }, async () => {
  const room = "conversations/legacy";
  let result = await commit("owner", [
    update(room, {
      type: "room", visibility: "private", name: "Old room", createdBy: "owner1", members: ["owner1", "member1"]
    }, { timestamp: true })
  ]);
  assert.equal(result.status, 200, result.body);
  result = await commit(token("owner1"), [
    update(room, { name: "Updated", description: "Legacy room" }, { mask: true })
  ]);
  assert.equal(result.status, 200, result.body);
  result = await commit(token("member1"), [update(room, { admins: ["member1"] }, { mask: true })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(token("owner1"), [
    update(room, { owners: ["owner1", "member1"] }, { mask: true })
  ]);
  assert.equal(result.status, 200, result.body);
  result = await commit(token("owner1"), [
    update(room, { members: ["member1"], owners: ["member1"] }, { mask: true })
  ]);
  assert.equal(result.status, 200, result.body);
});
test("Firestore rules protect username changes and permit valid image messages", { skip: !host }, async () => {
  let result = await commit("owner", [
    update("users/bob", { username: "bob" }, { timestamp: true }),
    update("usernames/bob", { uid: "bob" }),
    update("conversations/room", {
      type: "room", visibility: "public", name: "Room", createdBy: "bob", members: ["bob", "alice"]
    }, { timestamp: true }),
    update("conversations/private", {
      type: "room", visibility: "private", name: "Private", createdBy: "bob", members: ["bob"]
    }, { timestamp: true })
  ]);
  assert.equal(result.status, 200, result.body);

  const alice = token("alice");
  const message = { senderId: "alice", text: "[Image]", replyTo: null };
  result = await commit(alice, [
    update("users/alice", { username: "alice" }, { create: true, timestamp: true }),
    update("usernames/alice", { uid: "alice" }, { create: true })
  ]);
  assert.equal(result.status, 200, result.body);

  result = await commit(alice, [
    update("users/alice", { username: "new_alice" }, { mask: true })
  ]);
  assert.equal(result.status, 403, result.body);
  result = await commit(alice, [{ delete: `${root}/usernames/alice` }]);
  assert.equal(result.status, 403, result.body);
  result = await commit(alice, [
    update("users/bob", { displayName: "Impersonator" }, { mask: true })
  ]);
  assert.equal(result.status, 403, result.body);
  result = await commit(alice, [
    update("users/alice", { customStatus: "Making a chatroom" }, { mask: true })
  ]);
  assert.equal(result.status, 200, result.body);
  for (const visible of [false, true]) {
    result = await commit(alice, [
      update("users/alice", { showStatusOnName: visible }, { mask: true })
    ]);
    assert.equal(result.status, 200, result.body);
  }
  result = await commit(alice, [
    update("users/alice", { showStatusOnName: "false" }, { mask: true })
  ]);
  assert.equal(result.status, 403, result.body);
  result = await commit(alice, [
    update("users/alice", { customStatus: "x".repeat(101) }, { mask: true })
  ]);
  assert.equal(result.status, 403, result.body);
  result = await commit(token("bob"), [
    update("users/alice", { customStatus: "Impersonator" }, { mask: true })
  ]);
  assert.equal(result.status, 403, result.body);
  result = await commit(alice, [
    update("users/alice/notificationSettings/room", { muted: true })
  ]);
  assert.equal(result.status, 200, result.body);
  const settingUrl = `http://${host}/v1/${root}/users/alice/notificationSettings/room`;
  assert.equal((await fetch(settingUrl, { headers: { authorization: `Bearer ${token("bob")}` } })).status, 403);
  result = await commit(token("bob"), [
    update("users/alice/notificationSettings/room", { muted: false })
  ]);
  assert.equal(result.status, 403, result.body);
  result = await commit(alice, [
    update("users/alice/notificationSettings/room", { muted: "yes" })
  ]);
  assert.equal(result.status, 403, result.body);
  result = await commit(alice, [
    update("users/alice/notificationSettings/room", { pingAlerts: true }, { mask: true })
  ]);
  assert.equal(result.status, 200, result.body);
  result = await commit(alice, [
    update("users/alice/notificationSettings/room", { pingAlerts: "yes" }, { mask: true })
  ]);
  assert.equal(result.status, 403, result.body);
  result = await commit(token("bob"), [
    update("users/alice/notificationSettings/room", { pingAlerts: false }, { mask: true })
  ]);
  assert.equal(result.status, 403, result.body);
  result = await commit(alice, [{ delete: `${root}/users/alice/notificationSettings/room` }]);
  assert.equal(result.status, 200, result.body);
  result = await commit(alice, [update("usernames/bob", { uid: "alice" })]);
  assert.equal(result.status, 403, result.body);

  result = await commit(alice, [
    update("usernames/new_alice", { uid: "alice" }, { create: true }),
    update("users/alice", {
      username: "new_alice", displayName: "Alice", photoUrl: "https://example.com/avatar.png", darkMode: true
    }, { mask: true }),
    { delete: `${root}/usernames/alice` }
  ]);
  assert.equal(result.status, 200, result.body);
  result = await commit(alice, [
    update("conversations/room/messages/image-notify", {
      ...message, imageUrl: "https://example.com/image.png"
    }, { timestamp: true }),
    update("users/bob/notifications/image-notify", {
      conversationId: "room", messageId: "image-notify", senderId: "alice",
      senderName: "new_alice", text: "[Image]", read: false
    }, { timestamp: true })
  ]);
  assert.equal(result.status, 200, result.body);
  result = await commit(alice, [
    update("usernames/bob", { uid: "alice" }, { create: true }),
    update("users/alice", { username: "bob" }, { mask: true }),
    { delete: `${root}/usernames/new_alice` }
  ]);
  assert.notEqual(result.status, 200, result.body);
  result = await commit(alice, [
    update("users/alice", { photoUrl: "javascript:alert(1)" }, { mask: true })
  ]);
  assert.equal(result.status, 403, result.body);
  result = await commit(alice, [update("users/alice", { bio: "Hello" }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(alice, [update("users/alice", { colorTheme: "gold" }, { mask: true })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(alice, [update("users/alice", { colorTheme: "invalid" }, { mask: true })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(alice, [update("users/alice", { bio: "a".repeat(301) }, { mask: true })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(token("bob"), [update("users/alice", { bio: "Changed" }, { mask: true })]);
  assert.equal(result.status, 403, result.body);

  result = await commit(alice, [
    update("conversations/room/messages/image", {
      ...message, imageUrl: "https://example.com/image.png"
    }, { timestamp: true })
  ]);
  assert.equal(result.status, 200, result.body);
  result = await commit(alice, [
    update("conversations/room/messages/text", {
      ...message, text: "A normal message"
    }, { timestamp: true })
  ]);
  assert.equal(result.status, 200, result.body);
  result = await commit(token("bob"), [{ delete: `${root}/conversations/room/messages/text` }]);
  assert.equal(result.status, 403, result.body);
  result = await commit(alice, [{ delete: `${root}/conversations/room/messages/text` }]);
  assert.equal(result.status, 200, result.body);
  result = await commit(alice, [
    update("conversations/room/messages/bad", {
      ...message, imageUrl: "data:text/html,bad"
    }, { timestamp: true })
  ]);
  assert.equal(result.status, 403, result.body);
  result = await commit(alice, [
    update("conversations/private/messages/image", {
      ...message, imageUrl: "https://example.com/image.png"
    }, { timestamp: true })
  ]);
  assert.equal(result.status, 403, result.body);
});

test("the opt-in directory protects names and stays synchronized with usernames", { skip: !host }, async () => {
  const uid = "directory-user";
  const auth = token(uid);
  const path = `userDirectory/${uid}`;
  const directory = {
    username: "directory_user", firstName: "Élodie", lastName: "Smith",
    firstNameLower: "élodie", lastNameLower: "smith"
  };
  let result = await commit("owner", [
    update(`users/${uid}`, { username: "directory_user" }, { timestamp: true }),
    update("usernames/directory_user", { uid })
  ]);
  assert.equal(result.status, 200, result.body);
  result = await commit(auth, [update(path, { ...directory, firstName: "   ", firstNameLower: "   " })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(auth, [update(path, { ...directory, firstNameLower: true })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(auth, [update(path, { ...directory, username: "bob" })]);
  assert.equal(result.status, 403, result.body);
  result = await commit(token("bob"), [update(path, directory)]);
  assert.equal(result.status, 403, result.body);
  result = await commit(auth, [update(path, directory)]);
  assert.equal(result.status, 200, result.body);

  const url = `http://${host}/v1/${root}`;
  const get = (suffix, bearer) => fetch(`${url}/${suffix}`, {
    headers: bearer ? { authorization: `Bearer ${bearer}` } : {}
  });
  assert.equal((await get(path, token("bob"))).status, 200);
  assert.equal((await get(path)).status, 403);
  assert.equal((await get("users", token("bob"))).status, 403);
  assert.equal((await get("usernames", token("bob"))).status, 403);
  assert.equal((await get("usernames/directory_user", token("bob"))).status, 200);
  result = await commit(token("bob"), [{ delete: `${root}/${path}` }]);
  assert.equal(result.status, 403, result.body);

  const rename = [
    update("usernames/directory_new", { uid }, { create: true }),
    update(`users/${uid}`, { username: "directory_new" }, { mask: true }),
    { delete: `${root}/usernames/directory_user` }
  ];
  result = await commit(auth, rename);
  assert.equal(result.status, 403, result.body);
  result = await commit(auth, [...rename, update(path, { ...directory, username: "directory_new" })]);
  assert.equal(result.status, 200, result.body);
  result = await commit(auth, [{ delete: `${root}/${path}` }]);
  assert.equal(result.status, 200, result.body);
  assert.equal((await get(path, token("bob"))).status, 404);
});
