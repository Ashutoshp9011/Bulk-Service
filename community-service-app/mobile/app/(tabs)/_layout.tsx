import { Tabs } from 'expo-router';
import { Home, List, Activity, User } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, 8);

  return (
    <Tabs screenOptions={{
      headerShown: false,
      sceneStyle: { backgroundColor: '#c0dbf7' },
      tabBarActiveTintColor: '#162660',
      tabBarInactiveTintColor: '#727272',
      tabBarStyle: {
        borderTopWidth: 1,
        borderTopColor: '#000000',
        backgroundColor: '#F1E4D1',
        height: 52 + bottomPadding,
        paddingBottom: bottomPadding,
      },
      tabBarLabelStyle: {
        fontSize: 12,
        fontWeight: '500'
      }
    }}>
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <Home size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="batches"
        options={{
          title: 'Batches',
          tabBarIcon: ({ color }) => <List size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="activity"
        options={{
          title: 'Activity',
          tabBarIcon: ({ color }) => <Activity size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color }) => <User size={24} color={color} />,
        }}
      />
    </Tabs>
  );
}
