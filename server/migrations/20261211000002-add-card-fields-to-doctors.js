'use strict';

const DEFAULT_SCHEDULE = {
  mon: { from: '09:00', to: '17:00' },
  tue: { from: '09:00', to: '17:00' },
  wed: { from: '09:00', to: '17:00' },
  thu: { from: '09:00', to: '17:00' },
  fri: { from: '09:00', to: '17:00' },
  sat: null,
  sun: null,
};

// Курсовая: карточка врача связывается с учётной записью (userId),
// получает описание, город, расписание, признак активности и версию записи.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('Doctors', 'userId', {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: { model: 'Users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });
    await queryInterface.addIndex('Doctors', ['userId'], { unique: true, name: 'doctors_user_id_unique' });

    await queryInterface.addColumn('Doctors', 'about', {
      type: Sequelize.TEXT, allowNull: false, defaultValue: '',
    });
    await queryInterface.addColumn('Doctors', 'city', { type: Sequelize.STRING(60), allowNull: true });
    await queryInterface.addColumn('Doctors', 'schedule', {
      type: Sequelize.JSONB, allowNull: false, defaultValue: DEFAULT_SCHEDULE,
    });
    await queryInterface.addColumn('Doctors', 'isActive', {
      type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true,
    });
    await queryInterface.addColumn('Doctors', 'reviewsCount', {
      type: Sequelize.INTEGER, allowNull: false, defaultValue: 0,
    });
    await queryInterface.addColumn('Doctors', 'revision', {
      type: Sequelize.INTEGER, allowNull: false, defaultValue: 0,
    });
    await queryInterface.addIndex('Doctors', ['isActive', 'specialty']);
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('Doctors', ['isActive', 'specialty']);
    await queryInterface.removeIndex('Doctors', 'doctors_user_id_unique');
    for (const column of ['userId', 'about', 'city', 'schedule', 'isActive', 'reviewsCount', 'revision']) {
      await queryInterface.removeColumn('Doctors', column);
    }
  },
};
