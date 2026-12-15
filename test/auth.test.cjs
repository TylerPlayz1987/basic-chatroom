const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function createApp(initialProfile, overrides = {}) {
  const elements = new Map();
  const documents = new Map();
  const calls = [];
  if (initialProfile) documents.set("users/user-1", initialProfile);

  function element(selector) {
    if (!elements.has(selector)) {
      elements.set(selector, {
        value: "",
        hidden: false,
        textContent: "",
        reset() {},
        close() { this.open = false; },
        showModal() { this.open = true; },
        children: [],
        handlers: {},
        addEventListener(type, handler) { this.handlers[type] = handler; },
        querySelector: element,
        setAttribute() {},
        replaceChildren(...children) { this.children = children; },
        append(...children) { this.children.push(...children); },
        classList: { toggle() {} },
        focus() {}
      });
    }
    return elements.get(selector);
  }

  const user = { uid: "user-1" };
  const firebase = {
    initializeApp: () => ({}),
    getAuth: () => ({}),
    getFirestore: () => ({}),
    onAuthStateChanged: () => {},
    signInWithEmailAndPassword: async (auth, email, password) => {
      calls.push(["signin", email, password]);
      return { user };
    },
    createUserWithEmailAndPassword: async (auth, email, password) => {
      calls.push(["create", email, password]);
      return { user };
    },
    doc: (db, ...segments) => segments.join("/"),
    getDoc: async (ref) => ({
      exists: () => documents.has(ref),
      data: () => documents.get(ref)
    }),
    runTransaction: async (db, callback) => callback({
      get: async (ref) => ({ exists: () => documents.has(ref) }),
      set: (ref, data) => documents.set(ref, data)
    }),
    serverTimestamp: () => "timestamp",
    getDocs: async () => ({ docs: [], forEach() {} }),
    collection: (db, ...segments) => ({ kind: "collection", path: segments.join("/") }),
    query: (base, ...constraints) => ({ kind: "query", base, constraints }),
    limit: () => ({}),
    orderBy: () => ({}),
    where: () => ({}),
    onSnapshot: (target, next, error) => {
      overrides.listeners?.push({ target, next, error });
      return () => {};
    },
    ...overrides
  };
  const source = readFileSync(path.join(__dirname, "..", "app.js"), "utf8")
    .replace(/import\s*(\{[\s\S]*?\})\s*from\s*"[^"]+";/g, "const $1 = firebase;");
  const context = vm.createContext({
    firebase,
    URL,
    URLSearchParams,
    window: { location: { hostname: "localhost", search: "" } },
    document: {
      querySelector: element,
      querySelectorAll: () => [],
      addEventListener() {},
      documentElement: { dataset: {} },
      createElement: () => ({
        children: [],
        classList: { toggle() {} },
        addEventListener() {},
        append(...children) { this.children.push(...children); }
      }),
      createTextNode: (text) => ({ textContent: text })
    },
    console: { error() {} }
  });
  vm.runInContext(source, context);
  return { element, documents, calls, firebase, run: (code) => vm.runInContext(code, context) };
}

for (const action of ["signin", "create"]) {
  test(`${action} initializes a chat session`, async () => {
    const app = createApp(action === "signin" ? { username: "member" } : null);
    app.element("#email").value = "member@example.com";
    app.element("#passcode").value = "long-passcode";
    app.element("#username").value = "member";
    await app.element("#auth-form").handlers.submit({
      preventDefault() {},
      submitter: { value: action }
    });

    assert.deepEqual(app.calls, [[action, "member@example.com", "long-passcode"]]);
    assert.equal(app.element("#auth-panel").hidden, true);
    assert.equal(app.element("#chat-app").hidden, false);
    assert.equal(app.element("#current-user").textContent, "@member");
    assert.equal(app.element("#status").textContent, "Connected");
    if (action === "create") {
      assert.equal(app.documents.get("usernames/member").uid, "user-1");
      assert.equal(app.documents.get("users/user-1").username, "member");
    }
  });
}

