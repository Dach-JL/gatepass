import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { OrganizerEventItem, StaffAssignedEvent } from '../api/endpoints';
import { LoadingState } from '../components/StateView';
import { useAuth } from '../context/AuthContext';
import { AuthFlowScreen } from '../features/auth/AuthScreens';
import { BookingsHistoryScreen } from '../features/bookings/BookingsHistoryScreen';
import { BookingStatusScreen } from '../features/bookings/BookingStatusScreen';
import { QrScannerScreen } from '../features/checkin/QrScannerScreen';
import { ScanHistoryScreen } from '../features/checkin/ScanHistoryScreen';
import { DiscoverScreen } from '../features/discovery/DiscoverScreen';
import { EventDetailScreen } from '../features/events/EventDetailScreen';
import { NotificationsScreen } from '../features/notifications/NotificationsScreen';
import { CreateEventScreen } from '../features/organizer/CreateEventScreen';
import { OrganizerEventManageScreen } from '../features/organizer/OrganizerEventManageScreen';
import { OrganizerEventsScreen } from '../features/organizer/OrganizerEventsScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { AssignedEventsScreen } from '../features/staff/AssignedEventsScreen';
import { TicketDetailScreen } from '../features/tickets/TicketDetailScreen';
import { TicketWalletScreen } from '../features/tickets/TicketWalletScreen';
import { colors } from '../theme/colors';
import { spacing } from '../theme/tokens';

type AttendeeTab = 'discover' | 'tickets' | 'bookings' | 'profile';
type OrganizerTab = 'orgEvents' | 'createEvent' | 'profile';
type StaffTab = 'assignedEvents' | 'profile';

type OverlayRoute =
  | { type: 'none' }
  | { type: 'auth' }
  | { type: 'eventDetail'; eventId: string }
  | { type: 'bookingStatus'; bookingId: string }
  | { type: 'ticketDetail'; ticketId: string }
  | { type: 'notifications' }
  | { type: 'orgManage'; event: OrganizerEventItem }
  | { type: 'staffScanner'; event: StaffAssignedEvent }
  | { type: 'staffHistory'; event: StaffAssignedEvent };

export function RootNavigator() {
  const { bootstrapping, activeWorkspace } = useAuth();
  const [attendeeTab, setAttendeeTab] = useState<AttendeeTab>('discover');
  const [organizerTab, setOrganizerTab] = useState<OrganizerTab>('orgEvents');
  const [staffTab, setStaffTab] = useState<StaffTab>('assignedEvents');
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
            setAttendeeTab('tickets');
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

  if (overlay.type === 'orgManage') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <OrganizerEventManageScreen
          event={overlay.event}
          onBack={() => setOverlay({ type: 'none' })}
        />
      </SafeAreaView>
    );
  }

  if (overlay.type === 'staffScanner') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <QrScannerScreen
          event={overlay.event}
          onBack={() => setOverlay({ type: 'none' })}
        />
      </SafeAreaView>
    );
  }

  if (overlay.type === 'staffHistory') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScanHistoryScreen
          event={overlay.event}
          onBack={() => setOverlay({ type: 'none' })}
        />
      </SafeAreaView>
    );
  }

  if (activeWorkspace === 'ORGANIZER') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.content}>
          {organizerTab === 'orgEvents' ? (
            <OrganizerEventsScreen
              onSelectEvent={(event) => setOverlay({ type: 'orgManage', event })}
              onCreateEvent={() => setOrganizerTab('createEvent')}
            />
          ) : null}
          {organizerTab === 'createEvent' ? (
            <CreateEventScreen
              onCreated={(event) => {
                setOrganizerTab('orgEvents');
                setOverlay({ type: 'orgManage', event });
              }}
            />
          ) : null}
          {organizerTab === 'profile' ? (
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
                { key: 'orgEvents', label: 'My events' },
                { key: 'createEvent', label: 'Create' },
                { key: 'profile', label: 'Profile' },
              ] as const
            ).map((item) => {
              const active = organizerTab === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setOrganizerTab(item.key)}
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

  if (activeWorkspace === 'STAFF') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.content}>
          {staffTab === 'assignedEvents' ? (
            <AssignedEventsScreen
              onOpenScanner={(event) => setOverlay({ type: 'staffScanner', event })}
              onOpenHistory={(event) => setOverlay({ type: 'staffHistory', event })}
            />
          ) : null}
          {staffTab === 'profile' ? (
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
                { key: 'assignedEvents', label: 'Your doors' },
                { key: 'profile', label: 'Profile' },
              ] as const
            ).map((item) => {
              const active = staffTab === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setStaffTab(item.key)}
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.content}>
        {attendeeTab === 'discover' ? (
          <DiscoverScreen
            onSelectEvent={(eventId) => setOverlay({ type: 'eventDetail', eventId })}
          />
        ) : null}

        {attendeeTab === 'tickets' ? (
          <TicketWalletScreen
            onSelectTicket={(ticketId) => setOverlay({ type: 'ticketDetail', ticketId })}
            onRequireAuth={() => setOverlay({ type: 'auth' })}
          />
        ) : null}

        {attendeeTab === 'bookings' ? (
          <BookingsHistoryScreen
            onSelectBooking={(bookingId) => setOverlay({ type: 'bookingStatus', bookingId })}
            onRequireAuth={() => setOverlay({ type: 'auth' })}
          />
        ) : null}

        {attendeeTab === 'profile' ? (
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
              { key: 'tickets', label: 'Invitations' },
              { key: 'bookings', label: 'Bookings' },
              { key: 'profile', label: 'Profile' },
            ] as const
          ).map((item) => {
            const active = attendeeTab === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setAttendeeTab(item.key)}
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
    backgroundColor: 'transparent',
  },
  content: {
    flex: 1,
  },
  tabBarWrap: {
    backgroundColor: colors.obsidianBottom,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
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
    height: 2,
    borderRadius: 1,
    marginBottom: 5,
    backgroundColor: 'transparent',
  },
  tabIndicatorActive: {
    backgroundColor: colors.gold,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.mutedSage,
    letterSpacing: 0.3,
  },
  tabLabelActive: {
    color: colors.gold,
    fontWeight: '600',
  },
});
