const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/response');
const amenityService = require('../services/amenity.service');

const createAmenity = catchAsync(async (req, res) => {
  const amenity = await amenityService.createAmenity(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Amenity created',
    data: amenity,
  });
});

const getAmenities = catchAsync(async (req, res) => {
  const { items, meta } = await amenityService.queryAmenities(req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Amenities retrieved',
    data: items,
    meta,
  });
});

const getAmenity = catchAsync(async (req, res) => {
  const amenity = await amenityService.getAmenityById(req.params.amenityId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Amenity retrieved',
    data: amenity,
  });
});

const updateAmenity = catchAsync(async (req, res) => {
  const amenity = await amenityService.updateAmenityById(req.params.amenityId, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Amenity updated',
    data: amenity,
  });
});

const deleteAmenity = catchAsync(async (req, res) => {
  await amenityService.deleteAmenityById(req.params.amenityId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Amenity deleted',
    data: null,
  });
});

module.exports = {
  createAmenity,
  getAmenities,
  getAmenity,
  updateAmenity,
  deleteAmenity,
};
