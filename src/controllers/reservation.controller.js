const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/response');
const reservationService = require('../services/reservation.service');

const createReservation = catchAsync(async (req, res) => {
  const reservation = await reservationService.createReservation(req.body, req.user.id, req);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Reservation created with 15-minute payment hold',
    data: reservation,
  });
});

const getReservations = catchAsync(async (req, res) => {
  const { items, meta } = await reservationService.queryReservations(req.query, req.user);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Reservations retrieved',
    data: items,
    meta,
  });
});

const getReservation = catchAsync(async (req, res) => {
  const reservation = await reservationService.getReservationById(req.params.reservationId, req.user);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Reservation retrieved',
    data: reservation,
  });
});

const cancelReservation = catchAsync(async (req, res) => {
  const reservation = await reservationService.cancelReservation(req.params.reservationId, req.body, req.user, req);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Reservation cancelled',
    data: reservation,
  });
});

module.exports = {
  createReservation,
  getReservations,
  getReservation,
  cancelReservation,
};
