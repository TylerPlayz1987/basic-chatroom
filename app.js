import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  EmailAuthProvider,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  addDoc,
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  endAt,
  arrayUnion,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAt,
  updateDoc,
  where,
  writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  connectDatabaseEmulator,
  getDatabase,
  onValue,
  ref,
  set
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyCt9VpVgfBJ9BQBDGo_U5ETx2ZS5cM4U-E",
  authDomain: "basic-chatroom1987.firebaseapp.com",
  projectId: "basic-chatroom1987",
  databaseURL: "https://basic-chatroom1987-default-rtdb.firebaseio.com/",
  appId: "1:861793890487:web:140eaa434b2be76a7cdd32"
};

const useEmulators = new URLSearchParams(window.location.search).get("emulator") === "1";
if (useEmulators && !["localhost", "127.0.0.1"].includes(window.location.hostname)) {
  throw new Error("Emulator mode is only available on localhost or 127.0.0.1.");
}
const app = initializeApp(useEmulators ? { ...firebaseConfig, projectId: "demo-basic-chatroom" } : firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const realtimeDb = getDatabase(app, useEmulators
  ? "https://demo-basic-chatroom-default-rtdb.firebaseio.com"
  : firebaseConfig.databaseURL);
if (useEmulators) {
  connectAuthEmulator(auth, `http://${window.location.hostname}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, window.location.hostname, 8080);
  connectDatabaseEmulator(realtimeDb, window.location.hostname, 9000);
}

const warningOwnerUid = "dZ8Y99tusqeQHyMim1MM8xLww7z2";
const quotaWarningRef = ref(realtimeDb, "quotaWarning");
const quotaWarning = document.querySelector("#quota-warning");
const quotaWarningText = document.querySelector("#quota-warning-text");
const quotaControls = document.querySelector("#quota-controls");
const quotaToggle = document.querySelector("#quota-warning-toggle");
const quotaControlStatus = document.querySelector("#quota-control-status");
let quotaWarningEnabled = false;
let quotaWarningLoaded = false;
let quotaWarningSaving = false;
let quotaWarningDismissed = false;

function updateQuotaControls() {
  quotaControls.hidden = auth.currentUser?.uid !== warningOwnerUid;
  quotaToggle.disabled = !quotaWarningLoaded || quotaWarningSaving;
  quotaToggle.textContent = quotaWarningEnabled ? "Turn quota warning off" : "Turn quota warning on";
  quotaToggle.setAttribute("aria-pressed", String(quotaWarningEnabled));
}

onValue(quotaWarningRef, (snapshot) => {
  const value = snapshot.val();
  if (value !== null && typeof value !== "boolean") {
    quotaWarningLoaded = false;
    quotaWarning.hidden = false;
    quotaWarningText.textContent = "The chatroom's service warning could not be loaded. Please contact the site owner.";
    quotaControlStatus.textContent = "Invalid warning data. Check the Realtime Database.";
  } else {
    quotaWarningLoaded = true;
    if (value === true && !quotaWarningEnabled) quotaWarningDismissed = false;
    quotaWarningEnabled = value === true;
    quotaWarningText.textContent = "The chatroom has reached its daily Firebase usage limit. Some features may not work until the quota resets around midnight Pacific time. Please try again afterward.";
    quotaWarning.hidden = !quotaWarningEnabled || quotaWarningDismissed;
    quotaControlStatus.textContent = "";
  }
  updateQuotaControls();
}, (error) => {
  console.error("Could not load quota warning:", error);
  quotaWarningLoaded = false;
  quotaWarning.hidden = false;
  quotaWarningText.textContent = "The chatroom's service warning could not be loaded. Please contact the site owner.";
  quotaControlStatus.textContent = `Could not load warning controls. ${readableError(error)}`;
  updateQuotaControls();
});

document.querySelector("#dismiss-quota-warning").addEventListener("click", () => {
  quotaWarningDismissed = true;
  quotaWarning.hidden = true;
});

quotaToggle.addEventListener("click", async () => {
  if (auth.currentUser?.uid !== warningOwnerUid || !quotaWarningLoaded || quotaWarningSaving) return;
  quotaWarningSaving = true;
  quotaControlStatus.textContent = "Saving warning setting…";
  updateQuotaControls();
  try {
    await set(quotaWarningRef, !quotaWarningEnabled);
    quotaControlStatus.textContent = "Warning setting saved.";
  } catch (error) {
    console.error("Could not change quota warning:", error);
    quotaControlStatus.textContent = `Could not change warning. ${readableError(error)}`;
  } finally {
    quotaWarningSaving = false;
    updateQuotaControls();
  }
});

document.querySelector("#quota-owner-sign-out").addEventListener("click", async () => {
  try {
    await signOut(auth);
    resetSessionView();
    updateQuotaControls();
  } catch (error) {
    console.error("Could not sign out:", error);
    quotaControlStatus.textContent = `Could not sign out. ${readableError(error)}`;
  }
});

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
const notificationStatus = document.querySelector("#notification-status");
const markAllReadButton = document.querySelector("#mark-all-read");
const muteConversationButton = document.querySelector("#toggle-conversation-notifications");
const pingAlertsButton = document.querySelector("#toggle-ping-alerts");
const settingsDialog = document.querySelector("#settings-dialog");
const profileForm = document.querySelector("#profile-form");
const settingsUsername = document.querySelector("#settings-username");
const settingsDisplayName = document.querySelector("#settings-display-name");
const settingsCustomStatus = document.querySelector("#settings-custom-status");
const settingsShowStatusOnName = document.querySelector("#settings-show-status-on-name");
const settingsBio = document.querySelector("#settings-bio");
const settingsPhotoUrl = document.querySelector("#settings-photo-url");
const settingsDarkMode = document.querySelector("#settings-dark-mode");
const settingsColorTheme = document.querySelector("#settings-color-theme");
const settingsSearchable = document.querySelector("#settings-searchable");
const settingsSearchableNames = document.querySelector("#settings-searchable-names");
const settingsFirstName = document.querySelector("#settings-first-name");
const settingsLastName = document.querySelector("#settings-last-name");
const profileStatus = document.querySelector("#profile-status");
const passwordForm = document.querySelector("#password-form");
const passwordStatus = document.querySelector("#password-status");
const imageUrlInput = document.querySelector("#image-url");
const formatPicker = document.querySelector("#format-picker");
const formatToggle = document.querySelector("#toggle-format");
const roomDescriptionInput = document.querySelector("#room-description");
const discoverDialog = document.querySelector("#discover-dialog");
const discoverStatus = document.querySelector("#discover-status");
const discoverSearch = document.querySelector("#discover-search");
const publicRoomList = document.querySelector("#public-room-list");
const roomSettingsDialog = document.querySelector("#room-settings-dialog");
const roomSettingsStatus = document.querySelector("#room-settings-status");
const roomDetailsForm = document.querySelector("#room-details-form");
const roomAddForm = document.querySelector("#room-add-form");
const roomPermissionsForm = document.querySelector("#room-permissions-form");
const leaveRoomDialog = document.querySelector("#leave-room-dialog");
const confirmLeaveRoomButton = document.querySelector("#confirm-leave-room");
const deleteMessageDialog = document.querySelector("#delete-message-dialog");
const removeMemberDialog = document.querySelector("#remove-member-dialog");
const dmUsernameInput = document.querySelector("#dm-username");
const dmSearchStatus = document.querySelector("#dm-search-status");
const dmSearchResults = document.querySelector("#dm-search-results");
const profileDialog = document.querySelector("#profile-dialog");
const imageLinkDialog = document.querySelector("#image-link-dialog");
const roomMenuDialog = document.querySelector("#room-menu-dialog");

let currentUser = null;
let currentProfile = null;
let activeUid = null;
let sessionGeneration = 0;
let conversationGeneration = 0;
let authInProgress = false;
let setupUser = null;
let activeConversation = null;
let activeMessages = [];
let activeMessagesLoaded = false;
let unreadAtOpen = new Set();
let awaitingInitialUnread = false;
let retryConversationReads = false;
let replyToMessageId = null;
let messageUnsubscribe = null;
let notificationUnsubscribe = null;
let unreadNotificationUnsubscribe = null;
let notificationSettingsUnsubscribe = null;
let discoveryUnsubscribe = null;
let conversationUnsubscribers = [];
let discoveredRooms = [];
let roomDetailsInitial = null;
let roomPermissionsInitial = null;
let notificationItems = [];
let unreadNotificationItems = [];
let notificationSettingsLoaded = false;
let unreadNotificationsLoaded = false;
let markingAllRead = false;
let updatingMute = false;
let updatingPingAlerts = false;
let leavingRoom = false;
let pendingLeaveRoomId = null;
let pendingDeleteMessage = null;
let pendingMemberRemoval = null;
let removingMember = false;
let settingsLoadGeneration = 0;
let settingsDirectoryLoaded = false;
let settingsDirectoryInitial = null;
let dmSearchGeneration = 0;
let profileViewGeneration = 0;
let imageLinkBeforeEdit = "";
let imageLinkConfirmed = false;
let firstNotificationSnapshot = true;
const mutedConversations = new Set();
const pingAlertConversations = new Set();
const pendingConversationReads = new Set();
const profileCache = new Map();
const extraProfileUnsubscribers = new Map();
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
    "auth/user-not-found": "Email or passcode is incorrect. Check your details or reset your passcode.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/wrong-password": "The current passcode is incorrect.",
    "auth/requires-recent-login": "Please sign in again before changing your passcode.",
    "auth/too-many-requests": "Too many attempts. Wait a while and try again.",
    "auth/weak-password": "Choose a longer passcode.",
    "auth/password-does-not-meet-requirements": "This passcode does not meet the Firebase password policy.",
    "auth/operation-not-allowed": "Email/password accounts are not enabled in Firebase Authentication.",
    "auth/admin-restricted-operation": "Account creation is restricted in Firebase Authentication.",
    "auth/network-request-failed": "Could not reach Firebase Authentication. Check your connection and try again.",
    "auth/configuration-not-found": "Firebase Authentication is not configured for this project.",
    "auth/invalid-api-key": "The Firebase API key is invalid. Check the app configuration.",
    "auth/app-not-authorized": "This app is not authorized to use Firebase Authentication. Check the API key restrictions.",
    "auth/web-storage-unsupported": "Browser storage is blocked. Allow site data or open the hosted site directly.",
    "permission-denied": "You do not have permission to do that. Check that the Firestore rules are deployed.",
    "resource-exhausted": "Firebase reported a usage limit (resource-exhausted). Ask the site owner to check Firestore usage and quotas.",
    "unavailable": "Could not reach Firebase. Check your connection and try again."
  };
  return messages[error.code] ?? (error.code
    ? `${error.message || "Something went wrong."} (Error code: ${error.code})`
    : error.message ?? "Something went wrong. Check the browser console for details.");
}

function normalizeUsername(value) {
  return value.trim().toLowerCase();
}

function validUsername(value) {
  return /^[a-z0-9_]{3,20}$/.test(value);
}

function validImageUrl(value) {
  try {
    const url = new URL(value);
    return value.length <= 2048 && value.startsWith("https://") && !/\s/.test(value)
      && url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function hideSpoilers(text) {
  return text.replace(/\|\|[\s\S]+?\|\|/g, "[spoiler]");
}

function mentionsUsername(text, username) {
  if (typeof text !== "string" || !username) return false;
  const visibleText = text.replace(/\|\|[\s\S]+?\|\|/g, "");
  const mentions = visibleText.matchAll(/(?:^|[^a-z0-9_@])@([a-z0-9_]{3,20})(?![a-z0-9_])/gi);
  return [...mentions].some((match) => match[1].toLowerCase() === username.toLowerCase());
}

function renderEmphasis(container, text, appendPlain) {
  const pattern = /(\*\*|__|~~|\*)([\s\S]+?)\1/g;
  const tags = { "**": "strong", "*": "em", "__": "u", "~~": "s" };
  let position = 0;
  for (const match of text.matchAll(pattern)) {
    appendPlain(container, text.slice(position, match.index));
    const formatted = document.createElement(tags[match[1]]);
    renderEmphasis(formatted, match[2], appendPlain);
    container.append(formatted);
    position = match.index + match[0].length;
  }
  appendPlain(container, text.slice(position));
}

function renderFormattedText(container, text) {
  // Protect spoilers before parsing formatting so overlapping markers cannot reveal them.
  let marker = "\0spoiler:";
  while (text.includes(marker)) marker += ":";
  const spoilers = [];
  const protectedText = text.replace(/\|\|([\s\S]+?)\|\|/g, (match, content) => {
    const index = spoilers.push(content) - 1;
    return `${marker}${index}${marker}`;
  });

  function appendPlain(target, value) {
    let position = 0;
    let start;
    while ((start = value.indexOf(marker, position)) !== -1) {
      const end = value.indexOf(marker, start + marker.length);
      target.append(document.createTextNode(value.slice(position, start)));
      const button = document.createElement("button");
      const content = document.createElement("span");
      button.type = "button";
      button.className = "spoiler";
      button.textContent = "Reveal spoiler";
      content.textContent = spoilers[Number(value.slice(start + marker.length, end))];
      content.hidden = true;
      button.addEventListener("click", () => {
        content.hidden = !content.hidden;
        button.firstChild.textContent = content.hidden ? "Reveal spoiler" : "Hide spoiler: ";
        button.setAttribute("aria-expanded", String(!content.hidden));
      });
      button.setAttribute("aria-expanded", "false");
      button.append(content);
      target.append(button);
      position = end + marker.length;
    }
    target.append(document.createTextNode(value.slice(position)));
  }

  renderEmphasis(container, protectedText, appendPlain);
}

function profileName(uid) {
  return profileCache.get(uid)?.username ?? "Member";
}

function profileLabel(uid) {
  const profile = profileCache.get(uid);
  const name = profile?.displayName ? `${profile.displayName} (@${profile.username})` : `@${profileName(uid)}`;
  return profile?.customStatus && profile.showStatusOnName !== false ? `${name} — ${profile.customStatus}` : name;
}

function formatMessageTime(date, now = new Date()) {
  const day = (value) => Date.UTC(value.getFullYear(), value.getMonth(), value.getDate());
  const dayDifference = (day(now) - day(date)) / 86400000;
  const label = dayDifference === 0 ? "Today" : dayDifference === 1 ? "Yesterday"
    : date.toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });
  return `${label} at ${date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}

async function showProfile(uid) {
  const generation = sessionGeneration;
  const view = ++profileViewGeneration;
  document.querySelector("#view-profile-status").textContent = "Loading profile…";
  for (const id of ["#profile-username", "#profile-display-name", "#profile-custom-status", "#profile-bio"]) {
    document.querySelector(id).textContent = "";
  }
  const picture = document.querySelector("#profile-picture");
  picture.hidden = true;
  profileDialog.showModal();
  try {
    const snapshot = await getDoc(doc(db, "users", uid));
    if (generation !== sessionGeneration || view !== profileViewGeneration || !profileDialog.open) return;
    if (!snapshot.exists()) throw new Error("This profile is no longer available.");
    const profile = snapshot.data();
    document.querySelector("#profile-username").textContent = `@${profile.username}`;
    document.querySelector("#profile-display-name").textContent = profile.displayName || "Not set";
    document.querySelector("#profile-custom-status").textContent = profile.customStatus || "Not set";
    document.querySelector("#profile-bio").textContent = profile.bio || "Not set";
    if (profile.photoUrl && validImageUrl(profile.photoUrl)) {
      picture.src = profile.photoUrl;
      picture.hidden = false;
    }
    document.querySelector("#view-profile-status").textContent = "";
  } catch (error) {
    if (generation !== sessionGeneration || view !== profileViewGeneration || !profileDialog.open) return;
    console.error("Could not load profile:", error);
    document.querySelector("#view-profile-status").textContent = readableError(error);
  }
}

document.querySelector("#profile-picture").addEventListener("error", () => {
  document.querySelector("#profile-picture").hidden = true;
});
document.querySelector("#close-profile-dialog").addEventListener("click", () => profileDialog.close());
profileDialog.addEventListener("close", () => { profileViewGeneration++; });

function applyProfile(profile) {
  currentProfile = profile;
  profileCache.set(currentUser.uid, profile);
  currentUserLabel.textContent = profileLabel(currentUser.uid);
  document.documentElement.dataset.theme = profile.darkMode ? "dark" : "light";
  document.documentElement.dataset.colorTheme = profile.colorTheme ?? "blue";
}

function conversationTitle(conversation) {
  if (conversation.type === "room") return `# ${conversation.name}`;
  const otherUserId = conversation.members.find((memberId) => memberId !== currentUser.uid);
  return profileLabel(otherUserId);
}

function roomOwners(room) {
  return room.owners ?? [room.createdBy];
}

function roomAdmins(room) {
  return room.admins ?? [];
}

function canManageRoom(room, permission) {
  return roomOwners(room).includes(currentUser.uid)
    || (roomAdmins(room).includes(currentUser.uid) && room.adminPermissions?.[permission] === true);
}

function updateConversationView() {
  const isRoom = activeConversation?.type === "room";
  muteConversationButton.hidden = !activeConversation;
  muteConversationButton.disabled = !activeConversation || !notificationSettingsLoaded || updatingMute;
  const muted = activeConversation ? mutedConversations.has(activeConversation.id) : false;
  muteConversationButton.textContent = muted ? "Unmute notifications" : "Mute notifications";
  muteConversationButton.setAttribute("aria-pressed", String(muted));
  pingAlertsButton.hidden = !activeConversation;
  pingAlertsButton.disabled = !activeConversation || !notificationSettingsLoaded || updatingPingAlerts;
  const pingEnabled = activeConversation ? pingAlertConversations.has(activeConversation.id) : false;
  pingAlertsButton.textContent = pingEnabled ? "Disable ping alerts" : "Enable ping alerts";
  pingAlertsButton.setAttribute("aria-pressed", String(pingEnabled));
  document.querySelector("#open-room-settings").hidden = !isRoom;
  document.querySelector("#leave-room").hidden = !isRoom;
  document.querySelector("#conversation-description").textContent = isRoom
    ? activeConversation.description ?? "" : "";
  if (activeConversation) {
    const title = document.querySelector("#conversation-title");
    if (isRoom) {
      title.textContent = conversationTitle(activeConversation);
    } else {
      const uid = activeConversation.members.find((memberId) => memberId !== currentUser.uid);
      const name = document.createElement("button");
      name.type = "button";
      name.className = "profile-link";
      name.textContent = conversationTitle(activeConversation);
      name.addEventListener("click", () => showProfile(uid));
      title.replaceChildren(name);
    }
  }
}

function closeConversation(message) {
  messageUnsubscribe?.();
  messageUnsubscribe = null;
  activeConversation = null;
  activeMessages = [];
  activeMessagesLoaded = false;
  unreadAtOpen.clear();
  awaitingInitialUnread = false;
  replyToMessageId = null;
  setFormatPickerOpen(false);
  messagesList.replaceChildren();
  document.querySelector("#empty-state").hidden = false;
  document.querySelector("#conversation-view").hidden = true;
  if (roomSettingsDialog.open) roomSettingsDialog.close();
  if (leaveRoomDialog.open) leaveRoomDialog.close();
  if (deleteMessageDialog.open) deleteMessageDialog.close();
  if (removeMemberDialog.open) removeMemberDialog.close();
  if (profileDialog.open) profileDialog.close();
  if (imageLinkDialog.open) imageLinkDialog.close();
  if (roomMenuDialog.open) roomMenuDialog.close();
  pendingDeleteMessage = null;
  pendingMemberRemoval = null;
  syncExtraProfiles();
  updateConversationView();
  renderConversations();
  if (message) setStatus(message);
}

function clearSessionListeners() {
  messageUnsubscribe?.();
  notificationUnsubscribe?.();
  unreadNotificationUnsubscribe?.();
  notificationSettingsUnsubscribe?.();
  discoveryUnsubscribe?.();
  conversationUnsubscribers.forEach((unsubscribe) => unsubscribe());
  extraProfileUnsubscribers.forEach((unsubscribe) => unsubscribe());
  extraProfileUnsubscribers.clear();
  pendingProfiles.clear();
  messageUnsubscribe = null;
  notificationUnsubscribe = null;
  unreadNotificationUnsubscribe = null;
  notificationSettingsUnsubscribe = null;
  discoveryUnsubscribe = null;
  discoveredRooms = [];
  conversationUnsubscribers = [];
}

function resetSessionView() {
  sessionGeneration++;
  conversationGeneration++;
  settingsLoadGeneration++;
  settingsDirectoryLoaded = false;
  dmSearchGeneration++;
  dmUsernameInput.value = "";
  dmSearchResults.replaceChildren();
  dmSearchStatus.textContent = "";
  clearSessionListeners();
  activeUid = null;
  currentUser = null;
  currentProfile = null;
  setupUser = null;
  emailInput.hidden = false;
  emailInput.disabled = false;
  passcodeInput.hidden = false;
  passcodeInput.disabled = false;
  usernameInput.hidden = false;
  document.querySelector("#auth-actions").hidden = false;
  document.querySelector("#profile-setup-actions").hidden = true;
  document.querySelector("#create-account").type = "submit";
  document.querySelector("#sign-in").type = "submit";
  document.querySelector("#finish-profile-setup").type = "button";
  document.querySelector("#reset-passcode").hidden = false;
  document.documentElement.dataset.theme = "light";
  document.documentElement.dataset.colorTheme = "blue";
  if (settingsDialog.open) settingsDialog.close();
  if (roomSettingsDialog.open) roomSettingsDialog.close();
  if (discoverDialog.open) discoverDialog.close();
  if (leaveRoomDialog.open) leaveRoomDialog.close();
  if (deleteMessageDialog.open) deleteMessageDialog.close();
  if (removeMemberDialog.open) removeMemberDialog.close();
  if (profileDialog.open) profileDialog.close();
  if (imageLinkDialog.open) imageLinkDialog.close();
  if (roomMenuDialog.open) roomMenuDialog.close();
  pendingDeleteMessage = null;
  pendingMemberRemoval = null;
  passwordForm.reset();
  imageUrlInput.value = "";
  document.querySelector("#open-image-link").textContent = "Image";
  activeConversation = null;
  activeMessages = [];
  activeMessagesLoaded = false;
  unreadAtOpen.clear();
  awaitingInitialUnread = false;
  replyToMessageId = null;
  setFormatPickerOpen(false);
  notificationItems = [];
  unreadNotificationItems = [];
  notificationSettingsLoaded = false;
  unreadNotificationsLoaded = false;
  markingAllRead = false;
  updatingMute = false;
  updatingPingAlerts = false;
  mutedConversations.clear();
  pingAlertConversations.clear();
  pendingConversationReads.clear();
  retryConversationReads = false;
  notificationStatus.textContent = "";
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
  updateConversationView();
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
    if (generation !== sessionGeneration || (authInProgress && auth.currentUser?.uid !== user.uid)) return;
    if (!profileSnapshot.exists()) {
      showProfileSetup(user);
      return;
    }

    applyProfile(profileSnapshot.data());
    setAuthStatus("");
    authPanel.hidden = true;
    chatApp.hidden = false;
    setStatus("Loading chat…");

    profileCache.set(user.uid, currentProfile);
    subscribeToConversations();
    subscribeToNotificationSettings(user.uid);
    syncExtraProfiles();
    setStatus("Connected");
  } catch (error) {
    if (generation !== sessionGeneration || (authInProgress && auth.currentUser?.uid !== user.uid)) return;
    console.error("Could not initialize the chat session:", error);
    setAuthStatus(readableError(error));
    if (user.uid === warningOwnerUid && auth.currentUser?.uid === user.uid) {
      passcodeInput.value = "";
      updateQuotaControls();
      return;
    }
    await signOut(auth);
  }
}

function refreshProfileViews() {
  if (!currentUser) return;
  renderConversations();
  if (activeConversation) {
    updateConversationView();
    renderMessages({ preserveScroll: true });
    if (roomSettingsDialog.open && activeConversation.type === "room") renderRoomSettings();
  }
}

function syncExtraProfiles() {
  if (!currentUser) return;
  const generation = sessionGeneration;
  const needed = new Set([
    currentUser.uid,
    ...conversationLists.direct.flatMap((conversation) => conversation.members),
    ...(activeConversation?.members ?? []),
    ...activeMessages.map((message) => message.senderId)
  ]);
  for (const [uid, unsubscribe] of extraProfileUnsubscribers) {
    if (!needed.has(uid)) {
      unsubscribe();
      extraProfileUnsubscribers.delete(uid);
    }
  }
  for (const uid of needed) {
    if (extraProfileUnsubscribers.has(uid)) continue;
    const unsubscribe = onSnapshot(doc(db, "users", uid), (snapshot) => {
      if (generation !== sessionGeneration) return;
      if (snapshot.exists()) {
        profileCache.set(uid, snapshot.data());
        if (uid === currentUser?.uid) applyProfile(snapshot.data());
      } else {
        profileCache.delete(uid);
      }
      refreshProfileViews();
    }, (error) => {
      if (generation !== sessionGeneration) return;
      console.error("Could not load a conversation profile:", error);
      setStatus(`Could not load a conversation profile. ${readableError(error)}`);
    });
    extraProfileUnsubscribers.set(uid, unsubscribe);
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
          updateConversationView();
          renderMessages({ preserveScroll: true });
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
  const generation = sessionGeneration;
  const unsubscribe = onSnapshot(listQuery, (snapshot) => {
    if (generation !== sessionGeneration) return;
    const previous = conversationLists[key];
    conversationLists[key] = snapshot.docs.map((item) => {
      const conversation = { id: item.id, ...item.data() };
      conversationCache.set(item.id, conversation);
      if (activeConversation?.id === item.id) {
        activeConversation = conversation;
        document.querySelector("#conversation-title").textContent = conversationTitle(conversation);
      }
      return conversation;
    });
    if (activeConversation) {
      const updated = conversationLists[key].find((item) => item.id === activeConversation.id);
      if (updated) {
        activeConversation = updated;
        updateConversationView();
        if (roomSettingsDialog.open && updated.type === "room") renderRoomSettings();
      } else if (previous.some((item) => item.id === activeConversation.id)) {
        closeConversation("You are no longer a member of this conversation.");
      }
    }
    syncExtraProfiles();
    loadMissingProfiles(conversationLists[key].flatMap((conversation) => conversation.members));
    renderConversations();
  }, (error) => {
    if (generation !== sessionGeneration) return;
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
    where("visibility", "==", "public"),
    where("members", "array-contains", currentUser.uid)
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
  const unreadConversations = new Set(unreadNotificationItems.map((item) => item.conversationId));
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
      const unread = unreadNotificationsLoaded && unreadConversations.has(conversation.id);
      const muted = mutedConversations.has(conversation.id);
      button.classList.toggle("unread", unread);
      button.classList.toggle("muted", muted);
      if (unread || muted) {
        button.setAttribute("aria-label", `${button.textContent} (${[
          unread ? "unread messages" : "", muted ? "muted" : ""
        ].filter(Boolean).join(", ")})`);
      }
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
  replyPreviewText.textContent = `Replying to ${profileLabel(replyTarget.senderId)}: ${hideSpoilers(replyTarget.text)}`;
  replyPreview.hidden = false;
}

function renderMessages({ preserveScroll = false } = {}) {
  const scrollTop = messagesList.scrollTop;
  messagesList.replaceChildren();
  const byId = new Map(activeMessages.map((message) => [message.id, message]));

  for (const message of activeMessages) {
    const item = document.createElement("li");
    item.classList.toggle("mentioned", mentionsUsername(message.text, currentProfile?.username));
    const heading = document.createElement("div");
    const name = document.createElement("button");
    const time = document.createElement("time");
    const actions = document.createElement("div");
    const replyButton = document.createElement("button");
    const text = document.createElement("p");
    const reply = message.replyTo ? byId.get(message.replyTo) : null;

    heading.className = "message-heading";
    const photoUrl = profileCache.get(message.senderId)?.photoUrl;
    if (photoUrl && validImageUrl(photoUrl)) {
      const avatar = document.createElement("img");
      avatar.className = "avatar";
      avatar.alt = "";
      avatar.referrerPolicy = "no-referrer";
      avatar.loading = "lazy";
      avatar.src = photoUrl;
      avatar.addEventListener("error", () => avatar.remove());
      heading.append(avatar);
    }
    name.textContent = profileLabel(message.senderId);
    name.type = "button";
    name.className = "profile-link";
    name.addEventListener("click", () => showProfile(message.senderId));
    heading.append(name);
    if (message.createdAt) {
      const date = message.createdAt.toDate();
      time.dateTime = date.toISOString();
      time.textContent = formatMessageTime(date);
      heading.append(time);
    }

    if (message.replyTo) {
      const quote = document.createElement("blockquote");
      quote.className = "reply-quote";
      quote.textContent = reply
        ? `${profileLabel(reply.senderId)}: ${hideSpoilers(reply.text)}`
        : "Original message is no longer available.";
      item.append(quote);
    }

    text.className = "message-text";
    renderFormattedText(text, message.text);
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
      deleteButton.addEventListener("click", () => {
        pendingDeleteMessage = {
          conversationId: activeConversation.id,
          messageId: message.id,
          generation: sessionGeneration
        };
        deleteMessageDialog.showModal();
      });
      actions.append(deleteButton);
    }

    item.append(heading, text);
    if (message.imageUrl && validImageUrl(message.imageUrl)) {
      const image = document.createElement("img");
      image.className = "message-image";
      image.alt = "Image shared in chat";
      image.referrerPolicy = "no-referrer";
      image.loading = "lazy";
      image.src = message.imageUrl;
      image.addEventListener("error", () => {
        image.alt = "Could not load the shared image.";
      });
      item.append(image);
    }
    item.append(actions);
    messagesList.append(item);
  }

  messagesList.scrollTop = preserveScroll ? scrollTop : messagesList.scrollHeight;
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
    } else if (!conversation.members.includes(currentUser.uid)) {
      throw new Error("Join this room before opening it.");
    }

    if (deleteMessageDialog.open) deleteMessageDialog.close();
    if (removeMemberDialog.open) removeMemberDialog.close();
    pendingDeleteMessage = null;
    pendingMemberRemoval = null;
    messageUnsubscribe?.();
    activeConversation = conversation;
    activeMessages = [];
    activeMessagesLoaded = false;
    unreadAtOpen = new Set();
    awaitingInitialUnread = true;
    if (unreadNotificationUnsubscribe) subscribeToUnreadNotifications();
    replyToMessageId = null;
    setFormatPickerOpen(false);
    document.querySelector("#empty-state").hidden = true;
    document.querySelector("#conversation-view").hidden = false;
    updateConversationView();
    syncExtraProfiles();
    renderConversations();
    renderMessages();
    setStatus("Loading messages…");

    const recentMessages = query(
      collection(db, "conversations", conversation.id, "messages"),
      orderBy("createdAt", "desc"),
      limit(100)
    );
    messageUnsubscribe = onSnapshot(recentMessages, { includeMetadataChanges: true }, (snapshot) => {
      if (generation !== sessionGeneration || opening !== conversationGeneration
        || activeConversation?.id !== conversation.id) return;
      activeMessages = snapshot.docs.reverse().map((item) => ({ id: item.id, ...item.data() }));
      activeMessagesLoaded = !snapshot.metadata.fromCache;
      syncExtraProfiles();
      loadMissingProfiles(activeMessages.map((message) => message.senderId));
      renderMessages();
      markOpenConversationRead();
      const viewingOnly = activeConversation.type === "room"
        && activeConversation.visibility === "public"
        && !activeConversation.members.includes(currentUser.uid);
      setStatus(viewingOnly
        ? `Viewing ${conversationTitle(activeConversation)} (not joined for notifications)`
        : `Connected to ${conversationTitle(activeConversation)}`);
    }, (error) => {
      if (generation !== sessionGeneration || opening !== conversationGeneration) return;
      console.error("Could not load messages:", error);
      if (error.code === "permission-denied" && activeConversation?.id === conversation.id) {
        closeConversation("You no longer have access to this conversation.");
        return;
      }
      setStatus(`Could not load messages. ${readableError(error)}`);
    });
  } catch (error) {
    if (generation !== sessionGeneration || opening !== conversationGeneration) return;
    console.error("Could not open conversation:", error);
    setStatus(`Could not open conversation. ${readableError(error)}`);
  }
}

function subscribeToNotificationSettings(uid) {
  notificationSettingsUnsubscribe = onSnapshot(
    collection(db, "users", uid, "notificationSettings"),
    (snapshot) => {
      mutedConversations.clear();
      pingAlertConversations.clear();
      snapshot.forEach((setting) => {
        if (setting.data().muted === true) mutedConversations.add(setting.id);
        if (setting.data().pingAlerts === true) pingAlertConversations.add(setting.id);
      });
      notificationSettingsLoaded = true;
      if (!notificationUnsubscribe) subscribeToNotifications();
      updateConversationView();
      renderNotifications();
      renderConversations();
    },
    (error) => {
      console.error("Could not load notification settings:", error);
      notificationSettingsLoaded = false;
      updateConversationView();
      renderNotifications();
      renderConversations();
      notificationStatus.textContent = `Could not load notification settings. ${readableError(error)}`;
      setStatus(`Could not load notification settings. ${readableError(error)}`);
    }
  );
}

function subscribeToNotifications() {
  const notifications = collection(db, "users", currentUser.uid, "notifications");
  const recentNotifications = query(
    notifications,
    orderBy("createdAt", "desc"),
    limit(50)
  );
  notificationUnsubscribe = onSnapshot(recentNotifications, (snapshot) => {
    const nextNotifications = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    if (!firstNotificationSnapshot) {
      for (const notification of nextNotifications) {
        if (!notificationItems.some((previous) => previous.id === notification.id)
          && notificationSettingsLoaded
          && !mutedConversations.has(notification.conversationId)) {
          if (!notification.read) {
            setStatus(`New message from @${notification.senderName}: ${hideSpoilers(notification.text)}`);
          }
          if (pingAlertConversations.has(notification.conversationId)
            && mentionsUsername(notification.text, currentProfile?.username)
            && window.Notification?.permission === "granted") {
            try {
              const alert = new window.Notification(`@${notification.senderName} mentioned you`, {
                body: hideSpoilers(notification.text),
                tag: `ping-${notification.id}`
              });
              alert.onclick = () => window.focus();
            } catch (error) {
              console.error("Could not display ping alert:", error);
              setStatus(`Could not display ping alert. ${readableError(error)}`);
            }
          }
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
  subscribeToUnreadNotifications();
}

function subscribeToUnreadNotifications() {
  unreadNotificationUnsubscribe?.();
  const notifications = collection(db, "users", currentUser.uid, "notifications");
  unreadNotificationUnsubscribe = onSnapshot(query(notifications, where("read", "==", false)),
    { includeMetadataChanges: true }, (snapshot) => {
    unreadNotificationItems = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    if (snapshot.metadata.fromCache && activeConversation) {
      awaitingInitialUnread = true;
    } else if (awaitingInitialUnread && activeConversation) {
      unreadNotificationItems.filter((item) => item.conversationId === activeConversation.id)
        .forEach((item) => unreadAtOpen.add(item.id));
      awaitingInitialUnread = false;
    }
    unreadNotificationsLoaded = true;
    renderNotifications();
    renderConversations();
    markOpenConversationRead();
  }, (error) => {
    console.error("Could not load unread notifications:", error);
    unreadNotificationsLoaded = false;
    awaitingInitialUnread = true;
    renderConversations();
    notificationCount.textContent = "?";
    markAllReadButton.disabled = true;
    notificationStatus.textContent = `Could not load unread notifications. ${readableError(error)}`;
  });
}

async function markOpenConversationRead() {
  if (document.hidden || !currentUser || !activeConversation || !activeMessagesLoaded
    || !unreadNotificationsLoaded || awaitingInitialUnread) return;
  const uid = currentUser.uid;
  const generation = sessionGeneration;
  const opening = conversationGeneration;
  const visibleMessageIds = new Set(activeMessages.map((message) => message.id));
  const unread = unreadNotificationItems.filter((item) => (
    item.conversationId === activeConversation.id
      && (unreadAtOpen.has(item.id) || visibleMessageIds.has(item.messageId))
      && !pendingConversationReads.has(item.id)
  ));
  if (!unread.length) return;
  unread.forEach((item) => pendingConversationReads.add(item.id));
  try {
    for (let offset = 0; offset < unread.length; offset += 400) {
      if (document.hidden || generation !== sessionGeneration || opening !== conversationGeneration
        || currentUser?.uid !== uid) return;
      const batch = writeBatch(db);
      unread.slice(offset, offset + 400).forEach((item) => {
        batch.update(doc(db, "users", uid, "notifications", item.id), { read: true });
      });
      await batch.commit();
    }
  } catch (error) {
    console.error("Could not mark conversation notifications as read:", error);
    if (generation === sessionGeneration && currentUser?.uid === uid) {
      setStatus(`Could not mark conversation notifications as read. ${readableError(error)}`);
    }
  } finally {
    if (generation === sessionGeneration) {
      unread.forEach((item) => pendingConversationReads.delete(item.id));
      if (retryConversationReads) {
        retryConversationReads = false;
        markOpenConversationRead();
      }
    }
  }
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    if (pendingConversationReads.size) retryConversationReads = true;
    markOpenConversationRead();
  }
});

function renderNotifications() {
  const unreadCount = unreadNotificationItems.filter((item) => !mutedConversations.has(item.conversationId)).length;
  notificationCount.textContent = unreadNotificationsLoaded && notificationSettingsLoaded ? String(unreadCount) : "?";
  markAllReadButton.disabled = markingAllRead || !notificationSettingsLoaded
    || !unreadNotificationsLoaded || !unreadNotificationItems.length;
  notificationList.replaceChildren();

  const visibleNotifications = notificationSettingsLoaded
    ? notificationItems.filter((item) => !mutedConversations.has(item.conversationId)) : [];
  if (visibleNotifications.length === 0) {
    const empty = document.createElement("li");
    empty.textContent = "No recent unmuted activity.";
    notificationList.append(empty);
    return;
  }

  for (const notification of visibleNotifications) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const conversation = conversationCache.get(notification.conversationId);
    button.type = "button";
    button.classList.toggle("unread", !notification.read);
    const ping = mentionsUsername(notification.text, currentProfile?.username) ? "Mention: " : "";
    button.textContent = `${ping}${notification.senderName} in ${conversation ? conversationTitle(conversation) : "a conversation"}: ${hideSpoilers(notification.text)}`;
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

async function changeRoom(roomId, makeChanges) {
  const uid = currentUser?.uid;
  if (!uid) throw new Error("Sign in to change this room.");
  const reference = doc(db, "conversations", roomId);
  const updated = await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (currentUser?.uid !== uid) throw new Error("Your session changed. Please try again.");
    if (!snapshot.exists()) throw new Error("This room no longer exists.");
    const room = { id: roomId, ...snapshot.data() };
    const changes = makeChanges(room);
    transaction.update(reference, changes);
    return { ...room, ...changes };
  });
  if (currentUser?.uid !== uid) throw new Error("Your session changed. Please sign in again.");
  conversationCache.set(roomId, updated);
  if (activeConversation?.id === roomId) {
    if (!updated.members.includes(currentUser?.uid)) {
      closeConversation("You left the room.");
    } else {
      activeConversation = updated;
      updateConversationView();
      if (roomSettingsDialog.open) renderRoomSettings();
    }
  }
  return updated;
}

function renderPublicRooms() {
  publicRoomList.replaceChildren();
  const search = discoverSearch.value.trim().toLowerCase();
  const rooms = discoveredRooms
    .filter((room) => `${room.name} ${room.description ?? ""}`.toLowerCase().includes(search))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!rooms.length) {
    const item = document.createElement("li");
    item.textContent = "No public rooms found.";
    publicRoomList.append(item);
    return;
  }

  for (const room of rooms) {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    const details = document.createElement("p");
    const button = document.createElement("button");
    title.textContent = room.name;
    details.textContent = `${room.description || "No description."} — ${room.members.length} ${room.members.length === 1 ? "member" : "members"}`;
    button.type = "button";
    const joined = room.members.includes(currentUser.uid);
    const removed = (room.removedMembers ?? []).includes(currentUser.uid);
    const requested = (room.joinRequests ?? []).includes(currentUser.uid);
    button.textContent = joined ? "Joined" : requested ? "Request pending" : removed ? "Request to rejoin" : "Join";
    button.disabled = joined || requested;
    button.addEventListener("click", async () => {
      button.disabled = true;
      discoverStatus.textContent = "";
      try {
        const updated = await changeRoom(room.id, (latest) => {
          if (latest.visibility !== "public") throw new Error("This room is no longer public.");
          if (latest.members.includes(currentUser.uid)) throw new Error("You already joined this room.");
          if ((latest.removedMembers ?? []).includes(currentUser.uid)) {
            if ((latest.joinRequests ?? []).includes(currentUser.uid)) {
              throw new Error("Your request is already pending.");
            }
            return { joinRequests: [...(latest.joinRequests ?? []), currentUser.uid] };
          }
          if (latest.members.length >= 50) throw new Error("This room is full.");
          return { members: [...latest.members, currentUser.uid] };
        });
        if (updated.members.includes(currentUser.uid)) {
          discoverDialog.close();
          await openConversation(updated);
        } else {
          discoverStatus.textContent = "Rejoin request sent to the room's owners and admins.";
        }
      } catch (error) {
        console.error("Could not join or request to rejoin:", error);
        discoverStatus.textContent = readableError(error);
      } finally {
        button.disabled = false;
      }
    });
    item.append(title, details, button);
    publicRoomList.append(item);
  }
}

function roomRole(room, uid) {
  return roomOwners(room).includes(uid) ? "owner" : roomAdmins(room).includes(uid) ? "admin" : "member";
}

function renderRoomSettings() {
  const room = activeConversation;
  if (!room || room.type !== "room") return;
  const owner = roomOwners(room).includes(currentUser.uid);
  const rename = canManageRoom(room, "rename");
  const editDescription = canManageRoom(room, "editDescription");
  const addMembers = canManageRoom(room, "addMembers");
  document.querySelector("#room-details-name").disabled = !rename;
  document.querySelector("#room-details-description").disabled = !editDescription;
  document.querySelector("#save-room-details").hidden = !rename && !editDescription;
  roomAddForm.hidden = !addMembers;
  roomPermissionsForm.hidden = !owner;
  document.querySelector("#room-requests-section").hidden = !addMembers || room.visibility !== "public";

  const list = document.querySelector("#room-members");
  list.replaceChildren();
  for (const uid of room.members) {
    const item = document.createElement("li");
    const role = roomRole(room, uid);
    const label = document.createElement("button");
    label.type = "button";
    label.className = "profile-link";
    label.textContent = `${profileLabel(uid)} — ${role}`;
    label.addEventListener("click", () => showProfile(uid));
    item.append(label);
    if (owner || (role !== "owner" && canManageRoom(room, "manageAdmins"))) {
      const select = document.createElement("select");
      select.setAttribute("aria-label", `Role for ${profileLabel(uid)}`);
      for (const optionRole of owner ? ["member", "admin", "owner"] : ["member", "admin"]) {
        const option = document.createElement("option");
        option.value = optionRole;
        option.textContent = optionRole;
        select.append(option);
      }
      select.value = role;
      select.addEventListener("change", async () => {
        const targetRole = select.value;
        select.disabled = true;
        try {
          await changeRoom(room.id, (latest) => {
            if (!latest.members.includes(uid)) throw new Error("That person is no longer a member.");
            const latestRole = roomRole(latest, uid);
            const isOwner = roomOwners(latest).includes(currentUser.uid);
            if (!isOwner && (!canManageRoom(latest, "manageAdmins")
              || latestRole === "owner" || targetRole === "owner")) {
              throw new Error("You cannot change that role.");
            }
            const nextOwners = roomOwners(latest).filter((id) => id !== uid);
            const nextAdmins = roomAdmins(latest).filter((id) => id !== uid);
            if (targetRole === "owner") nextOwners.push(uid);
            if (targetRole === "admin") nextAdmins.push(uid);
            if (!nextOwners.length) throw new Error("A room must always have at least one owner.");
            return isOwner ? { owners: nextOwners, admins: nextAdmins } : { admins: nextAdmins };
          });
          roomSettingsStatus.textContent = "Role updated.";
        } catch (error) {
          console.error("Could not change role:", error);
          roomSettingsStatus.textContent = readableError(error);
          renderRoomSettings();
        }
      });
      item.append(select);
    }
    if (uid !== currentUser.uid && role === "member" && canManageRoom(room, "removeMembers")) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.addEventListener("click", () => {
        if (removingMember) return;
        pendingMemberRemoval = { roomId: room.id, uid, generation: sessionGeneration };
        document.querySelector("#remove-member-prompt").textContent = `Remove ${profileLabel(uid)} from this room?`;
        removeMemberDialog.showModal();
      });
      item.append(remove);
    }
    list.append(item);
  }

  const requests = document.querySelector("#room-requests");
  requests.replaceChildren();
  for (const uid of room.joinRequests ?? []) {
    const item = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = profileLabel(uid);
    item.append(label);
    for (const approve of [true, false]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = approve ? "Approve" : "Deny";
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          await changeRoom(room.id, (latest) => {
            if (!(latest.joinRequests ?? []).includes(uid)) throw new Error("That request is no longer pending.");
            const changes = { joinRequests: latest.joinRequests.filter((id) => id !== uid) };
            if (approve) {
              if (latest.members.length >= 50) throw new Error("This room is full.");
              changes.members = [...latest.members, uid];
              changes.removedMembers = (latest.removedMembers ?? []).filter((id) => id !== uid);
            }
            return changes;
          });
          roomSettingsStatus.textContent = approve ? "Rejoin request approved." : "Rejoin request denied.";
        } catch (error) {
          console.error("Could not review rejoin request:", error);
          roomSettingsStatus.textContent = readableError(error);
          button.disabled = false;
        }
      });
      item.append(button);
    }
    requests.append(item);
  }
  if (!(room.joinRequests ?? []).length) {
    const item = document.createElement("li");
    item.textContent = "No pending requests.";
    requests.append(item);
  }
}

