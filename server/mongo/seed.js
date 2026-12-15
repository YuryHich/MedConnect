// Документы отзывов для карточек врачей из PostgreSQL.
// Сид идемпотентный: существующие отзывы не трогает, создаёт документы только
// для новых карточек и пересчитывает рейтинг в PostgreSQL.
// Запуск: node mongo/seed.js (выполняется после миграций и сидов PostgreSQL)
require('dotenv').config();

const { connectMongo, mongoose } = require('./connection');
const DoctorProfile = require('./models/DoctorProfile');
const { sequelize, Doctor } = require('../models');
const { syncDoctorRating } = require('../lib/reviews');

const DEMO_REVIEWS = {
  'Анна Ковалевская': [
    { author: 'Иван Петров', rating: 5, comment: 'Подробно разобрала результаты ЭКГ' },
    { author: 'Елена Гурская', rating: 4, comment: 'Внимательный врач, но приём начался позже' },
  ],
  'Сергей Дубовик': [
    { author: 'Мария Сидорова', rating: 5, comment: 'Быстро ответил в чате' },
  ],
  'Ольга Радевич': [
    { author: 'Алексей Морозов', rating: 5, comment: 'Помогла по фотографиям, без визита' },
    { author: 'Ольга Климова', rating: 5, comment: 'Очень довольна консультацией' },
    { author: 'Иван Петров', rating: 3, comment: 'Пришлось долго ждать ответа' },
  ],
  'Павел Гриневич': [
    { author: 'Ольга Климова', rating: 4, comment: 'Назначил понятную схему лечения' },
  ],
  'Марина Жук': [
    { author: 'Татьяна Орлова', rating: 5, comment: 'Наконец подобрали дозировку, спасибо' },
  ],
  'Наталья Шевчук': [
    { author: 'Виктор Сенько', rating: 4, comment: 'Толково объяснила результаты гастроскопии' },
  ],
};

async function main() {
  await connectMongo();
  if (mongoose.connection.readyState !== 1) throw new Error('MongoDB is not connected');

  // Документы ЛР6 без привязки к карточке PostgreSQL удаляются
  const legacy = await DoctorProfile.deleteMany({ pgDoctorId: { $exists: false } });
  if (legacy.deletedCount) console.log(`removed legacy profiles: ${legacy.deletedCount}`);
  await DoctorProfile.syncIndexes();

  const doctors = await Doctor.findAll({ order: [['id', 'ASC']] });
  let created = 0;
  for (const doctor of doctors) {
    const result = await DoctorProfile.updateOne(
      { pgDoctorId: doctor.id },
      { $setOnInsert: { pgDoctorId: doctor.id, reviews: DEMO_REVIEWS[doctor.fullName] || [] } },
      { upsert: true }
    );
    if (result.upsertedCount) created += 1;
    const summary = await syncDoctorRating(doctor.id);
    console.log(`  ${doctor.fullName.padEnd(20)} | отзывов: ${summary.count} | рейтинг: ${summary.average}`);
  }
  console.log(`doctor profiles created: ${created}, total cards: ${doctors.length}`);

  await mongoose.connection.close();
  await sequelize.close();
}

main().catch(async (err) => {
  console.error('mongo seed failed:', err.message);
  await mongoose.connection.close().catch(() => {});
  await sequelize.close().catch(() => {});
  process.exit(1);
});
