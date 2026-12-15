import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState, LoadingState } from '../components/StateView';
import { useAuth } from '../context/AuthContext';
import { AuthFlowScreen } from '../features/auth/AuthScreens';
import { BookingsHistoryScreen } from '../features/bookings/BookingsHistoryScreen';
import { BookingStatusScreen } from '../features/bookings/BookingStatusScreen';
import { DiscoverScreen } from '../features/discovery/DiscoverScreen';
import { EventDetailScreen } from '../features/events/EventDetailScreen';
import { NotificationsScreen } from '../features/notifications/NotificationsScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { TicketDetailScreen } from '../features/tickets/TicketDetailScreen';
import { TicketWalletScreen } from '../features/tickets/TicketWalletScreen';
import { colors } from '../theme/colors';
import { spacing } from '../theme/tokens';

type AttendeeTab = 'discover' | 'tickets' | 'bookings' | 'profile';

type OverlayRoute =
  | { type: 'none' }
  | { type: 'auth' }
  | { type: 'eventDetail'; eventId: string }
  | { type: 'bookingStatus'; bookingId: string }
  | { type: 'ticketDetail'; ticketId: string }
  | { type: 'notifications' };

export function RootNavigator() {
  const { bootstrapping, activeWorkspace, switchWorkspace } = useAuth();
  const [tab, setTab] = useState<AttendeeTab>('discover');
  const [overlay, setOverlay] = useState<OverlayRoute>({ type: 'none' });

  if (bootstrapping) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <LoadingState message="Restoring GatePass session..." />
      </SafeAreaView>
    );
  }

  if (overlay.type === 'auth') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <AuthFlowScreen
          onSuccess={() => setOverlay({ type: 'none' })}
          onSkipAsGuest={() => setOverlay({ type: 'none' })}
        />
      </SafeAreaView>
    );
  }

  if (overlay.type === 'eventDetail') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <EventDetailScreen
          eventId={overlay.eventId}
          onBack={() => setOverlay({ type: 'none' })}
          onRequireAuth={() => setOverlay({ type: 'auth' })}
          onBookingCreated={(bookingId) => setOverlay({ type: 'bookingStatus', bookingId })}
        />
      </SafeAreaView>
    );
  }

  if (overlay.type === 'bookingStatus') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <BookingStatusScreen
          bookingId={overlay.bookingId}
          onBack={() => setOverlay({ type: 'none' })}
          onOpenTickets={() => {
            setOverlay({ type: 'none' });
            setTab('tickets');
          }}
        />
      </SafeAreaView>
    );
  }

  if (overlay.type === 'ticketDetail') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <TicketDetailScreen
          ticketId={overlay.ticketId}
          onBack={() => setOverlay({ type: 'none' })}
        />
      </SafeAreaView>
    );
  }

  if (overlay.type === 'notifications') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <NotificationsScreen onBack={() => setOverlay({ type: 'none' })} />
      </SafeAreaView>
    );
  }

  // Organizer & Staff workspace screens are wired in Phase 9
  if (activeWorkspace === 'ORGANIZER' || activeWorkspace === 'STAFF') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <EmptyState
          title={`${activeWorkspace === 'ORGANIZER' ? 'Organizer' : 'Entry Staff'} Workspace`}
          subtitle="Full Organizer dashboard and Staff Expo Camera QR Scanner are coming in Phase 9."
          actionLabel="Switch to Attendee View"
          onAction={() => switchWorkspace('ATTENDEE')}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.content}>
        {tab === 'discover' ? (
          <DiscoverScreen
            onSelectEvent={(eventId) => setOverlay({ type: 'eventDetail', eventId })}
          />
        ) : null}

        {tab === 'tickets' ? (
          <TicketWalletScreen
            onSelectTicket={(ticketId) => setOverlay({ type: 'ticketDetail', ticketId })}
            onRequireAuth={() => setOverlay({ type: 'auth' })}
          />
        ) : null}

        {tab === 'bookings' ? (
          <BookingsHistoryScreen
            onSelectBooking={(bookingId) => setOverlay({ type: 'bookingStatus', bookingId })}
            onRequireAuth={() => setOverlay({ type: 'auth' })}
          />
        ) : null}

        {tab === 'profile' ? (
          <ProfileScreen
            onOpenNotifications={() => setOverlay({ type: 'notifications' })}
            onRequireAuth={() => setOverlay({ type: 'auth' })}
          />
        ) : null}
      </View>

      <SafeAreaView edges={['bottom']} style={styles.tabBarWrap}>
        <View style={styles.tabBar}>
          {(
            [
              { key: 'discover', label: 'Discover' },
              { key: 'tickets', label: 'My Tickets' },
              { key: 'bookings', label: 'Bookings' },
              { key: 'profile', label: 'Profile' },
            ] as const
          ).map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setTab(item.key)}
                style={styles.tabItem}
              >
                <View style={[styles.tabIndicator, active && styles.tabIndicatorActive]} />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
  },
  tabBarWrap: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  tabBar: {
    flexDirection: 'row',
    height: 58,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
  },
  tabIndicator: {
    width: 24,
    height: 3,
    borderRadius: 2,
    marginBottom: 4,
    backgroundColor: 'transparent',
  },
  tabIndicatorActive: {
    backgroundColor: colors.indigo,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  tabLabelActive: {
    color: colors.indigo,
    fontWeight: '700',
  },
});
