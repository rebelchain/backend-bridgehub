const prisma = require('../../prisma');
const ApiError = require('../utils/ApiError');
const auditService = require('./audit.service');
const emailService = require('./email.service');
const logger = require('../config/logger');

const SPACE_INCLUDE = {
  vendor: { select: { id: true, name: true, email: true } },
  amenities: { include: { amenity: true } },
};

const ALLOWED_SORT_FIELDS = ['createdAt', 'pricePerHour', 'capacity', 'name'];

const parseSortBy = (sortBy) => {
  if (!sortBy) return { createdAt: 'desc' };
  const [field, order] = sortBy.split(':');
  if (!ALLOWED_SORT_FIELDS.includes(field)) return { createdAt: 'desc' };
  return { [field]: order === 'asc' ? 'asc' : 'desc' };
};

const createSpace = async (spaceBody, vendorId, req = null) => {
  const { amenityIds = [], ...spaceData } = spaceBody;

  if (spaceData.openHour !== undefined && spaceData.closeHour !== undefined && spaceData.openHour >= spaceData.closeHour) {
    throw new ApiError(400, 'closeHour must be greater than openHour');
  }

  if (amenityIds.length > 0) {
    const count = await prisma.amenity.count({
      where: { id: { in: amenityIds } },
    });
    if (count !== amenityIds.length) {
      throw new ApiError(400, 'One or more amenityIds are invalid or do not exist');
    }
  }

  const space = await prisma.space.create({
    data: {
      ...spaceData,
      vendorId,
      approvalStatus: 'PENDING',
      ...(amenityIds.length > 0 && {
        amenities: {
          create: amenityIds.map((amenityId) => ({
            amenity: { connect: { id: amenityId } },
          })),
        },
      }),
    },
    include: SPACE_INCLUDE,
  });

  await auditService.record({
    actorId: vendorId,
    action: 'SPACE_CREATED',
    entityType: 'Space',
    entityId: space.id,
    metadata: { name: space.name, approvalStatus: space.approvalStatus },
    req,
  });

  return space;
};

const querySpaces = async (filter = {}, { includeAllStatuses = false, vendorScopeId = null } = {}) => {
  const {
    name,
    address,
    vendorId,
    minPrice,
    maxPrice,
    minCapacity,
    amenityId,
    approvalStatus,
    sortBy,
    page = 1,
    limit = 12,
  } = filter;

  const where = {};

  if (vendorScopeId) {
    where.vendorId = vendorScopeId;
    if (approvalStatus) where.approvalStatus = approvalStatus;
  } else if (includeAllStatuses) {
    if (vendorId) where.vendorId = vendorId;
    if (approvalStatus) where.approvalStatus = approvalStatus;
  } else {
    // Public catalog strictly exposes APPROVED spaces only
    where.approvalStatus = 'APPROVED';
    if (vendorId) where.vendorId = vendorId;
  }

  if (name) {
    where.OR = [
      { name: { contains: name, mode: 'insensitive' } },
      { address: { contains: name, mode: 'insensitive' } },
    ];
  }
  if (address) {
    where.address = { contains: address, mode: 'insensitive' };
  }
  if (minPrice !== undefined || maxPrice !== undefined) {
    where.pricePerHour = {};
    if (minPrice !== undefined) where.pricePerHour.gte = Number(minPrice);
    if (maxPrice !== undefined) where.pricePerHour.lte = Number(maxPrice);
  }
  if (minCapacity !== undefined) {
    where.capacity = { gte: Number(minCapacity) };
  }
  if (amenityId) {
    where.amenities = { some: { amenityId } };
  }

  const numericPage = Number(page) || 1;
  const numericLimit = Number(limit) || 12;
  const skip = (numericPage - 1) * numericLimit;

  const [items, totalItems] = await Promise.all([
    prisma.space.findMany({
      where,
      include: SPACE_INCLUDE,
      orderBy: parseSortBy(sortBy),
      skip,
      take: numericLimit,
    }),
    prisma.space.count({ where }),
  ]);

  return {
    items,
    meta: {
      page: numericPage,
      limit: numericLimit,
      totalItems,
      totalPages: Math.ceil(totalItems / numericLimit),
    },
  };
};

const getSpaceById = async (id, user = null) => {
  const space = await prisma.space.findUnique({
    where: { id },
    include: SPACE_INCLUDE,
  });

  if (!space) {
    throw new ApiError(404, 'Space not found');
  }

  if (space.approvalStatus !== 'APPROVED') {
    const isAdmin = user?.role === 'ADMIN';
    const isOwner = user?.id && space.vendorId === user.id;
    if (!isAdmin && !isOwner) {
      throw new ApiError(404, 'Space not found');
    }
  }

  return space;
};

