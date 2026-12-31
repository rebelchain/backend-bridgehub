const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/response');
const { userService } = require('../services');

const createUser = catchAsync(async (req, res) => {
  const user = await userService.createUser(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'User created',
    data: user,
  });
});

const getUsers = catchAsync(async (req, res) => {
  const { items, meta } = await userService.queryUsers(req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Users retrieved',
    data: items,
    meta,
  });
});

const getUser = catchAsync(async (req, res) => {
  const user = await userService.getUserById(req.params.userId);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }
  return sendSuccess(res, {
    statusCode: 200,
    message: 'User retrieved',
    data: user,
  });
});

const updateUser = catchAsync(async (req, res) => {
  const user = await userService.updateUserById(req.params.userId, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'User updated',
    data: user,
  });
});

const deleteUser = catchAsync(async (req, res) => {
  await userService.deleteUserById(req.params.userId, req.user);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'User deleted',
    data: null,
  });
});

module.exports = {
  createUser,
  getUsers,
  getUser,
  updateUser,
  deleteUser,
};
