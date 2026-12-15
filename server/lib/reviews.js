// Отзывы: документ в MongoDB, рейтинг и количество — в карточке PostgreSQL.
const DoctorProfile = require('../mongo/models/DoctorProfile');
const { sequelize, Doctor } = require('../models');

/**
 * Пересчитывает рейтинг по всем отзывам документа. Строка врача блокируется,
 * поэтому два одновременных отзыва применяются по очереди и второй пересчёт
 * видит оба отзыва — оценка не теряется.
 */
async function syncDoctorRating(doctorId) {
  return sequelize.transaction(async (transaction) => {
    const doctor = await Doctor.findByPk(doctorId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!doctor) return { count: 0, average: 0 };
    const profile = await DoctorProfile.findOne({ pgDoctorId: doctorId });
    const summary = profile ? profile.summary() : { count: 0, average: 0 };
    await Doctor.update(
      { rating: summary.average, reviewsCount: summary.count },
      { where: { id: doctorId }, transaction }
    );
    return summary;
  });
}

function publicReview(review, viewer) {
  return {
    id: String(review._id),
    author: review.author,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    mine: Boolean(viewer && review.userId === viewer.id),
  };
}

module.exports = { syncDoctorRating, publicReview };
