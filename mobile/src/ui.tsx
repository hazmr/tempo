import { type ReactNode, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
  type TextStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { LucideIcon } from "lucide-react-native";
import { useTempo } from "./session";

export function useNow(interval = 1000) {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), interval);
    return () => clearInterval(t);
  }, [interval]);
  return now;
}
export function Label({
  children,
  size = 15,
  strong = false,
  tone = "fg",
  style,
}: {
  children: ReactNode;
  size?: number;
  strong?: boolean;
  tone?: "fg" | "muted" | "accent" | "error";
  style?: TextStyle;
}) {
  const { colors } = useTempo();
  return (
    <Text
      style={{
        color: colors[tone],
        fontSize: size,
        fontWeight: strong ? "600" : "400",
        fontVariant: ["tabular-nums"],
        ...style,
      }}
    >
      {children}
    </Text>
  );
}
export function Row({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
      }}
    >
      {children}
    </View>
  );
}
export function Card({
  children,
  highlight = false,
}: {
  children: ReactNode;
  highlight?: boolean;
}) {
  const { colors: c } = useTempo();
  return (
    <View
      style={{
        backgroundColor: c.panel,
        borderWidth: 1,
        borderColor: highlight ? c.accent : c.line,
        borderRadius: 16,
        padding: 18,
        gap: 15,
      }}
    >
      {children}
    </View>
  );
}
export function Button({
  title,
  onPress,
  disabled,
  busy,
  secondary,
  icon: Icon,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  secondary?: boolean;
  icon?: LucideIcon;
}) {
  const { colors: c } = useTempo();
  const color = secondary ? c.accent : "white";
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => ({
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        backgroundColor: secondary ? c.tint : "#047451",
        borderRadius: 13,
        minHeight: secondary ? 48 : 58,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: 10,
        paddingHorizontal: 12,
      })}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        Icon && <Icon size={20} color={color} />
      )}
      <Label strong size={secondary ? 15 : 17} style={{ color }}>
        {title}
      </Label>
    </Pressable>
  );
}
export function Badge({
  text,
  warn = false,
}: {
  text: string;
  warn?: boolean;
}) {
  const { colors: c } = useTempo();
  return (
    <View
      style={{
        backgroundColor: warn ? c.dim : c.tint,
        borderRadius: 24,
        paddingHorizontal: 12,
        paddingVertical: 6,
        alignSelf: "center",
      }}
    >
      <Label
        tone={warn ? "muted" : "accent"}
        strong
        size={13}
        style={{ textTransform: "capitalize" }}
      >
        {text}
      </Label>
    </View>
  );
}
export function Segments<T extends string>({
  choices,
  value,
  change,
}: {
  choices: readonly T[];
  value: T;
  change: (v: T) => void;
}) {
  const { colors: c } = useTempo();
  return (
    <View
      style={{
        backgroundColor: c.dim,
        flexDirection: "row",
        borderRadius: 12,
        padding: 4,
      }}
    >
      {choices.map((item) => (
        <Pressable
          key={item}
          accessibilityRole="button"
          accessibilityState={{ selected: item === value }}
          onPress={() => change(item)}
          style={{
            flex: 1,
            borderRadius: 10,
            paddingVertical: 12,
            alignItems: "center",
            backgroundColor: item === value ? c.panel : undefined,
          }}
        >
          <Label size={14} strong tone={item === value ? "accent" : "muted"}>
            {item}
          </Label>
        </Pressable>
      ))}
    </View>
  );
}
type DataState = {
  isPending: boolean;
  isRefetching: boolean;
  error: Error | null;
  refetch: () => unknown;
};
export function Screen({
  title,
  subtitle,
  query,
  children,
  footer,
}: {
  title: ReactNode;
  subtitle: string;
  query?: DataState;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const { colors: c } = useTempo();
  return (
    <SafeAreaView
      style={{ backgroundColor: c.bg, flex: 1 }}
      edges={["top", "left", "right"]}
    >
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          width: "100%",
          maxWidth: 580,
          alignSelf: "center",
          paddingHorizontal: 20,
          paddingTop: 28,
          paddingBottom: 40,
          gap: 16,
        }}
        refreshControl={
          query ? (
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void query.refetch()}
              tintColor={c.accent}
            />
          ) : undefined
        }
      >
        <View style={{ gap: 6, marginBottom: 6 }}>
          {typeof title === "string" ? (
            <Label size={27} strong style={{ letterSpacing: -0.7 }}>
              {title}
            </Label>
          ) : (
            title
          )}
          <Label tone="muted">{subtitle}</Label>
        </View>
        {query?.isPending ? (
          <View accessibilityLabel="Loading" style={{ gap: 16 }}>
            {[140, 80, 80].map((height, i) => (
              <View
                key={i}
                style={{ height, borderRadius: 16, backgroundColor: c.dim }}
              />
            ))}
          </View>
        ) : query?.error ? (
          <Card>
            <Label tone="error">{query.error.message}</Label>
            <Button
              title="Try again"
              onPress={() => query.refetch()}
              busy={query.isRefetching}
            />
          </Card>
        ) : (
          children
        )}
        {footer}
      </ScrollView>
    </SafeAreaView>
  );
}
