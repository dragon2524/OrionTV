import Logger from '@/utils/Logger';

const logger = Logger.withTag('M3U8');

interface CacheEntry {
  resolution: string | null;
  timestamp: number;
}

const resolutionCache: { [url: string]: CacheEntry } = {};
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

// 单个 m3u8 探测的超时时间；部分源会长期挂起，不能无限等待
const PROBE_TIMEOUT = 3000;
// 同时探测的源数量上限，避免详情页一次性发起过多请求拖慢首屏与 UI 线程
const MAX_CONCURRENT_PROBES = 4;

let activeProbes = 0;
const probeWaiters: (() => void)[] = [];

const acquireProbeSlot = async (): Promise<void> => {
  if (activeProbes < MAX_CONCURRENT_PROBES) {
    activeProbes += 1;
    return;
  }

  await new Promise<void>((resolve) => probeWaiters.push(resolve));
  activeProbes += 1;
};

const releaseProbeSlot = (): void => {
  activeProbes -= 1;
  const next = probeWaiters.shift();
  if (next) {
    next();
  }
};

export const getResolutionFromM3U8 = async (
  url: string,
  signal?: AbortSignal
): Promise<string | null> => {
  const perfStart = performance.now();
  logger.info(`[PERF] M3U8 resolution detection START - url: ${url.substring(0, 100)}...`);
  
  // 1. Check cache first
  const cachedEntry = resolutionCache[url];
  if (cachedEntry && Date.now() - cachedEntry.timestamp < CACHE_DURATION) {
    const perfEnd = performance.now();
    logger.info(`[PERF] M3U8 resolution detection CACHED - took ${(perfEnd - perfStart).toFixed(2)}ms, resolution: ${cachedEntry.resolution}`);
    return cachedEntry.resolution;
  }

  if (!url.toLowerCase().endsWith(".m3u8")) {
    logger.info(`[PERF] M3U8 resolution detection SKIPPED - not M3U8 file`);
    return null;
  }

  // 每个请求独立的中止控制器：外部取消 + 本地超时
  const controller = new AbortController();
  const abortFromOuter = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      return null;
    }
    signal.addEventListener("abort", abortFromOuter);
  }
  const timeoutId = setTimeout(() => controller.abort(), PROBE_TIMEOUT);

  let acquired = false;
  try {
    await acquireProbeSlot();
    acquired = true;

    const fetchStart = performance.now();
    const response = await fetch(url, { signal: controller.signal });
    const fetchEnd = performance.now();
    logger.info(`[PERF] M3U8 fetch took ${(fetchEnd - fetchStart).toFixed(2)}ms, status: ${response.status}`);
    
    if (!response.ok) {
      return null;
    }
    
    const parseStart = performance.now();
    const playlist = await response.text();
    const lines = playlist.split("\n");
    let highestResolution = 0;
    let resolutionString: string | null = null;

    for (const line of lines) {
      if (line.startsWith("#EXT-X-STREAM-INF")) {
        const resolutionMatch = line.match(/RESOLUTION=(\d+)x(\d+)/);
        if (resolutionMatch) {
          const height = parseInt(resolutionMatch[2], 10);
          if (height > highestResolution) {
            highestResolution = height;
            resolutionString = `${height}p`;
          }
        }
      }
    }
    
    const parseEnd = performance.now();
    logger.info(`[PERF] M3U8 parsing took ${(parseEnd - parseStart).toFixed(2)}ms, lines: ${lines.length}`);

    // 2. Store result in cache
    resolutionCache[url] = {
      resolution: resolutionString,
      timestamp: Date.now(),
    };

    const perfEnd = performance.now();
    logger.info(`[PERF] M3U8 resolution detection COMPLETE - took ${(perfEnd - perfStart).toFixed(2)}ms, resolution: ${resolutionString}`);
    
    return resolutionString;
  } catch (error) {
    const perfEnd = performance.now();
    const aborted = controller.signal.aborted;
    logger.info(
      `[PERF] M3U8 resolution detection ${aborted ? "ABORTED/TIMEOUT" : "ERROR"} - took ${(perfEnd - perfStart).toFixed(2)}ms, error: ${error}`
    );
    return null;
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener("abort", abortFromOuter);
    }
    if (acquired) {
      releaseProbeSlot();
    }
  }
};