test("short passcodes are accepted for sign-in but not account creation", async () => {
  const app = createApp({ username: "member" });
  app.element("#email").value = "member@example.com";
  app.element("#username").value = "member";
  app.element("#passcode").value = "123456";
  await app.element("#auth-form").handlers.submit({ preventDefault() {}, submitter: { value: "create" } });
  assert.equal(app.calls.length, 0);
  assert.match(app.element("#auth-status").textContent, /at least 10/);
  await app.element("#auth-form").handlers.submit({ preventDefault() {}, submitter: { value: "signin" } });
  assert.equal(app.calls[0][2], "123456");
  const html = readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const input = html.match(/<input id="passcode"[^>]*>/)[0];
  assert.doesNotMatch(input, /minlength|maxlength/);
});

test("stale activation cannot restore state or sign out a replacement session", async () => {
  let rejectOld;
  let signOuts = 0;
  const app = createApp(null, {
    getDoc: (ref) => ref === "users/old"
      ? new Promise((resolve, reject) => { rejectOld = reject; })
      : Promise.resolve({ exists: () => true, data: () => ({ username: "newuser" }) }),
    signOut: async () => { signOuts++; }
  });
  const oldActivation = app.run('activateUser({ uid: "old" })');
  await app.run('activateUser({ uid: "new" })');
  rejectOld(new Error("old read failed"));
  await oldActivation;
  assert.equal(app.element("#current-user").textContent, "@newuser");
  assert.equal(app.run("activeUid"), "new");
  assert.equal(signOuts, 0);
});

test("sign-out invalidates a pending profile load and clears sensitive view state", async () => {
  let resolveProfiles;
  const app = createApp({ username: "member" }, {
    getDoc: () => new Promise((resolve) => { resolveProfiles = resolve; })
  });
  const activation = app.run('activateUser({ uid: "user-1" })');
  await new Promise(setImmediate);
  app.element("#passcode").value = "secret";
  app.element("#message").value = "draft";
  app.element("#reply-preview-text").textContent = "private quote";
  app.element("#conversation-title").textContent = "private room";
  app.run("resetSessionView()");
  resolveProfiles({ exists() { throw new Error("stale result used"); } });
  await activation;
  assert.equal(app.element("#passcode").value, "");
  assert.equal(app.element("#message").value, "");
  assert.equal(app.element("#reply-preview-text").textContent, "");
  assert.equal(app.element("#conversation-title").textContent, "");
  assert.equal(app.element("#conversation-view").hidden, true);
  assert.equal(app.element("#empty-state").hidden, false);
  assert.equal(app.element("#chat-app").hidden, true);
});

test("conversation snapshots refresh active membership and load missing profiles", async () => {
  const listeners = [];
  const app = createApp({ username: "member" }, {
    listeners,
    getDoc: async (ref) => ({
      exists: () => true,
      data: () => ({ username: ref === "users/new" ? "newuser" : "member" })
    }),
    onSnapshot: (target, next, error) => {
      listeners.push({ target, next, error });
      return () => {};
    }
  });
  await app.run('activateUser({ uid: "user-1" })');
  app.run('activeConversation = { id: "room", type: "room", name: "Room", members: ["user-1"] }');
  const conversations = listeners.find(({ target }) =>
    target.kind === "query" && target.base.path === "conversations");
  conversations.next({ docs: [{
    id: "room",
    data: () => ({ type: "room", name: "Room", members: ["user-1", "new"] })
  }] });
  await new Promise(setImmediate);
  assert.equal(app.run('activeConversation.members.includes("new")'), true);
  assert.equal(app.run('profileName("new")'), "newuser");
});

test("public room messages remain viewable if joining fails", async () => {
  let snapshots = 0;
  let messageSubscription = false;
  const app = createApp({ username: "member" }, {
    updateDoc: async () => { throw new Error("room full"); },
    arrayUnion: (uid) => uid,
    onSnapshot: (target) => {
      snapshots++;
      if (target.kind === "query" && target.base.path === "conversations/full/messages") {
        messageSubscription = true;
      }
      return () => {};
    }
  });
  await app.run('activateUser({ uid: "user-1" })');
  await app.run('openConversation({ id: "full", type: "room", visibility: "public", name: "Full", members: ["other"] })');
  assert.equal(app.run("activeConversation.id"), "full");
  assert.equal(app.element("#conversation-view").hidden, false);
  assert.ok(snapshots > 0);
  assert.equal(messageSubscription, true);
});

