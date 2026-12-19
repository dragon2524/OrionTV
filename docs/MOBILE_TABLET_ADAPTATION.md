# OrionTV 多端（TV / 平板 / 手机）适配说明

本文档描述当前代码中真实生效的多端适配实现，替代此前的规划稿。

## 1. 设备判定

`hooks/useResponsiveLayout.ts` 通过 `useWindowDimensions()`（全局单订阅）与 `Platform.isTV` 判定设备：

```typescript
interface ResponsiveConfig {
  deviceType: 'mobile' | 'tablet' | 'tv';
  columns: number;
  cardWidth: number;
  cardHeight: number;
  spacing: number;
  isPortrait: boolean;
  screenWidth: number;
  screenHeight: number;
}
```

断点：

| 设备 | 条件 |
| --- | --- |
| TV | `Platform.isTV` 或宽度 ≥ 1024 |
| 平板 | 768 ≤ 宽度 < 1024 |
| 手机 | 宽度 < 768 |

`utils/DeviceUtils.ts` 使用相同规则，供非 Hook 场景（触摸目标尺寸等）复用。

## 2. 样式

- 页面公共样式：`utils/ResponsiveStyles.ts` 的 `useCommonResponsiveStyles()`，按 `deviceType + spacing` 缓存 `StyleSheet`，不要在渲染函数里直接 `StyleSheet.create`。
- 组件级样式：`StyledButton`、`CustomScrollView` 的样式均在模块级创建并复用。
- 文案与尺寸：`ThemedText` + `constants/TextStyles.ts`，`useTextStyles()` 已做 memo 化。

## 3. 列表与网格

- 首页 / 搜索 / 收藏：`components/CustomScrollView.tsx`，内部为按行分组的 `FlatList`，带上拉加载。
- 详情页：`app/detail.tsx` 使用单个 `FlatList`（header 为海报/简介/播放源），剧集 `numColumns` 根据 `screenWidth` 计算，手机约 4 列、TV 最多 16 列。
- 播放源：详情页顶部为横向 `FlatList`，数量多时按需渲染。

## 4. 组件选择

`components/VideoCard.tsx` 通过 `React.lazy` + `Suspense` 按 `deviceType` 加载 `VideoCard.mobile / .tablet / .tv`，并整体 `React.memo`，避免三套实现同时求值。

## 5. 导航

- TV：Stack + 焦点导航，页面在 `app/_layout.tsx` 中注册。
- 平板：`TabletSidebarNavigator` 侧边栏。
- 手机：`MobileTabContainer` 底部 Tab。
- Tab 切换统一使用 `router.navigate`，避免 `push` 造成返回栈无限增长。

## 6. TV 按键

所有遥控器事件统一走 `hooks/useTvKeyHandler.ts`：

- 自动判断 `Platform.isTV`；
- 仅在当前页面处于聚焦状态时派发（避免后台页面同时响应）；
- 通过 ref 持有最新回调，避免每次渲染重复注册。

播放页额外使用 `hooks/useTVRemoteHandler.ts`（长按快进/快退、控制条显隐）。

## 7. 已知待办

- TV 焦点顺序与新网格布局需要实机验证。
- `expo-av` 已进入维护状态，后续需评估迁移到 `expo-video`。
- 直播页 M3U 解析仍在 JS 线程完成，超大播放列表需要进一步分片处理。
