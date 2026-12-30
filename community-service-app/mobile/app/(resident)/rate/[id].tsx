import { View, SafeAreaView, TouchableOpacity, ScrollView, TextInput, ActivityIndicator } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ArrowLeft, Star, CheckCircle } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../services/config';
import {
  useBookingDetailQuery,
  useBookingRatingQuery,
  useSubmitBookingRatingMutation,
} from '../../../services/api/hooks';
import { getErrorMessage } from '../../../services/api/client';

const REVIEW_TAGS = ['Professional', 'On time', 'Good service', 'Good value', 'Clean work'];

export default function ResidentRateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bookingId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    data: booking,
    isLoading: bookingLoading,
    isError: bookingError,
    error: bookingErrObj,
    refetch,
  } = useBookingDetailQuery(bookingId);
  const { data: existingRating, isLoading: ratingLoading } = useBookingRatingQuery(
    bookingId,
    Boolean(booking?.has_rating)
  );
  const submitRatingMutation = useSubmitBookingRatingMutation();

  const toggleTag = (tag: string) => {
    if (selectedTags.includes(tag)) {
      setSelectedTags(selectedTags.filter((t) => t !== tag));
    } else {
      setSelectedTags([...selectedTags, tag]);
    }
  };

  const handleSubmit = async () => {
    if (rating < 1) return;
    setErrorMessage(null);
    if (IS_MOCK_MODE) {
      router.replace('/(tabs)/home');
      return;
    }

    try {
      await submitRatingMutation.mutateAsync({
        bookingId,
        payload: {
          rating,
          tags: selectedTags,
          comment: comment.trim() || null,
        },
      });
      router.replace(`/(resident)/booking/${bookingId}`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Unable to submit review.'));
    }
  };

  const isLoading = !IS_MOCK_MODE && (bookingLoading || (booking?.has_rating && ratingLoading));

  if (isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator size="large" color="#182B3A" />
      </SafeAreaView>
    );
  }

  if (!IS_MOCK_MODE && bookingError) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center px-6">
        <Card className="w-full max-w-md items-center py-6">
          <Text variant="body" className="text-error text-center mb-4">
            {getErrorMessage(bookingErrObj, 'Unable to load booking for rating.')}
          </Text>
          <Button title="Retry" variant="secondary" onPress={() => void refetch()} className="w-full mb-3" />
          <Button title="Back to Home" variant="outline" onPress={() => router.replace('/(tabs)/home')} className="w-full" />
        </Card>
      </SafeAreaView>
    );
  }

  if (!IS_MOCK_MODE && booking && booking.status !== 'COMPLETED') {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center px-6">
        <Card className="w-full max-w-md items-center py-6">
          <Text variant="h3" weight="bold" className="mb-2 text-center">
            Rating Locked Until Completion
          </Text>
          <Text variant="body" className="text-secondaryText text-center mb-6">
            You can rate this service once the vendor verifies your completion OTP.
          </Text>
          <Button title="View Booking" onPress={() => router.replace(`/(resident)/booking/${bookingId}`)} className="w-full" />
        </Card>
      </SafeAreaView>
    );
  }

  if (!IS_MOCK_MODE && existingRating) {
    return (
      <SafeAreaView className="flex-1 bg-background">
        <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface">
          <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
            <ArrowLeft size={24} color="#121212" />
          </TouchableOpacity>
          <Text variant="h3" weight="semibold">Your Review</Text>
        </View>
        <ScrollView className="flex-1 px-4 py-8" contentContainerStyle={{ alignItems: 'center', width: '100%', maxWidth: 680, alignSelf: 'center' }}>
          <View className="w-16 h-16 bg-positive/10 rounded-full items-center justify-center mb-4">
            <CheckCircle size={32} color="#35765A" />
          </View>
          <Text variant="h2" className="font-bold mb-2">Thank you for rating</Text>
          <View className="flex-row my-4">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                size={32}
                color={existingRating.rating >= star ? '#F59E0B' : '#E9E9E6'}
                fill={existingRating.rating >= star ? '#F59E0B' : 'transparent'}
                className="mx-1"
              />
            ))}
          </View>
          {existingRating.tags.length > 0 && (
            <View className="flex-row flex-wrap justify-center gap-2 mb-4">
              {existingRating.tags.map((tag) => (
                <View key={tag} className="px-4 py-1.5 rounded-full bg-brand">
                  <Text variant="subtext" className="text-white font-medium">{tag}</Text>
                </View>
              ))}
            </View>
          )}
          {existingRating.comment && (
            <Card className="w-full mb-6">
              <Text variant="body" className="text-primaryText text-center">{existingRating.comment}</Text>
            </Card>
          )}
          <Button title="Back to Booking" onPress={() => router.replace(`/(resident)/booking/${bookingId}`)} className="w-full" />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const vendorLabel = IS_MOCK_MODE
    ? 'CoolCare Services'
    : booking?.vendor_business_name || `Vendor ${booking?.vendor_id.slice(-6) || ''}`;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <Text variant="h3" weight="semibold">Rate Service</Text>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingVertical: 32,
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

        <Text variant="body" className="text-secondaryText text-center mb-8">
          How was your experience with {vendorLabel}?
        </Text>

        <View className="flex-row mb-10">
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

            <View className="flex-row flex-wrap justify-center gap-3 mb-6">
              {REVIEW_TAGS.map((tag) => {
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

            <TextInput
              className="bg-surface border border-border rounded-xl p-4 text-base text-primaryText min-h-[100px] mb-4"
              placeholder="Optional feedback about the service..."
              placeholderTextColor="#9CA3AF"
              multiline
              textAlignVertical="top"
              value={comment}
              onChangeText={setComment}
            />
          </View>
        )}

        {errorMessage && (
          <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 w-full">
            <Text variant="subtext" className="text-error text-center">
              {errorMessage}
            </Text>
          </View>
        )}
      </ScrollView>

      <View className="p-4 bg-surface border-t border-border">
        <View className="w-full max-w-[680px] self-center">
          <Button
            title="Submit Review"
            onPress={handleSubmit}
            isLoading={submitRatingMutation.isPending}
            disabled={rating === 0}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}