function showProfileSetup(user) {
  setupUser = user;
  activeUid = null;
  currentUser = null;
  emailInput.hidden = true;
  emailInput.disabled = true;
  passcodeInput.value = "";
  passcodeInput.hidden = true;
  passcodeInput.disabled = true;
  usernameInput.hidden = false;
  document.querySelector("#auth-actions").hidden = true;
  document.querySelector("#profile-setup-actions").hidden = false;
  document.querySelector("#create-account").type = "button";
  document.querySelector("#sign-in").type = "button";
  document.querySelector("#finish-profile-setup").type = "submit";
  document.querySelector("#reset-passcode").hidden = true;
  setAuthStatus("Your account needs a chat profile. Choose a username and select Finish account setup.");
}

async function finishProfileSetup(user, username) {
  if (auth.currentUser?.uid !== user.uid) throw new Error("Your session changed. Please sign in again.");
  await runTransaction(db, async (transaction) => {
    const userRef = doc(db, "users", user.uid);
    const profileSnapshot = await transaction.get(userRef);
    if (profileSnapshot.exists()) return;
    const usernameRef = doc(db, "usernames", username);
    const usernameSnapshot = await transaction.get(usernameRef);
    if (usernameSnapshot.exists()) throw new Error("That username is already taken. Choose another one.");
    transaction.set(usernameRef, { uid: user.uid });
    transaction.set(userRef, { username, createdAt: serverTimestamp() });
  });
  if (auth.currentUser?.uid !== user.uid) throw new Error("Your session changed. Please sign in again.");
  setupUser = null;
  await activateUser(user);
}

