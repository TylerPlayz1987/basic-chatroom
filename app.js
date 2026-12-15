import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCt9VpVgfBJ9BQBDGo_U5ETx2ZS5cM4U-E",
  authDomain: "basic-chatroom1987.firebaseapp.com",
  projectId: "basic-chatroom1987",
  appId: "1:861793890487:web:140eaa434b2be76a7cdd32"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const authPanel = document.querySelector("#auth-panel");
const authForm = document.querySelector("#auth-form");
const emailInput = document.querySelector("#email");
const usernameInput = document.querySelector("#username");
const passcodeInput = document.querySelector("#passcode");
const authStatus = document.querySelector("#auth-status");
const chatApp = document.querySelector("#chat-app");
const currentUserLabel = document.querySelector("#current-user");
const status = document.querySelector("#status");
const roomDialog = document.querySelector("#room-dialog");
const roomForm = document.querySelector("#room-form");
const roomNameInput = document.querySelector("#room-name");
const roomVisibilityInput = document.querySelector("#room-visibility");
const roomInvitesInput = document.querySelector("#room-invites");
const roomStatus = document.querySelector("#room-status");
const messageInput = document.querySelector("#message");
const messagesList = document.querySelector("#messages");
const replyPreview = document.querySelector("#reply-preview");
const replyPreviewText = document.querySelector("#reply-preview-text");
const notificationsPanel = document.querySelector("#notifications-panel");
const notificationList = document.querySelector("#notification-list");
const notificationCount = document.querySelector("#notification-count");

let currentUser = null;
let currentProfile = null;
let activeUid = null;
let sessionGeneration = 0;
let conversationGeneration = 0;
let signupInProgress = false;
let activeConversation = null;
let activeMessages = [];
let replyToMessageId = null;
let messageUnsubscribe = null;
let notificationUnsubscribe = null;
let conversationUnsubscribers = [];
let notificationItems = [];
let firstNotificationSnapshot = true;
const profileCache = new Map();
const pendingProfiles = new Map();
const conversationCache = new Map();
const conversationLists = {
  public: [],
  private: [],
  direct: []
};

function setAuthStatus(message) {
  authStatus.textContent = message;
}

function setStatus(message) {
  status.textContent = message;
}

function readableError(error) {
  const messages = {
    "auth/email-already-in-use": "That email already has an account. Sign in or reset its passcode.",
    "auth/invalid-credential": "Email or passcode is incorrect.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/too-many-requests": "Too many attempts. Wait a while and try again.",
    "auth/weak-password": "Choose a longer passcode.",
    "permission-denied": "You do not have permission to do that. Check that the Firestore rules are deployed.",
    "unavailable": "Could not reach Firebase. Check your connection and try again."
  };
  return messages[error.code] ?? error.message ?? "Something went wrong. Check the browser console for details.";
}

function normalizeUsername(value) {
  return value.trim().toLowerCase();
}

function validUsername(value) {
  return /^[a-z0-9_]{3,20}$/.test(value);
}

function profileName(uid) {
  return profileCache.get(uid)?.username ?? "Member";
}

function conversationTitle(conversation) {
  if (conversation.type === "room") return `# ${conversation.name}`;
  const otherUserId = conversation.members.find((memberId) => memberId !== currentUser.uid);
  return `@${profileName(otherUserId)}`;
}

function clearSessionListeners() {
  messageUnsubscribe?.();
  notificationUnsubscribe?.();
  conversationUnsubscribers.forEach((unsubscribe) => unsubscribe());
  messageUnsubscribe = null;
  notificationUnsubscribe = null;
  conversationUnsubscribers = [];
}

function resetSessionView() {
  sessionGeneration++;
  conversationGeneration++;
  clearSessionListeners();
  activeUid = null;
  currentUser = null;
  currentProfile = null;
  activeConversation = null;
  activeMessages = [];
  replyToMessageId = null;
  notificationItems = [];
  firstNotificationSnapshot = true;
  profileCache.clear();
  pendingProfiles.clear();
  conversationCache.clear();
  conversationLists.public = [];
  conversationLists.private = [];
  conversationLists.direct = [];
  authPanel.hidden = false;
  chatApp.hidden = true;
  notificationsPanel.hidden = true;
  passcodeInput.value = "";
  messageInput.value = "";
  replyPreview.hidden = true;
  replyPreviewText.textContent = "";
  document.querySelector("#conversation-title").textContent = "";
  document.querySelector("#conversation-view").hidden = true;
  document.querySelector("#empty-state").hidden = false;
  currentUserLabel.textContent = "";
  document.querySelector("#toggle-notifications").setAttribute("aria-expanded", "false");
  messagesList.replaceChildren();
  renderConversations();
  renderNotifications();
}

