import React from 'react';
import { TouchableOpacity, View, StyleSheet } from 'react-native';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { API } from '@/services/api';

// 三端实现按需加载：只有实际渲染到的变体才会被求值，
// 避免每次启动都加载三套卡片实现。
const VideoCardMobile = React.lazy(() => import('./VideoCard.mobile'));
const VideoCardTablet = React.lazy(() => import('./VideoCard.tablet'));
const VideoCardTV = React.lazy(() => import('./VideoCard.tv'));

interface VideoCardProps extends React.ComponentProps<typeof TouchableOpacity> {
  id: string;
  source: string;
  title: string;
  poster: string;
  year?: string;
  rate?: string;
  sourceName?: string;
  progress?: number;
  playTime?: number;
  episodeIndex?: number;
  totalEpisodes?: number;
  onFocus?: () => void;
  onRecordDeleted?: () => void;
  api: API;
}

const placeholderStyles = StyleSheet.create({
  placeholder: {
    backgroundColor: '#1c1c1e',
    borderRadius: 8,
  },
});

/**
 * 响应式VideoCard组件
 * 根据设备类型自动选择合适的VideoCard实现
 */
const VideoCard = React.memo(
  React.forwardRef<any, VideoCardProps>((props, ref) => {
    const { deviceType, cardWidth, cardHeight } = useResponsiveLayout();

    const CardComponent = (
      deviceType === 'mobile' ? VideoCardMobile : deviceType === 'tablet' ? VideoCardTablet : VideoCardTV
    ) as React.ComponentType<any>;

    return (
      <React.Suspense
        fallback={<View style={[placeholderStyles.placeholder, { width: cardWidth, height: cardHeight }]} />}
      >
        <CardComponent {...props} ref={ref} />
      </React.Suspense>
    );
  })
);

VideoCard.displayName = 'VideoCard';

export default VideoCard;
