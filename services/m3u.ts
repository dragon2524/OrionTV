import Logger from '@/utils/Logger';

const logger = Logger.withTag('M3U');

export interface Channel {
  id: string;
  name: string;
  url: string;
  logo: string;
  group: string;
}

export const parseM3U = (m3uText: string): Channel[] => {
  const parsedChannels: Channel[] = [];
  const lines = m3uText.split('\n');
  let currentChannelInfo: Partial<Channel> | null = null;

  for (const line of lines) {
    const trimmedLine = line.trim();
    if (trimmedLine.startsWith('#EXTINF:')) {
      currentChannelInfo = {}; // Start a new channel
      const commaIndex = trimmedLine.lastIndexOf(',');
      if (commaIndex !== -1) {
        currentChannelInfo.name = trimmedLine.substring(commaIndex + 1).trim();
        const attributesPart = trimmedLine.substring(8, commaIndex);
        const logoMatch = attributesPart.match(/tvg-logo="([^"]*)"/i);
        if (logoMatch && logoMatch[1]) {
          currentChannelInfo.logo = logoMatch[1];
        }
        const groupMatch = attributesPart.match(/group-title="([^"]*)"/i);
        if (groupMatch && groupMatch[1]) {
          currentChannelInfo.group = groupMatch[1];
        }
      } else {
        currentChannelInfo.name = trimmedLine.substring(8).trim();
      }
    } else if (currentChannelInfo && trimmedLine && !trimmedLine.startsWith('#') && trimmedLine.includes('://')) {
      currentChannelInfo.url = trimmedLine;
      currentChannelInfo.id = currentChannelInfo.url; // Use URL as ID
      
      // Ensure all required fields are present, providing defaults if necessary
      const finalChannel: Channel = {
        id: currentChannelInfo.id,
        url: currentChannelInfo.url,
        name: currentChannelInfo.name || 'Unknown',
        logo: currentChannelInfo.logo || '',
        group: currentChannelInfo.group || 'Default',
      };
      
      parsedChannels.push(finalChannel);
      currentChannelInfo = null; // Reset for the next channel
    }
  }
  return parsedChannels;
};

// 直播源解析结果内存缓存：避免每次进入直播页都重新下载并解析整份播放列表
const M3U_CACHE_TTL = 15 * 60 * 1000; // 15 分钟

interface M3uCacheEntry {
  channels: Channel[];
  timestamp: number;
  url: string;
}

let m3uCache: M3uCacheEntry | null = null;

// 同一地址的并发请求合并为一次，避免重复加载
let m3uInFlight: { url: string; promise: Promise<Channel[]> } | null = null;

export const getCachedM3uChannels = (m3uUrl: string): Channel[] | null => {
  if (!m3uCache || m3uCache.url !== m3uUrl) {
    return null;
  }
  if (Date.now() - m3uCache.timestamp > M3U_CACHE_TTL) {
    return null;
  }
  return m3uCache.channels;
};

export const clearM3uCache = (): void => {
  m3uCache = null;
  m3uInFlight = null;
};

export const fetchAndParseM3u = async (m3uUrl: string): Promise<Channel[]> => {
  const cached = getCachedM3uChannels(m3uUrl);
  if (cached) {
    logger.debug(`[M3U] Cache hit for ${m3uUrl}`);
    return cached;
  }

  if (m3uInFlight && m3uInFlight.url === m3uUrl) {
    return m3uInFlight.promise;
  }

  const request = (async () => {
    try {
      const response = await fetch(m3uUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch M3U: ${response.statusText}`);
      }
      const m3uText = await response.text();
      const channels = parseM3U(m3uText);
      m3uCache = { channels, timestamp: Date.now(), url: m3uUrl };
      return channels;
    } catch (error) {
      logger.info("Error fetching or parsing M3U:", error);
      return []; // Return empty array on error
    } finally {
      m3uInFlight = null;
    }
  })();

  m3uInFlight = { url: m3uUrl, promise: request };
  return request;
};

export const getPlayableUrl = (originalUrl: string | null): string | null => {
  if (!originalUrl) {
    return null;
  }
  // In React Native, we use the proxy for all http streams to avoid potential issues.
  // if (originalUrl.toLowerCase().startsWith('http://')) {
  //   // Use the baseURL from the existing api instance.
  //   if (!api.baseURL) {
  //       console.warn("API base URL is not set. Cannot create proxy URL.")
  //       return originalUrl; // Fallback to original URL
  //   }
  //   return `${api.baseURL}/proxy?url=${encodeURIComponent(originalUrl)}`;
  // }
  // HTTPS streams can be played directly.
  return originalUrl;
};
