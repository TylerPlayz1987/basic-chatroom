const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

class Element {
  constructor(tag = "div") {
    this.tag = tag;
    this.children = [];
    this.handlers = {};
    this.dataset = {};
    const classes = new Set();
    this.classList = {
      toggle(name, enabled) {
        if (enabled) classes.add(name);
        else classes.delete(name);
      },
      contains: (name) => classes.has(name)
    };
    this.value = "";
    this.hidden = false;
  }
  set textContent(value) { this.children = [{ textContent: value }]; }
  get textContent() { return this.children.map((child) => child.textContent).join(""); }
  get firstChild() { return this.children[0]; }
  append(...children) { this.children.push(...children); }
  contains(element) {
    return this === element || this.children.some((child) => child.contains?.(element));
  }
  replaceChildren(...children) {
    this.children = children;
    if (this.tag === "#messages") this.scrollTop = 0;
  }
  addEventListener(name, callback) { this.handlers[name] = callback; }
  setAttribute(name, value) { this[name] = value; }
  showModal() { this.open = true; }
  close() { this.open = false; this.handlers.close?.(); }
  reset() {}
  focus() { this.focused = true; }
  setRangeText(text, start, end) {
    this.value = this.value.slice(0, start) + text + this.value.slice(end);
  }
  setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; }
  querySelector(selector) { return getElement(`${this.tag} ${selector}`); }
}

let elements;
function getElement(selector) {
  if (!elements.has(selector)) elements.set(selector, new Element(selector));
  return elements.get(selector);
}

function createApp(location = { hostname: "localhost", search: "" }) {
  elements = new Map();
  const docs = new Map([
    ["users/alice", { username: "alice", createdAt: "timestamp" }],
    ["usernames/alice", { uid: "alice" }],
    ["users/bob", { username: "bob", createdAt: "timestamp" }],
    ["usernames/bob", { uid: "bob" }]
  ]);
  const user = { uid: "alice", email: "alice@example.com" };
  const auth = { currentUser: null };
  const batches = [];
  const transactionWrites = [];
  const passwordCalls = [];
  const listeners = [];
  const emulatorCalls = [];
  let realtimeListener;
  let realtimeError;
  let realtimeWriteError = null;
  const realtimeWrites = [];
  let unreadFetchError = null;
  let directoryReadError = null;
  let deleteError = null;
  let batchError = null;
  let transactionError = null;
  let reauthenticate = async () => {};
  let nextId = 0;
  const snapshot = (key) => ({
    id: key.split("/").at(-1), exists: () => docs.has(key), data: () => docs.get(key)
  });
  const firebase = {
    initializeApp: (config) => {
      emulatorCalls.push(["project", config.projectId]);
      return {};
    },
    getAuth: () => auth,
    getFirestore: () => ({}),
    getDatabase: () => ({}),
    ref: (database, path) => path,
    onValue: (target, next, error) => {
      realtimeListener = next;
      realtimeError = error;
      next({ val: () => null });
      return () => {};
    },
    set: async (target, value) => {
      if (realtimeWriteError) throw realtimeWriteError;
      realtimeWrites.push([target, value]);
      realtimeListener({ val: () => value });
    },
    connectAuthEmulator: (instance, url) => emulatorCalls.push(["auth", url]),
    connectFirestoreEmulator: (instance, host, port) => emulatorCalls.push(["firestore", host, port]),
    connectDatabaseEmulator: (instance, host, port) => emulatorCalls.push(["database", host, port]),
    onAuthStateChanged: () => {},
    signInWithEmailAndPassword: async () => {
      auth.currentUser = user;
      return { user };
    },
    EmailAuthProvider: { credential: (email, password) => ({ email, password }) },
    reauthenticateWithCredential: async (account, credential) => {
      passwordCalls.push(["reauthenticate", credential.password]);
      if (credential.password !== "old-password") throw new Error("Wrong current passcode");
      await reauthenticate();
    },
    updatePassword: async (account, password) => passwordCalls.push(["update", password]),
    doc: (base, ...parts) => parts.length ? parts.join("/") : `${base.path}/generated-${++nextId}`,
    collection: (base, ...parts) => ({ path: parts.join("/") }),
    getDoc: async (key) => snapshot(key),
    getDocFromServer: async (key) => {
      if (directoryReadError) throw directoryReadError;
      return snapshot(key);
    },
    getDocsFromServer: async (target) => {
      if (unreadFetchError) throw unreadFetchError;
      if (target.base?.path === "userDirectory") {
        const field = target.constraints.find((constraint) => constraint.order)?.order;
        const start = target.constraints.find((constraint) => constraint.start)?.start;
        const end = target.constraints.find((constraint) => constraint.end)?.end;
        const equality = target.constraints.find((constraint) => constraint.operator === "==");
        const results = [...docs.entries()]
          .filter(([key, data]) => key.startsWith("userDirectory/")
            && (!equality || data[equality.field] === equality.value)
            && data[field] >= start && data[field] <= end)
          .slice(0, 10)
          .map(([key]) => snapshot(key));
        return { docs: results };
      }
      if (target.base?.path === "users/alice/notifications") {
        return { docs: [...docs.entries()]
          .filter(([key, data]) => key.startsWith("users/alice/notifications/") && !data.read)
          .map(([key]) => ({ ref: key })) };
      }
      return { forEach() {}, docs: [] };
    },
    getDocs: async () => ({ forEach() {}, docs: [] }),
    query: (base, ...constraints) => ({ base, constraints }),
    limit: () => ({}),
    orderBy: (field) => ({ order: field }),
    startAt: (value) => ({ start: value }),
    endAt: (value) => ({ end: value }),
    where: (field, operator, value) => ({ field, operator, value }),
    onSnapshot: (target, options, next, error) => {
      if (typeof options === "function") {
        error = next;
        next = options;
        options = {};
      }
      const listener = { target, options, next: (value) => next({
        ...value, metadata: value.metadata ?? { fromCache: false }
      }), error };
      listeners.push(listener);
      return () => { listener.closed = true; };
    },
    setDoc: async (key, value, options) => docs.set(key, options?.merge
      ? { ...docs.get(key), ...value } : value),
    deleteDoc: async (key) => {
      if (deleteError) throw deleteError;
      docs.delete(key);
    },
    serverTimestamp: () => "timestamp",
    runTransaction: async (db, callback) => {
      if (transactionError) throw transactionError;
      const writes = [];
      const result = await callback({
        get: async (key) => snapshot(key),
        set: (key, value) => writes.push({ key, apply: () => docs.set(key, value) }),
        update: (key, value) => writes.push({ key, apply: () => docs.set(key, { ...docs.get(key), ...value }) }),
        delete: (key) => writes.push({ key, apply: () => docs.delete(key) })
      });
      writes.forEach((write) => write.apply());
      transactionWrites.push(writes.map((write) => write.key));
      return result;
    },
    writeBatch: () => {
      const writes = [];
      return {
        set: (key, value) => writes.push({ key, value }),
        update: (key, value) => writes.push({ key, value }),
        commit: async () => {
          if (batchError) throw batchError;
          writes.forEach(({ key, value }) => {
            if (docs.has(key)) docs.set(key, { ...docs.get(key), ...value });
          });
          batches.push(writes);
        }
      };
    }
  };
  const formatButtons = ["**", "*", "__", "~~", "||"].map((format) => {
    const button = new Element("button");
    button.dataset.format = format;
    return button;
  });
  const document = {
    handlers: {},
    querySelector: getElement,
    querySelectorAll: (selector) => selector === "[data-format]" ? formatButtons : [],
    createElement: (tag) => new Element(tag),
    createTextNode: (text) => ({ textContent: text }),
    documentElement: { dataset: {} },
    addEventListener(name, callback) { this.handlers[name] = callback; }
  };
  const source = readFileSync(path.join(__dirname, "..", "app.js"), "utf8")
    .replace(/import\s*(\{[\s\S]*?\})\s*from\s*"[^"]+";/g, "const $1 = firebase;");
  const context = vm.createContext({
    firebase, document, URL, URLSearchParams,
    window: { location, confirm: () => true }, console: { error() {} }
  });
  vm.runInContext(source, context);
  return {
    context, docs, batches, transactionWrites, listeners, passwordCalls, emulatorCalls, document, formatButtons, auth, realtimeWrites, element: getElement,
    onReauthenticate(callback) { reauthenticate = callback; },
    failUnreadFetch(error) { unreadFetchError = error; },
    failDirectoryRead(error) { directoryReadError = error; },
    failDelete(error) { deleteError = error; },
    failBatch(error) { batchError = error; },
    failTransaction(error) { transactionError = error; },
    emitWarning(value) { realtimeListener({ val: () => value }); },
    failWarningRead(error) { realtimeError(error); },
    failWarningWrite(error) { realtimeWriteError = error; }
  };
}

