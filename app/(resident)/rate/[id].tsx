import { View, SafeAreaView, TouchableOpacity, ScrollView } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Star, CheckCircle } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../services/config';

export default function ResidentRateScreen() {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  if (!IS_MOCK_MODE) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center px-6">
        <Card className="w-full max-w-md items-center py-6">
          <Text variant="h3" weight="bold" className="mb-2 text-center">
            Service Reviews Unavailable
          </Text>
          <Text variant="body" className="text-secondaryText text-center mb-6">
            Review submission endpoints are not yet enabled on the backend API.
          </Text>
          <Button title="Back to Home" onPress={() => router.replace('/(tabs)/home')} />
        </Card>
      </SafeAreaView>
    );
  }

  const tags = ['Professional', 'On time', 'Good service', 'Good value', 'Clean work'];

  const toggleTag = (tag: string) => {
    if (selectedTags.includes(tag)) {
      setSelectedTags(selectedTags.filter((t) => t !== tag));
    } else {
      setSelectedTags([...selectedTags, tag]);
    }
  };

  const handleSubmit = () => {
    router.replace('/(tabs)/home');
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingVertical: 40,
          width: '100%',
          maxWidth: 680,
          alignSelf: 'center',
        }}
      >
        <View className="w-16 h-16 bg-positive/10 rounded-full items-center justify-center mb-6">
          <CheckCircle size={32} color="#35765A" />
        </View>

        <Text variant="h2" className="text-center font-bold mb-2">
          Service completed
        </Text>

        <Text variant="body" className="text-secondaryText text-center mb-10">
          How was your experience with CoolCare Services?
        </Text>

        <View className="flex-row mb-12">
          {[1, 2, 3, 4, 5].map((star) => (
            <TouchableOpacity
              key={star}
              onPress={() => setRating(star)}
              className="px-2"
              activeOpacity={0.7}
            >
              <Star
                size={40}
                color={rating >= star ? '#F59E0B' : '#E9E9E6'}
                fill={rating >= star ? '#F59E0B' : 'transparent'}
              />
            </TouchableOpacity>
          ))}
        </View>

        {rating > 0 && (
          <View className="w-full">
            <Text variant="subtext" className="text-center text-secondaryText mb-4 uppercase tracking-wider font-semibold">
              What went well?
            </Text>

            <View className="flex-row flex-wrap justify-center gap-3">
              {tags.map((tag) => {
                const isSelected = selectedTags.includes(tag);
                return (
                  <TouchableOpacity
                    key={tag}
                    onPress={() => toggleTag(tag)}
                    activeOpacity={0.7}
                    className={`px-4 py-2 rounded-full border ${
                      isSelected ? 'bg-brand border-brand' : 'bg-surface border-border'
                    }`}
                  >
                    <Text variant="body" className={`font-medium ${isSelected ? 'text-white' : 'text-primaryText'}`}>
                      {tag}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      <View className="p-4 bg-surface border-t border-border">
        <Button
          title="Submit Review"
          onPress={handleSubmit}
          disabled={rating === 0}
        />
      </View>
    </SafeAreaView>
  );
}
