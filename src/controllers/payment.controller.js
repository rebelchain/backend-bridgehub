const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/response');
const paymentService = require('../services/payment.service');

const handleWebhook = catchAsync(async (req, res) => {
  const signature = req.get('X-Webhook-Signature');
  const idempotencyKey = req.get('X-Idempotency-Key') || null;
  const result = await paymentService.handleWebhook(req.body, signature, idempotencyKey, req);

  return sendSuccess(res, {
    statusCode: 200,
    message: result.idempotentReplay ? 'Webhook already processed (idempotent replay)' : 'Payment webhook processed',
    data: result,
  });
});

const simulatePayment = catchAsync(async (req, res) => {
  const result = await paymentService.simulatePayment(req.params.paymentId, req.body.status, req.user, req);
  return sendSuccess(res, {
    statusCode: 200,
    message: result.idempotentReplay ? 'Payment already settled' : 'Simulated payment processed',
    data: result,
  });
});

module.exports = {
  handleWebhook,
  simulatePayment,
};
