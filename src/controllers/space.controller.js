const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/response');
const spaceService = require('../services/space.service');

const createSpace = catchAsync(async (req, res) => {
  const space = await spaceService.createSpace(req.body, req.user.id, req);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Space created and pending admin approval',
    data: space,
  });
});

const getSpaces = catchAsync(async (req, res) => {
  const { items, meta } = await spaceService.querySpaces(req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Approved spaces retrieved',
    data: items,
    meta,
  });
});

const getMySpaces = catchAsync(async (req, res) => {
  const { items, meta } = await spaceService.querySpaces(req.query, { vendorScopeId: req.user.id });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor spaces retrieved',
    data: items,
    meta,
  });
});

const getAdminSpaces = catchAsync(async (req, res) => {
  const { items, meta } = await spaceService.querySpaces(req.query, { includeAllStatuses: true });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'All spaces retrieved for moderation',
    data: items,
    meta,
  });
});

const getSpace = catchAsync(async (req, res) => {
  const space = await spaceService.getSpaceById(req.params.spaceId, req.user || null);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Space retrieved',
    data: space,
  });
});

const getAvailability = catchAsync(async (req, res) => {
  const availability = await spaceService.getSpaceAvailability(req.params.spaceId, req.query.date);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Space availability retrieved',
    data: availability,
  });
});

const updateSpace = catchAsync(async (req, res) => {
  const space = await spaceService.updateSpaceById(req.params.spaceId, req.body, req.user, req);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Space updated',
    data: space,
  });
});

const reviewSpaceApproval = catchAsync(async (req, res) => {
  const space = await spaceService.reviewSpaceApproval(req.params.spaceId, req.body, req.user, req);
  return sendSuccess(res, {
    statusCode: 200,
    message: `Space ${space.approvalStatus.toLowerCase()}`,
    data: space,
  });
});

const deleteSpace = catchAsync(async (req, res) => {
  await spaceService.deleteSpaceById(req.params.spaceId, req.user, req);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Space deleted',
    data: null,
  });
});

module.exports = {
  createSpace,
  getSpaces,
  getMySpaces,
  getAdminSpaces,
  getSpace,
  getAvailability,
  updateSpace,
  reviewSpaceApproval,
  deleteSpace,
};
