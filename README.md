# Basic Chatroom

A small, real-time chat page that you can host on Firebase and embed in Google Sites.

## Firebase changes for this update

The quota warning uses **Realtime Database**, separately from Firestore. In
Firebase Console → **Build → Realtime Database**, create the default database
in locked mode if you have not already done so. This project uses
`https://basic-chatroom1987-default-rtdb.firebaseio.com/`.

Review `database.rules.json`, then deploy its rules **before** the new site:

```sh
firebase login
firebase deploy --only database --project basic-chatroom1987
```

This replaces the Realtime Database's existing rules. They allow everyone to
read only the warning flag and allow only the configured owner's Authentication
UID to change it. Then push the site changes to `main` and check the GitHub
Actions deployment; that workflow deploys Hosting only, not database rules.
The warning starts off and must be turned on and off manually. After signing in
as the owner, use **Turn quota warning on**; select the button again to turn
it off. It remains available when Firestore profile loading fails, provided
Authentication and Realtime Database are working. Visitors can see the
warning even before signing in. The flag is public and the warning is not
automatic quota detection. Visitors can close the warning in their tab; it
appears again on reload or if the owner turns it off and back on.

Realtime Database has its own [free-plan limits](https://firebase.google.com/docs/database/usage/billing);
no paid plan is required within those limits. If the warning cannot be loaded
or changed, check its rules, connection, and Realtime Database usage.

## Deploy the latest updates

1. In the Firebase Console, confirm that **Authentication → Sign-in method →
   Email/Password** is enabled and that Firestore and Realtime Database exist.
2. In a terminal in this folder, install the Firebase CLI if necessary
   (`npm install -g firebase-tools`), then run `firebase login` using an account
   with access to the project.
3. Review `firestore.rules`, `firestore.indexes.json`, and `database.rules.json`:
   deploying replaces the project's current rules and updates its indexes.
   Deploy the site, rules, and indexes together:

   ```sh
   firebase deploy --only hosting,firestore,database --project basic-chatroom1987
   ```

   If you use another project, replace the project ID with yours.
4. Wait for any new Firestore indexes to finish building in the Firebase
   Console. Open your Firebase Hosting URL, refresh, and follow the checklist
   below. No manual data migration is needed.
   Existing open chat tabs should refresh after deployment.
5. Test sign-in, and create an account with an email, a unique username, and a
   passcode of at least 10 characters. Sign out and sign back in to check both
   flows. If account setup was previously interrupted, sign in with that
   email and passcode, choose an available username, and select **Finish account
   setup**.

Existing rooms need no manual data migration: their creator is treated as the
initial owner, and admins start with no permissions until an owner grants them.
Public room messages are available only after joining; the public room's
metadata, including member IDs and rejoin requests, is readable by signed-in
users. Profiles, including bios, are readable by all signed-in users; do not
put private information in them.

No Firebase Cloud Storage bucket or paid plan is needed: the app stores image
links, not image files. Firebase's [Spark plan limits](https://firebase.google.com/pricing)
still apply to Firestore and Hosting; exceeding a quota can interrupt service.
Image hosting is separate, and the image host may impose its own limits or fees.
Image links are not uploads and are not automatically deleted.

### If saving a profile says quota exceeded

The app avoids rewriting unchanged profile and directory documents, but it
cannot bypass a Firebase limit. In the Firebase Console for
`basic-chatroom1987`, check **Firestore Database → Usage** for reads, writes,
deletes, and storage. The Authentication signup quota is separate and raising
it does not increase Firestore limits. The
[Firestore quota documentation](https://firebase.google.com/docs/firestore/quotas)
lists current limits; daily free quotas reset around midnight Pacific time.
If a daily limit is reached, wait for the reset or review Firebase billing and
pricing before enabling billing. A budget alert does not cap spending.

If usage is below the limits, retry after deploying the rules and refreshing
the site. Share the complete error and error code shown in Settings with the
site maintainer; do not share passwords, tokens, or other private information.
Quota errors can have causes other than the daily free limit.

## Post-deployment test checklist

Use two test accounts in separate browsers or an incognito window.

- [ ] Sign in as the configured owner, turn the quota warning on, and confirm
      it appears for a signed-out visitor and another account. Turn it off and
      confirm it disappears. Other accounts must not see the owner controls.
- [ ] In account A's **Settings**, add a display name, status, bio, and HTTPS
      profile picture link, then save. From account B, click A's name on a
      message or DM heading and verify the details. Clear the fields and check
      again. Confirm another user cannot edit A's profile.
- [ ] Press Enter in the people search and choose a result, then start a DM.
      Also start a DM using the exact username of someone who is not searchable.
- [ ] Search an opted-in account using its complete first and last name, mixed
      case, and the full first name plus the beginning of the last name.
- [ ] In **Settings**, try each color theme with light and dark mode. Save,
      reload, and confirm the selected theme remains.
- [ ] With two accounts, open another chat in account B and send a message from
      A. Check that the chat name is bold and has a dot; opening it clears both.
- [ ] In B's chat, select **Enable ping alerts** and allow browser notifications.
      Keep B's chat site open, then send `@username` using B's username from A.
      Confirm B sees a highlighted message and a browser alert. Test case-insensitive
      usernames, a username prefix that should not match, and a mention hidden
      inside spoiler markers (`||@username||`), which should not trigger an alert.
- [ ] Disable ping alerts for that chat and confirm another ping does not
      produce a browser alert. Re-enable them, mute the chat, and confirm mute
      suppresses the alert. Unmute and verify the ping preference is preserved.
      Check another chat independently and reload to verify the settings persist.
- [ ] Open the Firebase Hosting URL directly (not embedded), send a message,
      and confirm it appears without a page navigation. Repeat inside the embed.
- [ ] Open **Chatrooms** and try both creating a room and finding a public room.
- [ ] Drag the divider between the conversation list and chat, then use its
      left/right arrow keys. Check both panels at desktop and mobile widths.
- [ ] In a conversation, select **Image**, paste a direct HTTPS image link,
      choose **Done**, and send. Verify it appears for both accounts. Invalid
      and non-HTTPS links should be rejected; clearing the link removes it.
- [ ] Create an account with a username that is already taken. Choose a different
      username in **Finish account setup**, then sign out and back in.
- [ ] Sign in with both accounts and confirm existing rooms and DMs still open.
- [ ] In **Settings**, save a custom status. Confirm the other account sees it
      beside your name in a message or the DM title. Turn off **Show status beside
      my name**, save and reload; confirm it disappears from the name but remains
      visible in the profile dialog. Turn it back on and confirm it returns.
- [ ] Check timestamps for messages sent today, yesterday, and on an older date.
      Older messages should include their year; times use the viewer's local time.
- [ ] While the recipient is viewing a different conversation, send messages in
      a room and a DM. Confirm both names become bold and notifications appear.
      Open each conversation and confirm its name is no longer bold and its
      notifications are marked read.
- [ ] Mute the DM, switch to another conversation, and send another DM from the
      other account. Confirm its name is gray and bold, without an alert or
      notification count increase. Open it and confirm the bold clears.
- [ ] Reload and confirm the DM remains muted. Send another message while viewing
      a different conversation; unmute the DM without opening it and confirm
      its hidden, unread notification appears. Repeat the mute check for a room.
- [ ] With unread notifications from multiple conversations, including a muted
      one, select **Mark all as read**. Confirm the count is zero and stays zero
      after reloading and unmuting. If you have more than 50 unread notifications,
      confirm older ones are marked read too.
- [ ] Confirm one account's mute settings do not change the other account's.
- [ ] Confirm room discovery, joining, room settings, and sending messages still
      work. A removed public-room member should still need approval to rejoin.
- [ ] In room settings, cancel removing a member, then confirm removal.
- [ ] In **Settings**, enable **Searchable for DMs** and save a first and last
      name. From another account, search prefixes of the username, first name,
      and last name, then select the result and start a DM.
- [ ] Rename the searchable account and confirm search shows the new username.
      Turn search off, repeat the search, and confirm its result disappears; an exact
      username can still start a DM.
- [ ] Leave a room as a member or admin and confirm it disappears from the room
      list. Confirm the last owner must promote another member before leaving.
- [ ] Cancel deleting one of your messages, then delete it and confirm it
      disappears for both accounts. You cannot delete someone else's message.

## Test locally without deploying

The Firebase Emulator Suite runs separate, temporary copies of Authentication,
Firestore, Realtime Database, and Hosting on your computer. It does not use
your live accounts or data, and changes do not affect the deployed site.

1. Install Node.js, Java, and the Firebase CLI (`npm install -g firebase-tools`).
   Open a terminal in the project folder. Check the tools with `node --version`,
   `java -version`, and `firebase --version`.
2. From this folder, run:

   ```sh
   firebase emulators:start --only auth,firestore,database,hosting --project demo-basic-chatroom
   ```

3. Open **http://127.0.0.1:5000/?emulator=1** in your browser. Use this exact
   URL: the `emulator=1` parameter connects the app to the local emulators.
   Without it, the app connects to the configured live Firebase project.
4. Create two test accounts using different email addresses. Open a private
   window or another browser for the second account. These addresses do not
   have to be real; they exist only in the emulator. These accounts have new
   UIDs and cannot use the owner switch; the database rules test below verifies
   the configured owner UID.
5. Follow the checklist above, switching between both windows to verify what
   each account sees. Open developer tools and check the console if something
   fails. Try a narrow browser window as well as a desktop-sized window.
6. To run automated client tests, open another terminal in this folder:

   ```sh
   node --test test/app.test.cjs test/auth.test.cjs
   ```

   While the emulators are running, test Firestore rules too:

   ```sh
   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node --test test/firestore.test.cjs
   FIREBASE_DATABASE_EMULATOR_HOST=127.0.0.1:9000 node --test test/database.test.cjs
   ```

7. Press Ctrl+C in the emulator terminal to stop it. Without import/export,
   test accounts and data are cleared when the emulators stop.

The emulator URL must run on `localhost` or `127.0.0.1`. If you are using a
remote development environment, forward ports 5000, 8080, 9000, and 9099 to your
computer and open the URL above locally. The Firebase SDK is loaded from
Google's CDN, so the browser still needs an internet connection.

After testing, deploy the site and rules as described above when you are ready
to make changes live. Emulator tests do not publish anything.

## Set up Firebase

1. Create or open a project at [Firebase Console](https://console.firebase.google.com/).
2. In the top-left project menu, make sure your new project is selected. If creating one, follow the prompts and wait for setup to finish.
3. Click the gear next to **Project Overview**, choose **Project settings**, then stay on the **General** tab.
4. Scroll to **Your apps**. Click the **Web** icon (`</>`), enter an app nickname such as `Basic Chatroom`, and click **Register app**. You do not need to check the Firebase Hosting option here; deployment below sets up Hosting.
5. Firebase will show a **Firebase SDK setup and configuration** screen. Find the `firebaseConfig` object (choose the **Config** option if Firebase offers SDK setup choices) and copy its values. If you already registered the web app, you can get this again from **Project settings → General → Your apps** by selecting that app.
6. In `app.js`, replace the matching values in the existing `firebaseConfig` object:

   - `apiKey`: copy `apiKey`
   - `authDomain`: copy `authDomain`
   - `projectId`: copy `projectId`
   - `databaseURL`: copy the URL from Realtime Database after creating it
   - `appId`: copy `appId`

   Keep the property names as they are. For another project, also replace the owner UID in both `app.js` and `database.rules.json` with the owner's Firebase Authentication UID. Do not paste the whole snippet or add a second `initializeApp()` call.
7. In **Build → Authentication → Get started → Sign-in method**, enable **Email/Password** and save. This lets users create accounts with an email and their own passcode, and lets Firebase send passcode-reset emails.
8. In **Build → Firestore Database**, create a database. Choose a location near your users. The deployed `firestore.rules` file supplies the access rules and `firestore.indexes.json` supplies the indexes needed for room lists.
9. Create a Realtime Database in locked mode. Its deployed rules allow public
   access only to the warning flag and restrict changes to the owner UID.
10. Install the Firebase CLI, sign in, and select the same project:

   ```sh
   npm install -g firebase-tools
   firebase login
   firebase use --add
   ```

11. Deploy the site, Firestore rules, indexes, and Realtime Database rules:

   ```sh
   firebase deploy --only hosting,firestore,database
   ```

Firebase prints a Hosting URL after deployment.

### If account creation or sign-in fails

1. Note the message on the page. If the email already has an account, sign in
   with it instead. An account with an unfinished profile will be prompted to
   choose a username and finish setup; do not delete the account to retry.
2. In Firebase Console, select the same project as `firebaseConfig` in `app.js`.
   Check **Authentication → Sign-in method** and enable **Email/Password**.
   Check that Firestore Database exists and that the rules from this repository
   are deployed to that project.
3. Check Firebase Authentication usage and signup quotas, any configured
   password policy, API key restrictions, and App Check enforcement if enabled.
   These settings can block signups even when the code and rules are correct.
4. If the issue only occurs inside Google Sites, try the Firebase Hosting URL
   directly and check whether the browser blocks site data in the embed.
   Check the browser console for the error (do not share passwords or tokens).
   Refresh after deployment and ensure the embedded URL points to the updated site.
   If sending a message reloads the page, refresh the Hosting URL after deploying
   and check whether the browser can load `app.js` and Google's Firebase SDK.
   Previously cached pages may need a hard refresh or up to an hour to expire.
5. If sign-in says the email or passcode is incorrect, confirm the account is
   listed under **Authentication → Users** in the project used by the site,
   with Email/Password as a sign-in provider, and that it is not disabled.
   Check for typos or use **Send passcode reset email**. The emulator at
   `?emulator=1` has separate accounts from the live project. An ambiguous
   sign-in error does not prove that the account is missing.

## Using the chat

- **Create an account:** enter an email, a unique username (3–20 lowercase letters, numbers, or underscores), and a passcode of at least 10 characters. Users sign in with email and passcode; their username is shown to other chat users.
- **Reset a passcode:** enter the account email and choose **Send passcode reset email**. The account email is not shown in the chat.
- **Create a room:** select **Chatrooms → Create a chatroom**, choose public or private and add an optional description. Private rooms are visible only to members.
- **Find public rooms:** select **Chatrooms → Find public rooms** to search names and descriptions and see member counts. Select **Join** to join; rooms do not appear in your room list until you are a member.
- **Room settings:** owners can rename the room, edit its description, add and remove members, assign admins or additional owners, and choose which actions admins may perform. Admin permissions are off by default. To remove an admin or owner, an owner must first change their role to member; a room must always have at least one owner.
- **Leaving and rejoining:** any room member can leave, but the last owner must first make another member an owner. If the owner is the only member, they must add someone and promote them before leaving. Someone removed from a public room must use **Find public rooms** to request reentry; an owner or admin with permission to add members can approve or deny the request in **Room settings**. Someone who leaves voluntarily can rejoin a public room without requesting. Removed private-room members must be added again by an authorized member.
- **Start a DM:** enter the other person's exact username. To find someone who
  has opted in, enter the start of their username, first name, or last name;
  or their full first name followed by their last name (or its beginning), then
  press Enter. Select a result and
  choose **Start DM**. Search shows up to 10 matches; refine the prefix if needed.
- **Notifications:** the bell shows up to the latest 50 in-app notifications, hiding muted ones; its count includes all unread unmuted notifications. Conversations with unread messages appear in bold with a dot; muted conversations appear gray, including when unread. Opening a conversation marks its notifications as read, including muted ones. **Mark all as read** marks every currently unread notification, including older and muted ones.
- **Pings:** type `@username` in a message, using the person's username rather than display name. Matching ignores capitalization, partial usernames, email addresses, and mentions inside spoilers. In each chatroom or DM, choose **Enable ping alerts** and allow browser notifications to receive a browser alert for new pings; use **Disable ping alerts** to turn them off for that chat. Muting the chat also suppresses ping alerts, without changing its ping setting. Settings follow your account, but browser permission must be granted on each browser/device. Permission can also be revoked in browser settings. Notifications may expose the message on your device's screen; spoilers are hidden. The chat must remain open and signed in; this is not background push, and browser/OS support and Google Sites embed permissions vary. If permission is blocked in the embed, try the Firebase Hosting URL directly. Multiple open tabs may each show an alert.
- **Mute a room or DM:** open the conversation and select **Mute notifications**. Muted notifications are still stored but are hidden from the list, count, and in-app alerts until you unmute. They still count toward Firestore usage. The setting is private to your account and follows you across devices.
- **Reply and delete:** reply to a message or delete your own messages.
- **Settings and profiles:** change your username, optional display name, bio, custom text status, profile-picture HTTPS link, dark mode, and color theme. Choose whether your status appears beside your name; it remains visible in your profile. Click a name on a message, DM heading, or room member list to view the profile. These settings follow your account. The custom status is not automatic online/offline presence. Change your passcode using your current passcode. Enable **Searchable for DMs** and provide a first and last name to appear in people search. This is off by default. Turning it off deletes your directory entry and names; you must re-enter them to opt in again.
- **Images:** select **Image** beside the message box and paste a direct HTTPS image link, optionally with a message. The image remains available only as long as its external host serves it; deleting a message does not delete the hosted file.
- **Resize chat:** drag the divider between the conversation list and chat, or focus it and use the left and right arrow keys.
- **Formatting:** select text, choose **Format** beside Send, and use the bold, italic, underline, strikethrough, or spoiler button. Spoilers are hidden until clicked, including in notification and reply previews, but they are not encrypted.

The searchable directory, including opted-in first and last names and usernames,
is visible to all signed-in users. Single-word searches run three Firestore
queries; full-name searches query each possible first/last-name boundary. These
queries count toward Firestore usage. Search opt-out removes the directory
entry but does not prevent someone from finding or guessing your username,
seeing it in a shared chat, or sending you a DM by exact username. People may
retain information they saw before you opted out.

External image hosts receive viewers' IP addresses when images load, including
in private conversations. The app does not send the page's referrer to those
hosts. Profile names, custom statuses and picture links are visible to signed-in users. Use a
host you trust, and do not use image links to share private files unless the
host provides appropriate access controls.

## Embed it in Google Sites

In Google Sites, choose **Insert → Embed → By URL**, paste the Firebase Hosting URL, then resize the embed to fit your page. Publish the Google Site to make the embedded chat available to visitors.

## Important

Only signed-in users can access the chat. Public room metadata is visible to signed-in users, but room messages, DMs and private rooms are limited to their members. Usernames are visible to signed-in users so they can find each other. Firestore rules restrict message access, message size, and deletion to the author. Firebase web app configuration is public; Firestore rules, not a hidden API key, control access to your data. This starter does not include abuse-rate limiting.