function setAuthBusy(busy) {
  authInProgress = busy;
  for (const id of ["#create-account", "#sign-in", "#finish-profile-setup", "#cancel-profile-setup", "#reset-passcode"]) {
    document.querySelector(id).disabled = busy;
  }
}

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (authInProgress) return;
  const action = event.submitter?.value;
  if (!["create", "signin", "finish"].includes(action)) return;
  const email = emailInput.value.trim();
  const passcode = passcodeInput.value;
  const username = normalizeUsername(usernameInput.value);
  setAuthStatus("");
  if ((action === "create" || action === "finish") && !validUsername(username)) {
    setAuthStatus("Username must be 3–20 lowercase letters, numbers, or underscores.");
    return;
  }
  if (action === "create" && passcode.length < 10) {
    setAuthStatus("Choose a passcode with at least 10 characters.");
    return;
  }
  if (action === "finish" && !setupUser) {
    setAuthStatus("Your session changed. Please sign in again.");
    return;
  }

  setAuthBusy(true);
  setAuthStatus(action === "signin" ? "Signing in…" : "Setting up your account…");
  try {
    if (action === "create") {
      const credential = await createUserWithEmailAndPassword(auth, email, passcode);
      showProfileSetup(credential.user);
      await finishProfileSetup(credential.user, username);
    } else if (action === "finish") {
      await finishProfileSetup(setupUser, username);
    } else {
      const credential = await signInWithEmailAndPassword(auth, email, passcode);
      updateQuotaControls();
      await activateUser(credential.user);
    }
  } catch (error) {
    console.error("Could not complete authentication or account setup:", error);
    setAuthStatus(`${setupUser ? "Account setup could not finish. " : ""}${readableError(error)}`);
  } finally {
    setAuthBusy(false);
    updateQuotaControls();
    if (auth.currentUser?.uid !== (setupUser?.uid ?? activeUid)) {
      if (auth.currentUser) await activateUser(auth.currentUser);
      else if (setupUser || activeUid) resetSessionView();
    }
  }
});

