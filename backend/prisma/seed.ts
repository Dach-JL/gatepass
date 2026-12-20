import {
  EventStatus,
  PrismaClient,
  Role,
  TicketTypeStatus,
  UserStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function hashDevPassword(plain: string): Promise<string> {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });
}

async function seed() {
  // Synthetic development accounts only — never use real personal data in seeds.
  const devPassword = process.env.SEED_DEFAULT_PASSWORD ?? 'GatePassDev123!';
  const sharedDevHash = await hashDevPassword(devPassword);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@gatepass.local' },
    update: {},
    create: {
      email: 'admin@gatepass.local',
      passwordHash: sharedDevHash,
      displayName: 'Synthetic Admin',
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      roles: {
        create: [{ role: Role.ADMIN }, { role: Role.ATTENDEE }],
      },
    },
  });

  const organizer = await prisma.user.upsert({
    where: { email: 'organizer@gatepass.local' },
    update: {},
    create: {
      email: 'organizer@gatepass.local',
      passwordHash: sharedDevHash,
      displayName: 'Addis Events Collective',
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      roles: {
        create: [{ role: Role.ORGANIZER }, { role: Role.ATTENDEE }],
      },
    },
  });

  const staff = await prisma.user.upsert({
    where: { email: 'staff@gatepass.local' },
    update: {},
    create: {
      email: 'staff@gatepass.local',
      passwordHash: sharedDevHash,
      displayName: 'Gate Entry Staff',
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      roles: {
        create: [{ role: Role.STAFF }, { role: Role.ATTENDEE }],
      },
    },
  });

  await prisma.user.upsert({
    where: { email: 'attendee@gatepass.local' },
    update: {},
    create: {
      email: 'attendee@gatepass.local',
      passwordHash: sharedDevHash,
      displayName: 'Sample Attendee',
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      roles: {
        create: [{ role: Role.ATTENDEE }],
      },
    },
  });

  const now = new Date();
  const startsAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const endsAt = new Date(startsAt.getTime() + 4 * 60 * 60 * 1000);

  const sampleEvent = await prisma.event.upsert({
    where: { slug: 'addis-tech-summit-2026' },
    update: {
      paymentChannel: 'Commercial Bank of Ethiopia (CBE) / Telebirr',
      paymentAccountName: 'Addis Events Collective',
      paymentAccountNumber: '1000123456789',
    },
    create: {
      organizerId: organizer.id,
      title: 'Addis Tech Summit 2026',
      slug: 'addis-tech-summit-2026',
      description:
        'A synthetic sample event showcasing free and paid ticket categories with QR entry.',
      category: 'Technology',
      venueName: 'Millennium Hall',
      address: 'Bole Sub-City, Africa Avenue',
      city: 'Addis Ababa',
      country: 'ET',
      startsAt,
      endsAt,
      timezone: 'Africa/Addis_Ababa',
      status: EventStatus.PUBLISHED,
      capacity: 500,
      cancellationPolicy: 'Free cancellations allowed up to 24 hours before event start.',
      paymentChannel: 'Commercial Bank of Ethiopia (CBE) / Telebirr',
      paymentAccountName: 'Addis Events Collective',
      paymentAccountNumber: '1000123456789',
      publishedAt: now,
    },
  });

  const existingTicketTypes = await prisma.ticketType.count({
    where: { eventId: sampleEvent.id },
  });

  if (existingTicketTypes === 0) {
    await prisma.ticketType.createMany({
      data: [
        {
          eventId: sampleEvent.id,
          name: 'Community Pass (Free)',
          description: 'Complimentary general admission ticket.',
          priceMinor: 0,
          currency: 'ETB',
          quantityTotal: 300,
          salesStartAt: now,
          salesEndAt: startsAt,
          status: TicketTypeStatus.ACTIVE,
        },
        {
          eventId: sampleEvent.id,
          name: 'VIP Pass',
          description: 'Front-row seating and speaker lounge access.',
          priceMinor: 250000, // 2,500.00 ETB in minor units
          currency: 'ETB',
          quantityTotal: 200,
          salesStartAt: now,
          salesEndAt: startsAt,
          status: TicketTypeStatus.ACTIVE,
        },
      ],
    });
  }

  await prisma.eventStaff.upsert({
    where: {
      eventId_userId: {
        eventId: sampleEvent.id,
        userId: staff.id,
      },
    },
    update: { revokedAt: null },
    create: {
      eventId: sampleEvent.id,
      userId: staff.id,
      assignedBy: organizer.id,
    },
  });

  await prisma.auditLog.create({
    data: {
      actorUserId: admin.id,
      action: 'SEED_COMPLETED',
      entityType: 'Event',
      entityId: sampleEvent.id,
      metadataJson: { slug: sampleEvent.slug },
    },
  });

  console.log('Seed completed: synthetic users, Addis Tech Summit 2026, ticket types, and staff.');
}

seed()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