test("message snapshots load uncached sender profiles", async () => {
  const listeners = [];
  const app = createApp({ username: "member" }, {
    listeners,
    getDoc: async (ref) => ({
      exists: () => true,
      data: () => ({ username: ref === "users/sender" ? "sendername" : "member" })
    }),
    onSnapshot: (target, options, next, error) => {
      if (typeof options === "function") {
        error = next;
        next = options;
      }
      listeners.push({ target, next, error });
      return () => {};
    }
  });
  await app.run('activateUser({ uid: "user-1" })');
  await app.run('openConversation({ id: "room", type: "room", visibility: "private", name: "Room", members: ["user-1"] })');
  const messages = listeners.find(({ target }) =>
    target.kind === "query" && target.base.path === "conversations/room/messages");
  messages.next({ metadata: { fromCache: false }, docs: [{ id: "message", data: () => ({ senderId: "sender", text: "hello" }) }] });
  await new Promise(setImmediate);
  assert.equal(app.run('profileName("sender")'), "sendername");
  assert.equal(app.element("#messages").children[0].children[0].children[0].textContent, "@sendername");
});

test("direct message creation uses one canonical transaction for either order", async () => {
  const stored = new Map();
  const app = createApp({ username: "member" }, {
    doc: (db, ...segments) => segments[0] === "conversations"
      ? { id: segments[1] }
      : segments.join("/"),
    getDoc: async (ref) => {
      const data = ref === "usernames/alice" ? { uid: "alice-id" }
        : ref === "users/alice-id" ? { username: "alice" }
          : { username: "member" };
      return { id: ref === "users/alice-id" ? "alice-id" : "user-1", exists: () => true, data: () => data };
    },
    runTransaction: async (db, callback) => callback({
      get: async (ref) => ({ exists: () => stored.has(ref.id), data: () => stored.get(ref.id) }),
      set: (ref, data) => stored.set(ref.id, data)
    })
  });
  await app.run('activateUser({ uid: "user-1" })');
  for (let i = 0; i < 2; i++) {
    app.element("#dm-username").value = "alice";
    await app.element("#dm-form").handlers.submit({ preventDefault() {} });
  }
  assert.equal(stored.size, 1);
  assert.deepEqual(Array.from(stored.get("dm:alice:member").members), ["alice-id", "user-1"]);
  assert.equal(app.run("activeConversation.id"), "dm:alice:member");

  const other = createApp(null, {
    doc: app.firebase.doc,
    getDoc: async (ref) => {
      const data = ref === "usernames/member" ? { uid: "user-1" }
        : ref === "users/user-1" ? { username: "member" }
          : { username: "alice" };
      return { id: ref === "users/user-1" ? "user-1" : "alice-id", exists: () => true, data: () => data };
    },
    runTransaction: app.firebase.runTransaction
  });
  await other.run('activateUser({ uid: "alice-id" })');
  other.element("#dm-username").value = "member";
  await other.element("#dm-form").handlers.submit({ preventDefault() {} });
  assert.equal(stored.size, 1);
  assert.equal(other.run("activeConversation.id"), "dm:alice:member");
});

test("starting a DM finds existing legacy conversations before creating one", async () => {
  let transactions = 0;
  const app = createApp({ username: "member" }, {
    getDoc: async (ref) => {
      const data = ref === "usernames/alice" ? { uid: "alice-id" }
        : ref === "users/alice-id" ? { username: "alice" }
          : { username: "member" };
      return { id: ref === "users/alice-id" ? "alice-id" : "user-1", exists: () => true, data: () => data };
    },
    getDocs: async () => ({
      forEach() {},
      docs: [{ id: "legacy", data: () => ({ type: "dm", members: ["user-1", "alice-id"] }) }]
    }),
    runTransaction: async () => { transactions++; }
  });
  await app.run('activateUser({ uid: "user-1" })');
  app.element("#dm-username").value = "alice";
  await app.element("#dm-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.run("activeConversation.id"), "legacy");
  assert.equal(transactions, 0);
});