const updateSpaceById = async (spaceId, updateBody, user, req = null) => {
  const space = await prisma.space.findUnique({ where: { id: spaceId } });
  if (!space) {
    throw new ApiError(404, 'Space not found');
  }

  if (user.role !== 'ADMIN' && space.vendorId !== user.id) {
    throw new ApiError(403, 'Forbidden: You do not own this space');
  }

  const { amenityIds, ...spaceData } = updateBody;
  const nextOpen = spaceData.openHour ?? space.openHour;
  const nextClose = spaceData.closeHour ?? space.closeHour;
  if (nextOpen >= nextClose) {
    throw new ApiError(400, 'closeHour must be greater than openHour');
  }

  if (amenityIds && amenityIds.length > 0) {
    const count = await prisma.amenity.count({
      where: { id: { in: amenityIds } },
    });
    if (count !== amenityIds.length) {
      throw new ApiError(400, 'One or more amenityIds are invalid or do not exist');
    }
  }

  // If a vendor revises a REJECTED space, reset it to PENDING for re-review
  const statusReset =
    user.role === 'VENDOR' && space.approvalStatus === 'REJECTED'
      ? { approvalStatus: 'PENDING', rejectionReason: null }
      : {};

  const updated = await prisma.$transaction(async (tx) => {
    if (amenityIds) {
      await tx.spaceAmenity.deleteMany({ where: { spaceId } });
    }

    return tx.space.update({
      where: { id: spaceId },
      data: {
        ...spaceData,
        ...statusReset,
        ...(amenityIds && {
          amenities: {
            create: amenityIds.map((amenityId) => ({
              amenity: { connect: { id: amenityId } },
            })),
          },
        }),
      },
      include: SPACE_INCLUDE,
    });
  });

  await auditService.record({
    actorId: user.id,
    action: 'SPACE_UPDATED',
    entityType: 'Space',
    entityId: spaceId,
    metadata: { updatedFields: Object.keys(updateBody) },
    req,
  });

  return updated;
};

const reviewSpaceApproval = async (spaceId, { approvalStatus, rejectionReason = null }, adminUser, req = null) => {
  const space = await prisma.space.findUnique({
    where: { id: spaceId },
    include: { vendor: { select: { id: true, name: true, email: true } } },
  });

  if (!space) {
    throw new ApiError(404, 'Space not found');
  }

  const updated = await prisma.space.update({
    where: { id: spaceId },
    data: {
      approvalStatus,
      rejectionReason: approvalStatus === 'REJECTED' ? rejectionReason : null,
      approvedAt: approvalStatus === 'APPROVED' ? new Date() : null,
      approvedById: adminUser.id,
    },
    include: SPACE_INCLUDE,
  });

  await auditService.record({
    actorId: adminUser.id,
    action: approvalStatus === 'APPROVED' ? 'SPACE_APPROVED' : 'SPACE_REJECTED',
    entityType: 'Space',
    entityId: spaceId,
    metadata: { approvalStatus, rejectionReason },
    req,
  });

  if (space.vendor?.email) {
    emailService
      .sendSpaceApprovalEmail(space.vendor.email, {
        vendorName: space.vendor.name,
        spaceName: space.name,
        approvalStatus,
        rejectionReason,
      })
      .catch((err) => logger.warn(`Failed to send space approval email: ${err.message}`));
  }

  return updated;
};

const deleteSpaceById = async (spaceId, user, req = null) => {
  const space = await prisma.space.findUnique({ where: { id: spaceId } });
  if (!space) {
    throw new ApiError(404, 'Space not found');
  }

  if (user.role !== 'ADMIN' && space.vendorId !== user.id) {
    throw new ApiError(403, 'Forbidden: You do not own this space');
  }

  await prisma.space.delete({ where: { id: spaceId } });

  await auditService.record({
    actorId: user.id,
    action: 'SPACE_DELETED',
    entityType: 'Space',
    entityId: spaceId,
    metadata: { name: space.name },
    req,
  });

  return true;
};

const getSpaceAvailability = async (spaceId, dateStr) => {
  const space = await prisma.space.findUnique({
    where: { id: spaceId },
    select: { id: true, name: true, approvalStatus: true, openHour: true, closeHour: true },
  });

  if (!space || space.approvalStatus !== 'APPROVED') {
    throw new ApiError(404, 'Approved space not found');
  }

  const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
  const dayEnd = new Date(`${dateStr}T23:59:59.999Z`);
  const now = new Date();

  const reservations = await prisma.reservation.findMany({
    where: {
      spaceId,
      status: { in: ['CONFIRMED', 'PENDING_PAYMENT'] },
      startTime: { lt: dayEnd },
      endTime: { gt: dayStart },
    },
    select: { id: true, startTime: true, endTime: true, status: true, expiresAt: true },
  });

  const activeReservations = reservations.filter((r) => {
    if (r.status === 'CONFIRMED') return true;
    return r.status === 'PENDING_PAYMENT' && (!r.expiresAt || new Date(r.expiresAt) > now);
  });

  const slots = [];
  for (let hour = space.openHour; hour < space.closeHour; hour += 1) {
    const startHourStr = String(hour).padStart(2, '0');
    const endHourStr = String(hour + 1).padStart(2, '0');
    const slotStart = new Date(`${dateStr}T${startHourStr}:00:00.000Z`);
    const slotEnd = new Date(`${dateStr}T${endHourStr}:00:00.000Z`);

    const isBooked = activeReservations.some((r) => new Date(r.startTime) < slotEnd && new Date(r.endTime) > slotStart);
    let slotStatus = 'AVAILABLE';
    if (slotStart <= now) {
      slotStatus = 'PAST';
    } else if (isBooked) {
      slotStatus = 'BOOKED';
    }

    slots.push({
      startTime: slotStart.toISOString(),
      endTime: slotEnd.toISOString(),
      label: `${startHourStr}:00 - ${endHourStr}:00`,
      status: slotStatus,
    });
  }

  return {
    spaceId: space.id,
    spaceName: space.name,
    date: dateStr,
    openHour: space.openHour,
    closeHour: space.closeHour,
    slots,
  };
};

module.exports = {
  createSpace,
  querySpaces,
  getSpaceById,
  updateSpaceById,
  reviewSpaceApproval,
  deleteSpaceById,
  getSpaceAvailability,
};
