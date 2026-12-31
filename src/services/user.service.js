const bcrypt = require('bcryptjs');
const prisma = require('../../prisma');
const ApiError = require('../utils/ApiError');

const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  isEmailVerified: true,
  createdAt: true,
  updatedAt: true,
};

const BCRYPT_ROUNDS = 12;

const createUser = async (userBody) => {
  const normalizedEmail = userBody.email.toLowerCase().trim();
  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });

  if (existingUser) {
    throw new ApiError(409, 'Email already taken');
  }

  const hashedPassword = await bcrypt.hash(userBody.password, BCRYPT_ROUNDS);

  return prisma.user.create({
    data: {
      name: userBody.name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: userBody.role || 'CUSTOMER',
    },
    select: PUBLIC_USER_SELECT,
  });
};

const getUserByEmail = async (email) => {
  return prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
    select: PUBLIC_USER_SELECT,
  });
};

const getUserWithPasswordByEmail = async (email) => {
  return prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
  });
};

const getUserById = async (id) => {
  return prisma.user.findUnique({
    where: { id },
    select: PUBLIC_USER_SELECT,
  });
};

const queryUsers = async ({ name, role, page = 1, limit = 20 } = {}) => {
  const where = {};
  if (name) {
    where.name = { contains: name, mode: 'insensitive' };
  }
  if (role) {
    where.role = role;
  }

  const skip = (page - 1) * limit;
  const [items, totalItems] = await Promise.all([
    prisma.user.findMany({
      where,
      select: PUBLIC_USER_SELECT,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit),
    },
  };
};

const updateUserById = async (userId, updateBody) => {
  const user = await getUserById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const data = { ...updateBody };

  if (data.email) {
    data.email = data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({
      where: { email: data.email },
      select: { id: true },
    });
    if (existing && existing.id !== userId) {
      throw new ApiError(409, 'Email already taken');
    }
  }

  if (data.password) {
    data.password = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
  }

  return prisma.user.update({
    where: { id: userId },
    data,
    select: PUBLIC_USER_SELECT,
  });
};

const deleteUserById = async (userId, actor = null) => {
  const user = await getUserById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  if (actor && actor.id === userId) {
    throw new ApiError(400, 'You cannot delete your own account from this endpoint');
  }

  if (user.role === 'ADMIN') {
    throw new ApiError(403, 'Cannot delete an ADMIN account');
  }

  return prisma.user.delete({
    where: { id: userId },
    select: PUBLIC_USER_SELECT,
  });
};

module.exports = {
  PUBLIC_USER_SELECT,
  BCRYPT_ROUNDS,
  createUser,
  queryUsers,
  getUserById,
  getUserByEmail,
  getUserWithPasswordByEmail,
  updateUserById,
  deleteUserById,
};
