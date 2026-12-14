# Basic Chatroom

A small, real-time chat page that you can host on Firebase and embed in Google Sites.

## Set up Firebase

1. Create or open a project at [Firebase Console](https://console.firebase.google.com/).
2. In the top-left project menu, make sure your new project is selected. If creating one, follow the prompts and wait for setup to finish.
3. Click the gear next to **Project Overview**, choose **Project settings**, then stay on the **General** tab.
4. Scroll to **Your apps**. Click the **Web** icon (`</>`), enter an app nickname such as `Basic Chatroom`, and click **Register app**. You do not need to check the Firebase Hosting option here; deployment below sets up Hosting.
5. Firebase will show a **Firebase SDK setup and configuration** screen. Find the `firebaseConfig` object (choose the **Config** option if Firebase offers SDK setup choices) and copy its values. If you already registered the web app, you can get this again from **Project settings → General → Your apps** by selecting that app.
6. In `index.html`, replace the matching values in the existing `firebaseConfig` object:

   - `apiKey`: copy `apiKey`
   - `authDomain`: copy `authDomain`
   - `projectId`: copy `projectId`
   - `appId`: copy `appId`

   Keep the property names as they are and only replace the quoted placeholder values. The Firebase snippet may include other properties; this chat does not need them. Do not paste the whole snippet or add a second `initializeApp()` call.
7. In **Build → Firestore Database**, create a database. Choose a location near your users. The deployed `firestore.rules` file supplies the access rules.
8. Install the Firebase CLI, sign in, and select the same project:

   ```sh
   npm install -g firebase-tools
   firebase login
   firebase use --add
   ```

9. Deploy the site and Firestore rules:

   ```sh
   firebase deploy --only hosting,firestore:rules
   ```

Firebase prints a Hosting URL after deployment.

## Embed it in Google Sites

In Google Sites, choose **Insert → Embed → By URL**, paste the Firebase Hosting URL, then resize the embed to fit your page. Publish the Google Site to make the embedded chat available to visitors.

## Important

This starter allows anyone with the chat URL to read and post messages, and messages are visible to everyone. Firestore rules limit message size and prevent editing or deleting messages, but this is not a private or abuse-resistant chat. Add authentication and stronger abuse controls before using it with a wider audience. Firebase web app configuration is public; Firestore rules, not a hidden API key, control access to your data.