document.querySelector("#cancel-profile-setup").addEventListener("click", async () => {
  if (authInProgress) return;
  setAuthBusy(true);
  try {
    await signOut(auth);
    resetSessionView();
    setAuthStatus("");
  } catch (error) {
    console.error("Could not sign out:", error);
    setAuthStatus(`Could not sign out. ${readableError(error)}`);
  } finally {
    setAuthBusy(false);
    if (auth.currentUser && auth.currentUser.uid !== setupUser?.uid) await activateUser(auth.currentUser);
  }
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

function updateSearchableInputs() {
  settingsSearchableNames.hidden = !settingsSearchable.checked;
  settingsFirstName.required = settingsSearchable.checked;
  settingsLastName.required = settingsSearchable.checked;
}

settingsSearchable.addEventListener("change", updateSearchableInputs);

document.querySelector("#open-settings").addEventListener("click", async () => {
  const generation = sessionGeneration;
  const load = ++settingsLoadGeneration;
  const uid = currentUser.uid;
  settingsUsername.value = currentProfile.username;
  settingsDisplayName.value = currentProfile.displayName ?? "";
  settingsCustomStatus.value = currentProfile.customStatus ?? "";
  settingsShowStatusOnName.checked = currentProfile.showStatusOnName !== false;
  settingsBio.value = currentProfile.bio ?? "";
  settingsPhotoUrl.value = currentProfile.photoUrl ?? "";
  settingsDarkMode.checked = currentProfile.darkMode ?? false;
  settingsColorTheme.value = currentProfile.colorTheme ?? "blue";
  settingsSearchable.checked = false;
  settingsSearchable.disabled = true;
  settingsFirstName.value = "";
  settingsLastName.value = "";
  updateSearchableInputs();
  settingsDirectoryLoaded = false;
  const saveButton = profileForm.querySelector('button[type="submit"]');
  saveButton.disabled = true;
  profileStatus.textContent = "Loading profile settings…";
  passwordStatus.textContent = "";
  passwordForm.reset();
  settingsDialog.showModal();
  try {
    const directory = await getDocFromServer(doc(db, "userDirectory", uid));
    if (generation !== sessionGeneration || load !== settingsLoadGeneration || !settingsDialog.open) return;
    settingsDirectoryInitial = directory.exists() ? directory.data() : null;
    settingsSearchable.checked = directory.exists();
    settingsSearchable.disabled = false;
    settingsFirstName.value = directory.exists() ? directory.data().firstName : "";
    settingsLastName.value = directory.exists() ? directory.data().lastName : "";
    updateSearchableInputs();
    settingsDirectoryLoaded = true;
    saveButton.disabled = false;
    profileStatus.textContent = "";
  } catch (error) {
    if (generation !== sessionGeneration || load !== settingsLoadGeneration || !settingsDialog.open) return;
    console.error("Could not load directory settings:", error);
    profileStatus.textContent = `Could not load search settings. Close settings and try again. ${readableError(error)}`;
  }
});

document.querySelector("#close-settings").addEventListener("click", () => settingsDialog.close());
settingsDialog.addEventListener("close", () => {
  settingsLoadGeneration++;
  settingsDirectoryLoaded = false;
  passwordForm.reset();
});

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!settingsDirectoryLoaded) {
    profileStatus.textContent = "Search settings are not loaded. Close settings and try again.";
    return;
  }
  const username = normalizeUsername(settingsUsername.value);
  const displayName = settingsDisplayName.value.trim();
  const customStatus = settingsCustomStatus.value.trim();
  const showStatusOnName = settingsShowStatusOnName.checked;
  const bio = settingsBio.value.trim();
  const photoUrl = settingsPhotoUrl.value.trim();
  const darkMode = settingsDarkMode.checked;
  const colorTheme = settingsColorTheme.value;
  const searchable = settingsSearchable.checked;
  const firstName = settingsFirstName.value.trim();
  const lastName = settingsLastName.value.trim();
  const directoryInitial = settingsDirectoryInitial;
  const settingsLoad = settingsLoadGeneration;
  if (!validUsername(username)) {
    profileStatus.textContent = "Username must be 3–20 lowercase letters, numbers, or underscores.";
    return;
  }
  if (!["red", "orange", "yellow", "blue", "green", "purple", "pink", "gold"].includes(colorTheme)) {
    profileStatus.textContent = "Choose a valid color theme.";
    return;
  }
  if (displayName.length > 40 || customStatus.length > 100 || bio.length > 300 || (photoUrl && !validImageUrl(photoUrl))) {
    profileStatus.textContent = "Use a display name up to 40 characters, a status up to 100 characters, a bio up to 300 characters, and a valid HTTPS picture link.";
    return;
  }
  if (searchable && (!firstName || !lastName || firstName.length > 60 || lastName.length > 60)) {
    profileStatus.textContent = "Enter a first name and last name, each up to 60 characters, to be searchable.";
    return;
  }

  const saveButton = profileForm.querySelector('button[type="submit"]');
  saveButton.disabled = true;
  profileStatus.textContent = "Saving…";
  try {
    const uid = currentUser.uid;
    const generation = sessionGeneration;
    const userRef = doc(db, "users", uid);
    const directoryRef = doc(db, "userDirectory", uid);
    const updatedProfile = await runTransaction(db, async (transaction) => {
      const userSnapshot = await transaction.get(userRef);
      if (!userSnapshot.exists()) throw new Error("Your chat profile was not found.");
      const previousProfile = userSnapshot.data();
      const directorySnapshot = await transaction.get(directoryRef);
      const directoryData = directorySnapshot.exists() ? directorySnapshot.data() : null;
      if (Boolean(directoryData) !== Boolean(directoryInitial)
        || (directoryData && ["username", "firstName", "lastName", "firstNameLower", "lastNameLower"]
          .some((field) => directoryData[field] !== directoryInitial[field]))) {
        throw new Error("Search settings changed elsewhere. Close settings and reload before saving.");
      }
      let newNameRef;
      if (username !== previousProfile.username) {
        newNameRef = doc(db, "usernames", username);
        const newNameSnapshot = await transaction.get(newNameRef);
        if (newNameSnapshot.exists()) throw new Error("That username is already taken. Choose another one.");
      }
      if (generation !== sessionGeneration || currentUser?.uid !== uid) {
        throw new Error("Your session changed. Please sign in again.");
      }
      if (newNameRef) {
        transaction.set(newNameRef, { uid });
        transaction.delete(doc(db, "usernames", previousProfile.username));
      }
      const changes = { username, displayName, customStatus, showStatusOnName, bio, photoUrl, darkMode, colorTheme };
      if (Object.entries(changes).some(([field, value]) => previousProfile[field] !== value)) {
        transaction.update(userRef, changes);
      }
      if (searchable) {
        const directoryChanges = {
          username, firstName, lastName,
          firstNameLower: firstName.toLowerCase(), lastNameLower: lastName.toLowerCase()
        };
        if (!directoryData || Object.entries(directoryChanges).some(([field, value]) => directoryData[field] !== value)) {
          transaction.set(directoryRef, directoryChanges);
        }
      } else if (directorySnapshot.exists()) {
        transaction.delete(directoryRef);
      }
      return { ...previousProfile, ...changes };
    });
    if (generation === sessionGeneration && currentUser?.uid === uid) {
      if (settingsLoad === settingsLoadGeneration) {
        settingsDirectoryInitial = searchable ? {
          username, firstName, lastName,
          firstNameLower: firstName.toLowerCase(), lastNameLower: lastName.toLowerCase()
        } : null;
      }
      applyProfile(updatedProfile);
      renderConversations();
      if (activeConversation) renderMessages({ preserveScroll: true });
      profileStatus.textContent = "Profile saved.";
    }
  } catch (error) {
    console.error("Could not save profile:", error);
    profileStatus.textContent = readableError(error);
  } finally {
    saveButton.disabled = !settingsDirectoryLoaded;
  }
});

passwordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const oldPasscode = document.querySelector("#current-passcode").value;
  const newPasscode = document.querySelector("#new-passcode").value;
  if (newPasscode.length < 10 || newPasscode.length > 128) {
    passwordStatus.textContent = "Choose a passcode with 10–128 characters.";
    return;
  }
  const saveButton = passwordForm.querySelector('button[type="submit"]');
  saveButton.disabled = true;
  passwordStatus.textContent = "Changing passcode…";
  try {
    const user = currentUser;
    if (!user?.email) throw new Error("This account has no email address.");
    const credential = EmailAuthProvider.credential(user.email, oldPasscode);
    await reauthenticateWithCredential(user, credential);
    if (currentUser !== user || auth.currentUser !== user) {
      throw new Error("Your session changed. Please sign in again.");
    }
    await updatePassword(user, newPasscode);
    passwordForm.reset();
    passwordStatus.textContent = "Passcode changed.";
  } catch (error) {
    console.error("Could not change passcode:", error);
    passwordStatus.textContent = readableError(error);
  } finally {
    saveButton.disabled = false;
  }
});

document.querySelector("#toggle-notifications").addEventListener("click", (event) => {
  notificationsPanel.hidden = !notificationsPanel.hidden;
  event.currentTarget.setAttribute("aria-expanded", String(!notificationsPanel.hidden));
});

