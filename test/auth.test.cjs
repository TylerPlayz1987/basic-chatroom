const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function createApp(initialProfile) {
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
        handlers: {},
        addEventListener(type, handler) { this.handlers[type] = handler; },
        querySelector: element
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
    getDocs: async () => ({ forEach() {} }),
    collection: () => ({}),
    query: () => ({}),
    limit: () => ({}),
    orderBy: () => ({}),
    where: () => ({}),
    onSnapshot: () => () => {}
  };
  const source = readFileSync(path.join(__dirname, "..", "app.js"), "utf8")
    .replace(/import\s*(\{[\s\S]*?\})\s*from\s*"[^"]+";/g, "const $1 = firebase;");
  vm.runInNewContext(source, {
    firebase,
    document: { querySelector: element, querySelectorAll: () => [] },
    console
  });
  return { element, documents, calls };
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