async function activateUser(user) {
  if (activeUid === user.uid) return;
  resetSessionView();
  const generation = sessionGeneration;
  activeUid = user.uid;
  currentUser = user;

  try {
    const profileSnapshot = await getDoc(doc(db, "users", user.uid));
    if (generation !== sessionGeneration) return;
    if (!profileSnapshot.exists()) {
      throw new Error("This account has no chat profile. Sign out and create the account again.");
    }

    currentProfile = profileSnapshot.data();
    authPanel.hidden = true;
    chatApp.hidden = false;
    currentUserLabel.textContent = `@${currentProfile.username}`;
    setStatus("Loading chat…");

    const profiles = await getDocs(query(collection(db, "users"), limit(500)));
    if (generation !== sessionGeneration) return;
    profiles.forEach((profile) => profileCache.set(profile.id, profile.data()));
    profileCache.set(user.uid, currentProfile);

    subscribeToConversations();
    subscribeToNotifications();
    setStatus("Connected");
  } catch (error) {
    if (generation !== sessionGeneration) return;
    console.error("Could not initialize the chat session:", error);
    setAuthStatus(readableError(error));
    await signOut(auth);
  }
}

function loadMissingProfiles(userIds) {
  const generation = sessionGeneration;
  for (const uid of new Set(userIds)) {
    if (!uid || profileCache.has(uid) || pendingProfiles.has(uid)) continue;
    const pending = getDoc(doc(db, "users", uid))
      .then((snapshot) => {
        if (generation !== sessionGeneration || !snapshot.exists()) return;
        profileCache.set(uid, snapshot.data());
        renderConversations();
        renderNotifications();
        if (activeConversation) {
          document.querySelector("#conversation-title").textContent = conversationTitle(activeConversation);
          renderMessages();
        }
      })
      .catch((error) => console.error("Could not load profile:", error))
      .finally(() => {
        if (pendingProfiles.get(uid) === pending) pendingProfiles.delete(uid);
      });
    pendingProfiles.set(uid, pending);
  }
}

function subscribeToList(key, listQuery) {
  const unsubscribe = onSnapshot(listQuery, (snapshot) => {
    conversationLists[key] = snapshot.docs.map((item) => {
      const conversation = { id: item.id, ...item.data() };
      conversationCache.set(item.id, conversation);
      if (activeConversation?.id === item.id) {
        activeConversation = conversation;
        document.querySelector("#conversation-title").textContent = conversationTitle(conversation);
      }
      return conversation;
    });
    loadMissingProfiles(conversationLists[key].flatMap((conversation) => conversation.members));
    renderConversations();
  }, (error) => {
    console.error(`Could not load ${key} conversations:`, error);
    setStatus(`Could not load ${key} conversations. ${readableError(error)}`);
  });
  conversationUnsubscribers.push(unsubscribe);
}

function subscribeToConversations() {
  const allConversations = collection(db, "conversations");
  subscribeToList("public", query(
    allConversations,
    where("type", "==", "room"),
    where("visibility", "==", "public")
  ));
  subscribeToList("private", query(
    allConversations,
    where("type", "==", "room"),
    where("visibility", "==", "private"),
    where("members", "array-contains", currentUser.uid)
  ));
  subscribeToList("direct", query(
    allConversations,
    where("type", "==", "dm"),
    where("members", "array-contains", currentUser.uid)
  ));
}