test("emulator mode uses the demo project and rejects non-local hosts", () => {
  const app = createApp({ hostname: "127.0.0.1", search: "?emulator=1" });
  assert.deepEqual(app.emulatorCalls, [
    ["project", "demo-basic-chatroom"],
    ["auth", "http://127.0.0.1:9099"],
    ["firestore", "127.0.0.1", 8080],
    ["database", "127.0.0.1", 9000]
  ]);
  assert.throws(() => createApp({ hostname: "example.com", search: "?emulator=1" }), /only available on localhost/);
});

test("quota warning is shared with visitors and only the owner can use the toggle", async () => {
  const app = createApp();
  assert.equal(app.element("#quota-warning").hidden, true);
  assert.equal(app.element("#quota-controls").hidden, true);
  app.emitWarning(true);
  assert.equal(app.element("#quota-warning").hidden, false);
  assert.match(app.element("#quota-warning-text").textContent, /midnight Pacific time/);
  app.element("#dismiss-quota-warning").handlers.click();
  assert.equal(app.element("#quota-warning").hidden, true);
  app.emitWarning(true);
  assert.equal(app.element("#quota-warning").hidden, true);
  app.emitWarning(false);
  app.emitWarning(true);
  assert.equal(app.element("#quota-warning").hidden, false);
  await app.element("#quota-warning-toggle").handlers.click();
  assert.equal(app.realtimeWrites.length, 0);

  app.auth.currentUser = { uid: "dZ8Y99tusqeQHyMim1MM8xLww7z2" };
  app.context.updateQuotaControls();
  assert.equal(app.element("#quota-controls").hidden, false);
  await app.element("#quota-warning-toggle").handlers.click();
  assert.deepEqual(app.realtimeWrites[0], ["quotaWarning", false]);
  assert.equal(app.element("#quota-warning").hidden, true);
  await app.element("#quota-warning-toggle").handlers.click();
  assert.deepEqual(app.realtimeWrites[1], ["quotaWarning", true]);
  assert.equal(app.element("#quota-warning").hidden, false);

  app.failWarningWrite(new Error("Connection failed"));
  await app.element("#quota-warning-toggle").handlers.click();
  assert.match(app.element("#quota-control-status").textContent, /Connection failed/);
  assert.equal(app.element("#quota-warning").hidden, false);
  app.failWarningRead(new Error("Permission denied"));
  assert.equal(app.element("#quota-warning").hidden, false);
  assert.match(app.element("#quota-warning-text").textContent, /could not be loaded/);
  assert.equal(app.element("#quota-warning-toggle").disabled, true);
});

test("composer never navigates when its script has not finished loading", () => {
  const html = readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const bootstrap = html.match(/<script>\s*([\s\S]*?)\s*<\/script>/)[1];
  const form = new Element("form");
  const status = new Element("p");
  vm.runInNewContext(bootstrap, {
    document: { querySelector: (selector) => selector === "#message-form" ? form : status }
  });
  let prevented = false;
  form.handlers.submit({ currentTarget: form, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.match(status.textContent, /did not finish loading/);
  form.dataset.ready = "true";
  status.textContent = "";
  form.handlers.submit({ currentTarget: form, preventDefault() {} });
  assert.equal(status.textContent, "");
});

async function signIn(app) {
  await app.element("#auth-form").handlers.submit({
    preventDefault() {},
    submitter: { value: "signin" }
  });
}

function emitSettings(app, settings = []) {
  const listener = app.listeners.find((item) => item.target.path === "users/alice/notificationSettings");
  listener.next({ forEach: (callback) => settings.forEach(({ id, muted, pingAlerts }) => callback({
    id, data: () => ({ muted, pingAlerts })
  })) });
}

function emitNotifications(app, unread, notifications, fromCache = false) {
  const listener = app.listeners.findLast((item) => !item.closed && item.target.base?.path === "users/alice/notifications"
    && item.target.constraints.some((constraint) => constraint.field === "read") === unread);
  listener.next({ docs: notifications.map((item) => ({ id: item.id, data: () => item })), metadata: { fromCache } });
}

test("profile changes reserve the new username and reject a taken name", async () => {
  const app = createApp();
  await signIn(app);
  await app.element("#open-settings").handlers.click();
  app.element("#settings-username").value = "new_name";
  app.element("#settings-display-name").value = "Alice";
  app.element("#settings-custom-status").value = "Building things";
  app.element("#settings-bio").value = "Hello from Alice";
  app.element("#settings-photo-url").value = "https://example.com/avatar.png";
  app.element("#settings-dark-mode").checked = true;
  app.element("#settings-color-theme").value = "purple";
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.docs.has("usernames/alice"), false);
  assert.equal(app.docs.get("usernames/new_name").uid, "alice");
  assert.equal(app.docs.get("users/alice").displayName, "Alice");
  assert.equal(app.docs.get("users/alice").customStatus, "Building things");
  assert.equal(app.docs.get("users/alice").bio, "Hello from Alice");
  assert.equal(app.docs.get("users/alice").colorTheme, "purple");
  assert.match(app.element("#current-user").textContent, /Building things/);
  assert.equal(app.document.documentElement.dataset.theme, "dark");
  assert.equal(app.document.documentElement.dataset.colorTheme, "purple");

  app.element("#settings-username").value = "bob";
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.match(app.element("#profile-status").textContent, /already taken/);
  assert.equal(app.docs.get("users/alice").username, "new_name");
  assert.equal(app.docs.get("usernames/bob").uid, "bob");
});

test("status visibility defaults on and can be saved off without hiding profile details", async () => {
  const app = createApp();
  await signIn(app);
  await app.element("#open-settings").handlers.click();
  assert.equal(app.element("#settings-show-status-on-name").checked, true);
  app.element("#settings-custom-status").value = "Away";
  app.element("#settings-show-status-on-name").checked = false;
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.docs.get("users/alice").showStatusOnName, false);
  assert.doesNotMatch(app.element("#current-user").textContent, /Away/);
  await app.context.showProfile("alice");
  assert.equal(app.element("#profile-custom-status").textContent, "Away");
  await app.element("#open-settings").handlers.click();
  assert.equal(app.element("#settings-show-status-on-name").checked, false);
  app.element("#settings-show-status-on-name").checked = true;
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.match(app.element("#current-user").textContent, /Away/);
});

