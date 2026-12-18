import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Store from "expo-secure-store";
import { Platform } from "react-native";
import type { Request } from "./data";

// Load the native module only on builds that support remote notifications.
export async function register(request: Request, interactive = true) {
  if (Constants.executionEnvironment === "storeClient" || !Device.isDevice) {
    throw new Error(
      "Reminders need a development or production build on a physical device.",
    );
  }
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;
  if (!projectId)
    throw new Error("Connect this build to an EAS project for reminders.");
  const push = await import("expo-notifications");
  if (Platform.OS === "android") {
    await push.setNotificationChannelAsync("default", {
      name: "Attendance reminders",
      importance: push.AndroidImportance.HIGH,
    });
  }
  let permission = await push.getPermissionsAsync();
  if (!interactive && !permission.granted) return;
  if (!permission.granted && permission.canAskAgain)
    permission = await push.requestPermissionsAsync();
  if (!permission.granted)
    throw new Error(
      "Allow Tempo notifications in device settings, then retry.",
    );
  push.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  const { data: token } = await push.getExpoPushTokenAsync({ projectId });
  const old = await Store.getItemAsync("push");
  if (old && old !== token) await unregister(request);
  await Store.setItemAsync("push", token);
  await request("/devices", "POST", { token });
}
export async function unregister(request: Request) {
  const token = await Store.getItemAsync("push");
  if (token) {
    await request("/devices", "DELETE", { token });
    await Store.deleteItemAsync("push");
  }
}
