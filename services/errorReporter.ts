import AsyncStorage from "@react-native-async-storage/async-storage";
import Logger from "@/utils/Logger";

const logger = Logger.withTag("ErrorReporter");

const STORAGE_KEY = "oriontv:diagnostics:playback-errors";
const MAX_RECORDS = 20;
// 同一条错误在该时间窗内只记录一次，避免播放失败重试风暴写满缓冲区
const DEDUPE_WINDOW = 30 * 1000;
const PERSIST_DEBOUNCE = 1000;

export type PlaybackErrorStage = "video" | "timeout" | "fallback" | "live" | "seek";
export type PlaybackErrorKind = "ssl" | "network" | "other" | "unknown";

export interface PlaybackErrorRecord {
  id: string;
  time: number;
  stage: PlaybackErrorStage;
  kind: PlaybackErrorKind;
  message: string;
  /** 已去掉 query/fragment 的地址，避免把签名参数、token 落盘 */
  url?: string;
  source?: string;
  episodeIndex?: number;
}

export type PlaybackErrorInput = Omit<PlaybackErrorRecord, "id" | "time">;

let records: PlaybackErrorRecord[] = [];
let hydrated = false;
let hydrating: Promise<void> | null = null;
let lastFingerprint = "";
let lastFingerprintTime = 0;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

const sanitizeUrl = (url?: string): string | undefined => {
  if (!url) return undefined;
  return url.split("?")[0].split("#")[0].slice(0, 180);
};

const persist = async () => {
  persistTimer = null;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch (error) {
    logger.debug("Failed to persist playback errors:", error);
  }
};

const schedulePersist = () => {
  if (persistTimer) return;
  persistTimer = setTimeout(persist, PERSIST_DEBOUNCE);
};

const hydrate = async (): Promise<void> => {
  if (hydrated) return;
  if (hydrating) return hydrating;

  hydrating = (async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const stored = parsed.filter((item) => item && typeof item.message === "string");
          // 水合前可能已经记录过新错误，合并时保留内存中的最新记录
          const known = new Set(records.map((item) => item.id));
          records = [...records, ...stored.filter((item) => !known.has(item.id))].slice(0, MAX_RECORDS);
        }
      }
    } catch (error) {
      logger.debug("Failed to load playback errors:", error);
    } finally {
      hydrated = true;
      hydrating = null;
    }
  })();

  return hydrating;
};

/**
 * 记录一次播放相关失败。
 * 仅落本地（环形缓冲 + AsyncStorage），不发起任何网络请求，避免引入隐私与合规风险。
 */
export const reportPlaybackError = (input: PlaybackErrorInput): void => {
  const url = sanitizeUrl(input.url);
  const fingerprint = `${input.stage}|${input.kind}|${input.message}|${url ?? ""}|${input.source ?? ""}`;
  const now = Date.now();

  if (fingerprint === lastFingerprint && now - lastFingerprintTime < DEDUPE_WINDOW) {
    return;
  }
  lastFingerprint = fingerprint;
  lastFingerprintTime = now;

  const record: PlaybackErrorRecord = {
    ...input,
    url,
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
    time: now,
  };

  records = [record, ...records].slice(0, MAX_RECORDS);
  logger.warn(`[PLAYBACK_ERROR] ${input.stage}/${input.kind}: ${input.message}`, url ?? "");

  void hydrate().then(schedulePersist);
};

export const loadPlaybackErrors = async (): Promise<PlaybackErrorRecord[]> => {
  await hydrate();
  return records;
};

export const getPlaybackErrors = (): PlaybackErrorRecord[] => records;

export const clearPlaybackErrors = async (): Promise<void> => {
  records = [];
  lastFingerprint = "";
  lastFingerprintTime = 0;
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    logger.debug("Failed to clear playback errors:", error);
  }
};