function renderConversations() {
  const lists = [
    ["#public-rooms", conversationLists.public],
    ["#private-rooms", conversationLists.private],
    ["#direct-messages", conversationLists.direct]
  ];

  for (const [selector, conversations] of lists) {
    const list = document.querySelector(selector);
    list.replaceChildren();
    const sorted = [...conversations].sort((a, b) => conversationTitle(a).localeCompare(conversationTitle(b)));
    for (const conversation of sorted) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = conversationTitle(conversation);
      button.title = button.textContent;
      button.classList.toggle("selected", activeConversation?.id === conversation.id);
      button.addEventListener("click", () => openConversation(conversation));
      item.append(button);
      list.append(item);
    }
  }
}

function renderReplyPreview() {
  const replyTarget = activeMessages.find((message) => message.id === replyToMessageId);
  if (!replyTarget) {
    replyToMessageId = null;
    replyPreview.hidden = true;
    return;
  }
  replyPreviewText.textContent = `Replying to @${profileName(replyTarget.senderId)}: ${replyTarget.text}`;
  replyPreview.hidden = false;
}

function renderMessages() {
  messagesList.replaceChildren();
  const byId = new Map(activeMessages.map((message) => [message.id, message]));

  for (const message of activeMessages) {
    const item = document.createElement("li");
    const heading = document.createElement("div");
    const name = document.createElement("strong");
    const time = document.createElement("time");
    const actions = document.createElement("div");
    const replyButton = document.createElement("button");
    const text = document.createElement("p");
    const reply = message.replyTo ? byId.get(message.replyTo) : null;

    heading.className = "message-heading";
    name.textContent = `@${profileName(message.senderId)}`;
    heading.append(name);
    if (message.createdAt) {
      time.dateTime = message.createdAt.toDate().toISOString();
      time.textContent = message.createdAt.toDate().toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit"
      });
      heading.append(time);
    }

    if (message.replyTo) {
      const quote = document.createElement("blockquote");
      quote.className = "reply-quote";
      quote.textContent = reply
        ? `@${profileName(reply.senderId)}: ${reply.text}`
        : "Original message is no longer available.";
      item.append(quote);
    }

    text.className = "message-text";
    text.textContent = message.text;
    actions.className = "message-actions";
    replyButton.type = "button";
    replyButton.textContent = "Reply";
    replyButton.addEventListener("click", () => {
      replyToMessageId = message.id;
      renderReplyPreview();
      messageInput.focus();
    });
    actions.append(replyButton);

    if (message.senderId === currentUser.uid) {
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.textContent = "Delete";
      deleteButton.addEventListener("click", async () => {
        if (!window.confirm("Delete this message?")) return;
        try {
          await deleteDoc(doc(db, "conversations", activeConversation.id, "messages", message.id));
        } catch (error) {
          console.error("Could not delete message:", error);
          setStatus(`Could not delete message. ${readableError(error)}`);
        }
      });
      actions.append(deleteButton);
    }

    item.append(heading, text, actions);
    messagesList.append(item);
  }

  messagesList.scrollTop = messagesList.scrollHeight;
  renderReplyPreview();
}

async function openConversation(conversation) {
  const generation = sessionGeneration;
  const opening = ++conversationGeneration;
  try {
    if (conversation.type === "room" && conversation.visibility === "public"
      && !conversation.members.includes(currentUser.uid)) {
      try {
        await updateDoc(doc(db, "conversations", conversation.id), {
          members: arrayUnion(currentUser.uid)
        });
        if (generation !== sessionGeneration || opening !== conversationGeneration) return;
        conversation = conversationCache.get(conversation.id) ?? conversation;
        if (!conversation.members.includes(currentUser.uid)) {
          conversation = { ...conversation, members: [...conversation.members, currentUser.uid] };
        }
      } catch (error) {
        console.error("Could not join public room:", error);
      }
      if (generation !== sessionGeneration || opening !== conversationGeneration) return;
    }

    messageUnsubscribe?.();
    activeConversation = conversation;
    activeMessages = [];
    replyToMessageId = null;
    document.querySelector("#empty-state").hidden = true;
    document.querySelector("#conversation-view").hidden = false;
    document.querySelector("#conversation-title").textContent = conversationTitle(conversation);
    renderConversations();
    renderMessages();
    setStatus("Loading messages…");

    const recentMessages = query(
      collection(db, "conversations", conversation.id, "messages"),
      orderBy("createdAt", "desc"),
      limit(100)
    );
    messageUnsubscribe = onSnapshot(recentMessages, (snapshot) => {
      if (generation !== sessionGeneration || opening !== conversationGeneration
        || activeConversation?.id !== conversation.id) return;
      activeMessages = snapshot.docs.reverse().map((item) => ({ id: item.id, ...item.data() }));
      loadMissingProfiles(activeMessages.map((message) => message.senderId));
      renderMessages();
      const viewingOnly = activeConversation.type === "room"
        && activeConversation.visibility === "public"
        && !activeConversation.members.includes(currentUser.uid);
      setStatus(viewingOnly
        ? `Viewing ${conversationTitle(activeConversation)} (not joined for notifications)`
        : `Connected to ${conversationTitle(activeConversation)}`);
    }, (error) => {
      if (generation !== sessionGeneration || opening !== conversationGeneration) return;
      console.error("Could not load messages:", error);
      setStatus(`Could not load messages. ${readableError(error)}`);
    });
  } catch (error) {
    if (generation !== sessionGeneration || opening !== conversationGeneration) return;
    console.error("Could not open conversation:", error);
    setStatus(`Could not open conversation. ${readableError(error)}`);
  }
}

