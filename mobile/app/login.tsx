import { useState } from "react";
import { TextInput, View, Pressable, Image } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react-native";
import { useTempo } from "../src/session";
import { Button, Card, Label, Screen } from "../src/ui";
import type { Session } from "../src/data";
const modes = {
  login: "Sign in",
  register: "Create account",
  "forgot-password": "Send reset email",
};
type Mode = keyof typeof modes;
export default function Auth() {
  const { colors: c, request, login } = useTempo();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, show] = useState(false);
  const [notice, notify] = useState("");
  const reset = mode === "forgot-password";
  const signup = mode === "register";
  const submit = useMutation({
    mutationFn: async () => {
      const credentials = { email: email.trim(), password };
      if (mode === "login")
        return login(
          await request<Session>("/auth/login", "POST", credentials),
        );
      const response = await request<{ message: string }>(
        "/auth/" + mode,
        "POST",
        reset ? { email: email.trim() } : { ...credentials, name: name.trim() },
      );
      notify(response.message);
      setPassword("");
      show(false);
      setMode("login");
    },
  });
  function field(label: string, value: string, change: (v: string) => void) {
    return (
      <View key={label} style={{ gap: 8 }}>
        <Label size={14} strong>
          {label}
        </Label>
        <View>
          <TextInput
            accessibilityLabel={label}
            editable={!submit.isPending}
            autoCorrect={false}
            value={value}
            onChangeText={change}
            autoCapitalize={label === "Name" ? "words" : "none"}
            keyboardType={label === "Email" ? "email-address" : "default"}
            secureTextEntry={label === "Password" && !showPassword}
            autoComplete={
              label === "Email"
                ? "email"
                : label === "Name"
                  ? "name"
                  : signup
                    ? "new-password"
                    : "current-password"
            }
            style={{
              fontSize: 16,
              paddingLeft: 14,
              paddingRight: label === "Password" ? 48 : 14,
              minHeight: 50,
              color: c.fg,
              backgroundColor: c.bg,
              borderWidth: 1,
              borderColor: c.line,
              borderRadius: 11,
            }}
          />
          {label === "Password" && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                showPassword ? "Hide password" : "Show password"
              }
              onPress={() => show(!showPassword)}
              style={{
                position: "absolute",
                right: 0,
                top: 0,
                height: 50,
                width: 48,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {showPassword ? (
                <EyeOff size={20} color={c.muted} />
              ) : (
                <Eye size={20} color={c.muted} />
              )}
            </Pressable>
          )}
        </View>
      </View>
    );
  }
  const link = (to: Mode, title: string) => (
    <Pressable
      accessibilityRole="button"
      disabled={submit.isPending}
      onPress={() => {
        setMode(to);
        submit.reset();
        notify("");
        setPassword("");
        show(false);
      }}
      style={{ paddingVertical: 10, alignItems: "center" }}
    >
      <Label strong tone="accent">
        {title}
      </Label>
    </Pressable>
  );
  return (
    <Screen
      title={
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            marginVertical: 8,
          }}
        >
          <Image
            source={require("../assets/icon.png")}
            style={{ width: 38, height: 38, borderRadius: 12 }}
          />
          <Label size={29} strong style={{ letterSpacing: -1 }}>
            Tempo
          </Label>
        </View>
      }
      subtitle="Time & attendance"
    >
      <Card>
        <Label size={23} strong>
          {reset
            ? "Reset password"
            : signup
              ? "Create account"
              : "Welcome back"}
        </Label>
        {notice && <Label tone="accent">{notice}</Label>}
        {signup && field("Name", name, setName)}
        {field("Email", email, setEmail)}
        {!reset && field("Password", password, setPassword)}
        {signup && (
          <Label size={14} tone="muted">
            Use at least 8 characters.
          </Label>
        )}
        {submit.error && <Label tone="error">{submit.error.message}</Label>}
        <Button
          title={modes[mode]}
          onPress={() => submit.mutate()}
          busy={submit.isPending}
          disabled={
            !email.trim() || (!reset && !password) || (signup && !name.trim())
          }
        />
        {mode === "login" && link("forgot-password", "Forgot password?")}
      </Card>
      {mode === "login"
        ? link("register", "Create account")
        : link("login", "Back to sign in")}
    </Screen>
  );
}
