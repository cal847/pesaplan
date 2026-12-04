# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Local event logging

The app writes structured events through `src/lib/logging/logger.ts` to the React Native console. Events cover startup and database migrations, permissions and background SMS scans, local data changes, budget notifications, backup/restore stages, app lock and recovery, and slow operations. Log levels are `DEBUG`, `INFO`, `WARN`, `ERROR`, and `FATAL`; slow operations are warned after five seconds.

Logs are not sent to a server or persisted by the app. Diagnostic fields are allowlisted, and sensitive transaction, SMS, account, and authentication data must not be logged.

## Bill and subscription reminders

Items in bill, subscription, and essential budget sections with a due date receive local notifications at 9:00 a.m. on the 7th, 3rd, and 1st days before the due date, and on the due date. If unpaid, daily overdue notifications include the overdue day count and offer Yes and No actions. The due date remains unchanged until Yes; confirming payment advances it by one month using the stored recurring day, then schedules the next countdown. Overdue notifications are pre-scheduled for a 30-day window per bill, subject to a 64-notification capacity, and the schedule is refreshed when the app resumes or a notification is handled. Delivered reminders also appear in the in-app notifications modal.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