function subscribeToNotifications() {
  const recentNotifications = query(
    collection(db, "users", currentUser.uid, "notifications"),
    orderBy("createdAt", "desc"),
    limit(50)
  );
  notificationUnsubscribe = onSnapshot(recentNotifications, (snapshot) => {
    const nextNotifications = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    if (!firstNotificationSnapshot) {
      for (const notification of nextNotifications) {
        if (!notificationItems.some((previous) => previous.id === notification.id) && !notification.read) {
          setStatus(`New message from @${notification.senderName}: ${notification.text}`);
        }
      }
    }
    notificationItems = nextNotifications;
    firstNotificationSnapshot = false;
    renderNotifications();
  }, (error) => {
    console.error("Could not load notifications:", error);
    setStatus(`Could not load notifications. ${readableError(error)}`);
  });
}

function renderNotifications() {
  const unreadCount = notificationItems.filter((item) => !item.read).length;
  notificationCount.textContent = String(unreadCount);
  notificationList.replaceChildren();

  if (notificationItems.length === 0) {
    const empty = document.createElement("li");
    empty.textContent = "No recent activity.";
    notificationList.append(empty);
    return;
  }

  for (const notification of notificationItems) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const conversation = conversationCache.get(notification.conversationId);
    button.type = "button";
    button.classList.toggle("unread", !notification.read);
    button.textContent = `${notification.senderName} in ${conversation ? conversationTitle(conversation) : "a conversation"}: ${notification.text}`;
    button.addEventListener("click", async () => {
      try {
        await updateDoc(doc(db, "users", currentUser.uid, "notifications", notification.id), {
          read: true
        });
        const target = conversationCache.get(notification.conversationId)
          ?? await getConversation(notification.conversationId);
        if (target) await openConversation(target);
        notificationsPanel.hidden = true;
        document.querySelector("#toggle-notifications").setAttribute("aria-expanded", "false");
      } catch (error) {
        console.error("Could not open notification:", error);
        setStatus(`Could not open notification. ${readableError(error)}`);
      }
    });
    item.append(button);
    notificationList.append(item);
  }
}

async function getConversation(conversationId) {
  const snapshot = await getDoc(doc(db, "conversations", conversationId));
  if (!snapshot.exists()) return null;
  const conversation = { id: snapshot.id, ...snapshot.data() };
  conversationCache.set(conversation.id, conversation);
  return conversation;
}

