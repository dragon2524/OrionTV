import React, { useCallback, useMemo } from "react";
import { View, StyleSheet, FlatList, ActivityIndicator } from "react-native";
import { ThemedText } from "@/components/ThemedText";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";
import { useCommonResponsiveStyles } from "@/utils/ResponsiveStyles";

interface CustomScrollViewProps {
  data: any[];
  renderItem: ({ item, index }: { item: any; index: number }) => React.ReactNode;
  numColumns?: number; // 如果不提供，将使用响应式默认值
  loading?: boolean;
  loadingMore?: boolean;
  error?: string | null;
  onEndReached?: () => void;
  loadMoreThreshold?: number;
  emptyMessage?: string;
  ListFooterComponent?: React.ComponentType<any> | React.ReactElement | null;
}

const CustomScrollView: React.FC<CustomScrollViewProps> = ({
  data,
  renderItem,
  numColumns, // 现在可选，如果不提供将使用响应式默认值
  loading = false,
  loadingMore = false,
  error = null,
  onEndReached,
  loadMoreThreshold = 200,
  emptyMessage = "暂无内容",
  ListFooterComponent,
}) => {
  const responsiveConfig = useResponsiveLayout();
  const commonStyles = useCommonResponsiveStyles();
  const { spacing, cardWidth } = responsiveConfig;

  // 使用响应式列数，如果没有明确指定的话
  const effectiveColumns = numColumns || responsiveConfig.columns;

  const dynamicStyles = useMemo(
    () =>
      StyleSheet.create({
        listContent: {
          paddingBottom: spacing * 2,
          paddingHorizontal: spacing / 2,
        },
        rowContainer: {
          flexDirection: "row",
          marginBottom: spacing,
        },
        fullRowContainer: {
          justifyContent: "space-between",
        },
        partialRowContainer: {
          justifyContent: "flex-start",
        },
        itemContainer: {
          width: cardWidth,
        },
        itemWithMargin: {
          width: cardWidth,
          marginRight: spacing,
        },
      }),
    [spacing, cardWidth]
  );

  // 按行分组后交给 FlatList 虚拟化渲染，避免一次性挂载全部卡片。
  const rows = useMemo(() => {
    const result: any[][] = [];
    for (let i = 0; i < data.length; i += effectiveColumns) {
      result.push(data.slice(i, i + effectiveColumns));
    }
    return result;
  }, [data, effectiveColumns]);

  const handleEndReached = useCallback(() => {
    if (!loadingMore && onEndReached) {
      onEndReached();
    }
  }, [onEndReached, loadingMore]);

  const renderFooter = () => {
    if (ListFooterComponent) {
      if (React.isValidElement(ListFooterComponent)) {
        return ListFooterComponent;
      } else if (typeof ListFooterComponent === "function") {
        const Component = ListFooterComponent as React.ComponentType<any>;
        return <Component />;
      }
      return null;
    }
    if (loadingMore) {
      return <ActivityIndicator style={{ marginVertical: 20 }} size="large" />;
    }
    return null;
  };

  if (loading) {
    return (
      <View style={commonStyles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={commonStyles.center}>
        <ThemedText type="subtitle" style={{ padding: spacing }}>
          {error}
        </ThemedText>
      </View>
    );
  }

  if (data.length === 0) {
    return (
      <View style={commonStyles.center}>
        <ThemedText>{emptyMessage}</ThemedText>
      </View>
    );
  }

  return (
    <FlatList
      key={`grid-${effectiveColumns}`}
      data={rows}
      keyExtractor={(_, rowIndex) => `row-${rowIndex}`}
      contentContainerStyle={dynamicStyles.listContent}
      onEndReached={handleEndReached}
      onEndReachedThreshold={Math.max(0.1, loadMoreThreshold / 600)}
      initialNumToRender={8}
      maxToRenderPerBatch={8}
      windowSize={5}
      removeClippedSubviews={false}
      showsVerticalScrollIndicator={responsiveConfig.deviceType !== "tv"}
      ListFooterComponent={renderFooter()}
      renderItem={({ item: row, index: rowIndex }) => {
        const isFullRow = row.length === effectiveColumns;

        return (
          <View
            style={[
              dynamicStyles.rowContainer,
              isFullRow ? dynamicStyles.fullRowContainer : dynamicStyles.partialRowContainer,
            ]}
          >
            {row.map((item, itemIndex) => {
              const actualIndex = rowIndex * effectiveColumns + itemIndex;
              const isLastItemInPartialRow = !isFullRow && itemIndex === row.length - 1;
              const itemStyle = isLastItemInPartialRow ? dynamicStyles.itemContainer : dynamicStyles.itemWithMargin;

              return (
                <View key={actualIndex} style={isFullRow ? dynamicStyles.itemContainer : itemStyle}>
                  {renderItem({ item, index: actualIndex })}
                </View>
              );
            })}
          </View>
        );
      }}
    />
  );
};

export default CustomScrollView;
