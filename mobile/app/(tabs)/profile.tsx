import { Image, View, Switch, Alert } from "react-native";
import * as Picker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, ImagePlus } from "lucide-react-native";
import { useTempo } from "../../src/session";
import { Button, Card, Label, Row, Screen, Segments } from "../../src/ui";
import { register, unregister } from "../../src/push";
import { avatarSource, type Profile } from "../../src/data";

export default function ProfileScreen() {
  const { session, logout, request, colors: c, mode, setMode } = useTempo();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["profile"],
    queryFn: () => request<Profile>("/auth/me"),
  });
  const profile = query.data;
  const update = useMutation({
    mutationFn: async (
      task: "avatar" | "on" | "off" | "reconnect" | "logout",
    ) => {
      if (task === "logout") {
        try {
          await unregister(request);
        } catch {
          Alert.alert(
            "Signed out",
            "Could not unregister this device. Turn off Tempo reminders in device settings to stop delivery.",
          );
        }
        logout();
        return;
      }
      if (task === "avatar") {
        const image = await Picker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          aspect: [1, 1],
        });
        if (image.canceled) return;
        const rendered = await ImageManipulator.manipulate(image.assets[0].uri)
          .resize({ width: 512 })
          .renderAsync();
        const { base64 } = await rendered.saveAsync({
          format: SaveFormat.JPEG,
          compress: 0.82,
          base64: true,
        });
        if (!base64) throw new Error("Could not read this photo.");
        await request("/avatar", "POST", { base64 });
        return "Photo updated";
      }
      if (task === "off") await unregister(request);
      else await register(request);
      await request("/auth/me", "PATCH", { notifications: task !== "off" });
      return task === "off" ? "Reminders disabled" : "Reminders connected";
    },
    onSuccess: (_, task) =>
      task === "logout"
        ? undefined
        : client.invalidateQueries({ queryKey: ["profile"] }),
  });
  return (
    <Screen
      title="Profile"
      subtitle="Your account & preferences"
      query={query}
      footer={
        <Button
          secondary
          title="Sign out"
          icon={LogOut}
          onPress={() => update.mutate("logout")}
          disabled={update.isPending}
          busy={update.isPending && update.variables === "logout"}
        />
      }
    >
      {profile && (
        <>
          <Card>
            <View style={{ alignItems: "center", gap: 10 }}>
              {profile.avatar_url ? (
                <Image
                  style={{ width: 88, height: 88, borderRadius: 44 }}
                  source={{
                    uri: avatarSource(
                      profile.avatar_url,
                      process.env.EXPO_PUBLIC_API_URL,
                    ),
                  }}
                />
              ) : (
                <View
                  style={{
                    width: 88,
                    height: 88,
                    borderRadius: 44,
                    backgroundColor: c.tint,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Label size={32} strong tone="accent">
                    {profile.name[0]?.toUpperCase()}
                  </Label>
                </View>
              )}
              <Label size={20} strong>
                {profile.name}
              </Label>
              <Label tone="muted">{session?.user.email}</Label>
            </View>
            <Button
              icon={ImagePlus}
              title="Change photo"
              secondary
              onPress={() => update.mutate("avatar")}
              disabled={update.isPending}
              busy={update.isPending && update.variables === "avatar"}
            />
            <Row>
              <Label tone="muted">Role</Label>
              <Label strong style={{ textTransform: "capitalize" }}>
                {profile.role}
              </Label>
            </Row>
            <Row>
              <Label tone="muted">Weekly target</Label>
              <Label strong>{profile.weekly_target_hours} hours</Label>
            </Row>
          </Card>
          <Card>
            <Label strong>Appearance</Label>
            <Segments
              choices={["System", "Light", "Dark"] as const}
              value={mode}
              change={setMode}
            />
            <Row>
              <Label strong>Push reminders</Label>
              <Switch
                accessibilityLabel="Push reminders"
                disabled={update.isPending}
                trackColor={{ true: "#047451" }}
                value={profile.notifications}
                onValueChange={(v) => update.mutate(v ? "on" : "off")}
              />
            </Row>
            <Label tone="muted" size={14}>
              Get a reminder before a shift, when your break approaches and when
              it’s due.
            </Label>
            {profile.notifications && (
              <Button
                secondary
                title="Connect this device"
                onPress={() => update.mutate("reconnect")}
                disabled={update.isPending}
              />
            )}
            {update.isPending && update.variables !== "avatar" && (
              <Label tone="muted">Updating…</Label>
            )}
            {update.error ? (
              <Label tone="error">{update.error.message}</Label>
            ) : (
              update.data && <Label tone="accent">{update.data}</Label>
            )}
          </Card>
        </>
      )}
    </Screen>
  );
}