async function findUser(username) {
  const usernameSnapshot = await getDoc(doc(db, "usernames", username));
  if (!usernameSnapshot.exists()) return null;
  const userSnapshot = await getDoc(doc(db, "users", usernameSnapshot.data().uid));
  if (!userSnapshot.exists()) return null;
  profileCache.set(userSnapshot.id, userSnapshot.data());
  return { uid: userSnapshot.id, ...userSnapshot.data() };
}

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const action = event.submitter?.value;
  const email = emailInput.value.trim();
  const passcode = passcodeInput.value;
  setAuthStatus("");

  if (action === "create") {
    const username = normalizeUsername(usernameInput.value);
    if (!validUsername(username)) {
      setAuthStatus("Username must be 3–20 lowercase letters, numbers, or underscores.");
      return;
    }
    if (passcode.length < 10) {
      setAuthStatus("Choose a passcode with at least 10 characters.");
      return;
    }

    signupInProgress = true;
    let credential;
    try {
      credential = await createUserWithEmailAndPassword(auth, email, passcode);
    } catch (error) {
      signupInProgress = false;
      setAuthStatus(readableError(error));
      return;
    }

    try {
      await runTransaction(db, async (transaction) => {
        const usernameRef = doc(db, "usernames", username);
        const usernameSnapshot = await transaction.get(usernameRef);
        if (usernameSnapshot.exists()) {
          throw new Error("That username is already taken. Choose another one.");
        }
        transaction.set(usernameRef, { uid: credential.user.uid });
        transaction.set(doc(db, "users", credential.user.uid), {
          username,
          createdAt: serverTimestamp()
        });
      });
    } catch (error) {
      try {
        await deleteUser(credential.user);
      } catch (cleanupError) {
        console.error("Could not remove incomplete account:", cleanupError);
        setAuthStatus(`Account setup failed and needs cleanup. ${readableError(error)}`);
        signupInProgress = false;
        return;
      }
      signupInProgress = false;
      setAuthStatus(readableError(error));
      return;
    }

    signupInProgress = false;
    await activateUser(credential.user);
    return;
  }

  if (action === "signin") {
    try {
      const credential = await signInWithEmailAndPassword(auth, email, passcode);
      await activateUser(credential.user);
    } catch (error) {
      console.error("Could not sign in:", error);
      setAuthStatus(readableError(error));
    }
  }
});

authForm.querySelector('[value="create"]').addEventListener("click", () => {
  usernameInput.hidden = false;
});
authForm.querySelector('[value="signin"]').addEventListener("click", () => {
  usernameInput.hidden = true;
});

document.querySelector("#reset-passcode").addEventListener("click", async () => {
  const email = emailInput.value.trim();
  if (!email) {
    setAuthStatus("Enter your account email first, then request a reset email.");
    return;
  }
  try {
    await sendPasswordResetEmail(auth, email);
    setAuthStatus("If an account exists for that email, Firebase will send a passcode reset link.");
  } catch (error) {
    console.error("Could not send passcode reset email:", error);
    setAuthStatus(readableError(error));
  }
});

document.querySelector("#sign-out").addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Could not sign out:", error);
    setStatus(`Could not sign out. ${readableError(error)}`);
  }
});

document.querySelector("#toggle-notifications").addEventListener("click", (event) => {
  notificationsPanel.hidden = !notificationsPanel.hidden;
  event.currentTarget.setAttribute("aria-expanded", String(!notificationsPanel.hidden));
});

document.querySelector("#create-room").addEventListener("click", () => {
  roomForm.reset();
  roomInvitesInput.hidden = true;
  roomStatus.textContent = "";
  roomDialog.showModal();
});

roomVisibilityInput.addEventListener("change", () => {
  roomInvitesInput.hidden = roomVisibilityInput.value !== "private";
});
roomInvitesInput.hidden = true;

document.querySelector("#cancel-room").addEventListener("click", () => roomDialog.close());

roomForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = roomNameInput.value.trim();
  const visibility = roomVisibilityInput.value;
  if (!name || name.length > 50) {
    roomStatus.textContent = "Room names must be between 1 and 50 characters.";
    return;
  }

  try {
    const memberIds = [currentUser.uid];
    if (visibility === "private") {
      const inviteNames = [...new Set(roomInvitesInput.value.split(",")
        .map(normalizeUsername)
        .filter(Boolean))];
      for (const inviteName of inviteNames) {
        if (!validUsername(inviteName)) {
          throw new Error(`"${inviteName}" is not a valid username.`);
        }
        const invitedUser = await findUser(inviteName);
        if (!invitedUser) throw new Error(`No account found for @${inviteName}.`);
        if (!memberIds.includes(invitedUser.uid)) memberIds.push(invitedUser.uid);
      }
    }
    if (memberIds.length > 50) throw new Error("A room can have at most 50 members.");

    const conversationRef = await addDoc(collection(db, "conversations"), {
      type: "room",
      visibility,
      name,
      createdBy: currentUser.uid,
      members: memberIds,
      createdAt: serverTimestamp()
    });
    roomDialog.close();
    await openConversation({
      id: conversationRef.id,
      type: "room",
      visibility,
      name,
      createdBy: currentUser.uid,
      members: memberIds
    });
  } catch (error) {
    console.error("Could not create room:", error);
    roomStatus.textContent = readableError(error);
  }
});

