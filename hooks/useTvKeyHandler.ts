import { useCallback, useRef } from "react";
import { HWEvent, Platform, useTVEventHandler } from "react-native";
import { useFocusEffect } from "expo-router";

/**
 * 统一的 TV 按键处理入口。
 *
 * 设计目标：
 * - 每个页面/分区只声明一份逻辑，不再各自调用 useTVEventHandler；
 * - 仅在 TV 平台、当前页面处于聚焦状态、且 enabled 为 true 时派发；
 * - 通过 ref 持有最新回调，避免每次渲染重新注册监听器。
 *
 * 注意：栈中被覆盖的页面仍挂载在后台，必须依赖页面聚焦状态过滤，
 * 否则会出现"播放页按键同时触发了详情页/直播页逻辑"的问题。
 */
export const useTvKeyHandler = (handler: (event: HWEvent) => void, enabled: boolean = true) => {
  const handlerRef = useRef(handler);
  const enabledRef = useRef(enabled);
  const isScreenFocusedRef = useRef(false);

  handlerRef.current = handler;
  enabledRef.current = enabled;

  useFocusEffect(
    useCallback(() => {
      isScreenFocusedRef.current = true;
      return () => {
        isScreenFocusedRef.current = false;
      };
    }, [])
  );

  useTVEventHandler(
    useCallback((event: HWEvent) => {
      if (!Platform.isTV || !enabledRef.current || !isScreenFocusedRef.current) {
        return;
      }
      handlerRef.current(event);
    }, [])
  );
};

export default useTvKeyHandler;