test("profile saves skip unchanged directory and profile writes and report quota failures", async () => {
  const app = createApp();
  await signIn(app);
  app.docs.set("userDirectory/alice", {
    username: "alice", firstName: "Alice", lastName: "Smith",
    firstNameLower: "alice", lastNameLower: "smith"
  });
  await app.element("#open-settings").handlers.click();
  app.element("#settings-custom-status").value = "Away";
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.deepEqual(app.transactionWrites.at(-1), ["users/alice"]);
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.deepEqual(app.transactionWrites.at(-1), []);
  app.element("#settings-first-name").value = "Alicia";
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.deepEqual(app.transactionWrites.at(-1), ["userDirectory/alice"]);
  app.failTransaction({ code: "resource-exhausted", message: "Quota exceeded." });
  app.element("#settings-custom-status").value = "Back";
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.match(app.element("#profile-status").textContent, /resource-exhausted/);
  assert.equal(app.docs.get("users/alice").customStatus, "Away");
  assert.match(app.context.readableError({ code: "other-code", message: "Quota exceeded." }), /other-code/);
});

test("message times use local calendar days and include older years", async () => {
  const app = createApp();
  const now = new Date(2025, 0, 1, 0, 5);
  assert.match(app.context.formatMessageTime(new Date(2025, 0, 1, 0, 1), now), /^Today at /);
  assert.match(app.context.formatMessageTime(new Date(2024, 11, 31, 23, 55), now), /^Yesterday at /);
  assert.match(app.context.formatMessageTime(new Date(2024, 11, 30, 12), now), /2024/);
  assert.match(app.context.formatMessageTime(new Date(2025, 0, 2, 12), now), /2025/);
  assert.match(app.context.formatMessageTime(new Date(2025, 2, 8, 1), new Date(2025, 2, 9, 23)), /^Yesterday at /);
  await signIn(app);
  await app.context.openConversation({ id: "dm", type: "dm", members: ["alice", "bob"] });
  const date = new Date();
  const messages = app.listeners.find((item) => item.target.base?.path === "conversations/dm/messages");
  messages.next({ docs: [{ id: "m1", data: () => ({
    senderId: "bob", text: "Hello", createdAt: { toDate: () => date }
  }) }] });
  const heading = app.element("#messages").children[0].children.find((child) => child.className === "message-heading");
  const time = heading.children.find((child) => child.tag === "time");
  assert.match(time.textContent, /^Today at /);
  assert.equal(time.dateTime, date.toISOString());
});

test("message names open a profile showing public details and missing values", async () => {
  const app = createApp();
  await signIn(app);
  app.docs.set("users/bob", {
    username: "bob", displayName: "Bobby", customStatus: "Away",
    bio: "<b>hello</b>", photoUrl: "https://example.com/avatar.png"
  });
  vm.runInContext('activeMessages = [{ id: "m", senderId: "bob", text: "hello" }]; renderMessages()', app.context);
  const name = app.element("#messages").children[0].children[0].children[0];
  await name.handlers.click();
  assert.equal(app.element("#profile-username").textContent, "@bob");
  assert.equal(app.element("#profile-display-name").textContent, "Bobby");
  assert.equal(app.element("#profile-custom-status").textContent, "Away");
  assert.equal(app.element("#profile-bio").textContent, "<b>hello</b>");
  assert.equal(app.element("#profile-picture").hidden, false);
  app.element("#close-profile-dialog").handlers.click();
  app.docs.set("users/bob", { username: "bob" });
  await name.handlers.click();
  assert.equal(app.element("#profile-bio").textContent, "Not set");
  assert.equal(app.element("#profile-picture").hidden, true);
});

test("image link dialog validates links and labels an attached image", async () => {
  const app = createApp();
  await signIn(app);
  app.element("#open-image-link").handlers.click();
  app.element("#image-url").value = "http://example.com/image.png";
  app.element("#close-image-link").handlers.click();
  assert.equal(app.element("#image-link-dialog").open, true);
  assert.match(app.element("#image-link-status").textContent, /HTTPS/);
  app.element("#image-url").value = "https://example.com/image.png";
  app.element("#close-image-link").handlers.click();
  assert.equal(app.element("#image-link-dialog").open, false);
  assert.equal(app.element("#open-image-link").textContent, "Image added");
  app.element("#open-image-link").handlers.click();
  app.element("#image-url").value = "https://example.com/other.png";
  app.element("#image-link-dialog").close();
  assert.equal(app.element("#image-url").value, "https://example.com/image.png");
});

test("sidebar resizing responds to keyboard and clamps to available space", () => {
  const app = createApp();
  const layout = app.element(".layout");
  const sidebar = app.element("aside");
  const resizer = app.element("#sidebar-resizer");
  let width;
  layout.style = { setProperty: (name, value) => { width = value; } };
  layout.getBoundingClientRect = () => ({ width: 400, left: 0 });
  sidebar.getBoundingClientRect = () => ({ width: 245 });
  resizer.handlers.keydown({ key: "ArrowRight", preventDefault() {} });
  assert.equal(width, "250px");
  assert.equal(resizer["aria-valuemax"], "250");
  app.context.resizeSidebar(0);
  assert.equal(width, "100px");
  resizer.setPointerCapture = () => {};
  resizer.hasPointerCapture = () => true;
  resizer.handlers.pointerdown({ button: 0, pointerId: 1 });
  resizer.handlers.pointermove({ pointerId: 1, clientX: 180 });
  assert.equal(width, "180px");
});

