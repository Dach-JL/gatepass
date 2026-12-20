import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../../api/client';
import { organizerApi, type OrganizerEventItem } from '../../api/endpoints';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { radii, spacing } from '../../theme/tokens';

interface CreateEventScreenProps {
  onCreated: (event: OrganizerEventItem) => void;
}

export function CreateEventScreen({ onCreated }: CreateEventScreenProps) {
  const { accessToken } = useAuth();
  const defaultStart = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const defaultEnd = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 4 * 3600 * 1000).toISOString();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Technology');
  const [description, setDescription] = useState('');
  const [venueName, setVenueName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Addis Ababa');
  const [country, setCountry] = useState('ET');
  const [startsAt, setStartsAt] = useState(defaultStart);
  const [endsAt, setEndsAt] = useState(defaultEnd);
  const [timezone, setTimezone] = useState('Africa/Addis_Ababa');
  const [capacity, setCapacity] = useState('200');
  const [cancellationPolicy, setCancellationPolicy] = useState(
    'Free cancellations up to 24 hours before event start.',
  );
  const [posterUrl, setPosterUrl] = useState('');
  const [paymentChannel, setPaymentChannel] = useState(
    'Commercial Bank of Ethiopia (CBE) / Telebirr',
  );
  const [paymentAccountName, setPaymentAccountName] = useState('');
  const [paymentAccountNumber, setPaymentAccountNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!accessToken) return;
    setError(null);

    const parsedCapacity = Number(capacity);
    if (!title.trim() || !venueName.trim() || !Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
      setError('Please provide a valid title, venue, and positive integer capacity.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await organizerApi.createDraft(accessToken, {
        title: title.trim(),
        category: category.trim(),
        description: description.trim() || `${title.trim()} hosted at ${venueName.trim()}.`,
        venueName: venueName.trim(),
        address: address.trim() || `${venueName.trim()}, ${city.trim()}`,
        city: city.trim(),
        country: country.trim(),
        startsAt: startsAt.trim(),
        endsAt: endsAt.trim(),
        timezone: timezone.trim(),
        capacity: parsedCapacity,
        cancellationPolicy: cancellationPolicy.trim() || undefined,
        posterUrl: posterUrl.trim() || undefined,
        paymentChannel: paymentChannel.trim() || undefined,
        paymentAccountName: paymentAccountName.trim() || undefined,
        paymentAccountNumber: paymentAccountNumber.trim() || undefined,
      });
      onCreated(created);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to create draft event.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Create Draft Event</Text>
      <Text style={styles.subtitle}>
        Drafts stay hidden from public discovery until you add ticket types and publish.
      </Text>

      <View style={styles.card}>
        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Input label="Event Title" placeholder="Addis Tech Summit 2026" value={title} onChangeText={setTitle} />
        <Input label="Category" placeholder="Technology" value={category} onChangeText={setCategory} />
        <Input
          label="Description"
          placeholder="Describe schedule, speakers, and entry details..."
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={3}
        />
        <Input label="Venue Name" placeholder="Millennium Hall" value={venueName} onChangeText={setVenueName} />
        <Input label="Address" placeholder="Bole Sub-City, Africa Ave" value={address} onChangeText={setAddress} />
        <Input label="City" value={city} onChangeText={setCity} />
        <Input label="Country Code" value={country} onChangeText={setCountry} />
        <Input label="Capacity" value={capacity} onChangeText={setCapacity} keyboardType="number-pad" />
        <Input label="Starts At (ISO-8601 UTC)" value={startsAt} onChangeText={setStartsAt} />
        <Input label="Ends At (ISO-8601 UTC)" value={endsAt} onChangeText={setEndsAt} />
        <Input label="IANA Timezone" value={timezone} onChangeText={setTimezone} />
        <Input
          label="Cancellation Policy"
          value={cancellationPolicy}
          onChangeText={setCancellationPolicy}
          multiline
        />
        <Input
          label="Poster URL (Optional HTTPS Cloudinary URL)"
          placeholder="https://res.cloudinary.com/..."
          value={posterUrl}
          onChangeText={setPosterUrl}
          autoCapitalize="none"
        />
        <Input
          label="Payout Bank / Wallet (Shown to Attendees)"
          placeholder="Commercial Bank of Ethiopia (CBE) / Telebirr"
          value={paymentChannel}
          onChangeText={setPaymentChannel}
        />
        <Input
          label="Payout Account Holder Name"
          placeholder="e.g. Addis Events Collective"
          value={paymentAccountName}
          onChangeText={setPaymentAccountName}
        />
        <Input
          label="Payout Account Number / Phone"
          placeholder="e.g. 1000123456789 or 0911..."
          value={paymentAccountNumber}
          onChangeText={setPaymentAccountNumber}
        />

        <Button
          label="Create Draft Event"
          onPress={() => void handleCreate()}
          loading={submitting}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg },
  title: { fontSize: 22, fontWeight: '800', color: colors.navy },
  subtitle: { fontSize: 13, color: colors.textMuted, marginTop: 4, marginBottom: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    padding: spacing.md,
    borderRadius: radii.sm,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: { color: colors.red, fontSize: 13, fontWeight: '600' },
});