document.querySelector("#dm-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = normalizeUsername(document.querySelector("#dm-username").value);
  if (!validUsername(username)) {
    setStatus("Enter a username containing 3–20 lowercase letters, numbers, or underscores.");
    return;
  }

  try {
    const recipient = await findUser(username);
    if (!recipient) throw new Error(`No account found for @${username}.`);
    if (recipient.uid === currentUser.uid) throw new Error("You cannot start a DM with yourself.");

    const existingConversations = await getDocs(query(
      collection(db, "conversations"),
      where("type", "==", "dm"),
      where("members", "array-contains", currentUser.uid)
    ));
    let conversation = existingConversations.docs
      .map((item) => ({ id: item.id, ...item.data() }))
      .find((item) => item.members.includes(recipient.uid));
    if (!conversation) {
      const members = [
        { uid: currentUser.uid, username: currentProfile.username },
        recipient
      ].sort((a, b) => a.username < b.username ? -1 : 1);
      const conversationRef = doc(db, "conversations", `dm:${members[0].username}:${members[1].username}`);
      conversation = await runTransaction(db, async (transaction) => {
        const existing = await transaction.get(conversationRef);
        if (existing.exists()) return { id: conversationRef.id, ...existing.data() };
        const data = {
          type: "dm",
          createdBy: currentUser.uid,
          members: members.map((member) => member.uid),
          createdAt: serverTimestamp()
        };
        transaction.set(conversationRef, data);
        return { id: conversationRef.id, ...data };
      });
    }
    document.querySelector("#dm-username").value = "";
    await openConversation(conversation);
  } catch (error) {
    console.error("Could not start DM:", error);
    setStatus(`Could not start DM. ${readableError(error)}`);
  }
});

document.querySelector("#cancel-reply").addEventListener("click", () => {
  replyToMessageId = null;
  renderReplyPreview();
});

document.querySelectorAll("[data-emoji]").forEach((button) => {
  button.addEventListener("click", () => {
    const start = messageInput.selectionStart;
    const end = messageInput.selectionEnd;
    messageInput.setRangeText(button.dataset.emoji, start, end, "end");
    messageInput.focus();
  });
});

document.querySelector("#message-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !activeConversation) return;
  if (text.length > 500) {
    setStatus("Messages can be up to 500 characters.");
    return;
  }

  const sendButton = document.querySelector("#send");
  sendButton.disabled = true;
  try {
    const batch = writeBatch(db);
    const messageRef = doc(collection(db, "conversations", activeConversation.id, "messages"));
    batch.set(messageRef, {
      senderId: currentUser.uid,
      text,
      replyTo: replyToMessageId,
      createdAt: serverTimestamp()
    });

    const recipients = [...new Set(activeConversation.members)]
      .filter((memberId) => memberId !== currentUser.uid);
    for (const recipientId of recipients) {
      const notificationRef = doc(collection(db, "users", recipientId, "notifications"));
      batch.set(notificationRef, {
        conversationId: activeConversation.id,
        messageId: messageRef.id,
        senderId: currentUser.uid,
        senderName: currentProfile.username,
        text,
        createdAt: serverTimestamp(),
        read: false
      });
    }

    await batch.commit();
    messageInput.value = "";
    replyToMessageId = null;
    renderReplyPreview();
    messageInput.focus();
  } catch (error) {
    console.error("Could not send message:", error);
    setStatus(`Message not sent. ${readableError(error)}`);
  } finally {
    sendButton.disabled = false;
  }
});

onAuthStateChanged(auth, async (user) => {
  if (signupInProgress) return;
  if (!user) {
    resetSessionView();
    return;
  }
  await activateUser(user);
});
