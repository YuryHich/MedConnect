'use strict';

// Демо-данные курсовой: подтверждённые демо-аккаунты, карточка врача,
// привязанная к doctor@medconnect.by, расписания и ближайшие записи.
const DEMO_EMAILS = ['admin@medconnect.by', 'doctor@medconnect.by', 'patient@medconnect.by'];

const WEEKDAYS_9_17 = {
  mon: { from: '09:00', to: '17:00' },
  tue: { from: '09:00', to: '17:00' },
  wed: { from: '09:00', to: '17:00' },
  thu: { from: '09:00', to: '17:00' },
  fri: { from: '09:00', to: '15:00' },
  sat: null,
  sun: null,
};

const CARDS = {
  'Анна Ковалевская': {
    city: 'Минск',
    about: 'Кардиолог высшей категории. Разбор ЭКГ и суточного мониторирования, подбор терапии при гипертонии, наблюдение после инфаркта.',
    schedule: { ...WEEKDAYS_9_17, sat: { from: '10:00', to: '14:00' } },
  },
  'Сергей Дубовик': {
    city: 'Минск',
    about: 'Терапевт первичного звена: простуда и грипп, хронические заболевания, интерпретация анализов, направление к узким специалистам.',
    schedule: { ...WEEKDAYS_9_17, mon: { from: '08:00', to: '14:00' } },
  },
  'Ольга Радевич': {
    city: 'Гродно',
    about: 'Дерматолог. Акне, дерматиты, оценка родинок по фотографиям, уход за кожей у детей и взрослых.',
    schedule: { ...WEEKDAYS_9_17, mon: null, wed: { from: '12:00', to: '19:00' } },
  },
  'Павел Гриневич': {
    city: 'Брест',
    about: 'Невролог. Головные боли и мигрень, нарушения сна, боли в спине, восстановление после травм.',
    schedule: { ...WEEKDAYS_9_17, tue: null, sat: { from: '10:00', to: '13:00' } },
  },
};

const NEW_DOCTORS = [
  {
    fullName: 'Марина Жук', specialty: 'Эндокринолог', experienceYears: 11, pricePerHour: 85, city: 'Витебск',
    about: 'Сахарный диабет, щитовидная железа, коррекция веса. Ведение пациентов на инсулинотерапии.',
  },
  {
    fullName: 'Дмитрий Лис', specialty: 'Педиатр', experienceYears: 6, pricePerHour: 45, city: 'Минск',
    about: 'Наблюдение детей от рождения до 18 лет, вакцинация, острые инфекции, консультации родителей.',
  },
  {
    fullName: 'Наталья Шевчук', specialty: 'Гастроэнтеролог', experienceYears: 18, pricePerHour: 95, city: 'Гомель',
    about: 'Гастрит, рефлюкс, синдром раздражённого кишечника, подготовка к эндоскопии и разбор её результатов.',
  },
  {
    fullName: 'Игорь Савицкий', specialty: 'Психотерапевт', experienceYears: 14, pricePerHour: 120, city: 'Могилёв',
    about: 'Тревожные состояния, стресс, выгорание, когнитивно-поведенческая терапия в формате онлайн-сессий.',
  },
];

function nextWeekdays(count) {
  const result = [];
  const date = new Date();
  while (result.length < count) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) result.push(date.toISOString().slice(0, 10));
  }
  return result;
}

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const q = (sql, replacements) => queryInterface.sequelize.query(sql, { replacements });
    const now = new Date();

    await q(
      'UPDATE "Users" SET "emailVerifiedAt" = COALESCE("emailVerifiedAt", NOW()) WHERE email IN (:emails)',
      { emails: DEMO_EMAILS }
    );

    for (const [fullName, card] of Object.entries(CARDS)) {
      await q(
        `UPDATE "Doctors" SET city = :city, about = :about, schedule = CAST(:schedule AS jsonb)
         WHERE "fullName" = :fullName`,
        { fullName, city: card.city, about: card.about, schedule: JSON.stringify(card.schedule) }
      );
    }

    const [existing] = await q('SELECT "fullName" FROM "Doctors"');
    const names = new Set(existing.map((row) => row.fullName));
    const rows = NEW_DOCTORS.filter((doc) => !names.has(doc.fullName)).map((doc) => ({
      ...doc,
      rating: 0,
      schedule: JSON.stringify(WEEKDAYS_9_17),
      isActive: true,
      reviewsCount: 0,
      revision: 0,
      createdAt: now,
      updatedAt: now,
    }));
    if (rows.length) await queryInterface.bulkInsert('Doctors', rows);

    // Демо-врач получает карточку Анны Ковалевской
    await q(
      `UPDATE "Doctors" SET "userId" = u.id FROM "Users" u
       WHERE u.email = 'doctor@medconnect.by' AND "Doctors"."fullName" = 'Анна Ковалевская'
         AND NOT EXISTS (SELECT 1 FROM "Doctors" d WHERE d."userId" = u.id)`
    );

    // Прошедшие назначенные консультации из ЛР считаются проведёнными
    await q(`UPDATE "Consultations" SET status = 'completed' WHERE status = 'planned' AND date < CURRENT_DATE`);

    const [[patient]] = await q(`SELECT id, "fullName" FROM "Users" WHERE email = 'patient@medconnect.by'`);
    const [doctors] = await q('SELECT id, "fullName", "pricePerHour" FROM "Doctors"');
    const byName = Object.fromEntries(doctors.map((d) => [d.fullName, d]));
    if (!patient || !byName['Анна Ковалевская'] || !byName['Сергей Дубовик']) return;

    const [first, second, third] = nextWeekdays(3);
    const make = (doctor, date, startTime, endTime, format, minutes) => ({
      doctorId: doctor.id,
      userId: patient.id,
      patientName: patient.fullName,
      date,
      startTime,
      endTime,
      format,
      status: 'planned',
      price: Math.round(Number(doctor.pricePerHour) * minutes / 60 * 100) / 100,
      revision: 0,
      createdAt: now,
      updatedAt: now,
    });
    await queryInterface.bulkInsert('Consultations', [
      make(byName['Анна Ковалевская'], first, '10:00', '10:30', 'video', 30),
      make(byName['Сергей Дубовик'], second, '11:00', '11:30', 'chat', 30),
      make(byName['Анна Ковалевская'], third, '14:00', '15:00', 'video', 60),
    ]);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('Doctors', { fullName: NEW_DOCTORS.map((doc) => doc.fullName) });
    await queryInterface.sequelize.query('UPDATE "Doctors" SET "userId" = NULL');
  },
};
