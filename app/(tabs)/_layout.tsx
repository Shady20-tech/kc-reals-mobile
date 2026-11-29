import { Ionicons } from "@expo/vector-icons";
import { Redirect, Tabs } from "expo-router";

import { useAuth } from "@/features/auth/AuthProvider";
import { canCreateListings, isRealEstateAdminRole, isTeamRole } from "@/features/auth/roles";
import { colors } from "@/lib/theme";

export default function TabsLayout() {
  const { session, loading, profile, memberships, agentProfile } = useAuth();
  if (loading) return null;
  if (!session) return <Redirect href="/(auth)/login" />;

  const canList =
    isRealEstateAdminRole(profile?.role) ||
    canCreateListings(profile?.role, memberships, agentProfile);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.teal700,
        tabBarInactiveTintColor: colors.ink400,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.ink100,
          height: 66,
          paddingTop: 6,
          paddingBottom: 8,
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: "700", letterSpacing: 0.2 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Explore",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "compass" : "compass-outline"}
              size={22}
              color={typeof color === "string" ? color : colors.ink400}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: "Search",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "search" : "search-outline"}
              size={22}
              color={typeof color === "string" ? color : colors.ink400}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="favorites"
        options={{
          title: "Saved",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "heart" : "heart-outline"}
              size={22}
              color={typeof color === "string" ? color : colors.ink400}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="my-listings"
        options={{
          title: "Listings",
          href: canList ? undefined : null,
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "business" : "business-outline"}
              size={22}
              color={typeof color === "string" ? color : colors.ink400}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="team"
        options={{
          title: "Team",
          href: isTeamRole(profile?.role) ? undefined : null,
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "shield-checkmark" : "shield-checkmark-outline"}
              size={22}
              color={typeof color === "string" ? color : colors.ink400}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: "Account",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "person" : "person-outline"}
              size={22}
              color={typeof color === "string" ? color : colors.ink400}
            />
          ),
        }}
      />
    </Tabs>
  );
}
