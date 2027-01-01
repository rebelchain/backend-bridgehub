const prisma = require('../../prisma');
const ApiError = require('../utils/ApiError');

const createAmenity = async (amenityBody) => {
  const existingAmenity = await prisma.amenity.findFirst({
    where: { name: { equals: amenityBody.name, mode: 'insensitive' } },
  });

  if (existingAmenity) {
    throw new ApiError(409, 'Amenity already exists');
  }

  return prisma.amenity.create({
    data: amenityBody,
  });
};

const queryAmenities = async ({ name, page = 1, limit = 50 } = {}) => {
  const where = {};
  if (name) {
    where.name = { contains: name, mode: 'insensitive' };
  }

  const numericPage = Number(page) || 1;
  const numericLimit = Number(limit) || 50;
  const skip = (numericPage - 1) * numericLimit;

  const [items, totalItems] = await Promise.all([
    prisma.amenity.findMany({
      where,
      orderBy: { name: 'asc' },
      skip,
      take: numericLimit,
    }),
    prisma.amenity.count({ where }),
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

const getAmenityById = async (id) => {
  const amenity = await prisma.amenity.findUnique({
    where: { id },
  });

  if (!amenity) {
    throw new ApiError(404, 'Amenity not found');
  }

  return amenity;
};

const updateAmenityById = async (amenityId, updateBody) => {
  await getAmenityById(amenityId);

  if (updateBody.name) {
    const existingAmenity = await prisma.amenity.findFirst({
      where: {
        name: { equals: updateBody.name, mode: 'insensitive' },
        NOT: { id: amenityId },
      },
    });

    if (existingAmenity) {
      throw new ApiError(409, 'Amenity name already taken');
    }
  }

  return prisma.amenity.update({
    where: { id: amenityId },
    data: updateBody,
  });
};

const deleteAmenityById = async (amenityId) => {
  await getAmenityById(amenityId);

  return prisma.amenity.delete({
    where: { id: amenityId },
  });
};

module.exports = {
  createAmenity,
  queryAmenities,
  getAmenityById,
  updateAmenityById,
  deleteAmenityById,
};
