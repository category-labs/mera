# mera React Native trading demo

An Expo paper-trading app sharing the same fictional stock and private demo
network as the web and Chrome extension demos, using a passkey account.

The app can:

- show the live NAD market without an account;
- create a passkey or sign in with one from the web demo to derive the same address;
- fund the account with play money from the demo faucet;
- buy and sell shares silently using the signing session;
- track position profit and loss;
- store the account on the device and unlock it with a biometric or device credential instead of a passkey prompt;
- reveal the recovery phrase after a fresh passkey check.

## Requirements

- Node.js 26 or newer.
- Xcode for iOS or Android Studio for Android.
- An iOS 18 or newer device or simulator, or an Android device or emulator with
  a passkey provider that supports PRF.
- An HTTPS host for the passkey domain files.

## Configure passkeys

### Choose the passkey domain

The relying party ID is the host the passkeys belong to. It must match the host
that serves the files below.

The demo defaults to `mera.category.xyz`. Set `MERA_RP_ID` to use another host:

```bash
export MERA_RP_ID=passkeys.example.com
```

Use a host name without `https://` or a path.

The app ID is `xyz.category.mera.demo`. Change `applicationId` in
[app.config.ts](app.config.ts) if the app uses another ID.

### iOS

1. Open
   [well-known/apple-app-site-association](well-known/apple-app-site-association).
2. Replace `TEAM_ID` with the Apple team ID.
3. Replace `xyz.category.mera.demo` if the bundle ID changed.
4. Serve the file at:

   ```text
   https://<rpId>/.well-known/apple-app-site-association
   ```

[app.config.ts](app.config.ts) adds `webcredentials:<rpId>` to the app's
Associated Domains when Expo creates the iOS project.

### Android

1. Open [well-known/assetlinks.json](well-known/assetlinks.json).
2. Replace `xyz.category.mera.demo` if the Android package changed.
3. Replace `SHA256_FINGERPRINT` with each Android signing certificate's SHA-256
   fingerprint.
4. Serve the file at:

   ```text
   https://<rpId>/.well-known/assetlinks.json
   ```

For a local Android build, print the debug certificate with:

```bash
keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android
```

Both files must be public over HTTPS and return JSON without a redirect.

## Run the app

From the repository root:

```bash
npm ci
npm run build
npm run prebuild -w demos/mobile
npm run ios -w demos/mobile
```

Run `npm run android -w demos/mobile` instead for Android.

The root install links the local library workspace. Rebuild the library after
changing it:

```bash
npm run build
```

## Account storage and locking

After passkey creation or sign-in, the app saves the PRF output in secure
storage gated by a biometric or device credential, and saves the account address
in ungated storage ([src/storage.ts](src/storage.ts)).

On launch, the app reads only the address so balances render without a prompt.
The first trade unlocks the stored PRF output with a biometric or device
credential and derives the signing key without another passkey prompt.

- **Lock** ends the signing session and keeps the stored account.
- **Sign out** ends the session and clears the stored account without deleting
  the passkey from the provider. The credential ID stays remembered for
  `excludeCredentials`, and the position cost basis stays for the next sign-in.
- **Export account** prompts for the passkey again and displays the recovery phrase.

SecureStore data can persist across app reinstalls on iOS; Android clears it on
uninstall.
