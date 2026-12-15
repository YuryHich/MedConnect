// Документ отзывов врача в MongoDB. Карточка врача (ФИО, цена, расписание)
// живёт в PostgreSQL, здесь — только вложенные отзывы, привязанные к ней pgDoctorId.
// Средний рейтинг и число отзывов после каждой правки переносятся в PostgreSQL.
const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    userId: { type: Number, default: null },
    author: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 1000, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const doctorProfileSchema = new mongoose.Schema(
  {
    pgDoctorId: { type: Number, required: true, unique: true },
    reviews: [reviewSchema],
  },
  { timestamps: true, collection: 'doctorProfiles' }
);

doctorProfileSchema.methods.summary = function summary() {
  const count = this.reviews.length;
  if (count === 0) return { count: 0, average: 0 };
  const sum = this.reviews.reduce((acc, review) => acc + review.rating, 0);
  return { count, average: Number((sum / count).toFixed(2)) };
};

doctorProfileSchema.statics.ensureFor = function ensureFor(pgDoctorId) {
  return this.updateOne({ pgDoctorId }, { $setOnInsert: { pgDoctorId, reviews: [] } }, { upsert: true });
};

// Агрегация для статистики: число отзывов по оценкам 1–5
doctorProfileSchema.statics.ratingDistribution = function ratingDistribution() {
  return this.aggregate([
    { $unwind: '$reviews' },
    { $group: { _id: '$reviews.rating', count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);
};

module.exports = mongoose.model('DoctorProfile', doctorProfileSchema);
