# Basic Chatroom

A small, real-time chat page that you can host on Firebase and embed in Google Sites.

## Deploy and check the login fix

The fix is in the code, but the live site will not use it until you deploy it.

1. Open a terminal in the `basic-chatroom` folder containing the updated `app.js`.
2. If the Firebase CLI is not installed, install it with:

   ```sh
   npm install -g firebase-tools
   ```

3. Sign in with a Google account that has access to the Firebase project:

   ```sh
   firebase login
   ```

4. In the [Firebase Console](https://console.firebase.google.com/), select
   `basic-chatroom1987`. Under **Build → Authentication → Sign-in method**,
   make sure **Email/Password** is enabled. Under **Build → Firestore Database**,
   make sure a database exists.
5. Deploy the updated site:

   ```sh
   firebase deploy --only hosting --project basic-chatroom1987
   ```

6. Open [the chatroom](https://basic-chatroom1987.web.app/) and refresh the
   page. Try signing in, or create an account with an email, a unique username,
   and a passcode of at least 10 characters. If you create an account, sign out
   and sign back in to check both flows.
7. If it still fails, note the message shown on the page and check the browser
   console. A permissions error may mean the Firestore rules have not been
   deployed. Review `firestore.rules` and `firestore.indexes.json` first, then
   deploy them if they are the rules and indexes you want for this project:

   ```sh
   firebase deploy --only firestore --project basic-chatroom1987
   ```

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
   - `appId`: copy `appId`

   Keep the property names as they are and only replace the quoted placeholder values. The Firebase snippet may include other properties; this chat does not need them. Do not paste the whole snippet or add a second `initializeApp()` call.
7. In **Build → Authentication → Get started → Sign-in method**, enable **Email/Password** and save. This lets users create accounts with an email and their own passcode, and lets Firebase send passcode-reset emails.
8. In **Build → Firestore Database**, create a database. Choose a location near your users. The deployed `firestore.rules` file supplies the access rules and `firestore.indexes.json` supplies the indexes needed for room lists.
9. Install the Firebase CLI, sign in, and select the same project:

   ```sh
   npm install -g firebase-tools
   firebase login
   firebase use --add
   ```

10. Deploy the site, Firestore rules, and indexes:

   ```sh
   firebase deploy --only hosting,firestore
   ```

Firebase prints a Hosting URL after deployment.

If sign-in or account creation fails after deployment, check the message on the
page and the browser console. Confirm that Email/Password sign-in is enabled,
Firestore exists, and the current site and Firestore rules have been deployed
to the same Firebase project. Redeploy after changing the code or rules.

## Using the chat

- **Create an account:** enter an email, a unique username (3–20 lowercase letters, numbers, or underscores), and a passcode of at least 10 characters. Users sign in with email and passcode; their username is shown to other chat users.
- **Reset a passcode:** enter the account email and choose **Send passcode reset email**. The account email is not shown in the chat.
- **Create a room:** select public or private. Anyone signed in can read and join public rooms. Private rooms are visible only to the usernames invited when the room is created.
- **Start a DM:** enter the other person's username.
- **Notifications:** the bell shows recent in-app activity for DMs and rooms the user has joined. This is not browser push and won't alert users while the chat is closed.
- **Reply and delete:** reply to a message or delete your own messages. Emoji buttons insert common emojis; other emoji can be typed directly.

## Embed it in Google Sites

In Google Sites, choose **Insert → Embed → By URL**, paste the Firebase Hosting URL, then resize the embed to fit your page. Publish the Google Site to make the embedded chat available to visitors.

## Important

Only signed-in users can access the chat. Public rooms are visible to all signed-in users; DMs and private rooms are limited to their members. Usernames are visible to signed-in users so they can find each other. Firestore rules restrict message access, message size, and deletion to the author. Firebase web app configuration is public; Firestore rules, not a hidden API key, control access to your data. This starter does not include moderation or abuse-rate limiting.
