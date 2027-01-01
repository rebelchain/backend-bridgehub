require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const adminPassword = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD || 'Admin1234!', 12);
  const vendorPassword = await bcrypt.hash(process.env.SEED_VENDOR_PASSWORD || 'Vendor1234!', 12);
  const customerPassword = await bcrypt.hash(process.env.SEED_CUSTOMER_PASSWORD || 'Customer1234!', 12);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@bridgehub.id' },
    update: {},
    create: {
      name: 'BridgeHub Admin',
      email: 'admin@bridgehub.id',
      password: adminPassword,
      role: 'ADMIN',
      isEmailVerified: true,
    },
  });

  const vendor = await prisma.user.upsert({
    where: { email: 'vendor@bridgehub.id' },
    update: {},
    create: {
      name: 'Surabaya Workspace Group',
      email: 'vendor@bridgehub.id',
      password: vendorPassword,
      role: 'VENDOR',
      isEmailVerified: true,
    },
  });

  await prisma.user.upsert({
    where: { email: 'customer@bridgehub.id' },
    update: {},
    create: {
      name: 'Alex Pratama',
      email: 'customer@bridgehub.id',
      password: customerPassword,
      role: 'CUSTOMER',
      isEmailVerified: true,
    },
  });

  const amenityCatalog = [
    { name: 'High-Speed WiFi', icon: 'wifi' },
    { name: '4K Projector', icon: 'projector' },
    { name: 'Whiteboard', icon: 'presentation' },
    { name: 'Air Conditioning', icon: 'wind' },
    { name: 'Coffee & Pantry', icon: 'coffee' },
    { name: 'Power Outlets', icon: 'plug' },
    { name: 'Soundproof Booth', icon: 'mic' },
    { name: 'Parking Area', icon: 'car' },
  ];

  const amenities = [];
  for (const item of amenityCatalog) {
    const amenity = await prisma.amenity.upsert({
      where: { name: item.name },
      update: { icon: item.icon },
      create: item,
    });
    amenities.push(amenity);
  }

  const existingSpaces = await prisma.space.count({ where: { vendorId: vendor.id } });
  if (existingSpaces === 0) {
    await prisma.space.create({
      data: {
        vendorId: vendor.id,
        name: 'Tunjungan Executive Suite',
        description:
          'Modern private meeting room with 4K display, acoustic glass walls, and complimentary artisan coffee.',
        address: 'Jl. Tunjungan No. 45, Genteng, Surabaya',
        imageUrl: '/images/spaces/executive-suite.jpg',
        pricePerHour: 150000,
        capacity: 12,
        openHour: 8,
        closeHour: 22,
        approvalStatus: 'APPROVED',
        approvedAt: new Date(),
        approvedById: admin.id,
        amenities: {
          create: amenities.slice(0, 5).map((a) => ({ amenityId: a.id })),
        },
      },
    });

    await prisma.space.create({
      data: {
        vendorId: vendor.id,
        name: 'Darmo Creative Desk Hub',
        description:
          'Open collaborative coworking space designed for remote engineers, founders, and community sprints.',
        address: 'Jl. Raya Darmo No. 112, Wonokromo, Surabaya',
        imageUrl: '/images/spaces/creative-hub.jpg',
        pricePerHour: 65000,
        capacity: 24,
        openHour: 8,
        closeHour: 21,
        approvalStatus: 'APPROVED',
        approvedAt: new Date(),
        approvedById: admin.id,
        amenities: {
          create: [amenities[0], amenities[3], amenities[4], amenities[5]].map((a) => ({
            amenityId: a.id,
          })),
        },
      },
    });

    await prisma.space.create({
      data: {
        vendorId: vendor.id,
        name: 'Pakuwon Podcast & Studio Room',
        description:
          'Soundproof studio ready for community workshops, live streaming, and technical recordings.',
        address: 'Pakuwon Trade Center Lt. 3, Surabaya Barat',
        imageUrl: '/images/spaces/studio-room.jpg',
        pricePerHour: 200000,
        capacity: 6,
        openHour: 9,
        closeHour: 21,
        approvalStatus: 'PENDING',
        amenities: {
          create: [amenities[0], amenities[3], amenities[6], amenities[7]].map((a) => ({
            amenityId: a.id,
          })),
        },
      },
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