markAllReadButton.addEventListener("click", async () => {
  if (!currentUser || markingAllRead) return;
  const uid = currentUser.uid;
  markingAllRead = true;
  notificationStatus.textContent = "Marking notifications as read…";
  renderNotifications();
  try {
    const unread = await getDocsFromServer(query(
      collection(db, "users", uid, "notifications"), where("read", "==", false)
    ));
    let updated = 0;
    for (let offset = 0; offset < unread.docs.length; offset += 400) {
      if (currentUser?.uid !== uid) throw new Error("Your session changed. Please sign in again.");
      const batch = writeBatch(db);
      const chunk = unread.docs.slice(offset, offset + 400);
      chunk.forEach((item) => batch.update(item.ref, { read: true }));
      await batch.commit();
      updated += chunk.length;
    }
    if (currentUser?.uid === uid) notificationStatus.textContent = `Marked ${updated} notifications as read.`;
  } catch (error) {
    console.error("Could not mark all notifications as read:", error);
    if (currentUser?.uid === uid) {
      notificationStatus.textContent = `Some notifications may still be unread. ${readableError(error)}`;
    }
  } finally {
    markingAllRead = false;
    renderNotifications();
  }
});

muteConversationButton.addEventListener("click", async () => {
  if (!currentUser || !activeConversation || !notificationSettingsLoaded || updatingMute) return;
  const uid = currentUser.uid;
  const conversationId = activeConversation.id;
  const muted = mutedConversations.has(conversationId);
  updatingMute = true;
  updateConversationView();
  try {
    const reference = doc(db, "users", uid, "notificationSettings", conversationId);
    await setDoc(reference, { muted: !muted }, { merge: true });
    if (currentUser?.uid === uid) setStatus(muted ? "Notifications unmuted." : "Notifications muted.");
  } catch (error) {
    console.error("Could not change notification settings:", error);
    if (currentUser?.uid === uid) setStatus(`Could not change notification settings. ${readableError(error)}`);
  } finally {
    updatingMute = false;
    updateConversationView();
  }
});

