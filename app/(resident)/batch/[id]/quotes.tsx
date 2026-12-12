import { View, SafeAreaView, ScrollView, TouchableOpacity } from 'react-native';
import { Text } from '../../../../components/ui/Text';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Star, Users, Clock, ShieldCheck, Trophy, TrendingDown } from 'lucide-react-native';

export default function QuoteComparisonScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();

  const quotes = [
    {
      id: 'vendor-1',
      name: 'COOLCARE SERVICES',
      price: 450,
      rating: 4.8,
      jobs: 642,
      teamSize: 6,
      completion: '1-day',
      warranty: '30-day',
      badge: 'Best overall value',
      badgeIcon: <Trophy size={16} color="#35765A" className="mr-1" />,
      badgeColor: 'text-positive bg-positive/10 border-positive/20'
    },
    {
      id: 'vendor-2',
      name: 'QUICKFIX SERVICES',
      price: 425,
      rating: 4.4,
      jobs: 210,
      teamSize: 3,
      completion: '2-day',
      warranty: '15-day',
      badge: 'Lowest price',
      badgeIcon: <TrendingDown size={16} color="#182B3A" className="mr-1" />,
      badgeColor: 'text-brand bg-brand/10 border-brand/20'
    }
  ];

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">Compare Quotes</Text>
          <Text variant="caption">AC Service</Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 py-6" contentContainerStyle={{ paddingBottom: 40, width: '100%', maxWidth: 960, alignSelf: 'center' }}>
        {quotes.map((quote, index) => (
          <TouchableOpacity 
            key={quote.id} 
            activeOpacity={0.9}
            onPress={() => router.push(`/(resident)/batch/${id}/quote/${quote.id}`)}
          >
            <Card className={`mb-6 p-0 overflow-hidden ${index === 0 ? 'border-2 border-positive/30' : ''}`}>
              
              {quote.badge && (
                <View className={`flex-row items-center justify-center py-2 border-b ${quote.badgeColor}`}>
                  {quote.badgeIcon}
                  <Text variant="subtext" className="font-bold uppercase tracking-wider">{quote.badge}</Text>
                </View>
              )}
              
              <View className="p-5">
                <View className="flex-row justify-between items-start mb-4">
                  <View>
                    <Text variant="h3" className="font-bold mb-1">{quote.name}</Text>
                    <View className="flex-row items-center">
                      <Star size={14} color="#F59E0B" className="mr-1" />
                      <Text variant="subtext" className="font-medium mr-2">{quote.rating}</Text>
                      <Text variant="subtext" className="text-secondaryText">{quote.jobs} jobs</Text>
                    </View>
                  </View>
                  <View className="items-end">
                    <Text variant="h2" className="font-bold text-brand">₹{quote.price}</Text>
                    <Text variant="caption" className="text-secondaryText">/ AC</Text>
                  </View>
                </View>

                <View className="h-px bg-border w-full mb-4" />

                <View className="flex-row flex-wrap mb-4">
                  <View className="w-1/2 flex-row items-center mb-3">
                    <Users size={16} color="#727272" className="mr-2" />
                    <Text variant="body" className="text-secondaryText">{quote.teamSize} technicians</Text>
                  </View>
                  <View className="w-1/2 flex-row items-center mb-3">
                    <Clock size={16} color="#727272" className="mr-2" />
                    <Text variant="body" className="text-secondaryText">{quote.completion}</Text>
                  </View>
                  <View className="w-1/2 flex-row items-center">
                    <ShieldCheck size={16} color="#727272" className="mr-2" />
                    <Text variant="body" className="text-secondaryText">{quote.warranty} warranty</Text>
                  </View>
                </View>

                <Button 
                  title="Select" 
                  onPress={() => router.push(`/(resident)/batch/${id}/quote/${quote.id}/confirm`)}
                  variant={index === 0 ? 'primary' : 'secondary'}
                />
              </View>
            </Card>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
