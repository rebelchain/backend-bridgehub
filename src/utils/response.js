const sendSuccess = (res, { statusCode = 200, message = 'OK', data = null, meta = undefined } = {}) => {
  const payload = {
    success: true,
    message,
    data,
    meta: {
      ...(meta || {}),
      requestId: res.req?.id,
    },
  };

  return res.status(statusCode).json(payload);
};

module.exports = {
  sendSuccess,
};