pingAlertsButton.addEventListener("click", async () => {
  if (!currentUser || !activeConversation || !notificationSettingsLoaded || updatingPingAlerts) return;
  const uid = currentUser.uid;
  const conversationId = activeConversation.id;
  const enabled = pingAlertConversations.has(conversationId);
  updatingPingAlerts = true;
  updateConversationView();
  try {
    if (!enabled) {
      if (!window.Notification) throw new Error("This browser does not support notifications here. Try the hosted site directly.");
      const permission = window.Notification.permission === "default"
        ? await window.Notification.requestPermission() : window.Notification.permission;
      if (permission !== "granted") throw new Error("Allow notifications in your browser settings to enable ping alerts.");
      if (currentUser?.uid !== uid || activeConversation?.id !== conversationId) {
        throw new Error("Your session or conversation changed. Try again.");
      }
    }
    await setDoc(doc(db, "users", uid, "notificationSettings", conversationId), {
      pingAlerts: !enabled
    }, { merge: true });
    if (currentUser?.uid === uid) setStatus(enabled ? "Ping alerts disabled." : "Ping alerts enabled for this chat.");
  } catch (error) {
    console.error("Could not change ping alerts:", error);
    if (currentUser?.uid === uid) setStatus(`Could not change ping alerts. ${readableError(error)}`);
  } finally {
    updatingPingAlerts = false;
    updateConversationView();
  }
});

document.querySelector("#find-public-rooms").addEventListener("click", () => {
  roomMenuDialog.close();
  discoverSearch.value = "";
  discoverStatus.textContent = "Loading public rooms…";
  discoveredRooms = [];
  renderPublicRooms();
  discoverDialog.showModal();
  discoveryUnsubscribe = onSnapshot(query(
    collection(db, "conversations"),
    where("type", "==", "room"),
    where("visibility", "==", "public")
  ), (snapshot) => {
    discoveredRooms = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    if (discoverStatus.textContent === "Loading public rooms…") discoverStatus.textContent = "";
    renderPublicRooms();
  }, (error) => {
    console.error("Could not find public rooms:", error);
    discoverStatus.textContent = `Could not find public rooms. ${readableError(error)}`;
  });
});
discoverSearch.addEventListener("input", renderPublicRooms);
document.querySelector("#close-discover").addEventListener("click", () => discoverDialog.close());
discoverDialog.addEventListener("close", () => {
  discoveryUnsubscribe?.();
  discoveryUnsubscribe = null;
  discoveredRooms = [];
});

document.querySelector("#open-room-settings").addEventListener("click", async () => {
  const room = activeConversation;
  if (!room || room.type !== "room") return;
  document.querySelector("#room-details-name").value = room.name;
  document.querySelector("#room-details-description").value = room.description ?? "";
  roomDetailsInitial = { name: room.name, description: room.description ?? "" };
  document.querySelector("#room-add-username").value = "";
  roomPermissionsInitial = {};
  document.querySelectorAll("[data-room-permission]").forEach((input) => {
    input.checked = room.adminPermissions?.[input.dataset.roomPermission] ?? false;
    roomPermissionsInitial[input.dataset.roomPermission] = input.checked;
  });
  roomSettingsStatus.textContent = "";
  renderRoomSettings();
  roomSettingsDialog.showModal();
  try {
    const ids = [...new Set([...room.members, ...(room.joinRequests ?? [])])];
    await Promise.all(ids.filter((uid) => !profileCache.has(uid)).map(async (uid) => {
      const profile = await getDoc(doc(db, "users", uid));
      if (profile.exists()) profileCache.set(uid, profile.data());
    }));
    if (roomSettingsDialog.open && activeConversation?.id === room.id) renderRoomSettings();
  } catch (error) {
    console.error("Could not load room member profiles:", error);
    roomSettingsStatus.textContent = `Could not load member names. ${readableError(error)}`;
  }
});
document.querySelector("#close-room-settings").addEventListener("click", () => roomSettingsDialog.close());
roomSettingsDialog.addEventListener("close", () => {
  pendingMemberRemoval = null;
  if (removeMemberDialog.open) removeMemberDialog.close();
});
document.querySelector("#cancel-remove-member").addEventListener("click", () => {
  pendingMemberRemoval = null;
  removeMemberDialog.close();
});
document.querySelector("#confirm-remove-member").addEventListener("click", async () => {
  const pending = pendingMemberRemoval;
  pendingMemberRemoval = null;
  removeMemberDialog.close();
  if (!pending || pending.generation !== sessionGeneration || removingMember
    || !roomSettingsDialog.open || activeConversation?.id !== pending.roomId) return;
  removingMember = true;
  roomSettingsStatus.textContent = "Removing member…";
  try {
    await changeRoom(pending.roomId, (latest) => {
      if (!canManageRoom(latest, "removeMembers")) throw new Error("You cannot remove members.");
      if (!latest.members.includes(pending.uid)) throw new Error("That person is no longer a member.");
      if (roomRole(latest, pending.uid) !== "member") throw new Error("Demote this person before removing them.");
      const changes = { members: latest.members.filter((id) => id !== pending.uid) };
      if (latest.visibility === "public") changes.removedMembers = [...(latest.removedMembers ?? []), pending.uid];
      return changes;
    });
    if (pending.generation === sessionGeneration && activeConversation?.id === pending.roomId) {
      roomSettingsStatus.textContent = "Member removed.";
    }
  } catch (error) {
    console.error("Could not remove member:", error);
    if (pending.generation === sessionGeneration && activeConversation?.id === pending.roomId) {
      roomSettingsStatus.textContent = readableError(error);
    }
  } finally {
    removingMember = false;
  }
});

roomDetailsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeConversation || activeConversation.type !== "room") return;
  const name = document.querySelector("#room-details-name").value.trim();
  const description = document.querySelector("#room-details-description").value.trim();
  if (!name || name.length > 50 || description.length > 300) {
    roomSettingsStatus.textContent = "Use a room name up to 50 characters and a description up to 300 characters.";
    return;
  }
  try {
    await changeRoom(activeConversation.id, (room) => {
      const changes = {};
      if (canManageRoom(room, "rename") && name !== roomDetailsInitial.name) changes.name = name;
      if (canManageRoom(room, "editDescription") && description !== roomDetailsInitial.description) {
        changes.description = description;
      }
      if (!Object.keys(changes).length) throw new Error("There are no editable changes to save.");
      return changes;
    });
    roomDetailsInitial = { name, description };
    roomSettingsStatus.textContent = "Room details saved.";
  } catch (error) {
    console.error("Could not save room details:", error);
    roomSettingsStatus.textContent = readableError(error);
  }
});

roomAddForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeConversation || activeConversation.type !== "room") return;
  const roomId = activeConversation.id;
  const username = normalizeUsername(document.querySelector("#room-add-username").value);
  if (!validUsername(username)) {
    roomSettingsStatus.textContent = "Enter a valid username.";
    return;
  }
  try {
    const user = await findUser(username);
    if (!user) throw new Error(`No account found for @${username}.`);
    await changeRoom(roomId, (room) => {
      if (!canManageRoom(room, "addMembers")) throw new Error("You cannot add members.");
      if (room.members.includes(user.uid)) throw new Error("That person is already a member.");
      if ((room.removedMembers ?? []).includes(user.uid)) {
        throw new Error("That person must request to rejoin from Find public rooms.");
      }
      if (room.members.length >= 50) throw new Error("This room is full.");
      return { members: [...room.members, user.uid] };
    });
    document.querySelector("#room-add-username").value = "";
    roomSettingsStatus.textContent = "Member added.";
  } catch (error) {
    console.error("Could not add member:", error);
    roomSettingsStatus.textContent = readableError(error);
  }
});

roomPermissionsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeConversation || activeConversation.type !== "room") return;
  const permissions = {};
  document.querySelectorAll("[data-room-permission]").forEach((input) => {
    permissions[input.dataset.roomPermission] = input.checked;
  });
  try {
    await changeRoom(activeConversation.id, (room) => {
      if (!roomOwners(room).includes(currentUser.uid)) throw new Error("Only an owner can change admin permissions.");
      for (const [permission, initial] of Object.entries(roomPermissionsInitial)) {
        if ((room.adminPermissions?.[permission] ?? false) !== initial) {
          throw new Error("Admin permissions changed elsewhere. Reopen room settings and try again.");
        }
      }
      return { adminPermissions: permissions };
    });
    roomPermissionsInitial = { ...permissions };
    roomSettingsStatus.textContent = "Admin permissions saved.";
  } catch (error) {
    console.error("Could not save admin permissions:", error);
    roomSettingsStatus.textContent = readableError(error);
  }
});

document.querySelector("#leave-room").addEventListener("click", () => {
  const room = activeConversation;
  if (!room || room.type !== "room" || leavingRoom) return;
  if (roomOwners(room).includes(currentUser.uid) && roomOwners(room).length === 1) {
    setStatus("Make another member an owner before you leave this room.");
    return;
  }
  pendingLeaveRoomId = room.id;
  document.querySelector("#leave-room-prompt").textContent = `Leave ${room.name}?`;
  leaveRoomDialog.showModal();
});

document.querySelector("#cancel-delete-message").addEventListener("click", () => {
  pendingDeleteMessage = null;
  deleteMessageDialog.close();
});
document.querySelector("#confirm-delete-message").addEventListener("click", async () => {
  const pending = pendingDeleteMessage;
  pendingDeleteMessage = null;
  deleteMessageDialog.close();
  if (!pending || pending.generation !== sessionGeneration
    || activeConversation?.id !== pending.conversationId) return;
  try {
    await deleteDoc(doc(db, "conversations", pending.conversationId, "messages", pending.messageId));
  } catch (error) {
    console.error("Could not delete message:", error);
    if (pending.generation === sessionGeneration) {
      setStatus(`Could not delete message. ${readableError(error)}`);
    }
  }
});