test("directory opt-in requires names, follows username changes, and removes names on opt-out", async () => {
  const app = createApp();
  await signIn(app);
  await app.element("#open-settings").handlers.click();
  app.element("#settings-searchable").checked = true;
  app.element("#settings-searchable").handlers.change();
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.match(app.element("#profile-status").textContent, /first name and last name/);
  assert.equal(app.docs.has("userDirectory/alice"), false);

  app.element("#settings-first-name").value = " Alice ";
  app.element("#settings-last-name").value = " Example ";
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.docs.get("userDirectory/alice").firstName, "Alice");
  assert.equal(app.docs.get("userDirectory/alice").lastNameLower, "example");
  assert.equal(app.docs.get("users/alice").firstName, undefined);
  app.element("#settings-username").value = "alice_new";
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.docs.get("userDirectory/alice").username, "alice_new");

  app.element("#settings-searchable").checked = false;
  app.element("#settings-searchable").handlers.change();
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.docs.has("userDirectory/alice"), false);
  await app.element("#open-settings").handlers.click();
  assert.equal(app.element("#settings-first-name").value, "");
});

test("profile settings cannot overwrite directory preferences when loading fails", async () => {
  const app = createApp();
  await signIn(app);
  app.docs.set("userDirectory/alice", {
    username: "alice", firstName: "Alice", lastName: "Smith",
    firstNameLower: "alice", lastNameLower: "smith"
  });
  app.failDirectoryRead(new Error("Server unavailable"));
  await app.element("#open-settings").handlers.click();
  assert.match(app.element("#profile-status").textContent, /Could not load search settings/);
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.docs.has("userDirectory/alice"), true);
  assert.match(app.element("#profile-status").textContent, /not loaded/);
});

test("stale profile settings cannot overwrite directory changes", async () => {
  const app = createApp();
  await signIn(app);
  const directory = {
    username: "alice", firstName: "Alice", lastName: "Smith",
    firstNameLower: "alice", lastNameLower: "smith"
  };
  app.docs.set("userDirectory/alice", directory);
  await app.element("#open-settings").handlers.click();
  app.docs.delete("userDirectory/alice");
  app.element("#settings-custom-status").value = "Away";
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.docs.has("userDirectory/alice"), false);
  assert.equal(app.docs.get("users/alice").customStatus, undefined);
  assert.match(app.element("#profile-status").textContent, /changed elsewhere/);

  await app.element("#open-settings").handlers.click();
  app.docs.set("userDirectory/alice", directory);
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.docs.has("userDirectory/alice"), true);
  assert.match(app.element("#profile-status").textContent, /changed elsewhere/);
});

