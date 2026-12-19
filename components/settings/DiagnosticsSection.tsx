import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { SettingsSection } from "./SettingsSection";
import { ThemedText } from "@/components/ThemedText";
import { StyledButton } from "@/components/StyledButton";
import {
  clearPlaybackErrors,
  loadPlaybackErrors,
  PlaybackErrorRecord,
  PlaybackErrorStage,
} from "@/services/errorReporter";

const STAGE_LABEL: Record<PlaybackErrorStage, string> = {
  video: "播放",
  timeout: "加载超时",
  fallback: "切换源",
  live: "直播",
  seek: "跳转",
};

const KIND_LABEL: Record<string, string> = {
  ssl: "证书",
  network: "网络",
  other: "其他",
  unknown: "未知",
};

const formatTime = (time: number) => {
  const date = new Date(time);
  const pad = (n: number) => `${n}`.padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(
    date.getSeconds()
  )}`;
};

/**
 * 播放诊断：展示最近的播放失败记录（仅本地存储，不上报服务器）。
 */
export const DiagnosticsSection: React.FC = () => {
  const [records, setRecords] = useState<PlaybackErrorRecord[]>([]);

  const refresh = useCallback(async () => {
    setRecords(await loadPlaybackErrors());
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleClear = useCallback(async () => {
    await clearPlaybackErrors();
    setRecords([]);
  }, []);

  const visible = records.slice(0, 5);

  return (
    <SettingsSection>
      <ThemedText type="subtitle" style={styles.title}>
        播放诊断
      </ThemedText>
      <ThemedText style={styles.description}>
        最近 {visible.length} 条播放失败记录，仅保存在本机，用于排查片源与网络问题。
      </ThemedText>

      {visible.length === 0 ? (
        <ThemedText style={styles.empty}>暂无记录</ThemedText>
      ) : (
        visible.map((record) => (
          <View key={record.id} style={styles.item}>
            <ThemedText style={styles.itemHeader}>
              {formatTime(record.time)} · {STAGE_LABEL[record.stage] ?? record.stage} ·{" "}
              {KIND_LABEL[record.kind] ?? record.kind}
            </ThemedText>
            <ThemedText style={styles.itemMessage} numberOfLines={2}>
              {record.message}
              {record.source ? `（${record.source}）` : ""}
            </ThemedText>
            {record.url ? (
              <ThemedText style={styles.itemUrl} numberOfLines={1}>
                {record.url}
              </ThemedText>
            ) : null}
          </View>
        ))
      )}

      <View style={styles.actions}>
        <StyledButton text="刷新" onPress={refresh} style={styles.action} />
        <StyledButton
          text="清空记录"
          onPress={handleClear}
          style={styles.action}
          disabled={visible.length === 0}
        />
      </View>
    </SettingsSection>
  );
};

const styles = StyleSheet.create({
  title: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 8,
  },
  description: {
    fontSize: 13,
    opacity: 0.7,
    marginBottom: 12,
  },
  empty: {
    fontSize: 14,
    opacity: 0.6,
    marginBottom: 12,
  },
  item: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "#2a2a2a",
  },
  itemHeader: {
    fontSize: 12,
    opacity: 0.6,
  },
  itemMessage: {
    fontSize: 14,
    marginTop: 2,
  },
  itemUrl: {
    fontSize: 11,
    opacity: 0.5,
    marginTop: 2,
  },
  actions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
  },
  action: {
    minWidth: 110,
  },
});