document.querySelector("#cancel-leave-room").addEventListener("click", () => {
  pendingLeaveRoomId = null;
  leaveRoomDialog.close();
});
confirmLeaveRoomButton.addEventListener("click", async () => {
  const room = activeConversation;
  const roomId = pendingLeaveRoomId;
  pendingLeaveRoomId = null;
  leaveRoomDialog.close();
  if (!room || room.type !== "room" || room.id !== roomId || leavingRoom) return;
  leavingRoom = true;
  document.querySelector("#leave-room").disabled = true;
  setStatus("Leaving room…");
  try {
    await changeRoom(room.id, (latest) => {
      if (!latest.members.includes(currentUser.uid)) throw new Error("You are no longer a member.");
      const owners = roomOwners(latest);
      if (owners.includes(currentUser.uid) && owners.length === 1) {
        throw new Error("Make another member an owner before you leave this room.");
      }
      const changes = { members: latest.members.filter((uid) => uid !== currentUser.uid) };
      if (owners.includes(currentUser.uid)) changes.owners = owners.filter((uid) => uid !== currentUser.uid);
      if (roomAdmins(latest).includes(currentUser.uid)) {
        changes.admins = roomAdmins(latest).filter((uid) => uid !== currentUser.uid);
      }
      return changes;
    });
  } catch (error) {
    console.error("Could not leave room:", error);
    setStatus(`Could not leave room. ${readableError(error)}`);
  } finally {
    leavingRoom = false;
    document.querySelector("#leave-room").disabled = false;
  }
});

document.querySelector("#create-room").addEventListener("click", () => {
  roomMenuDialog.close();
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
  const description = roomDescriptionInput.value.trim();
  const visibility = roomVisibilityInput.value;
  if (!name || name.length > 50 || description.length > 300) {
    roomStatus.textContent = "Use a room name up to 50 characters and a description up to 300 characters.";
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
      description,
      createdBy: currentUser.uid,
      members: memberIds,
      owners: [currentUser.uid],
      admins: [],
      adminPermissions: {},
      removedMembers: [],
      joinRequests: [],
      createdAt: serverTimestamp()
    });
    roomDialog.close();
    await openConversation({
      id: conversationRef.id,
      type: "room",
      visibility,
      name,
      description,
      createdBy: currentUser.uid,
      members: memberIds,
      owners: [currentUser.uid],
      admins: [],
      adminPermissions: {},
      removedMembers: [],
      joinRequests: []
    });
  } catch (error) {
    console.error("Could not create room:", error);
    roomStatus.textContent = readableError(error);
  }
});

dmUsernameInput.addEventListener("input", () => {
  dmSearchGeneration++;
  dmSearchResults.replaceChildren();
  dmSearchStatus.textContent = "";
});

document.querySelector("#dm-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const search = dmUsernameInput.value.trim().toLowerCase().replace(/\s+/g, " ");
  const generation = sessionGeneration;
  const searchId = ++dmSearchGeneration;
  dmSearchResults.replaceChildren();
  if (!search) {
    dmSearchStatus.textContent = "Enter a username or name to search.";
    return;
  }
  dmSearchStatus.textContent = "Searching…";
  try {
    const directory = collection(db, "userDirectory");
    const searches = search.includes(" ")
      ? [...search.matchAll(/ /g)].map(({ index }) => query(
        directory,
        where("firstNameLower", "==", search.slice(0, index)),
        orderBy("lastNameLower"), startAt(search.slice(index + 1)),
        endAt(`${search.slice(index + 1)}\u{10ffff}`), limit(10)
      ))
      : ["username", "firstNameLower", "lastNameLower"].map((field) => query(
        directory, orderBy(field), startAt(search), endAt(`${search}\u{10ffff}`), limit(10)
      ));
    const results = await Promise.all(searches.map((searchQuery) => getDocsFromServer(searchQuery)));
    if (generation !== sessionGeneration || searchId !== dmSearchGeneration) return;
    const matches = new Map();
    for (const result of results) {
      for (const entry of result.docs) {
        if (entry.id !== currentUser.uid) matches.set(entry.id, entry.data());
      }
    }
    const users = [...matches.values()]
      .sort((a, b) => a.username.localeCompare(b.username))
      .slice(0, 10);
    for (const user of users) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `${user.firstName} ${user.lastName} (@${user.username})`;
      button.addEventListener("click", () => {
        dmUsernameInput.value = user.username;
        dmSearchGeneration++;
        dmSearchResults.replaceChildren();
        dmSearchStatus.textContent = `Selected @${user.username}. Choose Start DM.`;
      });
      item.append(button);
      dmSearchResults.append(item);
    }
    dmSearchStatus.textContent = users.length
      ? "Select a person, then choose Start DM. Showing up to 10 matches."
      : "No searchable users found. You can still enter an exact username.";
  } catch (error) {
    if (generation !== sessionGeneration || searchId !== dmSearchGeneration) return;
    console.error("Could not search people:", error);
    dmSearchStatus.textContent = `Could not search people. ${readableError(error)}`;
  }
});

document.querySelector("#start-dm").addEventListener("click", async () => {
  const username = normalizeUsername(dmUsernameInput.value);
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
    dmUsernameInput.value = "";
    dmSearchGeneration++;
    dmSearchResults.replaceChildren();
    dmSearchStatus.textContent = "";
    await openConversation(conversation);
  } catch (error) {
    console.error("Could not start DM:", error);
    setStatus(`Could not start DM. ${readableError(error)}`);
  }
});

document.querySelector("#open-room-menu").addEventListener("click", () => roomMenuDialog.showModal());
document.querySelector("#close-room-menu").addEventListener("click", () => roomMenuDialog.close());

const sidebarResizer = document.querySelector("#sidebar-resizer");
const chatLayout = document.querySelector(".layout");
const sidebar = document.querySelector("aside");
function resizeSidebar(width) {
  const maximum = Math.max(100, chatLayout.getBoundingClientRect().width - 150);
  const clamped = Math.round(Math.min(maximum, Math.max(100, width)));
  chatLayout.style.setProperty("--sidebar-width", `${clamped}px`);
  sidebarResizer.setAttribute("aria-valuemax", String(Math.round(maximum)));
  sidebarResizer.setAttribute("aria-valuenow", String(clamped));
}
sidebarResizer.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  sidebarResizer.setPointerCapture(event.pointerId);
});
sidebarResizer.addEventListener("pointermove", (event) => {
  if (sidebarResizer.hasPointerCapture(event.pointerId)) {
    resizeSidebar(event.clientX - chatLayout.getBoundingClientRect().left);
  }
});
sidebarResizer.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  resizeSidebar(sidebar.getBoundingClientRect().width + (event.key === "ArrowRight" ? 10 : -10));
});

document.querySelector("#open-image-link").addEventListener("click", () => {
  imageLinkBeforeEdit = imageUrlInput.value;
  imageLinkConfirmed = false;
  document.querySelector("#image-link-status").textContent = "";
  imageLinkDialog.showModal();
});
document.querySelector("#close-image-link").addEventListener("click", () => {
  const url = imageUrlInput.value.trim();
  if (url && !validImageUrl(url)) {
    document.querySelector("#image-link-status").textContent = "Enter a valid HTTPS image link.";
    return;
  }
  document.querySelector("#open-image-link").textContent = url ? "Image added" : "Image";
  imageLinkConfirmed = true;
  imageLinkDialog.close();
});
imageLinkDialog.addEventListener("close", () => {
  if (!imageLinkConfirmed) imageUrlInput.value = imageLinkBeforeEdit;
});

document.querySelector("#cancel-reply").addEventListener("click", () => {
  replyToMessageId = null;
  renderReplyPreview();
});

function setFormatPickerOpen(open) {
  formatPicker.hidden = !open;
  formatToggle.setAttribute("aria-expanded", String(open));
}

formatToggle.addEventListener("click", () => setFormatPickerOpen(formatPicker.hidden));
document.addEventListener("click", (event) => {
  if (event.target !== formatToggle && !formatPicker.contains(event.target)) {
    setFormatPickerOpen(false);
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !formatPicker.hidden) {
    setFormatPickerOpen(false);
    formatToggle.focus();
  }
});

document.querySelectorAll("[data-format]").forEach((button) => {
  button.addEventListener("click", () => {
    const start = messageInput.selectionStart;
    const end = messageInput.selectionEnd;
    const marker = button.dataset.format;
    const selected = messageInput.value.slice(start, end);
    messageInput.setRangeText(`${marker}${selected}${marker}`, start, end, "end");
    messageInput.focus();
    messageInput.setSelectionRange(start + marker.length, start + marker.length + selected.length);
  });
});

document.querySelector("#message-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const imageUrl = imageUrlInput.value.trim();
  const text = messageInput.value.trim() || (imageUrl ? "[Image]" : "");
  if (!activeConversation) return;
  if (!text) {
    setStatus("Enter a message or an image link.");
    return;
  }
  if (imageUrl && !validImageUrl(imageUrl)) {
    setStatus("Enter a valid HTTPS image link.");
    return;
  }
  if (text.length > 500) {
    setStatus("Messages can be up to 500 characters.");
    return;
  }

  const sendButton = document.querySelector("#send");
  sendButton.disabled = true;
  try {
    const batch = writeBatch(db);
    const messageRef = doc(collection(db, "conversations", activeConversation.id, "messages"));
    const message = {
      senderId: currentUser.uid,
      text,
      replyTo: replyToMessageId,
      createdAt: serverTimestamp()
    };
    if (imageUrl) message.imageUrl = imageUrl;
    batch.set(messageRef, message);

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
    imageUrlInput.value = "";
    document.querySelector("#open-image-link").textContent = "Image";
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
document.querySelector("#message-form").dataset.ready = "true";

onAuthStateChanged(auth, async (user) => {
  updateQuotaControls();
  if (authInProgress) return;
  if (!user) {
    resetSessionView();
    return;
  }
  await activateUser(user);
});
