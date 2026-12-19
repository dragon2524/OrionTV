import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, Modal, FlatList, useWindowDimensions } from "react-native";
import { StyledButton } from "./StyledButton";
import usePlayerStore from "@/stores/playerStore";

interface EpisodeSelectionModalProps {}

const EPISODE_GROUP_SIZE = 30;

export const EpisodeSelectionModal: React.FC<EpisodeSelectionModalProps> = () => {
  const showEpisodeModal = usePlayerStore((state) => state.showEpisodeModal);
  const episodes = usePlayerStore((state) => state.episodes);
  const currentEpisodeIndex = usePlayerStore((state) => state.currentEpisodeIndex);
  const playEpisode = usePlayerStore((state) => state.playEpisode);
  const setShowEpisodeModal = usePlayerStore((state) => state.setShowEpisodeModal);

  const { width } = useWindowDimensions();
  const [selectedEpisodeGroup, setSelectedEpisodeGroup] = useState(0);

  // 每次打开弹窗时定位到当前播放集所在的分组
  useEffect(() => {
    if (showEpisodeModal) {
      setSelectedEpisodeGroup(Math.max(0, Math.floor(currentEpisodeIndex / EPISODE_GROUP_SIZE)));
    }
  }, [showEpisodeModal, currentEpisodeIndex]);

  const onSelectEpisode = (index: number) => {
    playEpisode(index);
    setShowEpisodeModal(false);
  };

  const onClose = () => {
    setShowEpisodeModal(false);
  };

  const modalWidth = Math.min(600, width * 0.92);

  return (
    <Modal visible={showEpisodeModal} transparent={true} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalContainer} accessibilityViewIsModal accessibilityLabel="选择剧集">
        <View style={[styles.modalContent, { width: modalWidth }]}>
          <Text style={styles.modalTitle}>选择剧集</Text>

          {episodes.length > EPISODE_GROUP_SIZE && (
            <View style={styles.episodeGroupContainer}>
              {Array.from({ length: Math.ceil(episodes.length / EPISODE_GROUP_SIZE) }, (_, groupIndex) => (
                <StyledButton
                  key={groupIndex}
                  text={`${groupIndex * EPISODE_GROUP_SIZE + 1}-${Math.min(
                    (groupIndex + 1) * EPISODE_GROUP_SIZE,
                    episodes.length
                  )}`}
                  onPress={() => setSelectedEpisodeGroup(groupIndex)}
                  isSelected={selectedEpisodeGroup === groupIndex}
                  style={styles.episodeGroupButton}
                  textStyle={styles.episodeGroupButtonText}
                />
              ))}
            </View>
          )}
          <FlatList
            data={episodes.slice(
              selectedEpisodeGroup * EPISODE_GROUP_SIZE,
              (selectedEpisodeGroup + 1) * EPISODE_GROUP_SIZE
            )}
            numColumns={5}
            contentContainerStyle={styles.episodeList}
            keyExtractor={(_, index) => `episode-${selectedEpisodeGroup * EPISODE_GROUP_SIZE + index}`}
            renderItem={({ item, index }) => {
              const absoluteIndex = selectedEpisodeGroup * EPISODE_GROUP_SIZE + index;
              return (
                <StyledButton
                  text={item.title || `第 ${absoluteIndex + 1} 集`}
                  onPress={() => onSelectEpisode(absoluteIndex)}
                  isSelected={currentEpisodeIndex === absoluteIndex}
                  hasTVPreferredFocus={currentEpisodeIndex === absoluteIndex}
                  style={styles.episodeItem}
                  textStyle={styles.episodeItemText}
                />
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "flex-end",
    backgroundColor: "transparent",
  },
  modalContent: {
    height: "100%",
    backgroundColor: "rgba(0, 0, 0, 0.85)",
    padding: 20,
  },
  modalTitle: {
    color: "white",
    marginBottom: 12,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "bold",
  },
  episodeList: {
    justifyContent: "flex-start",
  },
  episodeItem: {
    paddingVertical: 2,
    margin: 4,
    width: "18%",
  },
  episodeItemText: {
    fontSize: 14,
  },
  episodeGroupContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  episodeGroupButton: {
    paddingHorizontal: 6,
    margin: 8,
  },
  episodeGroupButtonText: {
    fontSize: 12,
  },
});