test("people search finds opted-in name and username prefixes while exact usernames still work", async () => {
  const app = createApp();
  await signIn(app);
  app.docs.set("userDirectory/bob", {
    username: "bob", firstName: "Robert", lastName: "Smith",
    firstNameLower: "robert", lastNameLower: "smith"
  });
  for (const search of ["BO", "rob", "smi"]) {
    app.element("#dm-username").value = search;
    await app.element("#dm-form").handlers.submit({ preventDefault() {} });
    const results = app.element("#dm-search-results").children;
    assert.equal(results.length, 1);
    assert.match(results[0].textContent, /Robert Smith \(@bob\)/);
  }
  for (let i = 0; i < 12; i++) {
    app.docs.set(`userDirectory/other${i}`, {
      username: `other${i}`, firstName: "Robert", lastName: `Another${i}`,
      firstNameLower: "robert", lastNameLower: `another${i}`
    });
  }
  for (const search of ["  ROBERT   SMITH  ", "robert smi"]) {
    app.element("#dm-username").value = search;
    await app.element("#dm-form").handlers.submit({ preventDefault() {} });
    assert.match(app.element("#dm-search-results").textContent, /Robert Smith \(@bob\)/);
  }
  app.docs.set("userDirectory/compound", {
    username: "compound", firstName: "Mary Jane", lastName: "van Doe",
    firstNameLower: "mary jane", lastNameLower: "van doe"
  });
  app.element("#dm-username").value = "mary jane van do";
  await app.element("#dm-form").handlers.submit({ preventDefault() {} });
  assert.match(app.element("#dm-search-results").textContent, /Mary Jane van Doe \(@compound\)/);
  app.docs.set("userDirectory/carol", {
    username: "carol", firstName: "李", lastName: "王",
    firstNameLower: "李", lastNameLower: "王"
  });
  app.element("#dm-username").value = "李";
  await app.element("#dm-form").handlers.submit({ preventDefault() {} });
  assert.match(app.element("#dm-search-results").textContent, /李 王 \(@carol\)/);
  app.element("#dm-username").value = "smi";
  await app.element("#dm-form").handlers.submit({ preventDefault() {} });
  const button = app.element("#dm-search-results").children[0].children[0];
  button.handlers.click();
  assert.equal(app.element("#dm-username").value, "bob");
  app.docs.delete("userDirectory/bob");
  await app.element("#dm-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.element("#dm-search-results").children.length, 0);
  await app.element("#start-dm").handlers.click();
  assert.equal(app.docs.has("conversations/dm:alice:bob"), true);
});

test("passcode changes reauthenticate first", async () => {
  const app = createApp();
  await signIn(app);
  app.element("#current-passcode").value = "wrong";
  app.element("#new-passcode").value = "new-password";
  await app.element("#password-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.passwordCalls.length, 1);
  app.element("#current-passcode").value = "old-password";
  await app.element("#password-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.passwordCalls[2][0], "update");
  assert.equal(app.passwordCalls[2][1], "new-password");
});

test("passcode changes stop if the session changes during reauthentication", async () => {
  for (const changeSession of [
    (app) => { app.auth.currentUser = { uid: "bob", email: "bob@example.com" }; },
    (app) => { app.auth.currentUser = null; },
    (app) => { app.context.resetSessionView(); }
  ]) {
    const app = createApp();
    await signIn(app);
    let resume;
    app.onReauthenticate(() => new Promise((resolve) => { resume = resolve; }));
    app.element("#current-passcode").value = "old-password";
    app.element("#new-passcode").value = "new-password";
    const pending = app.element("#password-form").handlers.submit({ preventDefault() {} });
    changeSession(app);
    resume();
    await pending;
    assert.equal(app.passwordCalls.length, 1);
    assert.match(app.element("#password-status").textContent, /session changed/);
  }
});

test("format menu toggles, applies formatting, and closes on escape or outside click", async () => {
  const app = createApp();
  await signIn(app);
  const toggle = app.element("#toggle-format");
  const picker = app.element("#format-picker");
  const input = app.element("#message");
  assert.equal(picker.hidden, true);
  toggle.handlers.click();
  assert.equal(picker.hidden, false);
  assert.equal(toggle["aria-expanded"], "true");
  for (const [index, marker] of ["**", "*", "__", "~~", "||"].entries()) {
    input.value = "hello";
    input.setSelectionRange(0, 5);
    app.formatButtons[index].handlers.click();
    assert.equal(input.value, `${marker}hello${marker}`);
    assert.equal(input.selectionStart, marker.length);
    assert.equal(input.selectionEnd, marker.length + 5);
  }
  app.document.handlers.keydown({ key: "Escape" });
  assert.equal(picker.hidden, true);
  assert.equal(toggle["aria-expanded"], "false");
  assert.equal(toggle.focused, true);
  toggle.handlers.click();
  app.document.handlers.click({ target: input });
  assert.equal(picker.hidden, true);
  toggle.handlers.click();
  await app.context.openConversation({ id: "room", type: "room", name: "Room", members: ["alice"] });
  assert.equal(picker.hidden, true);
});

test("formatting uses safe elements and hides spoilers in previews", () => {
  const app = createApp();
  const input = app.element("#message");
  input.value = "private";
  input.setSelectionRange(0, 7);
  app.formatButtons[4].handlers.click();
  assert.equal(input.value, "||private||");
  assert.equal(input.selectionStart, 2);
  assert.equal(input.selectionEnd, 9);

  const container = new Element();
  app.context.renderFormattedText(container, "**bold ||secret||** <img> ~~gone~~");
  const bold = container.children.find((child) => child.tag === "strong");
  const spoiler = bold.children.find((child) => child.tag === "button");
  assert.equal(spoiler.children[1].hidden, true);
  assert.equal(app.context.hideSpoilers("before ||secret|| after"), "before [spoiler] after");
  assert.equal(container.children.some((child) => child.tag === "img"), false);
  spoiler.handlers.click();
  assert.equal(spoiler.children[1].hidden, false);

  const overlapping = new Element();
  app.context.renderFormattedText(overlapping, "**visible ||secret** still secret||");
  const hidden = overlapping.children.find((child) => child.tag === "button");
  assert.equal(hidden.children[1].hidden, true);
  assert.equal(hidden.children[1].textContent, "secret** still secret");
});

test("image-only messages accept HTTPS links and reject unsafe links", async () => {
  const app = createApp();
  await signIn(app);
  await app.context.openConversation({
    id: "room", type: "room", visibility: "public", name: "Room", members: ["alice"]
  });
  app.element("#image-url").value = "javascript:alert(1)";
  await app.element("#message-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.batches.length, 0);
  app.element("#image-url").value = "https:example.com";
  await app.element("#message-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.batches.length, 0);
  app.element("#image-url").value = "https://example.com/image.png";
  await app.element("#message-form").handlers.submit({ preventDefault() {} });
  assert.equal(app.batches[0][0].value.text, "[Image]");
  assert.equal(app.batches[0][0].value.imageUrl, "https://example.com/image.png");
});

test("message deletion uses an in-page confirmation and reports failures", async () => {
  const app = createApp();
  await signIn(app);
  await app.context.openConversation({ id: "room", type: "room", name: "Room", members: ["alice", "bob"] });
  const path = "conversations/room/messages/one";
  app.docs.set(path, { senderId: "alice", text: "Hello" });
  const listener = app.listeners.find((item) => item.target.base?.path === "conversations/room/messages");
  listener.next({ docs: [
    { id: "other", data: () => ({ senderId: "bob", text: "Other" }) },
    { id: "one", data: () => ({ senderId: "alice", text: "Hello" }) }
  ] });
  const [own, other] = app.element("#messages").children;
  const ownActions = own.children.find((child) => child.className === "message-actions");
  const otherActions = other.children.find((child) => child.className === "message-actions");
  const deleteButton = ownActions.children.find((child) => child.textContent === "Delete");
  assert.ok(deleteButton);
  assert.equal(otherActions.children.some((child) => child.textContent === "Delete"), false);

  deleteButton.handlers.click();
  assert.equal(app.element("#delete-message-dialog").open, true);
  app.element("#cancel-delete-message").handlers.click();
  assert.equal(app.docs.has(path), true);

  deleteButton.handlers.click();
  app.failDelete(new Error("Server unavailable"));
  await app.element("#confirm-delete-message").handlers.click();
  assert.equal(app.docs.has(path), true);
  assert.match(app.element("#status").textContent, /Could not delete message.*Server unavailable/);

  app.failDelete(null);
  deleteButton.handlers.click();
  await app.element("#confirm-delete-message").handlers.click();
  assert.equal(app.docs.has(path), false);
});

test("switching conversations cancels a pending message deletion", async () => {
  const app = createApp();
  await signIn(app);
  await app.context.openConversation({ id: "room", type: "room", name: "Room", members: ["alice"] });
  const path = "conversations/room/messages/one";
  app.docs.set(path, { senderId: "alice", text: "Hello" });
  const listener = app.listeners.find((item) => item.target.base?.path === "conversations/room/messages");
  listener.next({ docs: [{ id: "one", data: () => ({ senderId: "alice", text: "Hello" }) }] });
  const actions = app.element("#messages").children[0].children.find((child) => child.className === "message-actions");
  actions.children.find((child) => child.textContent === "Delete").handlers.click();
  await app.context.openConversation({ id: "other", type: "room", name: "Other", members: ["alice"] });
  assert.equal(app.element("#delete-message-dialog").open, false);
  await app.element("#confirm-delete-message").handlers.click();
  assert.equal(app.docs.has(path), true);
});

test("the last owner must promote another member before leaving", async () => {
  const app = createApp();
  await signIn(app);
  const room = {
    id: "room", type: "room", visibility: "private", name: "Room",
    createdBy: "alice", members: ["alice", "bob"]
  };
  app.docs.set("conversations/room", room);
  await app.context.openConversation(room);
  await app.element("#leave-room").handlers.click();
  assert.match(app.element("#status").textContent, /another member an owner/);
  await app.element("#open-room-settings").handlers.click();
  const bob = app.element("#room-members").children[1];
  const select = bob.children.find((child) => child.tag === "select");
  select.value = "owner";
  await select.handlers.change();
  assert.equal(app.docs.get("conversations/room").owners.includes("bob"), true);
  await app.element("#leave-room").handlers.click();
  await app.element("#confirm-leave-room").handlers.click();
  assert.equal(app.docs.get("conversations/room").members.includes("alice"), false);
  assert.equal(app.docs.get("conversations/room").owners.includes("bob"), true);
});

test("leaving a room uses an in-page confirmation and removes the member's admin role", async () => {
  const app = createApp();
  await signIn(app);
  const room = {
    id: "room", type: "room", visibility: "private", name: "Room",
    createdBy: "bob", members: ["alice", "bob"], admins: ["alice"]
  };
  app.docs.set("conversations/room", room);
  await app.context.openConversation(room);
  await app.element("#leave-room").handlers.click();
  assert.equal(app.element("#leave-room-dialog").open, true);
  app.element("#cancel-leave-room").handlers.click();
  assert.equal(app.docs.get("conversations/room").members.includes("alice"), true);
  await app.element("#leave-room").handlers.click();
  await app.element("#confirm-leave-room").handlers.click();
  assert.equal(app.docs.get("conversations/room").members.includes("alice"), false);
  assert.equal(app.docs.get("conversations/room").admins.includes("alice"), false);
  assert.equal(app.element("#conversation-view").hidden, true);
  assert.match(app.element("#status").textContent, /left the room/);
});

test("removing a member uses an in-page confirmation and preserves rejoin rules", async () => {
  const app = createApp();
  await signIn(app);
  const room = {
    id: "room", type: "room", visibility: "public", name: "Room",
    createdBy: "alice", members: ["alice", "bob"], removedMembers: []
  };
  app.docs.set("conversations/room", room);
  await app.context.openConversation(room);
  await app.element("#open-room-settings").handlers.click();
  const member = app.element("#room-members").children[1];
  const remove = member.children.find((child) => child.textContent === "Remove");
  remove.handlers.click();
  assert.equal(app.element("#remove-member-dialog").open, true);
  app.element("#cancel-remove-member").handlers.click();
  assert.equal(app.docs.get("conversations/room").members.includes("bob"), true);
  remove.handlers.click();
  await app.element("#confirm-remove-member").handlers.click();
  assert.equal(app.docs.get("conversations/room").members.includes("bob"), false);
  assert.equal(app.docs.get("conversations/room").removedMembers.includes("bob"), true);
  assert.equal(app.element("#room-settings-status").textContent, "Member removed.");
});

test("member removal rechecks the member's role before making changes", async () => {
  const app = createApp();
  await signIn(app);
  const room = {
    id: "room", type: "room", visibility: "private", name: "Room",
    createdBy: "alice", members: ["alice", "bob"], admins: []
  };
  app.docs.set("conversations/room", room);
  await app.context.openConversation(room);
  await app.element("#open-room-settings").handlers.click();
  const member = app.element("#room-members").children[1];
  member.children.find((child) => child.textContent === "Remove").handlers.click();
  app.docs.set("conversations/room", { ...room, admins: ["bob"] });
  await app.element("#confirm-remove-member").handlers.click();
  assert.equal(app.docs.get("conversations/room").members.includes("bob"), true);
  assert.match(app.element("#room-settings-status").textContent, /Demote this person/);
});

test("a removed public member requests reentry instead of joining", async () => {
  const app = createApp();
  await signIn(app);
  const room = {
    id: "room", type: "room", visibility: "public", name: "Room", description: "Test room",
    createdBy: "bob", members: ["bob"], removedMembers: ["alice"], joinRequests: []
  };
  app.docs.set("conversations/room", room);
  app.context.testRoom = room;
  vm.runInContext("discoveredRooms = [testRoom]; renderPublicRooms();", app.context);
  const item = app.element("#public-room-list").children[0];
  assert.match(item.textContent, /Test room.*1 member/);
  const button = item.children.find((child) => child.tag === "button");
  assert.equal(button.textContent, "Request to rejoin");
  await button.handlers.click();
  assert.equal(app.docs.get("conversations/room").members.includes("alice"), false);
  assert.equal(app.docs.get("conversations/room").joinRequests.includes("alice"), true);
});

test("muting rooms and DMs hides alerts and persists the setting", async () => {
  const app = createApp();
  await signIn(app);
  emitSettings(app);
  emitNotifications(app, false, []);
  emitNotifications(app, true, []);
  await app.context.openConversation({
    id: "room", type: "room", visibility: "public", name: "Room", members: ["alice"]
  });
  await app.element("#toggle-conversation-notifications").handlers.click();
  assert.equal(app.docs.get("users/alice/notificationSettings/room").muted, true);
  emitSettings(app, [{ id: "room", muted: true }]);
  assert.equal(app.element("#toggle-conversation-notifications").textContent, "Unmute notifications");

  const muted = { id: "a", conversationId: "room", senderName: "bob", text: "hidden", read: false };
  emitNotifications(app, false, [muted]);
  emitNotifications(app, true, [muted]);
  assert.equal(app.element("#notification-count").textContent, "0");
  assert.doesNotMatch(app.element("#status").textContent, /hidden/);

  await app.context.openConversation({ id: "dm", type: "dm", members: ["alice", "bob"] });
  await app.element("#toggle-conversation-notifications").handlers.click();
  assert.equal(app.docs.get("users/alice/notificationSettings/dm").muted, true);
  emitSettings(app, [{ id: "room", muted: true }, { id: "dm", muted: true }]);
  await app.element("#toggle-conversation-notifications").handlers.click();
  assert.equal(app.docs.get("users/alice/notificationSettings/dm").muted, false);
  emitSettings(app);
  assert.equal(app.element("#notification-count").textContent, "1");
});

test("ping alerts require permission, respect per-chat settings and mute, and ignore old alerts", async () => {
  const app = createApp();
  await signIn(app);
  const shown = [];
  function Notification(title, options) { shown.push({ title, options }); }
  Notification.permission = "default";
  Notification.requestPermission = async () => { Notification.permission = "granted"; return "granted"; };
  app.context.window.Notification = Notification;
  emitSettings(app);
  emitNotifications(app, false, [{ id: "old", conversationId: "room", text: "@alice", senderName: "bob", read: false }]);
  await app.context.openConversation({ id: "room", type: "room", name: "Room", members: ["alice", "bob"] });
  await app.element("#toggle-ping-alerts").handlers.click();
  assert.equal(app.docs.get("users/alice/notificationSettings/room").pingAlerts, true);
  emitSettings(app, [{ id: "room", pingAlerts: true }]);
  const old = { id: "old", conversationId: "room", text: "@alice", senderName: "bob", read: false };
  const ping = { id: "new", conversationId: "room", text: "Hello @ALICE ||hidden||", senderName: "bob", read: true };
  emitNotifications(app, false, [old, ping]);
  assert.equal(shown.length, 1);
  assert.equal(shown[0].options.body, "Hello @ALICE [spoiler]");
  emitNotifications(app, false, [old, ping]);
  assert.equal(shown.length, 1);
  emitSettings(app, [{ id: "room", muted: true, pingAlerts: true }]);
  emitNotifications(app, false, [old, ping, { ...ping, id: "muted" }]);
  assert.equal(shown.length, 1);
  emitSettings(app, [{ id: "room", muted: true, pingAlerts: true }]);
  await app.element("#toggle-conversation-notifications").handlers.click();
  assert.deepEqual(app.docs.get("users/alice/notificationSettings/room"), { pingAlerts: true, muted: false });
  emitSettings(app, [{ id: "room", pingAlerts: true }]);
  await app.element("#toggle-ping-alerts").handlers.click();
  assert.equal(app.docs.get("users/alice/notificationSettings/room").pingAlerts, false);
});

test("mention matching avoids partial usernames, email addresses, and hidden spoilers", async () => {
  const app = createApp();
  await signIn(app);
  const matches = (text) => app.context.mentionsUsername(text, "alice");
  assert.equal(matches("Hello, @Alice!"), true);
  assert.equal(matches("@alice_123"), false);
  assert.equal(matches("mail@alice.example"), false);
  assert.equal(matches("||@alice||"), false);
  assert.equal(matches("@alice and ||other||"), true);
  vm.runInContext('activeMessages = [{ id: "m", senderId: "bob", text: "Hey @alice!" }]; renderMessages()', app.context);
  assert.equal(app.element("#messages").children[0].classList.contains("mentioned"), true);
});

test("denied browser permission does not enable ping alerts", async () => {
  const app = createApp();
  await signIn(app);
  app.context.window.Notification = { permission: "default", requestPermission: async () => "denied" };
  emitSettings(app);
  await app.context.openConversation({ id: "room", type: "room", name: "Room", members: ["alice", "bob"] });
  await app.element("#toggle-ping-alerts").handlers.click();
  assert.equal(app.docs.has("users/alice/notificationSettings/room"), false);
  assert.match(app.element("#status").textContent, /Allow notifications/);
});

test("unread rooms and muted DMs are styled and opening them marks notifications read", async () => {
  const app = createApp();
  await signIn(app);
  const room = { id: "room", type: "room", visibility: "public", name: "Room", members: ["alice", "bob"] };
  const dm = { id: "dm", type: "dm", members: ["alice", "bob"] };
  app.context.testRoom = room;
  app.context.testDm = dm;
  vm.runInContext("conversationLists.public = [testRoom]; conversationLists.direct = [testDm];", app.context);
  emitSettings(app, [{ id: "dm", muted: true }]);
  const notifications = [
    { id: "n1", conversationId: "room", messageId: "m1", read: false },
    { id: "n2", conversationId: "dm", messageId: "m2", read: false }
  ];
  notifications.forEach((item) => app.docs.set(`users/alice/notifications/${item.id}`, item));
  emitNotifications(app, true, notifications);
  const roomButton = () => app.element("#public-rooms").children[0].children[0];
  const dmButton = () => app.element("#direct-messages").children[0].children[0];
  assert.equal(roomButton().classList.contains("unread"), true);
  assert.equal(dmButton().classList.contains("unread"), true);
  assert.equal(dmButton().classList.contains("muted"), true);
  assert.match(dmButton()["aria-label"], /unread messages, muted/);

  await app.context.openConversation(room);
  assert.equal(app.docs.get("users/alice/notifications/n1").read, false);
  const roomMessages = app.listeners.find((item) => item.target.base?.path === "conversations/room/messages");
  roomMessages.next({ docs: [] });
  emitNotifications(app, true, notifications);
  await new Promise(setImmediate);
  assert.equal(app.docs.get("users/alice/notifications/n1").read, true);
  assert.equal(app.docs.get("users/alice/notifications/n2").read, false);
  emitNotifications(app, true, [notifications[1]]);
  assert.equal(roomButton().classList.contains("unread"), false);
  assert.equal(dmButton().classList.contains("unread"), true);

  await app.context.openConversation(dm);
  const dmMessages = app.listeners.find((item) => item.target.base?.path === "conversations/dm/messages");
  dmMessages.next({ docs: [] });
  emitNotifications(app, true, [notifications[1]]);
  await new Promise(setImmediate);
  assert.equal(app.docs.get("users/alice/notifications/n2").read, true);
  emitNotifications(app, true, []);
  assert.equal(dmButton().classList.contains("unread"), false);
  assert.equal(dmButton().classList.contains("muted"), true);
});

test("new notifications in an open conversation are read only after their messages appear", async () => {
  const app = createApp();
  await signIn(app);
  emitSettings(app);
  emitNotifications(app, true, []);
  await app.context.openConversation({ id: "room", type: "room", name: "Room", members: ["alice", "bob"] });
  const messages = app.listeners.find((item) => item.target.base?.path === "conversations/room/messages");
  messages.next({ docs: [] });
  emitNotifications(app, true, []);
  const notification = { id: "n1", conversationId: "room", messageId: "m1", read: false };
  app.docs.set("users/alice/notifications/n1", notification);
  emitNotifications(app, true, [notification]);
  assert.equal(app.docs.get("users/alice/notifications/n1").read, false);
  messages.next({ docs: [{ id: "m1", data: () => ({ senderId: "bob", text: "Hello" }) }] });
  await new Promise(setImmediate);
  assert.equal(app.docs.get("users/alice/notifications/n1").read, true);
});

test("opening before unread notifications load still clears older notifications", async () => {
  const app = createApp();
  await signIn(app);
  emitSettings(app);
  await app.context.openConversation({ id: "room", type: "room", name: "Room", members: ["alice"] });
  const messages = app.listeners.find((item) => item.target.base?.path === "conversations/room/messages");
  messages.next({ docs: [] });
  const notification = { id: "old", conversationId: "room", messageId: "old-message", read: false };
  app.docs.set("users/alice/notifications/old", notification);
  emitNotifications(app, true, [notification]);
  await new Promise(setImmediate);
  assert.equal(app.docs.get("users/alice/notifications/old").read, true);
});

test("opening and reconnecting reconcile unread and message snapshots with the server", async () => {
  const app = createApp();
  await signIn(app);
  emitSettings(app);
  emitNotifications(app, true, []);
  await app.context.openConversation({ id: "room", type: "room", name: "Room", members: ["alice"] });
  const messages = app.listeners.find((item) => item.target.base?.path === "conversations/room/messages");
  const unreadListener = app.listeners.findLast((item) => !item.closed
    && item.target.base?.path === "users/alice/notifications"
    && item.target.constraints.some((constraint) => constraint.field === "read"));
  assert.equal(messages.options.includeMetadataChanges, true);
  assert.equal(unreadListener.options.includeMetadataChanges, true);
  const old = { id: "old", conversationId: "room", messageId: "outside-window", read: false };
  app.docs.set("users/alice/notifications/old", old);
  emitNotifications(app, true, [], true);
  messages.next({ docs: [], metadata: { fromCache: true } });
  emitNotifications(app, true, [old]);
  await new Promise(setImmediate);
  assert.equal(app.docs.get("users/alice/notifications/old").read, false);
  messages.next({ docs: [], metadata: { fromCache: false } });
  await new Promise(setImmediate);
  assert.equal(app.docs.get("users/alice/notifications/old").read, true);

  const reconnected = { id: "reconnected", conversationId: "room", messageId: "also-outside-window", read: false };
  app.docs.set("users/alice/notifications/reconnected", reconnected);
  messages.next({ docs: [], metadata: { fromCache: true } });
  emitNotifications(app, true, [], true);
  messages.next({ docs: [], metadata: { fromCache: false } });
  assert.equal(app.docs.get("users/alice/notifications/reconnected").read, false);
  emitNotifications(app, true, [reconnected]);
  await new Promise(setImmediate);
  assert.equal(app.docs.get("users/alice/notifications/reconnected").read, true);
});

test("hidden conversations retain unread notifications until visible", async () => {
  const app = createApp();
  await signIn(app);
  emitSettings(app);
  await app.context.openConversation({ id: "room", type: "room", name: "Room", members: ["alice"] });
  const messages = app.listeners.find((item) => item.target.base?.path === "conversations/room/messages");
  app.document.hidden = true;
  const notification = { id: "n1", conversationId: "room", messageId: "m1", read: false };
  app.docs.set("users/alice/notifications/n1", notification);
  emitNotifications(app, true, [notification]);
  messages.next({ docs: [{ id: "m1", data: () => ({ senderId: "bob", text: "Hello" }) }] });
  await new Promise(setImmediate);
  assert.equal(app.docs.get("users/alice/notifications/n1").read, false);
  app.document.hidden = false;
  app.document.handlers.visibilitychange();
  await new Promise(setImmediate);
  assert.equal(app.docs.get("users/alice/notifications/n1").read, true);
});

test("opening a conversation batches unread notifications and reports failures", async () => {
  const app = createApp();
  await signIn(app);
  emitSettings(app);
  const unread = Array.from({ length: 401 }, (_, index) => ({
    id: `n${index}`, conversationId: "room", messageId: `m${index}`, read: false
  }));
  unread.forEach((item) => app.docs.set(`users/alice/notifications/${item.id}`, item));
  emitNotifications(app, true, unread);
  await app.context.openConversation({ id: "room", type: "room", name: "Room", members: ["alice"] });
  const messages = app.listeners.find((item) => item.target.base?.path === "conversations/room/messages");
  app.failBatch(new Error("Server unavailable"));
  messages.next({ docs: [] });
  emitNotifications(app, true, unread);
  await new Promise(setImmediate);
  assert.match(app.element("#status").textContent, /Could not mark conversation notifications as read/);
  assert.equal(app.docs.get("users/alice/notifications/n0").read, false);
  app.failBatch(null);
  messages.next({ docs: [] });
  await new Promise(setImmediate);
  assert.deepEqual(app.batches.map((batch) => batch.length), [400, 1]);
  assert.equal(unread.every((item) => app.docs.get(`users/alice/notifications/${item.id}`).read), true);
});

test("statuses update for conversation users", async () => {
  const app = createApp();
  await signIn(app);
  await app.context.openConversation({ id: "dm", type: "dm", members: ["alice", "bob"] });

  const bob = app.listeners.find((item) => item.target === "users/bob");
  assert.ok(bob);
  bob.next({ exists: () => true, data: () => ({ username: "bob", customStatus: "Away" }) });
  assert.match(app.element("#conversation-title").textContent, /@bob.*Away/);
  bob.next({ exists: () => true, data: () => ({ username: "bob", customStatus: "Back" }) });
  assert.match(app.element("#conversation-title").textContent, /@bob.*Back/);
  bob.next({ exists: () => true, data: () => ({ username: "bob", customStatus: "Back", showStatusOnName: false }) });
  assert.doesNotMatch(app.element("#conversation-title").textContent, /Back/);

  app.context.closeConversation();
  assert.equal(bob.closed, true);
});

test("profile refreshes preserve message scroll without changing message snapshot scrolling", async () => {
  const app = createApp();
  await signIn(app);
  await app.context.openConversation({ id: "dm", type: "dm", members: ["alice", "bob"] });
  const messages = app.element("#messages");
  messages.scrollHeight = 1000;
  messages.scrollTop = 250;

  const ownProfile = app.listeners.find((item) => item.target === "users/alice");
  ownProfile.next({ exists: () => true, data: () => app.docs.get("users/alice") });
  assert.equal(messages.scrollTop, 250);

  const bob = app.listeners.find((item) => item.target === "users/bob");
  bob.next({ exists: () => true, data: () => ({ username: "bob", customStatus: "Away" }) });
  assert.equal(messages.scrollTop, 250);

  await app.element("#open-settings").handlers.click();
  await app.element("#profile-form").handlers.submit({ preventDefault() {} });
  assert.equal(messages.scrollTop, 250);

  const messageListener = app.listeners.find((item) => item.target.base?.path === "conversations/dm/messages");
  messageListener.next({ docs: [] });
  assert.equal(messages.scrollTop, 1000);
});

test("mark all read includes muted and older notifications in batches", async () => {
  const app = createApp();
  await signIn(app);
  emitSettings(app, [{ id: "room", muted: true }]);
  const unread = Array.from({ length: 805 }, (_, index) => {
    const item = {
      id: `n${index}`, conversationId: index % 2 ? "room" : "dm",
      senderName: "bob", text: "hello", read: false
    };
    app.docs.set(`users/alice/notifications/${item.id}`, item);
    return item;
  });
  emitNotifications(app, false, unread.slice(0, 50));
  emitNotifications(app, true, unread);
  assert.equal(app.element("#notification-count").textContent, "403");
  await app.element("#mark-all-read").handlers.click();
  assert.deepEqual(app.batches.map((batch) => batch.length), [400, 400, 5]);
  assert.equal(unread.every((item) => app.docs.get(`users/alice/notifications/${item.id}`).read), true);
  assert.match(app.element("#notification-status").textContent, /805 notifications/);
});

test("mark all read reports failure if the server cannot be reached", async () => {
  const app = createApp();
  await signIn(app);
  emitSettings(app);
  emitNotifications(app, true, [{ id: "n1", conversationId: "dm", read: false }]);
  app.failUnreadFetch(new Error("Server unavailable"));
  await app.element("#mark-all-read").handlers.click();
  assert.equal(app.batches.length, 0);
  assert.match(app.element("#notification-status").textContent, /may still be unread.*Server unavailable/);
});
