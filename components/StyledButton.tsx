import React, { forwardRef } from "react";
import { Animated, Pressable, StyleSheet, StyleProp, ViewStyle, PressableProps, TextStyle, View } from "react-native";
import { ThemedText } from "./ThemedText";
import { Colors } from "@/constants/Colors";
import { useButtonAnimation } from "@/hooks/useAnimation";

interface StyledButtonProps extends PressableProps {
  children?: React.ReactNode;
  text?: string;
  variant?: "default" | "primary" | "ghost";
  isSelected?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export const StyledButton = forwardRef<View, StyledButtonProps>(
  (
    {
      children,
      text,
      variant = "default",
      isSelected = false,
      style,
      textStyle,
      accessibilityLabel,
      accessibilityState,
      ...rest
    },
    ref
  ) => {
    const [isFocused, setIsFocused] = React.useState(false);
    const animationStyle = useButtonAnimation(isFocused);

    return (
      <Animated.View style={[animationStyle, style]}>
        <Pressable
          android_ripple={{ color: "transparent" }}
          ref={ref}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          accessible
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? (typeof text === "string" ? text : undefined)}
          accessibilityState={{
            selected: isSelected,
            ...(rest.disabled ? { disabled: true } : null),
            ...accessibilityState,
          }}
          style={({ focused }) => [
            styles.button,
            variantStyles[variant].button,
            isSelected && (variantStyles[variant].selectedButton ?? styles.selectedButton),
            focused && (variantStyles[variant].focusedButton ?? styles.focusedButton),
          ]}
          {...rest}
        >
          {text ? (
            <ThemedText
              style={[
                styles.text,
                variantStyles[variant].text,
                isSelected && (variantStyles[variant].selectedText ?? styles.selectedText),
                textStyle,
              ]}
            >
              {text}
            </ThemedText>
          ) : (
            children
          )}
        </Pressable>
      </Animated.View>
    );
  }
);

StyledButton.displayName = "StyledButton";

const colors = Colors.dark;

// 样式在模块级别创建：按钮在剧集/分类列表中会实例化上百次，
// 放在渲染函数里会导致每次渲染都重建多个 StyleSheet。
const variantStyles = {
  default: StyleSheet.create({
    button: {
      backgroundColor: colors.border,
    },
    text: {
      color: colors.text,
    },
    selectedButton: {
      backgroundColor: colors.primary,
    },
    focusedButton: {
      borderColor: colors.primary,
    },
    selectedText: {
      color: Colors.dark.text,
    },
  }),
  primary: StyleSheet.create({
    button: {
      backgroundColor: "transparent",
    },
    text: {
      color: colors.text,
    },
    focusedButton: {
      backgroundColor: colors.primary,
      borderColor: colors.background,
    },
    selectedButton: {
      backgroundColor: colors.primary,
    },
    selectedText: {
      color: colors.link,
    },
  }),
  ghost: StyleSheet.create({
    button: {
      backgroundColor: "transparent",
    },
    text: {
      color: colors.text,
    },
    focusedButton: {
      backgroundColor: "rgba(119, 119, 119, 0.2)",
      borderColor: colors.primary,
    },
    selectedButton: {},
    selectedText: {},
  }),
};

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "transparent",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  focusedButton: {
    backgroundColor: colors.link,
    borderColor: colors.background,
    elevation: 5,
    shadowColor: colors.link,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 15,
  },
  selectedButton: {
    backgroundColor: colors.tint,
  },
  text: {
    fontSize: 16,
    fontWeight: "500",
    color: colors.text,
  },
  selectedText: {
    color: Colors.dark.text,
  },
});
