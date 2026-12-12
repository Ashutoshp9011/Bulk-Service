import { Tabs } from 'expo-router';
import { Briefcase, FileText, CheckCircle, User } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function VendorTabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, 8);

  return (
    <Tabs screenOptions={{ 
      headerShown: false,
      sceneStyle: { backgroundColor: '#c0dbf7' },
      tabBarActiveTintColor: '#182B3A',
      tabBarInactiveTintColor: '#727272',
      tabBarStyle: {
        borderTopWidth: 1,
        borderTopColor: '#121212',
        backgroundColor: '#F1E4D1',
        height: 52 + bottomPadding,
        paddingBottom: bottomPadding,
      },
      tabBarLabelStyle: {
        fontSize: 12,
        fontWeight: '500',
      }
    }}>
      <Tabs.Screen
        name="opportunities"
        options={{
          title: 'Opportunities',
          tabBarIcon: ({ color }) => <Briefcase size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="quotes"
        options={{
          title: 'Quotes',
          tabBarIcon: ({ color }) => <FileText size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="jobs"
        options={{
          title: 'Jobs',
          tabBarIcon: ({ color }) => <CheckCircle size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color }) => <User size={24} color={color} />,
        }}
      />
     {/* Detail routes — hidden from bottom navigation */}
     <Tabs.Screen name="job/[id]" options={{ href: null }} />
     <Tabs.Screen name="opportunity/[id]" options={{ href: null }} />
     <Tabs.Screen name="opportunity/[id]/quote" options={{ href: null }} />
     <Tabs.Screen name="quote/[id]" options={{ href: null }} />
    </Tabs>
  );
}
